-- 0176_stock_movements_product_id_rollback.sql
-- بيرجّع الـ13 صف لحالتهم (product_id = NULL) ويشيل الـtrigger. مفيش begin/commit هنا.
drop trigger if exists fill_stock_movement_product on public.stock_movements;
drop function if exists public.fill_stock_movement_product();
update public.stock_movements set product_id = null where id in (
'4209ed1b-cdf7-4130-acee-0fc9b4623768',
  '54cd3270-cc79-41c5-9994-584bf628071d',
  '62da0df9-9437-48d1-9a52-72923d41820e',
  '638fcb6a-7c18-4429-993f-b984de9703ce',
  '66610511-6c80-4336-a11a-b9c1a10c6479',
  '79937a5b-d3e0-438f-af0d-71c2f86c347a',
  '7eef5ffd-8438-46a7-8dca-5f208cb28dda',
  '875d4480-eb10-4b68-889a-64e3ca9d78a4',
  '931bddb8-73a2-4585-aed7-2f1f2e451b51',
  'a4d8aa42-63e0-4320-a76b-75adaf46783a',
  'c48c725d-39c5-46bf-999b-2e64f9b72453',
  'd23d4a45-0987-4c2b-baab-5a30497a7eee',
  'e919e0c2-8079-496d-baec-4622bdaa9a69'
);
