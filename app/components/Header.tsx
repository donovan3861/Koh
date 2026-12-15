import { Link, useRouteLoaderData } from "react-router";

import { BRAND_NAME, LOGO_RATIO, LOGO_URL, MAIN_SITE, SUPPORT_PHONE } from "~/lib/brand";
import { useCart } from "~/lib/cart";

type RideInfo = { label: string; path: string };

export function Header({ ride }: { ride: RideInfo | null }) {
  const totalQuantity = useCart((state) => state.data.totalQuantity);
  // A ride page knows its ride before the saved-ride cookie is read again.
  const partsData = useRouteLoaderData("routes/parts") as { rideInfo?: RideInfo | null } | undefined;
  const current = partsData?.rideInfo ?? ride;

  return (
    <header className="top">
      <div className="wrap top__row">
        <Link to="/" className="top__logo" aria-label={`${BRAND_NAME} home`}>
          <img src={LOGO_URL} alt="UTV Race Shop" width={Math.round(30 * LOGO_RATIO)} height={30} />
          <span className="top__koh">KOH</span>
        </Link>
        <Link to="/cart" className="top__cart" aria-label={`Cart, ${totalQuantity} items`}>
          Cart <span className="top__count">{totalQuantity}</span>
        </Link>
      </div>
      {current ? (
        <div className="ridebar">
          <div className="wrap">
            <Link to={current.path} className="ridebar__name">
              {current.label}
            </Link>
            <Link to="/?change=1" className="ridebar__change">
              Change
            </Link>
          </div>
        </div>
      ) : null}
    </header>
  );
}

export function Footer() {
  return (
    <footer className="foot">
      <div className="wrap">
        Parts on this site are at our King of the Hammers booth right now. Questions? Call or text{" "}
        <a href={`tel:${SUPPORT_PHONE.replace(/\D/g, "")}`}>{SUPPORT_PHONE}</a>. Full catalog at{" "}
        <a href={MAIN_SITE}>utvraceshop.com</a>.
      </div>
    </footer>
  );
}
