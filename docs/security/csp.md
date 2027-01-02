# سياسة CSP — القرار ولماذا

**التاريخ:** ٢ يناير ٢٠٢٧ · **الملفات:** `lib/security/headers.ts` · `middleware.ts`

السياسة المفروضة (`Content-Security-Policy`) مقسومة **بالمسار**، والقسمة دي قرار مش سهو:

## ١) شاشات التطبيق (`app`)

`/dashboard` · `/orders` · `/products` · `/customers` · `/settings` · `/studio` · كل `/api/*` محمي.

- `script-src 'self' 'nonce-<لكل رد>'` + مضيفين التحليلات بالاسم (GTM · Facebook · TikTok).
- **مفيش `unsafe-inline`**، و`unsafe-eval` في التطوير بس.
- الشاشات دي فيها توكنات في `localStorage`، فهي اللي الخطر الحقيقي عليها. وهي **أصلًا dynamic** (بتقرا
  الجلسة)، فالـnonce مابيدفعش تمن أداء.

## ٢) المتجر واللاندنج العامة (`store`)

`/s/*` · `/l/*` · `/offline`.

- `script-src 'self' 'unsafe-inline'` **مفروضة** (مش تقرير) + نفس `connect-src`/`img-src`/`frame-src` المقيدة.
- **السبب:** الزائر مالوش جلسة ولا توكن يتسرق. الأولوية هنا الأداء — الـnonce كان بيخلّي صفحة المتجر
  dynamic، والصفحة دي أبطأ صفحة في المنصة (p50 ≈ ١.١ ثانية عند ١٠ متزامنين). منع inline على صفحة
  مالها توكن بيشتري أمان مش موجود بتمن أداء مقيس.
- **لو المتجر بقى فيه جلسة أو دفع ببطاقة على نفس الأصل، القرار ده لازم يتغيّر** — الشرط اللي بنى عليه
  هو «مالهاش توكن».

## ٣) السكربتات الـinline بتاعتنا

`themeScript` و`chunkRecoveryScript` اتنقلوا لملفات في `public/` (`/theme-boot.js` · `/chunk-recovery.js`)
بدل بلوكات inline. كده محتاجينش nonce أصلًا، وبيعدّوا بـ`'self'` في الوضعين.

## ٤) طبقة تانية

`Content-Security-Policy-Report-Only` بالسياسة الكاملة (script/style/connect) فاضلة شغالة على كل رد،
والتقارير بتروح `/api/csp-report`. أي كسر بيبان هناك قبل ما يتغيّر أي حاجة.
