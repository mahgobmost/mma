// Telling a person that something happened.
//
// A run that finishes, a stage that fails, an approval that waits: today nobody hears about any
// of it, and a person has to open the run screen to find out. This writes one row into the
// notification feed for each event worth hearing about. It writes only — sending (email,
// WhatsApp, Slack) is a separate worker, so nothing here can message anyone by surprise.
export type NotifyEvent =
  | "research_complete"
  | "qa_failed"
  | "approval_needed"
  | "budget_warning"
  | "performance_drop"
  | "optimization_ready"
  | "run_finished"
  | "run_failed"
  | "new_order";

export type NotifyInput = {
  workspaceId: string;
  organizationId: string;
  projectId: string | null;
  userId: string | null;
  event: NotifyEvent;
  title: string;
  body?: string | null;
};

/** The smallest shape a Supabase client needs to write a notification. */
type Inserter = {
  from: (table: string) => {
    // `.select()` after the write: a row-level policy refuses by matching nothing and answering no error,
    // so the write has to be asked what it wrote before the feed says it said something.
    insert: (row: Record<string, unknown>) => {
      select: (columns: string) => Promise<{ data: unknown[] | null; error: { message: string } | null }>;
    };
  };
};

/** One row in the feed. A failure to notify is reported, never thrown: the run matters more. */
export async function notify(sb: Inserter, input: NotifyInput): Promise<{ ok: boolean; error?: string }> {
  const { data, error } = await sb.from("notifications").insert({
    workspace_id: input.workspaceId,
    organization_id: input.organizationId,
    project_id: input.projectId,
    user_id: input.userId,
    channel: "in_app",
    event: input.event,
    title: input.title.slice(0, 200),
    // 500, not 2000: the column is capped at 500 in the database (`0168`), and a sentence written to
    // 2000 characters is a sentence that will be refused at the door. The title is capped at 200 for the
    // same reason. One row in production is 646 characters; this stops the next one, it does not edit it.
    body: input.body ? input.body.slice(0, 500) : null,
    status: "pending",
  }).select("id");
  if (error) return { ok: false, error: error.message };
  // Zero rows and no error is the policy refusing the write. An alert nobody can see is worse than a
  // failed one: the merchant is never told the order arrived.
  if (!(data ?? []).length) return { ok: false, error: "notification_not_written: مفيش صف رجع من القاعدة" };
  return { ok: true };
}

/** Which event a finished stage is worth, if any. Silence is a valid answer. */
export function eventForStage(status: string, stageNo: number, agentKey: string): NotifyEvent | null {
  if (status === "rejected") return "qa_failed";
  if (status === "flagged") return "approval_needed";
  if (status === "done" && agentKey === "agent_10") return "approval_needed";
  return null;
}

/**
 * The line a person reads in the feed. It names the run — «المرحلة ٧» on its own appears in every run of
 * every project, so thirty-six notices with the same words told a merchant nothing about which one was
 * waiting. `runLabel` is the project's name and the run's short number when the caller has them.
 */
export function titleFor(event: NotifyEvent, stageNo: number, agentKey: string, runLabel?: string | null): string {
  const where = runLabel?.trim() ? ` · ${runLabel.trim()}` : "";
  switch (event) {
    case "qa_failed":
      return `المرحلة ${stageNo} (${agentKey}) اترفضت — محتاجة مراجعة${where}`;
    case "approval_needed":
      return `المرحلة ${stageNo} (${agentKey}) مستنية اعتمادك${where}`;
    case "run_finished":
      return `التشغيل خلص${where}`;
    case "run_failed":
      return `التشغيل وقف${where}`;
    default:
      return `حدث في التشغيل: ${event}${where}`;
  }
}
