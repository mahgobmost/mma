import { BRAND_BRAIN_SECTIONS } from "../lib/brand-brain/catalog.ts";
const esc = (s) => String(s).replace(/'/g, "''");
const lines = ["-- 0003_brand_brain_seed — generated from lib/brand-brain/catalog.ts", "begin;"];
BRAND_BRAIN_SECTIONS.forEach((s, i) => {
  lines.push(`insert into brand_brain_sections (key,label,order_no) values ('${esc(s.key)}','${esc(s.label)}',${i + 1}) on conflict (key) do update set label=excluded.label, order_no=excluded.order_no;`);
  s.fields.forEach((f, j) => {
    const cols = f.columns ? `'${esc(JSON.stringify(f.columns))}'::jsonb` : "null";
    lines.push(`insert into brand_brain_field_defs (section_key,field_key,label,field_type,missing_question,columns,order_no) values ('${esc(s.key)}','${esc(f.key)}','${esc(f.label)}','${esc(f.type)}','${esc(f.question)}',${cols},${j + 1}) on conflict (section_key,field_key) do update set label=excluded.label, field_type=excluded.field_type, missing_question=excluded.missing_question, columns=excluded.columns, order_no=excluded.order_no;`);
  });
});
lines.push("commit;");
console.log(lines.join("\n"));
