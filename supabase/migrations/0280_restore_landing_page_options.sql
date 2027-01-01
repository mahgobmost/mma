-- 0280: restore_landing_page — الإعدادات المحميّة (عملة/بيكسل) بس، والباقي يترجّع، + changed
-- السبب: الدالة كانت بتحتفظ بـ options كلها، وguard_landing_page_options بيحمي currency وpixels بس.
-- النتيجة كانت إن أي نسخة فرقها الوحيد theme ترجع لا شيء وترجع ok:true.

begin;

create or replace function public.restore_landing_page(p_page uuid, p_version uuid)
returns jsonb
language plpgsql
set search_path to 'public'
as $function$
declare
  v_page landing_pages;
  v_ver landing_page_versions;
  v_body jsonb;
  v_final jsonb;
  v_slug text;
  v_taken boolean := false;
  v_slug_freed boolean := false;
  v_options_kept boolean := false;
  v_changed boolean := false;
  v_is_owner boolean;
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
  v_is_owner := public.is_workspace_owner(v_page.workspace_id);

  -- المحرر (مش المالك) ممنوع يغيّر عملة المتجر أو البيكسل: بنسيبهم زي ما هما على الصفحة.
  -- أي إعداد تاني (theme وغيره) بيترجّع عادي.
  if not v_is_owner then
    if (v_body -> 'options' -> 'currency') is distinct from (v_page.body -> 'options' -> 'currency') then
      if (v_page.body -> 'options') ? 'currency' then
        v_body := jsonb_set(v_body, '{options,currency}', v_page.body -> 'options' -> 'currency', true);
      else
        v_body := v_body #- '{options,currency}';
      end if;
      v_options_kept := true;
    end if;

    if (v_body -> 'options' -> 'pixels') is distinct from (v_page.body -> 'options' -> 'pixels') then
      if (v_page.body -> 'options') ? 'pixels' then
        v_body := jsonb_set(v_body, '{options,pixels}', v_page.body -> 'options' -> 'pixels', true);
      else
        v_body := v_body #- '{options,pixels}';
      end if;
      v_options_kept := true;
    end if;
  end if;

  v_final := v_body;

  -- الـslug متاخد من صفحة حيّة تانية؟
  v_slug := nullif(btrim(coalesce(v_final ->> 'slug', '')), '');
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
    v_final := v_final - 'slug';
    v_slug_freed := true;
  end if;

  v_changed := (v_final is distinct from v_page.body)
            or (v_ver.headline is distinct from v_page.headline)
            or (v_slug_freed and v_page.slug is not null);

  if v_changed then
    if v_slug_freed then
      update public.landing_pages
         set body = v_final,
             headline = v_ver.headline,
             slug = null
       where id = p_page;
    else
      update public.landing_pages
         set body = v_final,
             headline = v_ver.headline
       where id = p_page;
    end if;
  end if;

  return jsonb_build_object(
    'ok', true,
    'changed', v_changed,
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
