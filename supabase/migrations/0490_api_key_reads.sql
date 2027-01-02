-- 0490 — المفتاح بقى بيفتح حاجة: قراية واحدة، للقراءة بس، محصورة بالمنظمة.
--
-- `0333` عمل التحقق (`verify_api_key`)، والميدل وير بيستدعيه على كل طلب شايل مفتاح. بس اللي بيحصل
-- بعد التحقق كان: الصف بيرجع، `last_used_at` بيتكتب، والطلب بيكمّل على الراوت — والراوت بيطلب توكن
-- جلسة، فبيرد `401 not_authenticated`. **يعني المفتاح كان بيعدّي البوابة ويموت على الباب**: التاجر
-- بياخد مفتاح من «مفاتيح الوصول» وبيحاول يستخدمه فمفيش حاجة بتشتغل، والمفتاح الغلط والصح بيختلفوا
-- في الرسالة بس. ده أوحش من غياب الميزة، لأنه بيبيع وهم.
--
-- الدالة دي هي الطرف التاني: بتاخد هاش المفتاح (مش المفتاح) وبترجّع قراية، وبس. مفيش كتابة، مفيش
-- تنفيذ ديناميكي، والمساحة اللي بتتقرا لازم تكون جوّا منظمة المفتاح — والتحقق نفسه هو `verify_api_key`
-- اللي بياخد قرار «المفتاح حيّ والمساحة جوّا منظمته» في مكان واحد، فمفيش نسخة تانية من القاعدة.

create or replace function public.api_v1_read(
  p_hash text,
  p_workspace uuid default null,
  p_resource text default 'me',
  p_limit int default 50
)
returns jsonb
language plpgsql
security definer
set search_path = 'public'
as $$
declare
  v_key uuid;
  v_org uuid;
  v_ws uuid;
  v_name text;
  v_slug text;
  v_limit int;
begin
  select k.key_id, k.organization_id into v_key, v_org
    from public.verify_api_key(p_hash, p_workspace) k
   limit 1;

  -- مفتاح مش حيّ، أو ملغي، أو مساحة بره منظمته: مفيش صف، ومفيش تفصيل — نفس جواب «مش موجود».
  if v_key is null or v_org is null then
    return null;
  end if;

  v_limit := least(greatest(coalesce(p_limit, 50), 1), 200);

  if p_workspace is not null then
    select w.id, w.name into v_ws, v_name
      from public.workspaces w
     where w.id = p_workspace and w.organization_id = v_org;
  else
    -- مفيش مساحة مسمّاة: أقدم مساحة في المنظمة — اختيار ثابت، مش «أول صف يطلع من القاعدة».
    select w.id, w.name into v_ws, v_name
      from public.workspaces w
     where w.organization_id = v_org
     order by w.created_at asc, w.id asc
     limit 1;
  end if;

  if v_ws is null then
    return jsonb_build_object('ok', true, 'resource', p_resource, 'empty', true, 'rows', '[]'::jsonb);
  end if;

  if p_resource = 'me' then
    select p.body->>'slug' into v_slug
      from public.landing_pages p
     where p.workspace_id = v_ws and p.body->>'slug' is not null
     order by p.created_at desc
     limit 1;
    return jsonb_build_object(
      'ok', true,
      'resource', 'me',
      'organization_id', v_org,
      'workspace', jsonb_build_object('id', v_ws, 'name', v_name, 'slug', v_slug),
      'counts', jsonb_build_object(
        'orders', (select count(*) from public.landing_orders o where o.workspace_id = v_ws),
        'products', (select count(*) from public.store_products s where s.workspace_id = v_ws and s.deleted_at is null)
      )
    );
  end if;

  if p_resource = 'orders' then
    return jsonb_build_object(
      'ok', true,
      'resource', 'orders',
      'workspace_id', v_ws,
      'rows', coalesce((
        select jsonb_agg(row_to_json(t)::jsonb order by t.created_at desc)
          from (
            select o.id, o.order_no, o.status, o.payment_status, o.total, o.shipping, o.fee, o.discount,
                   o.currency, o.name, o.phone, o.governorate, o.channel, o.created_at
              from public.landing_orders o
             where o.workspace_id = v_ws
             order by o.created_at desc
             limit v_limit
          ) t
      ), '[]'::jsonb)
    );
  end if;

  if p_resource = 'products' then
    return jsonb_build_object(
      'ok', true,
      'resource', 'products',
      'workspace_id', v_ws,
      'rows', coalesce((
        select jsonb_agg(row_to_json(t)::jsonb order by t.name)
          from (
            select s.id, s.name, s.price, s.sale_price, s.currency, s.stock, s.active, s.sku, s.product_url
              from public.store_products s
             where s.workspace_id = v_ws and s.deleted_at is null
             order by s.name
             limit v_limit
          ) t
      ), '[]'::jsonb)
    );
  end if;

  return jsonb_build_object('ok', false, 'code', 'unknown_resource');
end;
$$;

revoke all on function public.api_v1_read(text, uuid, text, int) from public;
grant execute on function public.api_v1_read(text, uuid, text, int) to anon, authenticated;

comment on function public.api_v1_read(text, uuid, text, int) is
  'قراية للـAPI بمفتاح: بتتحقق من الهاش بنفس دالة 0333 وبترجّع me/orders/products للمساحة جوّا منظمة المفتاح. مفيش كتابة ومفيش SQL ديناميكي.';
