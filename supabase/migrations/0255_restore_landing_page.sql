-- 0255: restore_landing_page — الرجوع لنسخة قديمة من صفحة، والقاعدة تضمن القاعدة
-- شروط صاحب المنتج:
--   ١) معاملة واحدة · security invoker · التحقق بدور محرر (is_workspace_editor) — الviewer مايرجّعش.
--   ٢) لو الـslug متاخد: يتشال من الجسم + slug = null + slug_freed = true.
--   ٣) ترجّع {ok, page_id, version_id, written_at, slug_freed}.
--   ٤) revoke من public/anon، grant لـauthenticated بس.
--   ٥) ممنوع تلمس slug صفحة تانية، وممنوع published — الرجوع محتوى بس.
--   ٦) إضافة لازمة: إعدادات المتجر (body.options: العملة والبكسل) ملك المالك بس حسب
--      guard_landing_page_options — فالدالة بتسيب الإعدادات الحالية زي ما هي بدل ما الرجوع
--      يفشل للمحرر بـstore_settings_owner_only. بترجّع options_kept للواجهة.

begin;

create or replace function public.restore_landing_page(p_page uuid, p_version uuid)
returns jsonb
language plpgsql
security invoker
set search_path to 'public'
as $function$
declare
  v_page landing_pages;
  v_ver landing_page_versions;
  v_body jsonb;
  v_slug text;
  v_taken boolean := false;
  v_slug_freed boolean := false;
  v_options_kept boolean := false;
begin
  select * into v_page from public.landing_pages where id = p_page;
  if not found then
    raise exception 'page_not_found' using errcode = 'P0002';
  end if;

  if not public.is_workspace_editor(v_page.workspace_id) then
    raise exception 'not_allowed' using errcode = '42501',
      hint = 'الرجوع لنسخة قديمة للمحرر وأعلى — الviewer بيقرا بس.';
  end if;

  select * into v_ver
    from public.landing_page_versions
   where id = p_version and page_id = p_page;
  if not found then
    raise exception 'version_not_found' using errcode = 'P0002';
  end if;

  v_body := coalesce(v_ver.body, '{}'::jsonb);

  -- إعدادات المتجر مكانها شاشة الإعدادات: بنسيب اللي على الصفحة دلوقتي
  if (v_body -> 'options') is distinct from (v_page.body -> 'options') then
    v_body := jsonb_set(v_body, '{options}', coalesce(v_page.body -> 'options', '{}'::jsonb), true);
    v_options_kept := true;
  end if;

  -- الـslug متاخد من صفحة حيّة تانية؟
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
       set body = v_body,
           headline = v_ver.headline,
           slug = null
     where id = p_page;
  else
    update public.landing_pages
       set body = v_body,
           headline = v_ver.headline
     where id = p_page;
  end if;

  return jsonb_build_object(
    'ok', true,
    'page_id', p_page,
    'version_id', p_version,
    'written_at', v_ver.written_at,
    'slug_freed', v_slug_freed,
    'options_kept', v_options_kept
  );
end
$function$;

revoke all on function public.restore_landing_page(uuid, uuid) from public, anon;

grant execute on function public.restore_landing_page(uuid, uuid) to authenticated;

commit;
