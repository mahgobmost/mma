-- 0256: unarchive_landing_page — «رجّعها» من الأرشيف، والقاعدة تضمن القاعدة
-- قرار صاحب المنتج: الرجوع من الأرشيف عملية منفصلة عن رجوع النسخة (0255).
--   security invoker · معاملة واحدة · is_workspace_editor · revoke من public/anon
--   ترجّع {ok, page_id, slug_freed}
--   الرابط متاخد من صفحة حيّة → يتشال من الجسم + slug = null + خروج من الأرشيف في نفس الـupdate
--   الرابط متاح → خروج من الأرشيف بس
--   صفحة مش مؤرشفة أصلاً → نجاح متكرر (idempotent) مع already_live = true، مش خطأ
--   ممنوع تلمس صفحة تانية أو published/published_at

begin;

create or replace function public.unarchive_landing_page(p_page uuid)
returns jsonb
language plpgsql
security invoker
set search_path to 'public'
as $function$
declare
  v_page public.landing_pages;
  v_body jsonb;
  v_slug text;
  v_taken boolean := false;
  v_slug_freed boolean := false;
begin
  select * into v_page from public.landing_pages where id = p_page;
  if not found then
    raise exception 'page_not_found' using errcode = 'P0002';
  end if;

  if not public.is_workspace_editor(v_page.workspace_id) then
    raise exception 'not_allowed' using errcode = '42501',
      hint = 'الرجوع من الأرشيف للمحرر وأعلى — الviewer بيقرا بس.';
  end if;

  -- صفحة حيّة أصلاً: مفيش حاجة تتعمل، والنجاح المتكرر أسهل للواجهة من خطأ
  if v_page.archived_at is null then
    return jsonb_build_object(
      'ok', true,
      'page_id', p_page,
      'slug_freed', false,
      'already_live', true
    );
  end if;

  v_body := coalesce(v_page.body, '{}'::jsonb);
  v_slug := nullif(btrim(coalesce(v_body ->> 'slug', '')), '');

  if v_slug is not null then
    select exists (
      select 1
        from public.landing_pages p
       where p.id <> p_page
         and p.archived_at is null
         and (
           lower(btrim(coalesce(p.body ->> 'slug', ''))) = lower(v_slug)
           or lower(coalesce(p.slug, '')) = lower(v_slug)
         )
    ) into v_taken;
  end if;

  if v_taken then
    v_body := v_body - 'slug';
    v_slug_freed := true;
    update public.landing_pages
       set archived_at = null,
           slug = null,
           body = v_body
     where id = p_page;
  else
    update public.landing_pages
       set archived_at = null
     where id = p_page;
  end if;

  return jsonb_build_object(
    'ok', true,
    'page_id', p_page,
    'slug_freed', v_slug_freed
  );
end
$function$;

revoke all on function public.unarchive_landing_page(uuid) from public, anon;

grant execute on function public.unarchive_landing_page(uuid) to authenticated;

commit;
