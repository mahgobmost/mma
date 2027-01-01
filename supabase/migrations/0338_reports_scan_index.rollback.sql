-- rollback 0338 — نشيل فهرس قراية التقارير.
--
-- الفهرس اتولد في 0338 بس، ومفيش حاجة قبله بتعتمد عليه: التقارير كانت بتقرا من غير الفهرس (أبطأ)
-- وهي راجعة لنفس السلوك لو اتشال.

drop index if exists public.landing_orders_workspace_created_idx;
