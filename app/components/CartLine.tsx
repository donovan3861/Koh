import { Link } from "react-router";

import { usd } from "~/components/PartRow";
import { thumb } from "~/lib/brand";
import { useCart, useCartForm } from "~/lib/cart";

type CartLineView = {
  id: string;
  quantity: number;
  cost: { totalAmount: { amount: string; currencyCode: string } };
  merchandise?: {
    id?: string | null;
    title?: string | null;
    selectedOptions?: Array<{ name: string; value: string }> | null;
    image?: { url: string; altText?: string | null } | null;
    product?: { title?: string | null; handle?: string | null } | null;
  } | null;
};

/** One cart line with Hydrogen's quantity form: a hidden "set" submit, the line
 *  ID, an editable quantity, and plus, minus and remove buttons. */
export function CartLine({ line, atKoh }: { line: CartLineView; atKoh: number | null }) {
  const { formProps, register } = useCartForm();
  const pending = useCart((state) => state.pending.lines).has(line.id);
  const lineError = useCart((state) => state.errors.lines.get(line.id));
  const merchandise = line.merchandise;
  const product = merchandise?.product;
  const title = product?.title ?? merchandise?.title ?? "Part";
  const options = merchandise?.selectedOptions
    ?.map((option) => option.value)
    .filter((value) => value !== "Default Title")
    .join(" / ");
  const isOptimistic = line.id.startsWith("optimistic:");
  const short = atKoh !== null && line.quantity > atKoh;

  return (
    <li className="cartline" {...(pending ? { "aria-busy": "true" } : {})}>
      {merchandise?.image ? (
        <img
          className="row__img"
          src={thumb(merchandise.image.url, 128)}
          alt=""
          width={64}
          height={64}
          loading="lazy"
        />
      ) : (
        <span className="row__img row__img--none" />
      )}
      <div>
        {product?.handle ? (
          <Link to={`/products/${product.handle}`} className="row__title">
            {title}
          </Link>
        ) : (
          <span className="row__title">{title}</span>
        )}
        {options ? <div className="row__meta">{options}</div> : null}
        <div className="row__line">
          <span className="row__price">{usd(line.cost.totalAmount.amount)}</span>
        </div>
        {short ? (
          <p className="note note--bad" role="alert">
            {atKoh === 0
              ? "This just sold out at KOH. Please remove it."
              : `Only ${atKoh} left at KOH. Please lower the quantity.`}
          </p>
        ) : null}
        <form {...formProps()} className="qty">
          <button {...register("set")} />
          <input type="hidden" {...register("lineId", { value: line.id })} />
          <button
            type="submit"
            {...register("decrease")}
            disabled={isOptimistic}
            aria-label={`One less ${title}`}
          >
            −
          </button>
          <input
            {...register("quantity", { value: line.quantity, interactive: true })}
            aria-label={`Quantity of ${title}`}
            disabled={isOptimistic}
          />
          <button
            type="submit"
            {...register("increase")}
            disabled={isOptimistic}
            aria-label={`One more ${title}`}
          >
            +
          </button>
          <button
            type="submit"
            {...register("remove")}
            className="qty__remove"
            disabled={isOptimistic}
            aria-label={`Remove ${title}`}
          >
            Remove
          </button>
        </form>
        {lineError?.userErrors.length ? (
          <p className="note note--bad" role="alert">
            {lineError.userErrors[0]?.message}
          </p>
        ) : null}
      </div>
    </li>
  );
}
