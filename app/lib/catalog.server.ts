// The KOH catalog: every variant with stock at the KOH location, read live from
// the Shopify Admin API and cached for a few seconds.
//
// The Storefront API cannot list "what is in stock at one location", so this one
// read goes through the Admin API with its own credentials (see README).

import { EMPTY_GARAGE, type GarageData } from "~/lib/fitment";

export type KohItem = {
  /** ProductVariant GID, used to add to cart. */
  variantId: string;
  handle: string;
  title: string;
  /** Empty for single-variant products. */
  variantTitle: string;
  sku: string;
  price: string;
  image: string | null;
  category: string;
  vendor: string;
  tags: string[];
  /** Units available at the KOH location right now. */
  qty: number;
};

export type KohCatalog = {
  items: KohItem[];
  garage: GarageData;
  locationName: string;
  fetchedAt: number;
  /** Set when the catalog could not be loaded; shown as a notice, never thrown. */
  problem?: "not-configured" | "unavailable";
};

type CatalogEnv = Pick<
  Env,
  | "KOH_LOCATION_ID"
  | "KOH_ADMIN_SHOP_DOMAIN"
  | "PRIVATE_ADMIN_API_TOKEN"
  | "ADMIN_API_CLIENT_ID"
  | "ADMIN_API_CLIENT_SECRET"
>;

const ADMIN_API_VERSION = "2026-10";
const DEFAULT_SHOP_DOMAIN = "powersportparts-net.myshopify.com";
/** "UTV Race Shop @ KOH" in Shopify admin. */
export const DEFAULT_KOH_LOCATION_ID = "83143917817";

/** How long a catalog is served before a refresh starts in the background. */
const FRESH_MS = 20_000;
/** How long an old catalog may still be served while a refresh runs. */
const STALE_MS = 10 * 60_000;
const CACHE_KEY = "https://koh.cache.internal/catalog-v1";

const STOCK_QUERY = `
  query KohStock($location: ID!, $first: Int!, $after: String) {
    location(id: $location) {
      name
      inventoryLevels(first: $first, after: $after) {
        pageInfo { hasNextPage endCursor }
        nodes {
          quantities(names: ["available"]) { quantity }
          item {
            sku
            variants(first: 1) {
              nodes {
                id
                title
                price
                product {
                  title
                  handle
                  status
                  productType
                  vendor
                  featuredMedia { preview { image { url } } }
                  garageTags: metafield(namespace: "custom", key: "garage_tags") { value }
                }
              }
            }
          }
        }
      }
    }
    shop {
      garageModels: metafield(namespace: "custom", key: "garage_models") { value }
    }
  }
`;

type StockResponse = {
  data?: {
    location: {
      name: string;
      inventoryLevels: {
        pageInfo: { hasNextPage: boolean; endCursor: string | null };
        nodes: Array<{
          quantities: Array<{ quantity: number }>;
          item: {
            sku: string | null;
            variants: {
              nodes: Array<{
                id: string;
                title: string;
                price: string;
                product: {
                  title: string;
                  handle: string;
                  status: string;
                  productType: string | null;
                  vendor: string | null;
                  featuredMedia: { preview: { image: { url: string } | null } | null } | null;
                  garageTags: { value: string } | null;
                };
              }>;
            };
          };
        }>;
      };
    } | null;
    shop: { garageModels: { value: string } | null };
  };
  errors?: Array<{ message: string; extensions?: { code?: string } }>;
};

export function getLocationId(env: CatalogEnv): string {
  return (env.KOH_LOCATION_ID || DEFAULT_KOH_LOCATION_ID).replace(/\D/g, "");
}

function shopDomain(env: CatalogEnv): string {
  return env.KOH_ADMIN_SHOP_DOMAIN || DEFAULT_SHOP_DOMAIN;
}

function isConfigured(env: CatalogEnv): boolean {
  return Boolean(
    env.PRIVATE_ADMIN_API_TOKEN || (env.ADMIN_API_CLIENT_ID && env.ADMIN_API_CLIENT_SECRET),
  );
}

// Apps made in the Shopify Dev Dashboard have a client ID and secret and trade
// them for a 24-hour token; older custom apps have one fixed token. Both work.
let clientToken: { value: string; expiresAt: number } | null = null;

async function adminToken(env: CatalogEnv): Promise<string> {
  if (env.PRIVATE_ADMIN_API_TOKEN) return env.PRIVATE_ADMIN_API_TOKEN;
  if (clientToken && clientToken.expiresAt > Date.now() + 60_000) return clientToken.value;

  const response = await fetch(`https://${shopDomain(env)}/admin/oauth/access_token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: env.ADMIN_API_CLIENT_ID ?? "",
      client_secret: env.ADMIN_API_CLIENT_SECRET ?? "",
    }),
  });
  if (!response.ok) throw new Error(`Admin token request failed: ${response.status}`);
  const body = (await response.json()) as { access_token: string; expires_in?: number };
  clientToken = {
    value: body.access_token,
    expiresAt: Date.now() + (body.expires_in ?? 3600) * 1000,
  };
  return clientToken.value;
}

async function adminQuery(
  env: CatalogEnv,
  variables: { location: string; first: number; after: string | null },
): Promise<StockResponse> {
  const response = await fetch(
    `https://${shopDomain(env)}/admin/api/${ADMIN_API_VERSION}/graphql.json`,
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-shopify-access-token": await adminToken(env),
      },
      body: JSON.stringify({ query: STOCK_QUERY, variables }),
    },
  );
  if (!response.ok) throw new Error(`Admin API responded ${response.status}`);
  return (await response.json()) as StockResponse;
}

function parseJson<T>(value: string | undefined, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

/** Reads every stocked variant at the KOH location. Exported for tests. */
export async function fetchCatalog(env: CatalogEnv): Promise<KohCatalog> {
  const location = `gid://shopify/Location/${getLocationId(env)}`;
  const items: KohItem[] = [];
  let garage = EMPTY_GARAGE;
  let locationName = "KOH";
  let after: string | null = null;
  // One page costs roughly 11 points per row against a 1,000-point query limit.
  // If Shopify says a page is too expensive, the page size halves and retries.
  let pageSize = 75;

  for (let page = 0; page < 200; page++) {
    const result = await adminQuery(env, { location, first: pageSize, after });
    if (result.errors?.length) {
      const tooExpensive = result.errors.some((e) => e.extensions?.code === "MAX_COST_EXCEEDED");
      if (tooExpensive && pageSize > 10) {
        pageSize = Math.floor(pageSize / 2);
        continue;
      }
      const throttled = result.errors.some((e) => e.extensions?.code === "THROTTLED");
      if (throttled) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        continue;
      }
      throw new Error(`Admin API: ${result.errors.map((e) => e.message).join("; ")}`);
    }
    const data = result.data;
    if (!data?.location) throw new Error(`KOH location ${location} was not found`);

    locationName = data.location.name;
    garage = parseJson<GarageData>(data.shop.garageModels?.value, EMPTY_GARAGE);

    for (const level of data.location.inventoryLevels.nodes) {
      const qty = level.quantities[0]?.quantity ?? 0;
      const variant = level.item.variants.nodes[0];
      if (qty <= 0 || !variant || variant.product.status !== "ACTIVE") continue;
      const product = variant.product;
      items.push({
        variantId: variant.id,
        handle: product.handle,
        title: product.title,
        variantTitle: variant.title === "Default Title" ? "" : variant.title,
        sku: level.item.sku ?? "",
        price: variant.price,
        image: product.featuredMedia?.preview?.image?.url ?? null,
        category: product.productType?.trim() || "Other parts",
        vendor: product.vendor ?? "",
        tags: parseJson<string[]>(product.garageTags?.value, []),
        qty,
      });
    }

    const { hasNextPage, endCursor } = data.location.inventoryLevels.pageInfo;
    if (!hasNextPage) break;
    after = endCursor;
  }

  items.sort(
    (a, b) =>
      a.category.localeCompare(b.category) ||
      a.title.localeCompare(b.title) ||
      a.variantTitle.localeCompare(b.variantTitle),
  );
  return { items, garage, locationName, fetchedAt: Date.now() };
}

// One copy per worker instance, plus the shared Oxygen cache behind it.
let memory: KohCatalog | null = null;
let refreshing: Promise<KohCatalog> | null = null;

async function readShared(cache: Cache | undefined): Promise<KohCatalog | null> {
  try {
    const hit = await cache?.match(CACHE_KEY);
    return hit ? ((await hit.json()) as KohCatalog) : null;
  } catch {
    return null;
  }
}

function refresh(env: CatalogEnv, cache: Cache | undefined): Promise<KohCatalog> {
  refreshing ??= fetchCatalog(env)
    .then(async (catalog) => {
      memory = catalog;
      try {
        await cache?.put(
          CACHE_KEY,
          new Response(JSON.stringify(catalog), {
            headers: {
              "content-type": "application/json",
              "cache-control": `public, max-age=${STALE_MS / 1000}`,
            },
          }),
        );
      } catch (error) {
        console.error("KOH catalog cache write failed", error);
      }
      return catalog;
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

type CatalogContext = {
  env: CatalogEnv;
  cache?: Cache;
  waitUntil?: (promise: Promise<unknown>) => void;
};

/**
 * The current KOH catalog. Served from cache while it is fresh; an older copy is
 * served at once while a new one loads in the background, so pages never wait on
 * the Admin API except for the very first visitor. Pass `fresh` to force a live
 * read (used right before checkout).
 */
export async function getCatalog(
  context: CatalogContext,
  options: { fresh?: boolean } = {},
): Promise<KohCatalog> {
  const { env, cache, waitUntil } = context;
  if (!isConfigured(env)) {
    return {
      items: [],
      garage: EMPTY_GARAGE,
      locationName: "KOH",
      fetchedAt: Date.now(),
      problem: "not-configured",
    };
  }

  try {
    if (options.fresh) return await refresh(env, cache);

    const shared = await readShared(cache);
    const current =
      shared && (!memory || shared.fetchedAt > memory.fetchedAt) ? shared : (memory ?? shared);
    if (current) memory = current;

    const age = current ? Date.now() - current.fetchedAt : Infinity;
    if (current && age < FRESH_MS) return current;
    if (current && age < STALE_MS) {
      const background = refresh(env, cache).catch((error) =>
        console.error("KOH catalog refresh failed", error),
      );
      waitUntil?.(background);
      return current;
    }
    return await refresh(env, cache);
  } catch (error) {
    console.error("KOH catalog load failed", error);
    if (memory) return memory;
    return {
      items: [],
      garage: EMPTY_GARAGE,
      locationName: "KOH",
      fetchedAt: Date.now(),
      problem: "unavailable",
    };
  }
}
