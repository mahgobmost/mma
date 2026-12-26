// What an export contains.
//
// The export is a snapshot of rows that already exist — the brand brain, the stages, their outputs. It
// invents nothing: a field that is empty is written as empty with its tag, and a stage that never ran
// simply is not there. The document says when it was made and from which project, so two exports can be
// told apart without opening either.

export type BrainRow = { section_key: string; field_key: string; item_key?: string | null; value: unknown; tag: string; source?: string | null };
export type StageRow = { stage_no: number; agent_key: string; status: string; score: number | null };
export type OutputRow = { run_stage_id: string; body: string | null; missing: string[] | null };

export type ExportDocument = {
  format: "brandmind.export";
  version: 1;
  generated_at: string;
  project_id: string;
  brand_brain: Array<{ field: string; item: string; value: unknown; tag: string; source: string | null }>;
  stages: Array<{ stage_no: number; agent_key: string; status: string; score: number | null; body: string | null; missing: string[] }>;
  counts: { brain_fields: number; stages: number; with_output: number };
};

/** Build the document. Order is fixed so two exports of the same rows are byte-identical. */
export function buildExport(input: {
  projectId: string;
  generatedAt: Date;
  brain: BrainRow[];
  stages: StageRow[];
  outputs: OutputRow[];
  /** run_stage_id → the stage it belongs to, so an output can find its stage. */
  stageIdByRunStageId: Record<string, number>;
}): ExportDocument {
  const brain = [...input.brain]
    .map((row) => ({
      field: `${row.section_key}.${row.field_key}`,
      item: row.item_key ?? "default",
      value: row.value,
      tag: row.tag,
      source: row.source ?? null,
    }))
    .sort((a, b) => (a.field === b.field ? a.item.localeCompare(b.item) : a.field.localeCompare(b.field)));

  const outputByStageNo = new Map<number, OutputRow>();
  for (const output of input.outputs) {
    const stageNo = input.stageIdByRunStageId[output.run_stage_id];
    if (typeof stageNo === "number") outputByStageNo.set(stageNo, output);
  }

  const stages = [...input.stages]
    .sort((a, b) => a.stage_no - b.stage_no)
    .map((stage) => {
      const output = outputByStageNo.get(stage.stage_no);
      return {
        stage_no: stage.stage_no,
        agent_key: stage.agent_key,
        status: stage.status,
        score: stage.score,
        body: output?.body ?? null,
        missing: Array.isArray(output?.missing) ? output!.missing : [],
      };
    });

  return {
    format: "brandmind.export",
    version: 1,
    generated_at: input.generatedAt.toISOString(),
    project_id: input.projectId,
    brand_brain: brain,
    stages,
    counts: {
      brain_fields: brain.length,
      stages: stages.length,
      with_output: stages.filter((stage) => stage.body !== null && stage.body !== "").length,
    },
  };
}

/** The file body: pretty-printed so a person can read it, and stable so a diff means something. */
export function serialise(doc: ExportDocument): string {
  return JSON.stringify(doc, null, 2);
}
