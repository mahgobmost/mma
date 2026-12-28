"""Backfill when_to_use and domain for the first hundred skills.

Each line answers one question: when is this method the right one? It is the field the selector reads
to pick five out of three hundred, so a vague line makes the whole library vague.
"""
import json

P = "data/skills/agent-skills.json"

WHEN = {
    "research.market-sizing": ("لما محتاجين رقم سوق، وأي رقم بلا مصدر مش رقم", "research"),
    "research.demand-signals": ("لما بندور على دليل إن الناس بتدور على الحل ده فعلًا", "research"),
    "research.competitor-teardown": ("لما محتاجين صورة منافس كاملة قبل أي تموضع", "research"),
    "research.price-benchmark": ("لما بنحدد سعر ونحتاج مرجع من السوق", "research"),
    "research.source-hygiene": ("لما بنجمع أرقام، وقبل ما أي رقم يدخل المخرج", "research"),
    "psych.jobs-to-be-done": ("لما المنتج مش واضح بيحل إيه فعلًا للعميل", "psychology"),
    "psych.objection-map": ("لما الفانل بيخسر، أو قبل كتابة أي كوبي", "psychology"),
    "psych.awareness-ladder": ("لما بنوزع رسالة على أكتر من قناة أو مرحلة", "psychology"),
    "psych.identity-and-status": ("لما الشراء مرتبط بالشكل أو المكانة", "psychology"),
    "psych.loss-aversion": ("لما محتاجين نحرك قرار بلا وعود كاذبة", "psychology"),
    "strategy.positioning-statement": ("لما بنكتب جملة التموضع الأساسية", "strategy"),
    "strategy.category-entry": ("لما المنتج جديد أو السوق مش فاهمه", "strategy"),
    "strategy.differentiation-mechanism": ("لما الفرق بيننا وبين المنافس كلام مش آلية", "strategy"),
    "strategy.competitive-alternatives": ("لما بنقارن، والبديل الحقيقي مش منافس مباشر", "strategy"),
    "strategy.proof-stack": ("لما بنبني ترتيب الأدلة اللي بتقنع", "strategy"),
    "messaging.core-message": ("لما محتاجين جملة واحدة تتكرر في كل قناة", "messaging"),
    "messaging.tagline-craft": ("لما بنكتب شعار أو نراجع واحد موجود", "messaging"),
    "messaging.cta-library": ("لما محتاجين نداءات لكل قناة ومرحلة وعي", "messaging"),
    "messaging.objection-answers": ("لما الاعتراضات محتاجة ردود مكتوبة", "messaging"),
    "messaging.tone-lock": ("لما الصوت بيتغير من قناة لقناة", "messaging"),
    "comms.channel-fit": ("لما بنقرر الرسالة على أي قناة", "comms"),
    "comms.journey-map": ("لما بنرسم رحلة العميل بمحطاتها", "comms"),
    "comms.message-frequency": ("لما المتابعة بتبقى إزعاج أو سكوت", "comms"),
    "comms.crisis-line": ("لما بيحصل غلط ومحتاج سطر رسمي", "comms"),
    "comms.voice-guide": ("لما بنكتب دليل صوت بيتّبع", "comms"),
    "content.pillar-map": ("لما بنخطط محتوى شهري من البراند برين", "content"),
    "content.hook-first": ("لما المحتوى بيبدأ بموضوع مش بهوك", "content"),
    "content.format-fit": ("لما بنختار شكل المحتوى للقناة", "content"),
    "content.repurpose-chain": ("لما فكرة واحدة محتاجة تتوزع على كذا شكل", "content"),
    "content.calendar-cadence": ("لما بنحط جدول نشر واقعي", "content"),
    "creative.angle-to-visual": ("لما الزاوية محتاجة تتحول لكريتيف", "creative"),
    "creative.hook-3-seconds": ("لما الفيديو بيفقد المشاهد في أول ثانية", "creative"),
    "creative.script-beats": ("لما بنكتب سكربت ١٥ أو ٣٠ ثانية", "creative"),
    "creative.creative-matrix": ("لما محتاجين ماتريكس أفكار مش قايمة", "creative"),
    "creative.no-stock-rule": ("لما الكريتيف بيستخدم صور أو وعود مرئية", "creative"),
    "copy.offer-first": ("لما الكوبي بيوصف منتج بدل ما يبيع عرض", "copy"),
    "copy.one-idea-per-copy": ("لما النسخة بتقول أكتر من فكرة", "copy"),
    "copy.proof-in-line": ("لما الادعاء محتاج دليل جوه السطر", "copy"),
    "copy.cta-specific": ("لما النداء عام زي «اشتري» أو «اعرف أكثر»", "copy"),
    "copy.ban-list": ("قبل كتابة أي كوبي — قايمة الممنوعات", "copy"),
    "media.budget-split": ("لما بنوزع ميزانية على مراحل مش قنوات", "media"),
    "media.test-plan": ("لما بنختبر متغير واحد في المرة", "media"),
    "media.creative-testing-matrix": ("لما بنختبر كريتيف بشكل منظم", "media"),
    "media.measurement-honesty": ("لما بنقرر نجاح حملة، والقياس إعجاب", "media"),
    "media.scale-rules": ("لما بنوسّع حملة شغالة أو نوقفها", "media"),
    "cro.one-action": ("لما الصفحة فيها أكتر من فعل", "cro"),
    "cro.above-fold": ("لما أول شاشة مش بتقول إيه ده ولمين وبكام", "cro"),
    "cro.form-friction": ("لما الفورم فيه حقول زيادة", "cro"),
    "cro.trust-near-cta": ("لما الزرار محتاج دليل جنبه", "cro"),
    "cro.measure-funnel": ("لما بنقيس كل خطوة في المسار", "cro"),
    "sales.objection-script": ("لما بنكتب سكربت بيع أو رد على اعتراض", "sales"),
    "sales.qualify-fast": ("لما محتاجين نأهل العميل قبل العرض", "sales"),
    "sales.followup-cadence": ("لما المتابعة مفتوحة بلا حد", "sales"),
    "sales.price-defense": ("لما العميل بيقول غالي", "sales"),
    "sales.close-simple": ("لما الإقفال محتاج خطوة واحدة", "sales"),
    "lifecycle.flow-exit": ("لما بنكتب تدفق رسائل، قبل أي إرسال", "lifecycle"),
    "lifecycle.repeat-window": ("لما بنحدد إمتى نطلب شراء تاني", "lifecycle"),
    "lifecycle.winback": ("لما عميل غايب محتاج عرض مختلف", "lifecycle"),
    "lifecycle.review-ask": ("لما بنطلب تقييم، والتوقيت مهم", "lifecycle"),
    "lifecycle.consent": ("لما الرسائل محتاجة موافقة العميل", "lifecycle"),
    "analyst.one-number": ("لما القرار محتاج رقم واحد يحكم", "analytics"),
    "analyst.compare-windows": ("لما بنقارن فترتين، والطول مختلف", "analytics"),
    "analyst.attribute-honestly": ("لما الإسناد مش مؤكد", "analytics"),
    "analyst.next-action": ("لما التحليل خلص ومحتاج خطوة وموعد", "analytics"),
    "analyst.leak-first": ("لما المسار فيه أكتر من تسريب", "analytics"),
    "qa.contract-check": ("قبل أي حكم على جودة المخرج", "qa"),
    "qa.number-audit": ("لما المخرج فيه أرقام أو ادعاءات", "qa"),
    "qa.claim-vs-policy": ("لما الادعاء ممكن يخالف سياسة البراند", "qa"),
    "qa.duplicate-and-cliche": ("لما المخرج فيه تكرار أو كليشيه", "qa"),
    "qa.reject-with-reason": ("لما بترفض مخرج، والسبب لازم يتنفذ", "qa"),
    "growth.experiment-log": ("لما بنبدأ تجربة تحسين", "growth"),
    "growth.one-variable": ("لما التجربة بتغيّر أكتر من حاجة", "growth"),
    "growth.stop-rule": ("قبل تشغيل أي تجربة بتصرف", "growth"),
    "growth.scale-when": ("لما بنقرر نوسّع بعد نتيجة", "growth"),
    "growth.report-line": ("لما بنكتب سطر تجربة في التقرير", "growth"),
    "director.priority-stack": ("لما الأولويات أكتر من القدرة", "director"),
    "director.brief-one-page": ("لما بنكتب بريف لفريق أو وكالة", "director"),
    "director.handoff-check": ("لما بنسلّم شغل بين فريقين", "director"),
    "director.decision-log": ("لما بناخد قرار محتاج مراجعة لاحقًا", "director"),
    "director.weekly-line": ("لما بنكتب تقرير الأسبوع", "director"),
    "brand.brand-platform": ("لما بنبني منصة البراند من أول", "brand"),
    "brand.proof-map": ("لما كل وعد محتاج دليل", "brand"),
    "brand.voice-rules": ("لما بنحدد الصوت والممنوعات", "brand"),
    "brand.consistency-check": ("لما بنراجع اتساق البراند عبر القنوات", "brand"),
    "brand.rename-test": ("لما بنختبر اسم أو شعار", "brand"),
    "video.script-beats": ("لما بنكتب سكربت فيديو بزمن", "video"),
    "video.hook-library": ("لما محتاجين خطافات لكل فيديو", "video"),
    "video.shot-list": ("لما بنجهز تصوير بالموبايل", "video"),
    "video.caption-and-text": ("لما الفيديو بيتفرج عليه بلا صوت", "video"),
    "video.cta-frame": ("لما محتاجين إطار نداء أخير", "video"),
    "critic.conflict-named": ("لما بنراجع تعارض بين مرحلتين", "critic"),
    "critic.cross-stage-read": ("قبل الحكم على اتساق الرن كله", "critic"),
    "critic.no-false-conflict": ("لما مفيش تعارض حقيقي وبدنا نختلق", "critic"),
    "critic.revision-ready": ("لما التعديل لازم يكون جاهز للنسخ", "critic"),
    "critic.banned-and-claims": ("لما بنراجع كلمات ممنوعة وادعاءات", "critic"),
    "offer.stack-value": ("لما بنبني عرض بطبقات قيمة", "offers"),
    "offer.anchor-price": ("لما بنستخدم سعر مشطوب", "offers"),
    "offer.bundle-math": ("لما بنحسب باندل وهامشه", "offers"),
    "offer.urgency-true": ("لما بنستخدم استعجال", "offers"),
    "offer.guarantee-design": ("لما بنصمم ضمان يقلل المخاطرة", "offers"),
}


def main():
    rows = json.load(open(P))
    filled = 0
    for row in rows:
        hit = WHEN.get(row["id"])
        if not hit:
            continue
        when, domain = hit
        if not row.get("when_to_use"):
            row["when_to_use"] = when
            filled += 1
        if not row.get("domain"):
            row["domain"] = domain
    json.dump(rows, open(P, "w"), ensure_ascii=False, indent=1)
    missing = [row["id"] for row in rows if not row.get("when_to_use")]
    print("filled", filled, "still missing", len(missing), missing[:5])


main()
