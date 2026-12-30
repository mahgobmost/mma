-- An audit row should say who did it, not only what happened.
--
-- 0089 let a workspace member write an audit row with their own token, and the first row written that
-- way came back with `actor_id = null`: the column has no default, so every caller had to remember to
-- pass it, and none did. A trail that cannot name the actor answers half the question it exists for.
-- The default is `auth.uid()`: a row written by a member carries that member, and a row written with
-- the service key (no session) stays null instead of inventing someone.
alter table audit_log
  alter column actor_id set default auth.uid();

comment on column audit_log.actor_id is 'مين عمل الحدث. افتراضيًا auth.uid() — صف بيتكتب بمفتاح العضو بياخده لوحده، وصف بمفتاح الخدمة بيفضل null لأن مفيش مستخدم.';
