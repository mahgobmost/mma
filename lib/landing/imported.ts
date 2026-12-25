// The settings of the two platforms merchants compare us with, imported as a catalogue next to our
// own schema. Every imported setting says what happened to it: it is already live in the editor
// (mapped to the field that does the job), or it is not supported yet and says so. Nothing here
// pretends to work.
import catalogue from "./imported-schema.json";

export type ImportedSetting = {
  id: string;
  label: string;
  type: string;
  default: unknown;
  options: unknown;
  min: number | null;
  max: number | null;
  step: number | null;
  confidence: string;
  originalType: string | null;
};

export type ImportedGroup = {
  platform: string;
  group: string;
  subgroup: string | null;
  settings: ImportedSetting[];
};

export type Support = "live" | "unsupported";

/** A setting's label, matched to the field in our editor that already does this job. */
const MAPPINGS: Array<{ match: RegExp; field: string }> = [
  { match: /^(logo|brand logo)$/i, field: "" },
  { match: /background colou?r/i, field: "bgColor" },
  { match: /text colou?r/i, field: "inkColor" },
  { match: /(accent|primary) colou?r/i, field: "accentColor" },
  { match: /(sale|badge|discount).*colou?r/i, field: "badgeColor" },
  { match: /(body|base) font/i, field: "font" },
  { match: /heading.*font/i, field: "font" },
  { match: /(border )?radius/i, field: "radius" },
  { match: /(base )?font size/i, field: "fontSize" },
  { match: /button.*(size|height)/i, field: "buttonSize" },
  { match: /button.*(radius|corner)/i, field: "buttonRadius" },
  { match: /^font$/i, field: "font" },
  { match: /(scale|font size)/i, field: "fontSize" },
  { match: /heading colou?r/i, field: "h1Color" },
  { match: /(body )?text colou?r/i, field: "inkColor" },
];

export function mappingFor(label: string): string {
  // A store email's colours are not a landing setting: they are marked unsupported, not live.
  if (/email/i.test(label)) return "";
  for (const rule of MAPPINGS) {
    if (rule.match.test(label)) return rule.field;
  }
  return "";
}

export const IMPORTED: ImportedGroup[] = catalogue as ImportedGroup[];

export function importedStats(): { settings: number; groups: number; live: number; unsupported: number; unconfirmed: number; shopify: number; woocommerce: number } {
  let settings = 0;
  let live = 0;
  let unconfirmed = 0;
  let shopify = 0;
  let woocommerce = 0;
  for (const group of IMPORTED) {
    for (const setting of group.settings) {
      if (setting.type === "header" || setting.type === "paragraph") continue;
      settings += 1;
      if (mappingFor(setting.label)) live += 1;
      if (setting.confidence === "unconfirmed") unconfirmed += 1;
      if (group.platform === "shopify") shopify += 1;
      else woocommerce += 1;
    }
  }
  return { settings, groups: IMPORTED.length, live, unsupported: settings - live, unconfirmed, shopify, woocommerce };
}

/** The imported catalogue, one row per platform group, with each setting's fate. */
export function importedCatalogue(): Array<{ key: string; label: string; platform: string; settings: Array<{ label: string; type: string; support: Support; field: string; unconfirmed: boolean }> }> {
  return IMPORTED.map((group) => ({
    key: `${group.platform}-${group.group}-${group.subgroup ?? ""}`,
    label: `${group.platform === "shopify" ? "Shopify" : "WooCommerce"} · ${group.group}${group.subgroup ? ` · ${group.subgroup}` : ""}`,
    platform: group.platform,
    settings: group.settings
      .filter((setting) => setting.type !== "header" && setting.type !== "paragraph")
      .map((setting) => {
        const field = mappingFor(setting.label);
        return {
          label: setting.label,
          type: setting.type,
          support: (field ? "live" : "unsupported") as Support,
          field,
          unconfirmed: setting.confidence === "unconfirmed",
        };
      }),
  }));
}
