import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { PAGE_LABELS, SETTINGS, STAGES, STAGE_PAGES, STAGE_TABS, stageOf, tabsFor } from "./nav";

const pageFile = (href: string) => path.join(process.cwd(), "app", href.replace(/^\//, ""), "page.tsx");

describe("the rail and the tabs are one map", () => {
  it("gives every tab a word, and never the same word twice in one stage", () => {
    for (const [stage, tabs] of Object.entries(STAGE_TABS)) {
      const labels = tabs.map((href) => PAGE_LABELS[href]);
      for (let i = 0; i < tabs.length; i += 1) {
        // A missing label would draw an empty tab, and a duplicate would draw two identical ones.
        expect(labels[i], `${stage} tab ${tabs[i]} has no label`).toBeTruthy();
        expect(labels.indexOf(labels[i]), `${stage} uses «${labels[i]}» twice`).toBe(i);
      }
    }
  });

  it("puts every tab inside the stage that owns it, and every tab page on disk", () => {
    for (const [stage, tabs] of Object.entries(STAGE_TABS)) {
      expect(STAGE_PAGES[stage], `${stage} has tabs but owns no pages`).toBeTruthy();
      for (const href of tabs) {
        expect(STAGE_PAGES[stage], `${stage} tab ${href} is not in STAGE_PAGES`).toContain(href);
        expect(stageOf(href), `${href} lights the wrong stage`).toBe(stage);
        expect(fs.existsSync(pageFile(href)), `no page for tab ${href}`).toBe(true);
      }
    }
  });

  it("opens the stage on its own first tab", () => {
    for (const stage of STAGES) {
      const tabs = STAGE_TABS[stage.href] ?? [];
      expect(tabs[0], `${stage.href} does not start on itself`).toBe(stage.href);
      expect(stageOf(stage.href)).toBe(stage.href);
    }
  });

  it("keeps the internal tools off the tab row but keeps their links", () => {
    // The owner's order: /ab leaves the sidebar without losing a row or a link. The same rule
    // covers the tools a merchant does not work in: they open by their link, they are not tabs.
    const tabs = new Set(Object.values(STAGE_TABS).flat());
    for (const internal of ["/ab", "/queue", "/peers", "/project"]) {
      expect(tabs.has(internal), `${internal} came back onto the tab row`).toBe(false);
      const owner = Object.entries(STAGE_PAGES).find(([, pages]) => pages.includes(internal))?.[0];
      expect(owner, `${internal} lost its stage`).toBeTruthy();
    }
  });

  it("draws no tabs for a screen that belongs to no stage", () => {
    expect(tabsFor("/login")).toEqual([]);
    // Settings is a stage of its own now, so it has its own tabs; an internal tool is still not a tab.
    expect(tabsFor("/settings").map((tab) => tab.href)).toContain("/settings");
    expect(SETTINGS.map((item) => item.href)).not.toContain("/ab");
  });

  it("never lets a page's own header disagree with the tab that opened it", () => {
    // The tab's word and the page's title are two places saying the same thing. Where the title is
    // a plain string we can read it, so we read it: /dashboard said «الأوردرات» while /orders is
    // الأوردرات, and that is the class of bug this catches.
    let checked = 0;
    for (const [stage, tabs] of Object.entries(STAGE_TABS)) {
      for (const href of tabs) {
        const file = pageFile(href);
        if (!fs.existsSync(file)) continue;
        const source = fs.readFileSync(file, "utf8");
        const match = source.match(/<Shell[\s\S]{0,400}?title="([^"]+)"/);
        if (!match) continue; // the title is computed from data, or the page wraps Shell elsewhere
        checked += 1;
        expect(match[1], `${stage}: ${href} header says «${match[1]}», tab says «${PAGE_LABELS[href]}»`).toBe(PAGE_LABELS[href]);
      }
    }
    expect(checked, "no page title was readable — the guard stopped guarding").toBeGreaterThan(3);
  });
});
