-- رجوع 0197: `track_order` ترجع لتعريف 0189 بالحرف، من غير عمود `refunded`.
--
-- الرجوع ده بيرجّع العميل لحالة إن التتبّع مايقولش إن فلوسه رجعت. ماتسيبهاش كده وإنت شايل الشاشة اللي
-- بتقرا `refunded`: الراوت بيتعامل مع غياب العمود (بيعتبره صفر) فمش هيكسر، بس الجملة هتختفي.

-- 0189 — a customer can find her own order, without the table being readable by anyone.
--
-- `/api/store/track` read `landing_orders` with the anonymous key and RLS answered `[]`: the page told
-- every customer «مفيش أوردر بالرقم والموبايل دول» about an order that exists. The two ways out are a
-- policy on the table — which would let anyone holding the anon key list a shop's orders — or one
-- function that answers one question and returns nothing else. This is the second.
--
-- The customer has three facts, and the match is all three: the shop she bought from (its slug), the
-- number on her receipt, and the phone she ordered with. Any one of them missing or wrong and there is
-- no row.
--
-- She may type the number two ways, and both come through here: the short number the receipt prints
-- («2», «#12», «١٢») and the order's own id, whole or as far as she copied it (`ebf66cb3-…`). The two
-- used to take two different paths in the route — one crashed on an empty uuid bound and the other
-- found nothing under RLS — so the page answered a read error to one customer and «مفيش أوردر» to the
-- other, about the same shop. One function, one guard, one answer.
--
-- What comes back is what the page prints and nothing more: no internal id, no workspace, no address,
-- no other customer's order.
create or replace function public.track_order(p_slug text, p_number text, p_phone text)
returns table (
  order_no bigint,
  status text,
  payment_status text,
  -- `landing_orders.total` is `numeric(12,2)`, not an integer: the first version of this file declared
  -- `integer` and the create failed on the live database (fixed there by `0219`). Money keeps its piastres.
  total numeric,
  created_at timestamptz,
  bundle text,
  governorate text
)
language plpgsql
security definer
set search_path = public, pg_temp
stable
as $function$
declare
  v_slug text := nullif(trim(coalesce(p_slug, '')), '');
  -- The receipt's number as she types it: `12`, `#12`, `١٢`.
  v_digits text := regexp_replace(coalesce(p_number, ''), '\D', '', 'g');
  -- The order id as she pastes it: letters and digits only, so the dashes and the copy noise go away.
  v_hex text := lower(regexp_replace(coalesce(p_number, ''), '[^0-9a-zA-Z]', '', 'g'));
  -- The phone in any shape: 0101…, +20101…, 0020101…, with spaces. The last nine digits are the number
  -- itself; the country code and the trunk zero are two ways of writing the same phone.
  v_phone text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
begin
  -- Nothing to look for.
  if v_slug is null or (v_digits = '' and v_hex = '') then
    return;
  end if;
  -- A phone shorter than nine digits is not a phone, and `right('', 9) = right('', 9)` is true — an empty
  -- box would have matched every order in the shop whose phone is missing.
  if length(v_phone) < 9 then
    return;
  end if;

  return query
  select o.order_no,
         o.status,
         o.payment_status,
         o.total,
         o.created_at,
         o.bundle,
         o.governorate
    from public.landing_orders o
    join public.landing_pages p on p.id = o.landing_id
   where p.body->>'slug' = v_slug
     and o.workspace_id = p.workspace_id
     and right(regexp_replace(coalesce(o.phone, ''), '\D', '', 'g'), 9) = right(v_phone, 9)
     and (
       -- The number on her receipt. `{1,9}` keeps the cast inside a bigint's range instead of raising.
       (v_digits ~ '^[0-9]{1,9}$' and o.order_no = v_digits::bigint)
       -- Or the order's own id: `ebf66cb3-1a2b-…`, or the first eight characters of it.
       or (length(v_hex) >= 8 and replace(o.id::text, '-', '') like v_hex || '%')
     )
   order by o.created_at desc
   limit 1;
end;
$function$;

comment on function public.track_order(text, text, text) is
  'أوردر واحد بالرقم والموبايل والـslug — بيقبل الرقم القصير أو الآي دي، وبيرجّع الحقول اللي صفحة التتبّع بتطبعها وبس.';

revoke all on function public.track_order(text, text, text) from public;
grant execute on function public.track_order(text, text, text) to anon, authenticated;

-- A new function is not served until PostgREST reloads its schema cache.
notify pgrst, 'reload schema';
