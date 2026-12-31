// The server fetches a URL someone typed — so it only fetches public ones.
//
// The domain check answered anyone, with no session, and fetched whatever host was in the query string.
// `169.254.169.254` is the cloud metadata service and answers with credentials; `localhost:5432` is a
// database; a name ending in `.internal` is a machine on the same network. None of them is a shop.
import { describe, expect, it } from "vitest";
import { isPrivateHost, publicUrl } from "@/lib/api/safe-fetch";

describe("what the server may fetch", () => {
  it("refuses the addresses that reach the machine it runs on", () => {
    for (const host of ["localhost", "127.0.0.1", "169.254.169.254", "10.0.0.5", "192.168.1.1", "172.20.0.1", "::1", "[::1]", "db.internal", "printer.local"]) {
      expect(isPrivateHost(host), host).toBe(true);
    }
  });

  it("allows a public name", () => {
    expect(isPrivateHost("mahgobmost.workers.dev")).toBe(false);
    expect(isPrivateHost("shop.example.com")).toBe(false);
  });

  it("refuses a port that is not a website", () => {
    expect(publicUrl("https://example.com:5432/")).toBeNull();
    expect(publicUrl("https://example.com:8443/")).toBeNull();
    expect(publicUrl("https://example.com:443/")).not.toBeNull();
  });

  it("refuses anything that is not http(s), and any credentials in the URL", () => {
    expect(publicUrl("file:///etc/passwd")).toBeNull();
    expect(publicUrl("http://user:pass@example.com/")).toBeNull();
    expect(publicUrl("not a url")).toBeNull();
  });

  it("the route asks who is calling before it fetches anything", () => {
    const source = require("node:fs").readFileSync(require("node:path").join(process.cwd(), "app/api/domains/check/route.ts"), "utf8");
    expect(source).toContain("auth.getUser()");
    expect(source.indexOf("getUser()")).toBeLessThan(source.indexOf("safeFetch("));
    expect(source).toContain("publicUrl(");
  });
});
