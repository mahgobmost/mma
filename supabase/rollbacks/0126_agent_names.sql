-- رجوع 0126: الأسماء اللي اتغيّرت من المفتاح بترجع للحالة اللي قبلها. الترتيب مش معروف بعد
-- التطبيق، فالإرجاع بيوقّف عند حد واضح: أي اسم اتولّد من مفتاح بيتمسح ويرجع 'ROLE'.
update public.agent_definitions
   set title = 'ROLE', updated_at = now()
 where title is not null
   and btrim(title) <> ''
   and title <> 'ROLE'
   and key ~ '^agent_[0-9]+$';
