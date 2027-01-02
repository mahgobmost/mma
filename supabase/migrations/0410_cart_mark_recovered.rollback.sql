-- rollback لـ`0410`: بيشيل الدالة، وبيرجّع الصفوف اللي كانت اتعلمت بيها في نفس اللحظة (لو لسه مربوطة
-- بأوردر) لحالتها السابقة — عشان الرجوع يرجّع السلوك والبيانات مع بعض.
begin;

do $$
begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
              where n.nspname = 'public' and p.proname = 'cart_mark_recovered') then
    revoke all on function public.cart_mark_recovered(text, uuid, uuid, uuid) from anon, authenticated, service_role;
    drop function public.cart_mark_recovered(text, uuid, uuid, uuid);
  end if;
end $$;

commit;
