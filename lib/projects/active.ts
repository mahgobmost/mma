// Which project the desk is working on, remembered between screens.
//
// Every screen that reads a project took it from `?id=` in the link, so a merchant with two projects
// answered the same question again on every screen — and a rail link, which carries no id, asked it a
// third time. The choice is written once, in a cookie, and every screen reads it when its link is bare.

const COOKIE = "mma-active-project";

export function readActiveProject(): string {
  if (typeof document === "undefined") return "";
  const hit = document.cookie.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${COOKIE}=`));
  return hit ? decodeURIComponent(hit.slice(COOKIE.length + 1)) : "";
}

export function writeActiveProject(id: string): void {
  if (typeof document === "undefined" || !id) return;
  // A year is long enough to be useful and short enough not to be permanent; SameSite=Lax keeps it on
  // this site's own navigations and nowhere else.
  document.cookie = `${COOKIE}=${encodeURIComponent(id)}; path=/; max-age=${60 * 60 * 24 * 365}; SameSite=Lax`;
}
