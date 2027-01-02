import { describe, expect, it } from "vitest";
import { readFileSync, existsSync } from "node:fs";

const sql = readFileSync("supabase/migrations/0423_storage_media_writes_need_an_editor.sql", "utf8");
const route = readFileSync("app/api/landing/media/route.ts", "utf8");

describe("وسائط المتجر: الكتابة للمحرّر، والقراية للعضوية", () => {
  it("سياسة مقيدة على insert وdelete تشترط الدور", () => {
    // العيب المقيس: السياسات بتشترط العضوية بس، فأي viewer كان يقدر يرفع ويمسح صور المتجر.
    expect(sql).toContain("as restrictive");
    expect(sql).toContain("for insert");
    expect(sql).toContain("for delete");
    expect(sql).toContain("m.role in ('owner', 'editor')");
    // restrictive بتتجمع بـAND، فمابتوسّعش صلاحية ومش محتاجة تعديل أسماء السياسات الحالية.
    expect(sql).toContain("bucket_id <> 'landing-media'");
    expect(existsSync("supabase/migrations/0423_storage_media_writes_need_an_editor.rollback.sql")).toBe(true);
  });

  it("والتعديل كمان بدور، مش الرفع والحذف بس", () => {
    // `0423` غطّت `insert`/`delete`؛ `update` على كائن قائم كان لسه بالعضوية (`0425`).
    const upd = readFileSync("supabase/migrations/0425_landing_media_update_needs_an_editor.sql", "utf8");
    expect(upd).toContain("as restrictive");
    expect(upd).toContain("for update");
    expect(upd).toContain("m.role in ('owner', 'editor')");
    expect(existsSync("supabase/migrations/0425_landing_media_update_needs_an_editor.rollback.sql")).toBe(true);
  });

  it("والبَكِت العام قرار مكتوب، مش سهو", () => {
    expect(sql).toContain("public = true");
    expect(sql).toContain("قرار مش سهو");
  });

  it("والراوت بيتحقق من الدور قبل الكتابة، والكتابة بمفتاح الخدمة", () => {
    expect(route).toContain("requireEditor(request, workspaceId)");
    // المفتاح بيتقرا من مكان واحد مسموح له (`lib/landing/public-reader.ts`)، والراوت بيستورد العميل
    // جاهز — عشان مايفتحش باب تاني لقراية مفتاح الخدمة من الـenv في أي راوت.
    expect(route).toContain('import { storageWriter } from "../../../../lib/landing/public-reader"');
    expect(route).not.toContain("process.env.SUPABASE_SERVICE_KEY");
    expect(route).toContain("storageWriter().storage.from(BUCKET).remove(");
    expect(route).toContain("storageWriter().storage.from(BUCKET).upload(");
    // والقراية تفضل على كلاينت المستخدم (RLS بيحكم).
    expect(route).toContain("const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY");
  });
});
