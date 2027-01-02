-- 0369: التنظيف اليومي بيتنفّذ من ساعة واحدة.
--
-- `0248` فعّل `pg_cron` وجدول `stall-stale-runs` و`fail-abandoned-runs`، و`0249` جدول `cleanup-retention`.
-- وفي نفس الوقت `worker.mjs` بينادي `/api/jobs/retention` كل يوم ٤ صباحًا. يعني نفس التنظيف بيتنفّذ
-- مرتين، والراوت لسه بيقول في تعليقه «مفيش pg_cron على الخطة دي» — افتراض قديم بقى غلط.
--
-- القرار: الساعة تفضل واحدة، وهي اللي بتسيب أثر. الـWorker بيسجّل كل تشغيلة في لوج الـWorker (مقيس
-- ومقروء)، و`pg_cron` بينفّذ في صمت. فالجدول بتاع pg_cron بيتشال، والـWorker بيفضل هو المشغّل —
-- ونفس المنطق اللي شغّال في `cleanup_retention` مش بيتغير.
--
-- لو `pg_cron` مش متثبّت في القاعدة، الميجريشن بيمشي عادي ويقول إنه مالقاش الجدول: مفيش `raise`،
-- لأن غياب جدول مش عطل — هو تأكيد إن مفيش تشغيل مزدوج أصلًا.
begin;

do $unschedule$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    begin
      perform cron.unschedule('cleanup-retention');
      raise notice '0369: جدول cleanup-retention اتشال — التنظيف بقى على الـWorker وحده.';
    exception
      when others then
        raise notice '0369: مفيش جدول cleanup-retention في pg_cron (%).', sqlerrm;
    end;
  else
    raise notice '0369: pg_cron مش متثبّت — مفيش تشغيل مزدوج من الأصل.';
  end if;
end
$unschedule$;

commit;
