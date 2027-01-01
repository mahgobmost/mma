-- ملف التصدير في القاعدة، لمّا مفيش bucket.
--
-- التصدير بيكتب الملف على دفعات (`seq` تصاعدي)، والتنزيل بيمشي على الدفعات بالترتيب. لو الـbucket
-- متظبط، الدفعات بتتجمّع وتترفع وتتمسح؛ ولو لأ، الدفعات هي الملف نفسه وبتنزل من راوت التنزيل — يعني
-- التصدير بيشتغل على أي حال، ومفيش مسار بيسكت.
create table if not exists export_file_chunks (
  job_id uuid not null references jobs(id) on delete cascade,
  seq integer not null,
  body text not null,
  created_at timestamptz not null default now(),
  primary key (job_id, seq)
);
create index if not exists export_file_chunks_job_idx on export_file_chunks (job_id, seq);

alter table export_file_chunks enable row level security;

-- اللي بيقرا الملف هو عضو المساحة اللي المهمة بتاعتها — مش أي حد عنده رقم مهمة.
create policy export_file_chunks_read on export_file_chunks for select using (
  exists (select 1 from jobs j where j.id = export_file_chunks.job_id and is_workspace_member(j.workspace_id))
);
create policy export_file_chunks_write on export_file_chunks for insert with check (
  exists (select 1 from jobs j where j.id = export_file_chunks.job_id and is_workspace_editor(j.workspace_id))
);
create policy export_file_chunks_clear on export_file_chunks for delete using (
  exists (select 1 from jobs j where j.id = export_file_chunks.job_id and is_workspace_editor(j.workspace_id))
);

-- الجدول ده بيتكتب بمفتاح الخدمة أو بجلسة محرّر. anon مالوش لازمة هنا خالص، و`public` كمان: Postgres
-- بيدي الصلاحيات لـPUBLIC افتراضيًا، فالسحب من anon وحده مش كفاية (ده بالظبط عيب `0342`).
revoke all on export_file_chunks from anon;
revoke all on export_file_chunks from public;
grant select, insert, delete on export_file_chunks to authenticated;
grant all on export_file_chunks to service_role;
