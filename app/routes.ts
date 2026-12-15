import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("parts/:code?/:year?", "routes/parts.tsx"),
  route("products/:handle", "routes/product.tsx"),
  route("cart", "routes/cart.tsx"),
  route("koh-checkout", "routes/checkout.tsx"),
  route("*", "routes/catchall.tsx"),
] satisfies RouteConfig;
