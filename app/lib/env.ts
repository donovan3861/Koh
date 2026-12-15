import { createContext } from "react-router";

export type Env = {
  MOCK_SHOP?: string;
  PRIVATE_STOREFRONT_API_TOKEN?: string;
  PUBLIC_CHECKOUT_DOMAIN?: string;
  PUBLIC_STORE_DOMAIN?: string;
  PUBLIC_STOREFRONT_ID?: string;
  SESSION_SECRET?: string;
  SHOP_ID?: string;

  // KOH catalog (see README). The Admin API reads what is in stock at the KOH
  // location. Use either a fixed token or a client ID and secret.
  PRIVATE_ADMIN_API_TOKEN?: string;
  ADMIN_API_CLIENT_ID?: string;
  ADMIN_API_CLIENT_SECRET?: string;
  /** Shopify location to sell from. Defaults to "UTV Race Shop @ KOH". */
  KOH_LOCATION_ID?: string;
  /** The store's myshopify.com domain, for the Admin API. */
  KOH_ADMIN_SHOP_DOMAIN?: string;
};

export const envContext = createContext<Env>();
