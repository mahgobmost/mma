begin;
drop function if exists store_message_send(uuid, text, text, text, text, text, text);
drop table if exists store_messages;
commit;
