// What a reader must never see in a stage's text: a raw JSON blob, or فصحى where the
// brand speaks Egyptian.
//
// The model answers the whole stage as JSON, so a field that is *itself* an object arrives
// as `{"الهوك": "..."}` inside a string. That is the machine's shape leaking into the copy:
// it reached a real output and a 9.9 judge score, which is why the check lives here, in the
// stage's own call, and not only in the judge's prompt.
//
// The dialect check is deliberately narrow. It catches the few words that are فصحى wherever
// they appear (اكتشفي، استمتعي، فورًا…) and says nothing about the rest: «خدي»، «اطلبي»،
// «بتدوري»، «دلوقتي» are Egyptian and must pass.
/** The text fields a stage's output carries. `body` is optional: the stored row has it. */
export type StageText = {
  summary: string;
  reasoning: string;
  recommendations: string[];
  body?: string;
};

/** Words that are فصحى in any Egyptian sentence. Egyptian equivalents are not listed. */
const MSA_MARKERS = [
  "اكتشفي",
  "اكتشف",
  "استمتعي",
  "استمتع",
  "تمتعي",
  "أناقتك",
  "اناقتك",
  "خلي إطلالتك",
  "خلي اطلالتك",
  "بإمكانك",
  "بامكانك",
  "يمكنك",
  "عليكِ",
  "احصلي",
  "احصل على",
  "لا تفوتي",
  "لا تفوّتي",
  "فورًا",
  "فورا",
  "تسوّقي",
  "تسوقي",
  "استفيدي",
  "استفد",
  "قومي ب",
  "يرجى",
  "نرجو",
];

/** True when the value is a JSON object/array the model left unrendered. */
export function isRawJsonBlob(value: string): boolean {
  const text = String(value ?? "").trim();
  if (!text.startsWith("{") && !text.startsWith("[")) return false;
  try {
    const parsed: unknown = JSON.parse(text);
    return parsed !== null && typeof parsed === "object";
  } catch {
    return false;
  }
}

/**
 * Turn `{"الهوك": "...", "الجسم": "..."}` into readable lines, in the object's own order.
 * Anything that is not a JSON object is returned unchanged, trimmed.
 */
export function unwrapJsonText(value: string): string {
  const text = String(value ?? "").trim();
  if (!isRawJsonBlob(text)) return text;
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return text;
  }
  return render(parsed).join("\n");
}

function render(value: unknown, depth = 0): string[] {
  if (value === null || value === undefined) return [];
  if (Array.isArray(value)) {
    const lines: string[] = [];
    for (const item of value) {
      if (item !== null && typeof item === "object") {
        lines.push(...render(item, depth + 1).map((line) => `- ${line}`));
      } else {
        lines.push(`- ${String(item)}`);
      }
    }
    return lines;
  }
  if (typeof value === "object") {
    const lines: string[] = [];
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      if (item !== null && typeof item === "object") {
        lines.push(`${key}:`);
        lines.push(...render(item, depth + 1).map((line) => `  ${line}`));
      } else {
        lines.push(`${key}: ${String(item)}`);
      }
    }
    return lines;
  }
  return [String(value)];
}

/** The فصحى words this text uses, in the order they first appear. */
export function msaMarkers(text: string): string[] {
  const body = String(text ?? "");
  const hits = MSA_MARKERS.filter((word) => body.includes(word));
  // «اكتشفي» contains «اكتشف»: report the word the copy actually used, not its stem.
  return hits.filter((word) => !hits.some((other) => other !== word && other.includes(word)));
}

/** Every text field a reader sees, unwrapped. The output is otherwise untouched. */
export function normalizeOutputText<T extends StageText>(output: T): T {
  return {
    ...output,
    summary: unwrapJsonText(output.summary),
    body: output.body === undefined ? undefined : unwrapJsonText(output.body),
    reasoning: unwrapJsonText(output.reasoning),
    recommendations: (output.recommendations ?? []).map((r) => unwrapJsonText(r)),
  };
}

/** Stages that write copy for a channel: the dialect rule is theirs, not the analyst's. */
const COPY_STAGES = new Set([
  "agent_15",
  "agent_16",
  "agent_17",
  "agent_18",
  "agent_19",
  "agent_20",
]);

/**
 * What is wrong with this output's text, as validator errors so the stage's one corrective
 * retry is triggered by them. Empty means the text is presentable.
 */
export function textQualityErrors(agentKey: string, output: StageText): string[] {
  const errors: string[] = [];
  const fields: Array<[string, string]> = [
    ["summary", output.summary],
    ...(output.body === undefined ? [] : ([["body", output.body]] as Array<[string, string]>)),
    ["reasoning", output.reasoning],
    ...(output.recommendations ?? []).map((r, i) => [`recommendations[${i}]`, r] as [string, string]),
  ];
  for (const [name, value] of fields) {
    if (isRawJsonBlob(value)) errors.push(`raw_json:${name}`);
  }
  if (COPY_STAGES.has(agentKey)) {
    const marks = msaMarkers([output.body, ...(output.recommendations ?? [])].join("\n"));
    if (marks.length > 0) errors.push(`msa_wording:${marks.join("،")}`);
  }
  return errors;
}
