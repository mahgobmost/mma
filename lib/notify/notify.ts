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
    insert: (row: Record<string, unknown>) => Promise<{ error: { message: string } | null }>;
  };
};

/** One row in the feed. A failure to notify is reported, never thrown: the run matters more. */
export async function notify(sb: Inserter, input: NotifyInput): Promise<{ ok: boolean; error?: string }> {
  const { error } = await sb.from("notifications").insert({
    workspace_id: input.workspaceId,
    organization_id: input.organizationId,
    project_id: input.projectId,
    user_id: input.userId,
    channel: "in_app",
    event: input.event,
    title: input.title.slice(0, 200),
    body: input.body ? input.body.slice(0, 2000) : null,
    status: "pending",
  });
  return error ? { ok: false, error: error.message } : { ok: true };
}

/** Which event a finished stage is worth, if any. Silence is a valid answer. */
export function eventForStage(status: string, stageNo: number, agentKey: string): NotifyEvent | null {
  if (status === "rejected") return "qa_failed";
  if (status === "flagged") return "approval_needed";
  if (status === "done" && agentKey === "agent_10") return "approval_needed";
  return null;
}

export function titleFor(event: NotifyEvent, stageNo: number, agentKey: string): string {
  switch (event) {
    case "qa_failed":
      return `المرحلة ${stageNo} (${agentKey}) اترفضت — محتاجة مراجعة`;
    case "approval_needed":
      return `المرحلة ${stageNo} (${agentKey}) مستنية اعتمادك`;
    case "run_finished":
      return "التشغيل خلص";
    case "run_failed":
      return "التشغيل وقف";
    default:
      return `حدث في التشغيل: ${event}`;
  }
}
