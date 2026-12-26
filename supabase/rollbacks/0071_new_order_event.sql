-- Rollback for 0070: put the two original check constraints back.
-- Any row already carrying 'new_order' / 'web_push' / 'telegram' must be deleted first or this fails,
-- which is the honest behaviour: the rollback refuses to silently drop the alert history.
begin;

alter table notifications drop constraint if exists notifications_event_check;
alter table notifications add constraint notifications_event_check
  check (event in (
    'research_complete','qa_failed','approval_needed','budget_warning','performance_drop',
    'optimization_ready','run_finished','run_failed'
  ));

alter table notifications drop constraint if exists notifications_channel_check;
alter table notifications add constraint notifications_channel_check
  check (channel in ('in_app','email','whatsapp','slack'));

commit;
