-- رجوع 0129: العلامة بتتشال، والعمود بيفضل (حذف عمود بيمسح بيانات، والعلامة هي اللي اتضافت).
update public.runs set legacy_unreliable = false where legacy_unreliable;
