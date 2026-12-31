// شاشة `/team`: العدّاد واللابل بيقروا نفس اللي القايمة بتقراه.
//
// الحادثة: فوق قايمة فيها عضوين العدّاد مكتوب «1 عضو»، والـselect جنب كل إيميل بيعرض «بدون دور محدد»
// مع إن الدور متسجّل. السبب إن العدّاد كان بيعدّ `org_members` والقايمة بتعرض `workspace_members`،
// والـselect كان بيرجع لأول اختيار لما القيمة المسجّلة مش من التلاتة المعروفة.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const page = readFileSync("app/team/page.tsx", "utf8");
const members = readFileSync("components/workspace-members.tsx", "utf8");

describe("عدّاد الأعضاء", () => {
  it("بياخد الرقم من القايمة اللي بتعرضهم", () => {
    expect(page).toMatch(/onCount=\{setWorkspaceMemberCount\}/);
    expect(page).toMatch(/workspaceMemberCount \?\? members\.length/);
    // ومفيش عدّاد تاني بيعدّ جدول تاني
    expect(page).not.toMatch(/\{toArabicDigits\(String\(members\.length\)\)\} عضو/);
  });

  it("والقايمة بتبلّغ بعدّها بعد القراءة", () => {
    expect(members).toMatch(/onCount\?\.\(people\.length\)/);
  });
});

describe("لابل الدور", () => {
  it("قيمة مش من التلاتة المعروفة بتتعرض باسمها، مش «بدون دور محدد»", () => {
    expect(members).toMatch(/ROLES\.some\(\(option\) => option\.value === row\.role\)/);
    expect(members).toMatch(/label: roleLabel\(String\(row\.role\)\)/);
  });
});
