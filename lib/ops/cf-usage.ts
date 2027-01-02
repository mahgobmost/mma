// قراءة استخدام الـWorker من تحليلات Cloudflare نفسها — الرقم اللي المنصة بتحاسب عليه.
//
// ليه من المنصة مش من عندنا: عدّاد جوّه الـWorker بيعدّ اللي بيعدّي عليه، والملفات الساكنة ممكن تتقدّم
// من غير ما تعدّي على الـWorker أصلًا (`assets` في `wrangler.jsonc`). فعدّادنا بيعدّ أقل من الحقيقة،
// والفرق مش معروف. الرقم اللي بيسقّط الخطة هو اللي في التحليلات، فبنقرا ده.
//
// **الشكل هنا مش تخمين:** مبني على مثال التوثيق الرسمي لـ`workersInvocationsAdaptive` (اقرأ
// `USAGE_DOCS`) — نفس الحقول: `sum.requests` و`sum.errors` و`sum.subrequests` و`quantiles.cpuTimeP99`.
// والقيم بتتحقن في نص الاستعلام بعد تحقّق صارم من شكلها، مش بتتبعت كمتغيّرات، عشان نوع المتغيّر في
// المخطط مش نقطة نفترضها.
export const USAGE_DOCS = "https://developers.cloudflare.com/analytics/graphql-api/tutorials/querying-workers-metrics/";

export const GRAPHQL_ENDPOINT = "https://api.cloudflare.com/client/v4/graphql";

/** حدود شكل القيم — أي حاجة برّاها بترجع خطأ بدل ما تتحقن في الاستعلام. */
const ACCOUNT_TAG = /^[0-9a-f]{32}$/i;
const SCRIPT_NAME = /^[A-Za-z0-9_-]{1,64}$/;

export type UsageQuery = { query: string; variables: Record<string, never> };

export type UsageBounds = { accountId: string; scriptName: string; fromIso: string; toIso: string };

/**
 * نص الاستعلام لليوم المطلوب.
 *
 * بيرمي خطأ لو أي قيمة مش على شكلها المتوقع — القيمة اللي مش على شكلها مش بتنفع تتحقن، والتخمين في
 * استعلام بيخلّي الخطأ يبان في مكان تاني خالص.
 */
export function usageQuery(bounds: UsageBounds): UsageQuery {
  const { accountId, scriptName, fromIso, toIso } = bounds;
  if (!ACCOUNT_TAG.test(accountId)) throw new Error("cf_usage: account id مش على شكله (32 hex)");
  if (!SCRIPT_NAME.test(scriptName)) throw new Error("cf_usage: script name مش على شكله");
  for (const iso of [fromIso, toIso]) {
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(iso)) throw new Error("cf_usage: التاريخ لازم ISO بمللي ثانية");
  }
  const query = `query {
    viewer {
      accounts(filter: {accountTag: "${accountId}"}) {
        workersInvocationsAdaptive(limit: 1000, filter: {
          scriptName: "${scriptName}",
          datetime_geq: "${fromIso}",
          datetime_leq: "${toIso}"
        }) {
          sum { requests errors subrequests }
          quantiles { cpuTimeP50 cpuTimeP99 }
          dimensions { datetime scriptName status }
        }
      }
    }
  }`;
  return { query, variables: {} };
}

export type Usage = {
  requests: number;
  errors: number;
  subrequests: number;
  cpuP50: number | null;
  cpuP99: number | null;
  /** عدد الصفوف اللي اتجمعت — دليل إن الرقم مش من صف واحد. */
  buckets: number;
};

/**
 * تجميع الرد.
 *
 * بترجع `null` لو الشكل مش متوقع أو فيه أخطاء GraphQL — «مش عارف» مش صفر. صفر معناه «مفيش استخدام»
 * وده قرار مختلف تمامًا عن «القراءة فشلت».
 */
export function parseUsage(json: unknown): Usage | null {
  if (!json || typeof json !== "object") return null;
  const root = json as { errors?: unknown; data?: unknown };
  if (root.errors) return null;
  const accounts = (root.data as { viewer?: { accounts?: unknown } } | undefined)?.viewer?.accounts;
  if (!Array.isArray(accounts) || accounts.length === 0) return null;
  const rows = (accounts[0] as { workersInvocationsAdaptive?: unknown }).workersInvocationsAdaptive;
  if (!Array.isArray(rows)) return null;

  let requests = 0;
  let errors = 0;
  let subrequests = 0;
  let cpuP50: number | null = null;
  let cpuP99: number | null = null;
  let buckets = 0;

  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const sum = (row as { sum?: Record<string, unknown> }).sum;
    const quantiles = (row as { quantiles?: Record<string, unknown> }).quantiles;
    if (!sum || typeof sum !== "object") continue;
    const r = Number(sum.requests);
    if (!Number.isFinite(r)) continue;
    requests += r;
    errors += Number.isFinite(Number(sum.errors)) ? Number(sum.errors) : 0;
    subrequests += Number.isFinite(Number(sum.subrequests)) ? Number(sum.subrequests) : 0;
    buckets += 1;
    const p50 = Number(quantiles?.cpuTimeP50);
    const p99 = Number(quantiles?.cpuTimeP99);
    if (Number.isFinite(p50)) cpuP50 = cpuP50 === null ? p50 : Math.max(cpuP50, p50);
    if (Number.isFinite(p99)) cpuP99 = cpuP99 === null ? p99 : Math.max(cpuP99, p99);
  }

  if (buckets === 0) return null;
  return { requests, errors, subrequests, cpuP50, cpuP99, buckets };
}

/** حدود «اليوم» بتوقيت المنصة: من منتصف الليل UTC لحد دلوقتي. */
export function todayBounds(now: Date): { fromIso: string; toIso: string } {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0));
  return { fromIso: start.toISOString(), toIso: now.toISOString() };
}

/**
 * النداء نفسه، والـfetch محقون من برّه عشان الاختبار يشتغل بلا شبكة.
 *
 * أي فشل (شبكة، ٤٠١، شكل غريب) بيرجع `null` — الراوت بيقول «غير مقيس» بدل ما يخمّن.
 */
export async function readUsage(
  config: { accountId: string; token: string; scriptName: string },
  now: Date,
  fetchJson: (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<unknown>,
): Promise<Usage | null> {
  const bounds = todayBounds(now);
  const { query } = usageQuery({ accountId: config.accountId, scriptName: config.scriptName, ...bounds });
  try {
    const json = await fetchJson(GRAPHQL_ENDPOINT, {
      method: "POST",
      headers: { authorization: `Bearer ${config.token}`, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ query }),
    });
    return parseUsage(json);
  } catch {
    return null;
  }
}
