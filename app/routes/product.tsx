import { gql } from "@shopify/hydrogen";
import { Link } from "react-router";

import { AddButton, StockLabel, usd } from "~/components/PartRow";
import { MAIN_SITE, pageTitle, thumb } from "~/lib/brand";
import { getCatalog } from "~/lib/catalog.server";
import { envContext } from "~/lib/env";
import { checkFit, rideFromCookie, rideLabel, trimName } from "~/lib/fitment";
import { storefrontClientContext } from "~/lib/storefront";

import type { Route } from "./+types/product";

const PRODUCT_QUERY = gql(`
  query KohProduct($handle: String!) {
    product(handle: $handle) {
      title
      vendor
      descriptionHtml
      featuredImage {
        url
        altText
      }
    }
  }
`);

/** Product descriptions are written for the main site. Drop the heavy parts
 *  (pictures, video, embeds, scripts) so this page stays small. */
function lighten(html: string): string {
  return html
    .replace(/<(script|style|iframe|video|object|svg)\b[\s\S]*?<\/\1>/gi, "")
    .replace(/<(img|source|embed|link|iframe|video)\b[^>]*>/gi, "");
}

export function meta({ data: loaderData }: Route.MetaArgs) {
  return [{ title: pageTitle(loaderData?.title) }];
}

export async function loader({ context, params, request }: Route.LoaderArgs) {
  const handle = params.handle;
  const [catalog, result] = await Promise.all([
    getCatalog({ env: context.get(envContext), cache: context.cache, waitUntil: context.waitUntil }),
    context
      .get(storefrontClientContext)
      .graphql(PRODUCT_QUERY, { variables: { handle } })
      .catch((error: unknown) => {
        console.error("KOH product query failed", error);
        return null;
      }),
  ]);

  const atKoh = catalog.items.filter((item) => item.handle === handle);
  const product = result?.data?.product ?? null;
  const first = atKoh[0];
  if (!product && !first) throw new Response("Not Found", { status: 404 });

  // What we tell the customer about their saved ride.
  let fit: { kind: "yes" | "no" | "some" | "universal"; text: string } | null = null;
  const ride = rideFromCookie(catalog.garage, request.headers.get("cookie"));
  if (ride && first) {
    const label = rideLabel(catalog.garage, ride);
    const check = checkFit(catalog.garage, ride, first.tags);
    if (check.fit === "yes") fit = { kind: "yes", text: `Fits your ${label}` };
    else if (check.fit === "no") fit = { kind: "no", text: `Doesn't fit your ${label}` };
    else if (check.fit === "some") {
      const names = check.trims.map((trim) => trimName(catalog.garage, trim)).join(", ");
      fit = { kind: "some", text: `Only fits these ${label} sub-models: ${names}` };
    } else if (check.fit === "universal") {
      fit = {
        kind: "universal",
        text: "Universal product. Please confirm it's right for your ride and riding conditions, or ask us.",
      };
    }
  }

  return {
    handle,
    title: product?.title ?? first?.title ?? "Part",
    vendor: product?.vendor ?? first?.vendor ?? "",
    image: product?.featuredImage?.url ?? first?.image ?? null,
    descriptionHtml: lighten(product?.descriptionHtml ?? ""),
    variants: atKoh.map((item) => ({
      variantId: item.variantId,
      title: item.title,
      variantTitle: item.variantTitle,
      sku: item.sku,
      price: item.price,
      qty: item.qty,
    })),
    fit,
  };
}

export default function Product({ loaderData }: Route.ComponentProps) {
  const { title, vendor, image, descriptionHtml, variants, fit, handle } = loaderData;

  return (
    <main className="wrap">
      <div className="prod">
        <div>
          {image ? (
            <img
              className="prod__img"
              src={thumb(image, 640)}
              alt={title}
              width={420}
              height={420}
            />
          ) : null}
        </div>
        <div>
          {vendor ? <div className="muted small">{vendor}</div> : null}
          <h1>{title}</h1>

          {fit ? (
            <p className={`note${fit.kind === "no" ? " note--bad" : fit.kind === "yes" ? "" : " note--warn"}`}>
              {fit.text}
            </p>
          ) : null}

          {variants.length > 0 ? (
            <ul className="rows">
              {variants.map((variant) => (
                <li key={variant.variantId} className="row" style={{ gridTemplateColumns: "1fr auto" }}>
                  <div>
                    {variant.variantTitle || variant.sku ? (
                      <div className="row__meta">
                        {[variant.variantTitle, variant.sku].filter(Boolean).join(" · ")}
                      </div>
                    ) : null}
                    <div className="row__line">
                      <span className="row__price">{usd(variant.price)}</span>
                      <StockLabel qty={variant.qty} />
                    </div>
                  </div>
                  <AddButton part={variant} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="note note--warn">
              This part is not at KOH right now.{" "}
              <a href={`${MAIN_SITE}/products/${handle}`}>Order it from utvraceshop.com</a> and we
              ship it from Texas.
            </p>
          )}

          <p>
            <Link to="/cart" className="btn btn--ghost">
              View cart
            </Link>
          </p>
        </div>
      </div>

      {descriptionHtml ? (
        <section className="section">
          <h2>Details</h2>
          <div className="prod__desc" dangerouslySetInnerHTML={{ __html: descriptionHtml }} />
        </section>
      ) : null}
    </main>
  );
}
