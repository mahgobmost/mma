// Which workspace a screen reads and writes. The choice is the person's own — kept in a cookie so
// every screen and every reload answers the same way — and falls back to the oldest workspace they
// belong to, which is at least stable. A bare `limit(1)` returned whichever row the database handed
// back first, so a person in two workspaces could write an order into the wrong one and never notice.
export const WORKSPACE_COOKIE = "mma_ws";

export type WorkspaceRow = { id?: string | null; name?: string | null; created_at?: string | null; organization_id?: string | null };

type Reader = {
  from: (table: string) => {
    select: (columns: string) => {
      order: (column: string, options: { ascending: boolean }) => {
        limit: (n: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
      };
      eq?: (column: string, value: string) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
      in?: (column: string, values: string[]) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
    };
  };
  /** The signed-in user, when the caller is a real client. Tests pass a bare reader and get the old read. */
  auth?: { getUser?: () => PromiseLike<{ data?: { user?: { id?: string } | null } | null }> };
};

/** The workspace the person picked, as the cookie remembers it. Null on the server or before a pick. */
export function chosenWorkspace(): string | null {
  if (typeof document === "undefined") return null;
  const prefix = `${WORKSPACE_COOKIE}=`;
  const row = document.cookie.split("; ").find((entry) => entry.startsWith(prefix));
  if (!row) return null;
  const value = decodeURIComponent(row.slice(prefix.length));
  return value || null;
}

/** Remember a pick. Readable by the app itself, not by anything else, and never a credential. */
export function chooseWorkspace(id: string): void {
  if (typeof document === "undefined" || !id) return;
  document.cookie = `${WORKSPACE_COOKIE}=${encodeURIComponent(id)}; path=/; max-age=31536000; SameSite=Lax`;
}

/**
 * Forget the pick.
 *
 * A cookie outlives the session that set it, so a browser used by two accounts kept the first account's
 * shop and the second account's screens opened on it: the picker said one shop and the data was another.
 * Signing in and signing out both clear it, and so does a pick that is not one of the caller's shops.
 */
export function forgetWorkspace(): void {
  if (typeof document === "undefined") return;
  document.cookie = `${WORKSPACE_COOKIE}=; path=/; max-age=0; SameSite=Lax`;
}

/**
 * The id to use. The chosen one when it is really one of the caller's workspaces — the cookie is the
 * browser's to edit, so it is checked against the rows RLS returned and ignored when it is not one of
 * them. Otherwise the oldest, because that answer is at least the same every time.
 */
export function pickActive(rows: WorkspaceRow[] | null | undefined, chosen?: string | null): string | null {
  const list = (rows ?? []).filter(
    (row): row is { id: string; name?: string | null; created_at?: string | null } => typeof row?.id === "string" && row.id.length > 0,
  );
  if (!list.length) return null;
  if (chosen && list.some((row) => row.id === chosen)) return chosen;
  const sorted = [...list].sort((a, b) => {
    const left = a.created_at ?? "";
    const right = b.created_at ?? "";
    if (!left && !right) return String(a.id).localeCompare(String(b.id));
    if (!left) return 1; // a row with no date sorts last, not first
    if (!right) return -1;
    // ترتيب ثابت: التاريخ وبعده المعرّف. «أول صف» بلا ترتيب هو اللي بيدّي إجابة مختلفة في كل نداء.
    return left === right ? String(a.id).localeCompare(String(b.id)) : left.localeCompare(right);
  });
  return sorted[0]?.id ?? null;
}

/**
 * اللي الـpicker بيعرضه — و**هو نفسه** اللي بيتبعت في `?workspace=` و`x-workspace-id`.
 *
 * العطل المقيس (لفة التجارب): الـsidebar كان بيعرض «qa.r6.1231 — مالك» والطلبات رايحة على
 * `qa.scale.0101b`، لأن الشاشة كانت بتعرض أقدم مساحة لما الكوكي بتشاور على مساحة مش على قايمتها —
 * فالاسم بيقول حاجة والفلترة على حاجة تانية. دلوقتي: الكوكي هي المصدر، ولو بتشاور على مساحة مش على
 * الحساب الشاشة **بتقولها** (`known: false`) بدل ما تحط مساحة تانية مكانها.
 */
export function pickerChoice(rows: MyWorkspace[], chosen: string | null): { id: string | null; known: boolean } {
  const ids = rows.map((row) => row.id);
  if (chosen && ids.includes(chosen)) return { id: chosen, known: true };
  // مفيش اختيار = أقدم مساحة إجابة صحيحة. اختيار مش على الحساب = مش إجابة، والشاشة تقولها.
  // `created_at` بيمشي مع الصف: من غيره الترتيب بيبقى على المعرّف، فـ«أقدم مساحة» تبقى مساحة عشوائية.
  return { id: pickActive(rows.map((row) => ({ id: row.id, created_at: row.created_at })), chosen), known: !chosen };
}

/** Every workspace the caller belongs to, oldest first — what the switcher lists. */
export async function listWorkspaces(sb: Reader): Promise<{ rows: WorkspaceRow[]; error: string | null }> {
  const read = await sb.from("workspaces").select("id,name,created_at,organization_id").order("created_at", { ascending: true }).limit(50);
  if (read.error) return { rows: [], error: read.error.message };
  const rows = (read.data as WorkspaceRow[] | null) ?? [];
  return { rows, error: null };
}

/**
 * Every workspace this person is a member of, with the role they hold in it.
 *
 * The list used to be a read of `workspaces`, and that is a different question: the rows a policy returns
 * for the table are not the rows a person belongs to. A merchant in two shops saw one, so the switcher
 * (which appears at two or more) never appeared at all and the second shop was unreachable from the UI —
 * the data was there and nothing on the screen said so.
 *
 * Membership is the source: `memberships` is where "this account is on this workspace" is written, and the
 * role comes with it, so the screen can show what the person may do there before they switch. Names are a
 * second read for decoration only: a workspace whose name does not come back is still listed, by its short
 * id, because being unable to name it is not a reason to hide it.
 */
export type MyWorkspace = { id: string; name: string; role: string; created_at?: string | null };

type Answer = PromiseLike<{ data: unknown; error: { message: string } | null }>;
/** `select().eq()` returns a thenable that still has `.is()`, so the deleted rows are filtered server-side. */
type MembershipQuery = Answer & { is?: (column: string, value: null) => MembershipQuery };

type MembershipReader = {
  from: (table: string) => {
    select: (columns: string) => {
      eq: (column: string, value: string) => MembershipQuery;
      in: (column: string, values: string[]) => Answer;
    };
  };
};

export async function listMyWorkspaces(
  sb: MembershipReader,
  userId: string,
): Promise<{ rows: MyWorkspace[]; error: string | null }> {
  if (!userId) return { rows: [], error: null };
  const base = sb.from("memberships").select("workspace_id,role,created_at").eq("user_id", userId);
  // A membership that was removed is not a membership: without this filter a person whose access was
  // taken away kept the role it gave them, and the screens kept opening that shop.
  const mine = await (typeof base.is === "function" ? base.is("deleted_at", null) : base);
  if (mine.error) return { rows: [], error: mine.error.message };
  const memberships = ((mine.data ?? []) as Array<{ workspace_id?: string | null; role?: string | null; created_at?: string | null }>)
    .map((row) => ({ id: String(row.workspace_id ?? ""), role: String(row.role ?? "viewer"), created_at: row.created_at ?? null }))
    .filter((row) => row.id !== "");
  if (!memberships.length) return { rows: [], error: null };
  // One row per workspace, the highest role first: a person can hold two membership rows for one shop.
  const rank: Record<string, number> = { owner: 3, editor: 2, viewer: 1 };
  const byId = new Map<string, MyWorkspace>();
  for (const row of memberships) {
    const known = byId.get(row.id);
    if (!known) byId.set(row.id, { id: row.id, name: "", role: row.role, created_at: row.created_at });
    else if ((rank[row.role] ?? 0) > (rank[known.role] ?? 0)) byId.set(row.id, { ...known, role: row.role });
    else if (!known.created_at && row.created_at) byId.set(row.id, { ...known, created_at: row.created_at });
  }
  const named = await sb.from("workspaces").select("id,name").in("id", [...byId.keys()]);
  if (!named.error) {
    for (const row of ((named.data ?? []) as Array<{ id?: string | null; name?: string | null }>)) {
      const id = String(row.id ?? "");
      const entry = byId.get(id);
      if (entry && row.name) entry.name = row.name;
    }
  }
  // أقدم عضوية الأول، وبعدها المعرّف: ترتيب ثابت، فالشاشة تفتح على نفس المتجر في كل مرة.
  const rows = [...byId.values()]
    .sort((a, b) => {
      const left = a.created_at ?? "";
      const right = b.created_at ?? "";
      if (left !== right) return left.localeCompare(right);
      return a.id.localeCompare(b.id);
    })
    .map((row) => ({ ...row, name: row.name || row.id.slice(0, 8) }));
  return { rows, error: null };
}

/**
 * The same question asked of the database, in one place, so every screen answers it identically.
 *
 * The membership is the source, not the `workspaces` table. The rows a policy returns for that table are
 * not the rows a person belongs to: a merchant whose shop was hidden from that read had her choice in the
 * cookie dropped, and every screen quietly answered with the oldest shop she could see — a project of
 * another shop on /projects, another shop's campaign on /campaign, while the picker said her own. One
 * function, so the screens cannot disagree about which shop they are showing.
 */
export async function activeWorkspaceId(sb: Reader): Promise<{ id: string | null; error: string | null; count: number }> {
  const chosen = chosenWorkspace();
  const canAskWho = typeof sb.auth?.getUser === "function";
  if (!canAskWho) {
    // A bare reader (a test, an older caller): the workspace read is all there is, and the cookie is only
    // a hint. Kept for those callers only — every real client goes through the membership below.
    const { rows, error } = await listWorkspaces(sb);
    if (error) return { id: null, error, count: 0 };
    return { id: pickActive(rows, chosen), error: null, count: rows.length };
  }
  const uid = await Promise.resolve(sb.auth?.getUser?.() ?? null)
    .then((out) => out?.data?.user?.id ?? "")
    .catch(() => "");
  if (!uid) {
    // Not signed in is not «the oldest workspace in the table». Answering a question nobody asked with a
    // shop that may belong to someone else is how another account's data appeared under this one's name.
    forgetWorkspace();
    return { id: null, error: "لازم تسجل دخول الأول.", count: 0 };
  }
  const mine = await listMyWorkspaces(sb as unknown as MembershipReader, uid);
  if (mine.error) return { id: null, error: mine.error, count: 0 };
  if (!mine.rows.length) {
    // No membership, no shop: the cookie from another account is dropped instead of being carried on.
    forgetWorkspace();
    return { id: null, error: null, count: 0 };
  }
  const ids = mine.rows.map((row) => row.id);
  // The pick wins when it is really one of hers; otherwise the oldest of her memberships, in the fixed
  // order `created_at, id`. The `workspaces` table is not consulted: the rows a policy returns for it are
  // not the rows a person belongs to, and ordering by them picked a shop she is only a viewer on.
  const picked = chosen && ids.includes(chosen) ? chosen : mine.rows[0]!.id;
  // The cookie is corrected here rather than left wrong: every other screen reads it, and a stale value
  // is what kept sending a fresh session to the previous account's shop.
  if (picked !== chosen) chooseWorkspace(picked);
  return { id: picked, error: null, count: ids.length };
}
