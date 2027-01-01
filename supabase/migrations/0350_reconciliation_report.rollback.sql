-- rollback 0350: المطابقة ترجع تحسب في الـWorker.
drop function if exists public.reconciliation_report(uuid, timestamptz, timestamptz);
