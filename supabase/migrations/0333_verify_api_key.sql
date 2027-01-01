-- 0330 — the read side of an API key: one function that answers the whole question.
--
-- `organization_api_keys` (0049) stored a hash that nothing compared. A caller with a key has no
-- session, and the table is closed to `anon`, so the check cannot be a table read from the app: it is
-- this function, security definer, granted to `anon` and answering only what the question needs —
-- the key row and its organization, or nothing at all.
--
-- It refuses a key whose row is revoked, refuses a key presented for a workspace outside its own
-- organization, and stamps `last_used_at` on the first successful use only (a write on every request
-- would turn a read path into a hot row). The key itself is never passed here: the caller sends the
-- SHA-256 the app computed, and the hash is what is compared.
create or replace function public.verify_api_key(p_hash text, p_workspace uuid default null)
returns table (key_id uuid, organization_id uuid)
language plpgsql
security definer
set search_path = public
as $$
declare
  matched organization_api_keys%rowtype;
begin
  if p_hash is null or length(btrim(p_hash)) = 0 then
    return;
  end if;

  select * into matched
    from organization_api_keys k
   where k.hash = p_hash
     and k.revoked_at is null
   limit 1;

  if not found then
    return;
  end if;

  -- A key belongs to one organization; a request that names a workspace outside it is not this key's
  -- to answer, and gets nothing rather than a row it could act on.
  if p_workspace is not null and not exists (
    select 1 from workspaces w
     where w.id = p_workspace
       and w.organization_id = matched.organization_id
  ) then
    return;
  end if;

  update organization_api_keys
     set last_used_at = now()
   where id = matched.id
     and last_used_at is null;

  return query select matched.id, matched.organization_id;
end;
$$;

revoke all on function public.verify_api_key(text, uuid) from public;
grant execute on function public.verify_api_key(text, uuid) to anon, authenticated;

comment on function public.verify_api_key(text, uuid) is
  'بيتحقق من هاش مفتاح API: بيرجّع الصف والمنظمة لو المفتاح حيّ ومساحة الطلب جوّاها، وبيكتب last_used_at أول استخدام ناجح.';
