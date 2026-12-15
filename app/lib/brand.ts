export const BRAND_NAME = "UTV Race Shop at KOH";
export const MAIN_SITE = "https://utvraceshop.com";
export const SUPPORT_PHONE = "512-961-1833";
// The store's own logo, served small by the Shopify CDN.
export const LOGO_URL =
  "https://cdn.shopify.com/s/files/1/0614/9639/3977/files/utv_race_shop_slanted.png?v=1763338656&width=320";
export const LOGO_RATIO = 1974 / 476;

/** A Shopify CDN image at a small width, so list thumbnails stay a few KB each. */
export function thumb(url: string, width: number): string {
  return `${url}${url.includes("?") ? "&" : "?"}width=${width}`;
}

export function pageTitle(title?: string): string {
  return title ? `${title} | ${BRAND_NAME}` : BRAND_NAME;
}
