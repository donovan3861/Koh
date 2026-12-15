import { useRouteLoaderData } from "react-router";

import { CartLine } from "~/components/CartLine";
import { usd } from "~/components/PartRow";
import { PinDrop } from "~/components/PinDrop";
import { pageTitle } from "~/lib/brand";
import { useCart } from "~/lib/cart";
import { cartHandlers } from "~/lib/cart-handlers";
import { getCatalog } from "~/lib/catalog.server";
import { envContext } from "~/lib/env";
import { storefrontClientContext } from "~/lib/storefront";

import type { Route } from "./+types/cart";

export function meta() {
  return [{ title: pageTitle("Cart") }];
}

const ERRORS: Record<string, string> = {
  mode: "Choose lake bed delivery or booth pickup.",
  phone: "Add a phone number so our driver can reach you.",
  pin: "Drop your pin, or tell us where you are camped.",
  stock: "Something in your cart is no longer at KOH in that quantity. Check the items marked below.",
  save: "We could not save your order details. Please try again.",
};

export async function loader({ context, request }: Route.LoaderArgs) {
  const env = context.get(envContext);
  const storefrontClient = context.get(storefrontClientContext);
  const [{ data: cartData }, catalog] = await Promise.all([
    cartHandlers.get({ storefrontClient, request }),
    getCatalog({ env, cache: context.cache, waitUntil: context.waitUntil }),
  ]);

  // Live KOH stock for just the variants in this cart.
  const stock: Record<string, number> = {};
  if (!catalog.problem) {
    const byVariant = new Map(catalog.items.map((item) => [item.variantId, item.qty]));
    for (const line of cartData?.cart?.lines.nodes ?? []) {
      const id = line.merchandise?.id;
      if (id) stock[id] = byVariant.get(id) ?? 0;
    }
  }

  const error = new URL(request.url).searchParams.get("err");
  return { stock, error: error ? (ERRORS[error] ?? null) : null };
}

export default function CartRoute({ loaderData }: Route.ComponentProps) {
  const cart = useCart((state) => state.data);
  const loading = useCart((state) => state.loading);
  const totalsPending = useCart(
    (state) => state.pending.lines.size > 0 || ("revalidating" in state && state.revalidating === true),
  );
  const root = useRouteLoaderData("root") as { ride?: { label: string } | null } | undefined;
  const lines = cart.lines.nodes;

  return (
    <main className="wrap">
      <h1>Cart</h1>

      {loaderData.error ? (
        <p className="note note--bad" role="alert">
          {loaderData.error}
        </p>
      ) : null}

      {loading && lines.length === 0 ? <p className="empty">Loading cart…</p> : null}
      {!loading && lines.length === 0 ? (
        <p className="empty">
          Your cart is empty. <a href="/">Pick your ride</a> to find parts.
        </p>
      ) : null}

      {lines.length > 0 ? (
        <>
          <ul className="rows">
            {lines.map((line) => {
              const variantId = line.merchandise?.id;
              const atKoh = variantId && variantId in loaderData.stock ? (loaderData.stock[variantId] ?? 0) : null;
              return <CartLine key={line.id} line={line} atKoh={atKoh} />;
            })}
          </ul>

          <div className="total" style={totalsPending ? { opacity: 0.5 } : undefined}>
            <span>Total</span>
            <span>{usd(cart.cost.totalAmount.amount)}</span>
          </div>
          <p className="muted small">Tax is added at checkout. No shipping charge at KOH.</p>

          {/* A plain form on purpose: it leaves the site for Shopify's checkout. */}
          <form method="post" action="/koh-checkout" className="box">
            <h2>How do you want it?</h2>
            <input type="hidden" name="ride" value={root?.ride?.label ?? ""} />

            <label className="choice">
              <input type="radio" name="mode" value="delivery" required />
              <span>
                <b>Deliver to my camp</b>
                <span className="muted small">We bring it to you on the lake bed.</span>
              </span>
            </label>
            <label className="choice">
              <input type="radio" name="mode" value="pickup" required />
              <span>
                <b>Pick up at the booth</b>
                <span className="muted small">We hold it for you at the UTV Race Shop booth.</span>
              </span>
            </label>

            <div className="delivery">
              <PinDrop />
              <label className="field">
                <span>Camp name or landmark (optional if you dropped a pin)</span>
                <input name="camp" maxLength={300} placeholder="Blue toy hauler by the big flag" />
              </label>
            </div>

            <label className="field">
              <span>Phone number</span>
              <input name="phone" type="tel" inputMode="tel" autoComplete="tel" maxLength={40} />
            </label>

            <p style={{ marginBottom: 0 }}>
              <button type="submit" className="btn btn--wide">
                Checkout
              </button>
            </p>
            <p className="muted small" style={{ marginBottom: 0 }}>
              At checkout, leave the delivery method on pickup at UTV Race Shop @ KOH. We deliver
              from there.
            </p>
          </form>
        </>
      ) : null}
    </main>
  );
}
