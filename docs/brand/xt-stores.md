# XT Stores — Brand Brain seed (proposal, not written to the database)

Prepared from the user's own recorded statements. Every value names its source and its
tag. A field the record does not establish is listed under **Missing — needs the user**
and stays empty on purpose. Nothing here is invented.

Sources: `memory/entities/businesses/xt-stores.md` (store facts he confirmed on WhatsApp,
Nov 28–Dec 7 2026) · `memory/entities/products/t3000-ultra-smartwatch.md` · `memory/
knowledge/preferences/store-design.md`.

## Company

| field | value | tag | source |
|---|---|---|---|
| company.brand_name | XT Stores | FACT | memory/entities/businesses/xt-stores.md |
| company.legal_name | — (no commercial register: «لا معنديش», Dec 7 2026) | MISSING | same |
| company.country | مصر | FACT | COD store, EGP pricing, Egyptian phone, same file |
| company.category | متجر إلكتروني للمنتجات الذكية — ساعات | FACT | same |
| company.website | xtstores.online | FACT | same |
| company.social | instagram: xt.stores | FACT | same |
| company.business_model | الدفع عند الاستلام (COD) | FACT | same |
| company.market_type | B2C | INFERENCE | direct-to-consumer store with COD; no B2B signal in the record |
| company.business_goals | — | MISSING | not recorded |

## Product

| field | value | tag | source |
|---|---|---|---|
| products[0].name | ساعة T Ultra (T3000 Ultra) | FACT | products/t3000-ultra-smartwatch.md |
| products[0].price | 699 جنيه — **كما هي في 29 نوفمبر 2026** | FACT | xt-stores.md: رفعها من 649 في 29 نوفمبر 2026 («عايزها كلها تكون 699») |
| products[0].reference_price | 1300 جنيه — **كما هو في 29 نوفمبر 2026** | FACT | same |
| products[0].bundles | ٢ حتة 1299 · ٣ حتة 1949 — **كما هي في 29 نوفمبر 2026** | FACT | same |
| products[0].offer | خصم 50 جنيه بكود SAVE10 (بوب أب بعد 30 ثانية) — **كما هو في 29 نوفمبر 2026** | FACT | same |
| products[0].warranty | ضمان سنة ضد عيوب الصناعة — **كما هو في 28 نوفمبر 2026** | FACT | same |
| products[0].returns | استبدال/استرجاع خلال 14 يوم — **كما هو في 28 نوفمبر 2026** | FACT | same |
| products[0].shipping | شحن مجاني · التوصيل 2–5 أيام عمل — **كما هو في 28 نوفمبر 2026** | FACT | same |
| products[0].bundle_contents | الساعة + كفر استرس + ستراب كحلي إضافي + شاحن لاسلكي | INFERENCE | read by Instinct from the reference photo, Dec 1 2026 — the navy colour is our reading, not his statement |
| products[0].features | قياس ضغط الدم والأكسجين والحرارة — والقراءات تقديرية وليست بديلًا عن الأجهزة الطبية | FACT | he confirmed «ايوه، بتقيسهم» Nov 28 2026 |

## Audience

| field | value | tag | source |
|---|---|---|---|
| audience.primary_persona | ستات وأمهات | INFERENCE | ads target women/mothers (products/t3000-ultra-smartwatch.md, from the ad creatives he sent Nov 20 2026) |
| audience.segments | — | MISSING | no segment work recorded |
| audience.language | — | MISSING | no captured customer wording in the record |

## Brand

| field | value | tag | source |
|---|---|---|---|
| brand.voice | بيع مباشر، بسيط، بلكنة مصرية | INFERENCE | from the store copy he approved («خد خصم 50 جنيه»), not a stated rule |
| brand.banned_words | — | MISSING | no banned-word list recorded |
| brand.logo | كلمة «XT Stores» بخط إنجليزي بريميوم، «XT» بالأسود — مفيش ملف لوجو | FACT | xt-stores.md (Nov 28 2026) |
| brand.pricing_policy | سعر واحد 699 على كل اللاندنجات — **كما هو في 29 نوفمبر 2026** | FACT | same (Nov 29 2026) |

## Missing — needs the user

**أول سؤال (لازم قبل أي تشغيل):** مين المنتج الأساسي للتشغيل — **T Ultra الحريمي** ولا **Ultra 8**؟

1. company.legal_name (he confirmed there is no commercial register).
2. company.business_goals — target for the coming year, in numbers.
3. audience.segments and audience.language — real customer words, from reviews or WhatsApp messages.
4. brand.values / brand.archetype / brand.personality — never stated.
5. brand.banned_words — never stated.
6. competitors — not recorded for this store.

**قاعدة التواريخ:** كل رقم فوق مكتوب بتاريخه. لما يتكتب في البراند برين، التاريخ بيتكتب مع الرقم — رقم من غير تاريخ بيبقى غلط بعد شهر ومحدش يعرف.

**What this file does not do:** it writes nothing to the database. The 7 missing fields
above stay `MISSING` until the user answers, and the store's own numbers (699 · 1299 ·
1949 · 50) are facts with a source, not estimates.
