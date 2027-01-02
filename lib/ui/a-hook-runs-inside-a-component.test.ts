// الهوك بيتنادى جوه كومبوننت، مش على مستوى الملف.
//
// العطل المقيس: باتش المشاهد حطّ `const write = useWrite()` و`const readOnly = write.why` **بعد** آخر
// `}` في `app/pages/page.tsx`. الكود عدّى `tsc` (السطور سليمة في حد ذاتها، والـ`const` على مستوى الملف
// بيوصل للكومبوننت)، لكن الموديول بينفّذ الهوك وقت التحميل → الصفحة بتقع لكل حد، مالك ومشاهد.
//
// الحارس بيمشي على كل `.tsx` في `app/` و`components/` وبيتأكد إن مفيش نداء هوك على عمق صفر (مستوى الملف).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** يشيل الكومنتات والسترنجات عشان عدّ الأقواس ميتلخبطش بنص فيه `{` أو `}`. */
function strip(src: string): string {
  let out = "";
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === "/" && src[i + 1] === "/") {
      while (i < src.length && src[i] !== "\n") i++;
      continue;
    }
    if (c === "/" && src[i + 1] === "*") {
      i += 2;
      while (i < src.length && !(src[i] === "*" && src[i + 1] === "/")) i++;
      i += 2;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") {
      const q = c;
      i++;
      while (i < src.length && src[i] !== q) {
        if (src[i] === "\\") i++;
        i++;
      }
      i++;
      out += " ";
      continue;
    }
    out += c;
    i++;
  }
  return out;
}

function walk(dir: string): string[] {
  const out: string[] = [];
  let entries: string[] = [];
  try {
    entries = readdirSync(dir);
  } catch {
    return out;
  }
  for (const name of entries) {
    if (name === "node_modules" || name === ".next") continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...walk(path));
    else if (name.endsWith(".tsx")) out.push(path);
  }
  return out;
}

const HOOK = /\buse[A-Z][A-Za-z0-9_]*\s*\(/;
/** تعريف الهوك (`export function useSession() {`) مش نداء ليه. */
const HOOK_DEFINITION = /\b(function|const|let|var)\s+use[A-Z][A-Za-z0-9_]*\s*[=(]/;

function hookCallsAtModuleLevel(file: string): string[] {
  const stripped = strip(readFileSync(file, "utf8")).split("\n");
  const hits: string[] = [];
  let depth = 0;
  for (let n = 0; n < stripped.length; n++) {
    const line = stripped[n] ?? "";
    if (depth === 0 && HOOK.test(line) && !HOOK_DEFINITION.test(line)) hits.push(`${file}:${n + 1}: ${line.trim()}`);
    for (const ch of line) {
      if (ch === "{") depth++;
      else if (ch === "}") depth--;
    }
  }
  return hits;
}

describe("الهوك جوه كومبوننت", () => {
  it("مفيش نداء هوك على مستوى الملف في أي شاشة", () => {
    const root = process.cwd();
    const files = [...walk(join(root, "app")), ...walk(join(root, "components"))];
    expect(files.length).toBeGreaterThan(50);
    const offenders = files.flatMap(hookCallsAtModuleLevel);
    // رسالة الفشل بتقول الملف والسطر، مش بس إن فيه واحد.
    expect(offenders, offenders.join("\n")).toEqual([]);
  });

  it("والحارس نفسه بيمسك العطل اللي وقع: سطور معلّقة بعد آخر كومبوننت", () => {
    const sample = [
      '"use client";',
      "function Pages() {",
      "  const [rows] = useState([]);",
      "  return null;",
      "}",
      "export default function Page() {",
      "  return <Pages />;",
      "}",
      "  const write = useWrite();",
      "  const readOnly = write.readOnly;",
    ].join("\n");
    const stripped = strip(sample).split("\n");
    let depth = 0;
    const hits: string[] = [];
    for (const line of stripped) {
      if (depth === 0 && HOOK.test(line) && !HOOK_DEFINITION.test(line)) hits.push(line.trim());
      for (const ch of line) {
        if (ch === "{") depth++;
        else if (ch === "}") depth--;
      }
    }
    expect(hits).toEqual(["const write = useWrite();"]);
  });
});
