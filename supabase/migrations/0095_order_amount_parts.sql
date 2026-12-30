-- The amount of a phone order, kept as its parts instead of only as a sum.
--
-- A merchant who took the wrong price must correct the quantity or the unit price and let the total
-- follow the same arithmetic the form uses. Writing a bare total would be money changing with no
-- trace of why, so the row keeps the parts and the trail keeps the change.
alter table landing_orders
  add column if not exists quantity integer,
  add column if not exists unit_price numeric(12, 2);

comment on column landing_orders.quantity is 'عدد الوحدات في الأوردر. null = مش مسجّل، مش صفر.';
comment on column landing_orders.unit_price is 'سعر الوحدة وقت الأوردر. null = مش مسجّل، مش مجاني.';
