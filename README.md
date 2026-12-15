# UTV Race Shop at KOH

A small, fast catalog storefront for King of the Hammers, meant for
`koh.utvraceshop.com`. It is a Hydrogen storefront on the UTVRaceShop Shopify
store and shares its products and checkout.

## What it does

- **Pick your ride**: make, model, year, sub-model. Uses the same fitment data
  as the Garage on utvraceshop.com (`custom.garage_models` on the shop,
  `custom.garage_tags` on products).
- **One parts list per ride**, grouped by category, then universal parts.
- **Only what is at KOH**: every row is a variant with stock at the KOH Shopify
  location, with its live count. Anything at zero is not shown.
- **Cart and checkout**: the customer chooses lake bed delivery or booth
  pickup. Delivery takes a GPS pin and a phone number. These are saved on the
  order as `KOH order`, `KOH phone`, `KOH pin`, `KOH map link`,
  `KOH camp notes` and `Ride`, and in the order note.
- **Light**: one small stylesheet, no web fonts, no icon files, 64px lazy
  thumbnails.

## Setup checklist

1. **Hydrogen storefront**: in Shopify admin, Hydrogen sales channel, create a
   storefront and connect this GitHub repo. Shopify adds a deploy workflow under
   `.github/workflows/`. Change it to match `docs/oxygen-workflow-template.yml`
   (it installs with `npm install --no-package-lock`, because this repo has no
   lockfile, and deploys with `npm run deploy`).
2. **Admin API access** (reads KOH stock): an app with `read_products`,
   `read_inventory` and `read_locations`. Add to the storefront's environment
   variables either `PRIVATE_ADMIN_API_TOKEN`, or `ADMIN_API_CLIENT_ID` and
   `ADMIN_API_CLIENT_SECRET`. Mark them secret.
3. **KOH location**: activate "UTV Race Shop @ KOH" (ID 83143917817) and turn on
   local pickup for it. Checkout uses pickup from that location, which is what
   keeps orders on KOH stock.
4. **Publish products** to the new storefront's sales channel, or add to cart
   will fail for them.
5. **Domain**: add `koh.utvraceshop.com` to the storefront.

To preview before KOH stock is loaded, set `KOH_LOCATION_ID=66817949945` (the
main warehouse).

## Not yet verified on a live deploy

This code was written and logic-tested without a running Hydrogen build. Check
on the first deploy: add to cart, the cart page, and a test order through
checkout to confirm pickup at the KOH location is preselected.
