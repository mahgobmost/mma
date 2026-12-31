// The boundary Next renders when a store page calls `notFound()` — a real 404, with the shop's own name,
// paper and ink instead of a grey apology from the app.
//
// A boundary receives no route params, so the slug comes from the header the middleware sets for every
// `/s/...` request. When there is no header or no such shop, the plain frame is the fallback: a 404 must
// never fail into an error.
import { headers } from "next/headers";
import { storePage } from "../../../lib/store/page";
import { themeById } from "../../../lib/store/themes";
import { StoreNotFound } from "../../../components/store/not-found";

export default async function StoreNotFoundBoundary() {
  let slug = "";
  try {
    slug = (await headers()).get("x-store-slug") ?? "";
  } catch {
    slug = "";
  }
  const store = slug ? await storePage(slug).catch(() => null) : null;
  if (!store) return <StoreNotFound slug="" kind="page" theme={themeById(null)} />;
  return <StoreNotFound slug={slug} kind="page" theme={store.theme} brand={store.brand} hasContact={store.hasContact} />;
}
