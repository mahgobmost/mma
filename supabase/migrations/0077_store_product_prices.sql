-- The store states three prices for a product, not one: `price`, `sale_price`, and the number its own
-- page actually shows (`displayed_price`). 0076 kept only the first, and a picker that prints the
-- wrong one of the three is a page selling at a price the shop does not charge.
--
-- So all three are stored exactly as the store states them, and the screen prints `displayed_price`.
--
-- Nothing here computes a discount, and nothing here tidies the shop's numbers. The store's own
-- figures disagree in places — a sale price above the product price, a page price below both — and
-- that disagreement belongs to the shop: it is kept as read, never normalised into a tidy pair.
begin;

alter table store_products add column if not exists sale_price numeric(12, 2);
alter table store_products add column if not exists displayed_price numeric(12, 2);

comment on column store_products.price is 'سعر المنتج كما تقوله اللوحة — لا يُحسب ولا يُرتّب.';
comment on column store_products.sale_price is 'سعر التخفيض كما تقوله اللوحة، حتى لو طلع أعلى من سعر المنتج.';
comment on column store_products.displayed_price is 'الرقم اللي صفحة المتجر بتعرضه — الشاشة تطبع ده.';

commit;
