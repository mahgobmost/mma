-- The store's real catalogue, as its own panel states it, read once on 26 December 2026 from
-- app.easy-orders.net/#/products (xt-stores) and checked against the live storefront at
-- xtstores.online. Seven products: two the shop sells today, five it has hidden.
--
-- What this seed deliberately does not do:
--   * it does not tidy the shop's numbers. Two products disagree with themselves — T3000 and Ultra 8
--     carry a sale price above the product price, and Ultra 8's own page says 800 → 650 while the panel
--     says 649. Both are hidden today, both are stored exactly as read, and the disagreement stays
--     visible instead of being averaged into a tidy pair;
--   * it does not invent a workspace. A migration cannot know which workspace is the shop's, so it
--     seeds the one named like the store, and only falls back to "the only workspace there is" when
--     there is exactly one. With two or more and no name match it seeds nothing and says so — a seed
--     that guessed would put one merchant's prices on another merchant's page.
--
-- It is idempotent: re-running updates the row the store's own id points at instead of adding a copy.
begin;

do $$
declare
  v_ws uuid;
  v_workspaces int;
begin
  select count(*) into v_workspaces from workspaces;
  select id into v_ws from workspaces where name ilike '%XT%' order by created_at limit 1;
  if v_ws is null and v_workspaces = 1 then
    select id into v_ws from workspaces order by created_at limit 1;
  end if;

  if v_ws is null then
    raise notice 'store_products seed skipped: % workspaces, none named like the store', v_workspaces;
    return;
  end if;

  insert into store_products
    (workspace_id, external_id, name, price, sale_price, displayed_price, currency, image_url, product_url, active, read_at)
  values
    (v_ws, 'dd878115-44d9-44ca-94d0-de9c784c893e', 'T Ultra',
     1300, 699, 699, 'EGP', 'https://files.easy-orders.net/1798219282807852084.jpg',
     'https://xtstores.online/products/TULTRA26', true, '2026-12-26T18:38:00+02:00'),
    (v_ws, '7c5d4947-11c0-41ee-a53b-4828702e9995', 'ساعة T Ultra حريمي بالهدايا',
     1300, 699, 699, 'EGP', 'https://files.easy-orders.net/1798217470189485634.png',
     'https://xtstores.online/products/SMARTWATCH', true, '2026-12-26T18:38:00+02:00'),
    (v_ws, '3f8a3c0b-70c3-4a72-947f-25f2e1e70700', 'T3000 Ultra Smart Watch',
     649, 699, 649, 'EGP', 'https://files.easy-orders.net/1795878500653793245.jpg',
     'https://xtstores.online/products/t3000-ultra-draft', false, '2026-12-26T18:38:00+02:00'),
    (v_ws, 'cf5cfa70-0ca7-42e9-9d8d-dcd3fcc3425e', 'T ultra 2025 Smart Watch',
     1300, 649, 649, 'EGP', 'https://easyorders.fra1.digitaloceanspaces.com/1758689182592240017.jpg',
     'https://xtstores.online/products/Tultra2025', false, '2026-12-26T18:38:00+02:00'),
    (v_ws, 'fea2ad8c-390c-4b09-ad49-3006c9e67a75', 'Ultra 8 New 2025 SMART WATCH',
     649, 699, 649, 'EGP', 'https://easyorders.fra1.digitaloceanspaces.com/1776704591079098472.jpg',
     'https://xtstores.online/products/saah-Ultra8Smart-Watch-473782', false, '2026-12-26T18:38:00+02:00'),
    (v_ws, 'cad360ae-06e0-4225-964a-71ad804bf90f', 'JSYES 5*1 SMART WATCH Elegant design with 3 bangles + necklace + bracelets + ring',
     1499, 799, 799, 'EGP', 'https://easyorders.fra1.digitaloceanspaces.com/1747751522892911351.jpg',
     'https://xtstores.online/products/saah-jsyes-Smart-Watch-473782', false, '2026-12-26T18:38:00+02:00'),
    (v_ws, '9ab27915-d927-4020-80aa-a45fd25d069e', 'فرشاة الشعر one step الأكثر طلباً -',
     499, 499, 499, 'EGP', 'https://easyorders.fra1.digitaloceanspaces.com/1722151262595647930.webp',
     'https://xtstores.online/products/Moehair', false, '2026-12-26T18:38:00+02:00')
  on conflict (workspace_id, external_id) where external_id is not null do update set
    name = excluded.name,
    price = excluded.price,
    sale_price = excluded.sale_price,
    displayed_price = excluded.displayed_price,
    currency = excluded.currency,
    image_url = excluded.image_url,
    product_url = excluded.product_url,
    active = excluded.active,
    read_at = excluded.read_at,
    updated_at = now();

  raise notice 'store_products seeded for workspace %', v_ws;
end $$;

commit;
