// The three styles a page can wear: the variables each one sets, and the rules that follow from it.
// Kept apart from the renderer so the studio can read the same values without loading the page
// builder into the browser.
export const THEME_CSS: Record<string, { vars: string; head: string }> = {
  a: { vars: "--radius:16px;--panel:#ffffff;--soft:#f6f7f9;--line:#e5e8ee;--muted:#5a6472;", head: "section{padding:40px 0}h1{font-weight:700;letter-spacing:-0.2px}h2{font-weight:700}" },
  b: { vars: "--radius:10px;--panel:#ffffff;--soft:#eef1f6;--line:#d7dde8;--muted:#41506b;", head: "section{padding:34px 0}section:nth-of-type(even){background:var(--soft)}h1{font-weight:800}h2{font-weight:800;font-size:26px}" },
  c: { vars: "--radius:22px;--panel:#ffffff;--soft:#f3efe9;--line:#e7e1d8;--muted:#6b6459;", head: "section{padding:44px 0}h1{font-weight:600;letter-spacing:-0.3px}h2{font-weight:600}" },
};
