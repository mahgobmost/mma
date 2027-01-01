-- الرجوع: نشيل NOT NULL (القيم اللي اتعبتت بتفضل مكانها — مش بنرجّع null)
alter table public.store_variants alter column price drop not null;
