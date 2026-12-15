// POST /koh-checkout: the last step before Shopify's checkout.
//
// Saves how the customer wants the order (lake bed delivery or booth pickup),
// their pin and phone, onto the cart so it shows on the order, checks the cart
// against live KOH stock, and points checkout at pickup from the KOH location.

import { gql } from "@shopify/hydrogen";
import { redirect } from "react-router";

import { cartHandlers } from "~/lib/cart-handlers";
import { getCatalog, getLocationId } from "~/lib/catalog.server";
import { envContext } from "~/lib/env";
import { storefrontClientContext } from "~/lib/storefront";

import type { Route } from "./+types/checkout";

const ATTRIBUTES_MUTATION = gql(`
  mutation KohCartAttributes($cartId: ID!, $attributes: [AttributeInput!]!) {
    cartAttributesUpdate(cartId: $cartId, attributes: $attributes) {
      cart {
        id
        checkoutUrl
      }
      userErrors {
        message
      }
    }
  }
`);

const NOTE_MUTATION = gql(`
  mutation KohCartNote($cartId: ID!, $note: String!) {
    cartNoteUpdate(cartId: $cartId, note: $note) {
      cart {
        id
      }
      userErrors {
        message
      }
    }
  }
`);

const PICKUP_MUTATION = gql(`
  mutation KohCartPickup($cartId: ID!, $buyerIdentity: CartBuyerIdentityInput!) {
    cartBuyerIdentityUpdate(cartId: $cartId, buyerIdentity: $buyerIdentity) {
      cart {
        id
        checkoutUrl
      }
      userErrors {
        message
      }
    }
  }
`);

/** Attribute names as they appear on the order in Shopify admin. */
const KEYS = {
  how: "KOH order",
  phone: "KOH phone",
  pin: "KOH pin",
  map: "KOH map link",
  camp: "KOH camp notes",
  ride: "Ride",
} as const;
const OUR_KEYS = new Set<string>(Object.values(KEYS));

function text(form: FormData, name: string, max: number): string {
  const value = form.get(name);
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function coordinate(value: string, limit: number): string | null {
  const number = Number(value);
  if (value === "" || !Number.isFinite(number) || Math.abs(number) > limit) return null;
  return number.toFixed(6);
}

export function loader() {
  return redirect("/cart");
}

export async function action({ context, request }: Route.ActionArgs) {
  const env = context.get(envContext);
  const storefrontClient = context.get(storefrontClientContext);
  const form = await request.formData();

  const mode = text(form, "mode", 20);
  const phone = text(form, "phone", 40);
  const camp = text(form, "camp", 300);
  const ride = text(form, "ride", 120);
  const lat = coordinate(text(form, "lat", 20), 90);
  const lng = coordinate(text(form, "lng", 20), 180);
  const hasPin = lat !== null && lng !== null;

  if (mode !== "delivery" && mode !== "pickup") return redirect("/cart?err=mode", 303);
  if (mode === "delivery") {
    if (phone.replace(/\D/g, "").length < 7) return redirect("/cart?err=phone", 303);
    if (!hasPin && camp.length < 5) return redirect("/cart?err=pin", 303);
  }

  const { data: cartData } = await cartHandlers.get({ storefrontClient, request });
  const cart = cartData?.cart;
  if (!cart?.id || !cart.checkoutUrl || cart.lines.nodes.length === 0) return redirect("/cart", 303);

  // Live stock check, straight from Shopify: nothing leaves for checkout that is
  // not physically at KOH.
  const catalog = await getCatalog(
    { env, cache: context.cache, waitUntil: context.waitUntil },
    { fresh: true },
  );
  if (!catalog.problem) {
    const stock = new Map(catalog.items.map((item) => [item.variantId, item.qty]));
    const wanted = new Map<string, number>();
    for (const line of cart.lines.nodes) {
      const id = line.merchandise?.id;
      if (id) wanted.set(id, (wanted.get(id) ?? 0) + line.quantity);
    }
    for (const [id, quantity] of wanted) {
      if (quantity > (stock.get(id) ?? 0)) return redirect("/cart?err=stock", 303);
    }
  }

  const ours: Array<{ key: string; value: string }> = [
    { key: KEYS.how, value: mode === "delivery" ? "Lake bed delivery" : "Booth pickup" },
  ];
  if (ride) ours.push({ key: KEYS.ride, value: ride });
  if (mode === "delivery") {
    ours.push({ key: KEYS.phone, value: phone });
    if (hasPin) {
      ours.push({ key: KEYS.pin, value: `${lat}, ${lng}` });
      ours.push({ key: KEYS.map, value: `https://www.google.com/maps?q=${lat},${lng}` });
    }
    if (camp) ours.push({ key: KEYS.camp, value: camp });
  } else if (phone) {
    ours.push({ key: KEYS.phone, value: phone });
  }

  // An attribute update replaces the whole list, so keep anything that is not ours.
  const kept = (cart.attributes ?? [])
    .filter((attribute) => !OUR_KEYS.has(attribute.key) && attribute.value != null)
    .map((attribute) => ({ key: attribute.key, value: attribute.value ?? "" }));

  const saved = await storefrontClient.graphql(ATTRIBUTES_MUTATION, {
    variables: { cartId: cart.id, attributes: [...kept, ...ours] },
  });
  const update = saved.data?.cartAttributesUpdate;
  if (!update?.cart || update.userErrors.length > 0) {
    console.error("KOH checkout: attributes not saved", saved.errors, update?.userErrors);
    return redirect("/cart?err=save", 303);
  }
  let checkoutUrl = update.cart.checkoutUrl;

  // The rest makes the order easier to work but must never block a sale.
  try {
    const note = ours.map(({ key, value }) => `${key}: ${value}`).join("\n");
    await storefrontClient.graphql(NOTE_MUTATION, { variables: { cartId: cart.id, note } });
  } catch (error) {
    console.error("KOH checkout: note not saved", error);
  }

  try {
    // Preselect "pick up at the KOH location" in checkout. That is what keeps the
    // order on KOH stock; lake bed delivery is our own service on top of it.
    const pickup = await storefrontClient.graphql(PICKUP_MUTATION, {
      variables: {
        cartId: cart.id,
        buyerIdentity: {
          countryCode: "US",
          preferences: {
            delivery: { deliveryMethod: ["PICK_UP"], pickupHandle: [getLocationId(env)] },
          },
        },
      },
    });
    const result = pickup.data?.cartBuyerIdentityUpdate;
    if (result?.cart?.checkoutUrl && result.userErrors.length === 0) {
      checkoutUrl = result.cart.checkoutUrl;
    } else {
      console.error("KOH checkout: pickup not preselected", pickup.errors, result?.userErrors);
    }
  } catch (error) {
    console.error("KOH checkout: pickup not preselected", error);
  }

  return redirect(checkoutUrl, 303);
}
