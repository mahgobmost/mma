-- An order is the one event a merchant must hear about.
--
-- `notifications.event` was a closed list written before the storefront existed, so the only thing
-- that brings money in had no way to be recorded. This adds the event, and the two channels the
-- alert will use (a browser push subscription and a Telegram chat), without adding any provider.
--
-- No row is rewritten: the new values are additions to the two check constraints.
begin;

alter table notifications drop constraint if exists notifications_event_check;
alter table notifications add constraint notifications_event_check
  check (event in (
    'research_complete','qa_failed','approval_needed','budget_warning','performance_drop',
    'optimization_ready','run_finished','run_failed','new_order'
  ));

alter table notifications drop constraint if exists notifications_channel_check;
alter table notifications add constraint notifications_channel_check
  check (channel in ('in_app','email','whatsapp','slack','web_push','telegram'));

commit;
