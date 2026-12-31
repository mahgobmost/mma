// One approved plan per project.
//
// Approving supersedes the plan before it: the update that demotes the old one read only `error`, and a
// refused update answers with no rows and no error. Two approved plans means the chain has two answers to
// «which plan is running», and the merchant was told the new one was approved.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(process.cwd(), "app/plan/page.tsx"), "utf8");

describe("اعتماد الخطة", () => {
  it("الخطة القديمة بتتنزّل لمسودة بتأكيد", () => {
    expect(source).toMatch(/\.update\(\{ status: "draft" \}\)\.eq\("project_id", projectId\)\.eq\("status", "approved"\)\.select\("id"\)/);
  });

  it("مفيش كتابة في الشاشة بلا تأكيد", () => {
    const lines = source.split("\n");
    const silent: string[] = [];
    lines.forEach((line, index) => {
      const call = line.match(/\.(insert|update|upsert|delete)\s*\(/);
      if (!call) return;
      const parts: string[] = [];
      for (let at = index; at < lines.length && at < index + 60; at += 1) {
        const current = lines[at] ?? "";
        parts.push(current);
        if (/;\s*$/.test(current)) break;
      }
      const statement = parts.join("\n");
      if (!statement.includes(".from(")) return;
      if (!/\.select\s*\(/.test(statement)) silent.push(`${index + 1}: ${call[1]}`);
    });
    expect(silent).toEqual([]);
  });
});
