import { gql, type StorefrontClient } from "@shopify/hydrogen";

export const ROOT_LAYOUT_QUERY = gql(`
  query RootLayout($country: CountryCode, $language: LanguageCode)
  @inContext(country: $country, language: $language) {
    shop {
      id
    }
    localization {
      country {
        currency {
          isoCode
        }
      }
    }
  }
`);

/** Shop ID and currency for Shopify's scripts. Never throws: the catalog should
 *  still render if this small read fails. */
export async function loadRootLayout(
  storefrontClient: Pick<StorefrontClient, "graphql">,
): Promise<{ shopId: string; currency: string }> {
  try {
    const result = await storefrontClient.graphql(ROOT_LAYOUT_QUERY);
    if (result.data) {
      return {
        shopId: result.data.shop.id,
        currency: result.data.localization.country.currency.isoCode,
      };
    }
    console.error("Root layout query returned no data", result.errors);
  } catch (error) {
    console.error("Root layout query failed", error);
  }
  return { shopId: "", currency: "USD" };
}
