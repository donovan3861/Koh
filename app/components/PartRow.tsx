import { useState } from "react";
import { Link } from "react-router";

import { thumb } from "~/lib/brand";
import { useCart, useCartForm } from "~/lib/cart";

/** One in-stock variant, trimmed to what a list row needs. */
export type Part = {
  variantId: string;
  handle: string;
  title: string;
  variantTitle: string;
  sku: string;
  price: string;
  image: string | null;
  qty: number;
  /** Set when the part fits only some sub-models of the picked ride. */
  fitNote?: string;
};

const USD = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export function usd(amount: string | number): string {
  return USD.format(Number(amount));
}

/** How many of a variant are already in the cart. */
function useInCart(variantId: string): number {
  const lines = useCart((state) => state.data.lines.nodes);
  let count = 0;
  for (const line of lines) {
    if (line.merchandise?.id === variantId) count += line.quantity;
  }
  return count;
}

export function AddButton({ part }: { part: Pick<Part, "variantId" | "qty" | "title"> }) {
  const { formProps } = useCartForm();
  const inCart = useInCart(part.variantId);
  const [justAdded, setJustAdded] = useState(false);
  const allInCart = inCart >= part.qty;

  return (
    <form
      {...formProps({
        afterSubmit: () => {
          setJustAdded(true);
          setTimeout(() => setJustAdded(false), 1500);
        },
      })}
      className="row__buy"
    >
      <input type="hidden" name="merchandiseId" value={part.variantId} />
      <input type="hidden" name="quantity" value="1" />
      <button
        type="submit"
        name="intent"
        value="add"
        className={`btn${justAdded ? " btn--green" : ""}`}
        disabled={allInCart}
        aria-label={`Add ${part.title} to cart`}
      >
        {justAdded ? "Added" : allInCart && inCart > 0 ? "Max" : "Add"}
      </button>
      {inCart > 0 ? <div className="row__incart">{inCart} in cart</div> : null}
    </form>
  );
}

export function StockLabel({ qty }: { qty: number }) {
  // Preview mode has no real KOH counts (see PREVIEW_QTY in catalog.server.ts).
  if (qty >= 9999) return null;
  return (
    <span className={`stock${qty <= 2 ? " stock--low" : ""}`}>
      {qty === 1 ? "Last one at KOH" : `${qty} at KOH`}
    </span>
  );
}

export function PartRow({ part }: { part: Part }) {
  const to = `/products/${part.handle}`;

  return (
    <li className="row">
      <Link to={to} tabIndex={-1} aria-hidden="true">
        {part.image ? (
          <img
            className="row__img"
            src={thumb(part.image, 128)}
            alt=""
            width={64}
            height={64}
            loading="lazy"
            decoding="async"
          />
        ) : (
          <span className="row__img row__img--none" />
        )}
      </Link>
      <div>
        <Link to={to} className="row__title">
          {part.title}
        </Link>
        {part.variantTitle || part.sku ? (
          <div className="row__meta">
            {[part.variantTitle, part.sku].filter(Boolean).join(" · ")}
          </div>
        ) : null}
        <div className="row__line">
          <span className="row__price">{usd(part.price)}</span>
          <StockLabel qty={part.qty} />
        </div>
        {part.fitNote ? <span className="fitnote">{part.fitNote}</span> : null}
      </div>
      <AddButton part={part} />
    </li>
  );
}
