// Does English copy reach a screen that speaks Arabic?
//
// The storefront printed «Add to cart», «More from», «Free shipping over» and a hero line the merchant
// never wrote — on a page whose every other word is Arabic. A shopper reads that as a shop that was
// assembled from two products, which is exactly what it was. The fix is per string, but the rule has to
// be enforced, or the next component brings it back.
//
// What counts as copy: text between JSX tags, and the string literals of the props that print (title,
// label, description, placeholder, alt, eyebrow, empty). What does not: class names, styles, urls, code
// identifiers, pixel event names, and the handful of Latin tokens a shop legitimately shows (COD, EGP,
// SKU…). A merchant's own product name is her data, not our copy, so it never appears as a literal here.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

// `lib/` is where the copy lives before a screen prints it: pixel field labels, skill names, the strings a
// route hands to a component. It was outside the walk, so «Meta Pixel ID» reached a screen through a green
// guard. The gate covers what a person reads, not the folder it happens to sit in.
const ROOTS = ["app", "components", "lib"];
const strict = process.argv.includes("--strict");

/** Latin tokens a shop may print: currency codes, formats, and the acronyms of the trade. */
const ALLOWED = new Set([
  "AI", "API", "AR", "B2B", "B2C", "COD", "CPA", "CPC", "CPM", "CRM", "CSS", "CSV", "CTA", "CTR", "DNS",
  "EGP", "EN", "GA4", "GIF", "GTM", "HTML", "HTTP", "HTTPS", "ID", "JSON", "JPG", "JWT", "KWD", "LTR",
  "LTV", "MFA", "MP4", "NPS", "PDF", "PNG", "PWA", "QAR", "QTY", "RLS", "ROAS", "RTL", "SAR", "SEO",
  "SKU", "SQL", "SVG", "TOTP", "TTL", "TXT", "URL", "USD", "UTM", "VAPID", "WEBP", "AED", "JOD", "EPS",
  "OK", "IP", "CNAME", "CN", "UA", "PDP", "AB", "A/B", "iOS", "Android",
  // Names inside an Arabic sentence: a program, a file format, a font she can pick.
  "Google", "Sheets", "TSV", "Cairo", "Amiri", "Inter",
  // A domain shown as an example in a helper line.
  "shop", "example", "com",
]);

/**
 * The Latin that stays, each with its reason. These are names and examples, not sentences: a brand the
 * merchant typed, a font she may pick, a coupon code in a placeholder, an address in a form.
 */
const LITERAL_ALLOWLIST = new Map([
  ["XT Stores", "اسم براند التاجر"],
  ["XTStores", "اسم براند التاجر"],
  ["EID10", "كود كوبون كمثال في الخانة"],
  ["Google Sheets", "اسم برنامج"],
  ["Cairo · Amiri · Inter", "أسماء خطوط في نص المساعدة"],
  ["customer@example.com", "عنوان مثال في خانة"],
  ["name@example.com", "عنوان مثال في خانة"],
  ["AMD Express", "اسم شركة شحن"],
  ["shop.example.com", "دومين مثال في نص مساعدة"],
  ["IBM Plex Sans Arabic", "اسم خط"],
  ["PageView · ViewContent · AddToCart · InitiateCheckout · Purchase", "أسماء أحداث البيكسل التقنية"],
  // A pixel id is twenty Latin characters and has no Arabic form; it sits in the field as an example of
  // the shape the merchant has to paste, not as a sentence anyone reads.
  ["CABCDEFGHIJKLMNOPQRS", "مثال معرّف بيكسل تيك توك في خانة"],
  // A string that never reaches a person: the error a sitemap generator keeps while it tries the next
  // column list. It is compared, not printed.
  ["no read attempted", "نص خطأ داخلي في مولّد الـsitemap — بيتقارن، مش بيتعرض"],
  // قيم `animation` بتاعة CSS: الاسم والكلمات المفتاحية بتتكتب بالإنجليزي بحكم اللغة، ومحدش بيقراها —
  // الحركة نفسها هي اللي بتوصل للشاشة. (اتقاست لما إنترو «الدوّار» دخل، والبوابة وقفت على قيمة CSS.)
  ["st-spin ${spinSeconds}s linear infinite${spinDirection === \"left\" ? \" reverse\" : \"\"}", "قيمة CSS للحركة — مش نص على الشاشة"],
  ["st-spin-shadow ${spinSeconds}s linear infinite${spinDirection === \"left\" ? \" reverse\" : \"\"}", "قيمة CSS للحركة — مش نص على الشاشة"],
  // The English spellings a person may type into a country field, matched against her input. Data.
  ["united arab emirates", "اسم دولة بالإنجليزي بيتطابق مع اللي المستخدم بيكتبه — داتا مش كوبي"],
  ["saudi arabia", "اسم دولة بالإنجليزي بيتطابق مع اللي المستخدم بيكتبه — داتا مش كوبي"],
]);

/**
 * Props whose value is printed to a person.
 *
 * `aria-label` and its siblings were missing, and that is how «Cart / 1 items in the cart» — a screen
 * reader's only words for the cart button — stayed English on an Arabic storefront through a green guard.
 * An accessible name is copy: it is read aloud to the person the screen is for.
 */
const PRINTED_PROPS = /\b(title|label|description|placeholder|alt|eyebrow|heading|note|empty|help|hint|text|body|message|summary|aria-label|aria-description|aria-roledescription|aria-valuetext|aria-placeholder)\s*=\s*$/;

/** A line that is code, not copy. */
const CODE_LINE = /^\s*(\/\/|\*|\/\*|import |export |type |interface |const \w+ = require)/;

/** A line that logs, not a line that prints. */
const LOG_LINE = /console\.(log|error|warn|info)/;

/** Punctuation a sentence has; code has the rest. */
const CODE_PUNCTUATION = /[()=;|&{}\[\]<>]/;
const TYPE_WORDS = /^(null|undefined|Promise|Record|string|number|boolean|Array|Map|Set|void|any|unknown)$/i;

/** Words that belong to a class list, a CSS transition or a layout prop — never to a sentence. */
const CLASS_WORDS = new Set([
  "flex", "grid", "block", "inline", "hidden", "absolute", "relative", "sticky", "fixed", "contents",
  "items", "justify", "gap", "space", "text", "font", "leading", "tracking", "rounded", "border", "bg",
  "shadow", "ring", "opacity", "transition", "duration", "ease", "overflow", "whitespace", "break",
  "truncate", "uppercase", "lowercase", "capitalize", "center", "start", "end", "between", "around",
  "solid", "dashed", "dotted", "none", "auto", "full", "screen", "min", "max", "w", "h", "px", "py",
  "mx", "my", "mt", "mb", "ms", "me", "pt", "pb", "pl", "pr", "col", "row", "wrap", "nowrap", "shrink",
  "grow", "basis", "order", "inset", "top", "left", "right", "bottom", "z", "cursor", "pointer", "select",
  "sr", "not", "pointer-events", "aspect", "object", "cover", "contain", "repeat", "columns", "translate",
]);

/**
 * A lowercase run of plain words is a sentence, not code.
 *
 * `^[a-z0-9-]+(\s+…)*$` used to call «1 items in the cart» code because every word was lowercase. Class
 * lists still read as code: their words are in `CLASS_WORDS` or carry a hyphen, a digit, a slash or a colon.
 */
function looksLikeSentence(text) {
  const words = text.trim().split(/\s+/);
  if (words.length < 3) return false;
  if (!words.every((word) => /^[A-Za-z][A-Za-z']{1,}$/.test(word))) return false;
  // One word that happens to be a class name («items», «text») does not make a sentence a class list;
  // two of them do. «items in the cart» is copy, «grid gap items» is not.
  const classy = words.filter((word) => CLASS_WORDS.has(word.toLowerCase())).length;
  return classy <= 1;
}

function looksLikeCode(text) {
  if (CODE_PUNCTUATION.test(text)) return true;
  if (TYPE_WORDS.test(text.trim())) return true;
  // A single lowercase word is an identifier or a unit; copy starts with a capital or with Arabic.
  if (/^[a-z][\w.-]*$/.test(text.trim())) return true;
  if (looksLikeSentence(text)) return false;
  return (
    text.includes("var(--") ||
    /^(https?:|\/|\.\/|#)/.test(text) ||
    /\d+px|rgba?\(|minmax\(|linear-gradient|url\(|application\/|charset|font-family/.test(text) ||
    /^[a-z0-9-]+(\s+[a-z0-9:/.-]+)*$/.test(text) ||
    // Tailwind classes, CSS transitions, font stacks, and the extension lists of an upload field.
    /\b(btn|flex|grid|px-|py-|w-full|text-|bg-|ms-|ease|sans-serif|system-ui|monospace|ui-monospace|webm|avif|mov|webp)\b/.test(text) ||
    /^[a-z]+([A-Z][a-z]+)+$/.test(text)
  );
}

function englishWords(text) {
  const words = text.match(/[A-Za-z][A-Za-z'’-]{1,}/g) ?? [];
  return words.filter((word) => {
    if (ALLOWED.has(word) || ALLOWED.has(word.toUpperCase())) return false;
    // A single short token is a unit or an identifier, not a sentence.
    if (word.length <= 2) return false;
    return true;
  });
}

/**
 * Which `lib/` modules can put a word on a screen: the ones a screen imports.
 *
 * Scanning all of `lib/` flagged the prompts we send to the model (`lib/runs/execute.ts` is instructions
 * to an agent, not copy a merchant reads) — a guard that fails on the prompt text is a guard somebody
 * turns off. So the rule is the path a string takes: a lib file imported by `app/` or `components/` can
 * reach a person, and one nothing imports cannot.
 */
const UI_IMPORTERS = new Set();
function collectImporters(dir) {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === ".next") continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) collectImporters(path);
    else if (/\.(tsx|ts)$/.test(name) && !/\.test\.(ts|tsx)$/.test(name)) {
      const source = readFileSync(path, "utf8");
      for (const match of source.matchAll(/from\s+["'](?:@\/)?((?:lib)\/[\w\/.-]+)["']/g)) {
        const target = match[1];
        UI_IMPORTERS.add(target);
        UI_IMPORTERS.add(`${target}.ts`);
        UI_IMPORTERS.add(`${target}.tsx`);
        UI_IMPORTERS.add(`${target}/index.ts`);
      }
    }
  }
}
["app", "components"].forEach((root) => collectImporters(root));

const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === ".next") continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else if (/\.(tsx|ts)$/.test(name) && !/\.test\.(ts|tsx)$/.test(name) && !/fixtures/.test(name)) {
      // A lib module no screen imports cannot reach a person: its English is prompts, logs or codes.
      if (dir.startsWith("lib") && !UI_IMPORTERS.has(path.replace(/^\.\//, "")) && !UI_IMPORTERS.has(path)) return;
      files.push(path);
    }
  }
};
for (const root of ROOTS) walk(root);

const findings = [];
for (const file of files) {
  // A route's strings are log lines and codes, not screens: the message a person reads is written in
  // Arabic by the route's own tests.
  if (file.startsWith("app/api/")) continue;
  // A comment is not copy. «this shop sells nothing» sat inside a `{/* … */}` block explaining the pixel,
  // and the guard read it as a sentence on the thank-you page. Comments are blanked, line numbers kept.
  const source = readFileSync(file, "utf8")
    .replace(/\{\s*\/[\s\S]*?\/\s*\}/g, (block) => block.replace(/[^\n]/g, " "))
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, " "));
  const lines = source.split("\n");
  lines.forEach((line, index) => {
    if (CODE_LINE.test(line) || LOG_LINE.test(line)) return;
    const candidates = [];
    // text between tags
    for (const match of line.matchAll(/>([^<>{}]+)</g)) candidates.push({ text: match[1], kind: "jsx" });
    // string literals of the props that print
    for (const match of line.matchAll(/([A-Za-z-]+)=("[^"]*"|'[^']*')/g)) {
      if (PRINTED_PROPS.test(match[1] + "=")) candidates.push({ text: match[2].slice(1, -1), kind: "prop" });
    }
    // The same props written with braces: aria-label={`…`} is how a label with a number in it is built,
    // and it was the one shape the quoted-prop rule could not see.
    for (const match of line.matchAll(/([A-Za-z-]+)=\{\s*["'`]([^"'`]{3,200})["'`]\s*\}/g)) {
      if (PRINTED_PROPS.test(match[1] + "=")) candidates.push({ text: match[2], kind: "prop" });
    }
    // A sentence that is not between tags and not a printed prop is still a sentence: a toast, an error
    // note, the two sides of a ternary inside `{}`. Two English words in one literal, on a screen that
    // speaks Arabic, is copy wherever it sits.
    // A template literal is where a whole sentence usually lives, and where the guard was blind.
    for (const match of line.matchAll(/`([^`\\\n]{4,200})`/g)) {
      const text = match[1];
      if (!/\s/.test(text) || /\$\{/.test(text) && !/[A-Za-z]{3,}\s+[A-Za-z]{3,}/.test(text)) continue;
      candidates.push({ text, kind: "template" });
    }
    for (const match of line.matchAll(/(?<![\p{L}\p{N}_"\\])"([^"\\\n]{4,160})"/gu)) {
      const text = match[1];
      if (!/\s/.test(text)) continue;
      if (/^[,:;]/.test(text) || /[,:]$/.test(text)) continue;
      candidates.push({ text, kind: "literal" });
    }
    for (const candidate of candidates) {
      const text = candidate.text.trim();
      // An entity is not code. «from this shop&apos;s own catalogue» sat on a product page through a green
      // guard because the `&` of `&apos;` reads as punctuation, and punctuation reads as code. The entity
      // is replaced before that judgement, so a sentence that escapes HTML is still judged as a sentence.
      // `${count}` is a value, not punctuation: «`${count} items in the cart`» was called code because the
      // braces of the interpolation read as code punctuation. The hole is replaced before the judgement,
      // the same way an HTML entity is.
      const probe = text.replace(/&[a-zA-Z#0-9]+;/g, " ").replace(/\$\{[^}]*\}/g, " ");
      if (text.length < 3 || looksLikeCode(probe)) continue;
      if (LITERAL_ALLOWLIST.has(text)) continue;
      // The words are counted on the probe: what is inside `${…}` is a value this screen computes, not
      // copy — counting `toArabicDigits(String(x))` as English made every Arabic sentence with a number
      // in it a finding, and a guard that cries on the Arabic is a guard nobody reads.
      const words = englishWords(probe);
      if (!words.length) continue;
      // One Latin word inside an Arabic sentence is usually a product name or a brand: two is copy. A
      // single word is copy only when it is shouted — «ADD TO CART», «SOLD OUT».
      const arabic = /[\u0600-\u06FF]/.test(probe);
      const shouted = words.length === 1 && /^[A-Z]{3,}$/.test(words[0]);
      if (words.length < 2 && !shouted) continue;
      findings.push({ file, line: index + 1, text: text.slice(0, 100), words: words.slice(0, 4).join(" ") });
    }
  });
}

console.log(`english-check: ${files.length} ملف اتفحص`);
if (!findings.length) {
  console.log("نضيف — مفيش نص إنجليزي في حاجة بتتعرض.");
} else {
  const byFile = new Map();
  for (const f of findings) byFile.set(f.file, (byFile.get(f.file) ?? 0) + 1);
  for (const [file, count] of [...byFile.entries()].sort((a, b) => b[1] - a[1])) console.log(`  ${count}\t${file}`);
  console.log(`\nالإجمالي: ${findings.length} في ${byFile.size} ملف.`);
  for (const f of findings.slice(0, 40)) console.log(`  ${f.file}:${f.line}  «${f.text}»  (${f.words})`);
}
if (strict && findings.length) {
  console.log("\n--strict: فشل — فيه نص إنجليزي بيوصل لشاشة عربية.");
  process.exit(1);
}
