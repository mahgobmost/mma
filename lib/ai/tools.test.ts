import { describe, expect, it } from "vitest";
import { isBlockedHost, runTool, toolAllowed, toolUrl } from "./tools";

const deps = (over: Partial<Parameters<typeof runTool>[1]> = {}) => ({
  fetchPage: async () => "نص الصفحة",
  search: async () => [{ title: "نتيجة", url: "https://example.com/a", snippet: "مقتطف" }],
  timeoutMs: 50,
  ...over,
});

describe("only the listed tools exist", () => {
  it("knows the two it has", () => {
    expect(toolAllowed("read_page")).toBe(true);
    expect(toolAllowed("search_web")).toBe(true);
  });

  it("refuses anything else by name", async () => {
    const result = await runTool({ name: "shell", input: { cmd: "rm -rf /" } }, deps());
    expect(result).toEqual({ ok: false, name: "shell", error: "unknown_tool" });
  });
});

describe("the fences around a URL", () => {
  it("blocks loopback, private ranges and cloud metadata", () => {
    for (const host of ["localhost", "127.0.0.1", "10.0.0.5", "192.168.1.1", "169.254.169.254", "svc.internal"]) {
      expect(isBlockedHost(host)).toBe(true);
    }
  });

  it("allows a public host and refuses a non-http scheme", () => {
    expect(toolUrl("https://xtstores.online").ok).toBe(true);
    expect(toolUrl("file:///etc/passwd")).toEqual({ ok: false, error: "bad_scheme" });
    expect(toolUrl("http://169.254.169.254/latest/meta-data")).toEqual({ ok: false, error: "blocked_host" });
  });

  it("returns the source with the text, so a stage can cite it", async () => {
    const result = await runTool({ name: "read_page", input: { url: "https://xtstores.online" } }, deps());
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.source).toBe("https://xtstores.online/");
      expect(result.text).toContain("نص الصفحة");
    }
  });
});

describe("the deadline is real", () => {
  it("aborts a slow fetch and says timeout", async () => {
    const slow = deps({
      fetchPage: (_url: string, signal: AbortSignal) =>
        new Promise((resolve, reject) => {
          const timer = setTimeout(() => resolve("too late"), 500);
          signal.addEventListener("abort", () => {
            clearTimeout(timer);
            reject(new Error("aborted"));
          });
        }),
    });
    const result = await runTool({ name: "read_page", input: { url: "https://example.com" } }, slow);
    expect(result).toEqual({ ok: false, name: "read_page", error: "timeout" });
  });
});

describe("search results keep their links", () => {
  it("lists each result with its url", async () => {
    const result = await runTool({ name: "search_web", input: { query: "ساعات ذكية مصر" } }, deps());
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.text).toContain("https://example.com/a");
      expect(result.source).toBe("https://example.com/a");
    }
  });

  it("refuses an empty query", async () => {
    const result = await runTool({ name: "search_web", input: { query: "  " } }, deps());
    expect(result).toEqual({ ok: false, name: "search_web", error: "missing_query" });
  });
});
