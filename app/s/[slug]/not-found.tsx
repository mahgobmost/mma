// The boundary Next renders when a store page calls `notFound()`.
//
// It cannot see the route params, so it does not know which shop this was: the frame carries no name
// and the one link goes to the app root. The branded version, with the shop's own name and links, is
// `[...rest]/page.tsx` — this file is the safety net for the cases that route cannot catch.
import { themeById } from "../../../lib/store/themes";
import { StoreNotFound } from "../../../components/store/not-found";

export default function StoreNotFoundBoundary() {
  return <StoreNotFound slug="" kind="page" theme={themeById(null)} />;
}
