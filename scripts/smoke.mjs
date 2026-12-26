// Pre-deploy smoke test: render each page in headless Chrome and fail on the crash screen.
// The error boundary renders "الشاشة وقعت"; React also leaves "Minified React error" in the DOM text.
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);
const BASE = process.argv[2] ?? "https://mma.mahgobmost.workers.dev";
const ROUTES = ["/", "/studio", "/l/4df73885-d447-47a2-ae82-4233c42c7c42", "/l/c7c62fe3-1c36-48bd-8a2c-2368297fb252"];
const WIDTHS = [390, 1280];
const CRASH = ["الشاشة وقعت", "Minified React error", "Application error"];

const chrome = process.env.CHROME_BIN ?? "google-chrome";

async function render(url, width) {
  const { stdout } = await run(
    chrome,
    ["--headless=new", "--disable-gpu", "--no-sandbox", "--hide-scrollbars", `--window-size=${width},900`, "--virtual-time-budget=6000", "--dump-dom", url],
    { maxBuffer: 40 * 1024 * 1024, timeout: 60000 },
  );
  return stdout;
}

let failed = 0;
for (const route of ROUTES) {
  for (const width of WIDTHS) {
    const url = `${BASE}${route}`;
    try {
      const html = await render(url, width);
      const hit = CRASH.find((needle) => html.includes(needle));
      if (hit) {
        failed += 1;
        console.log(`FAIL ${width} ${url} — ${hit}`);
      } else {
        console.log(`ok   ${width} ${url} — ${(html.length / 1024).toFixed(0)}KB DOM`);
      }
    } catch (error) {
      failed += 1;
      console.log(`FAIL ${width} ${url} — ${String(error).slice(0, 160)}`);
    }
  }
}
console.log(failed ? `\n${failed} check(s) failed` : "\nall pages render without the crash screen");
process.exit(failed ? 1 : 0);
