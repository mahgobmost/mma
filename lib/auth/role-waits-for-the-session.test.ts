// «مش عارف» مش «لأ» — third time this family cost a merchant her own store.
//
// The database was proven innocent: `memberships` held one row per new account, `role = owner`,
// `deleted_at = null`, and the policy let the person read her own row. The screen still showed `viewer`,
// the «إنشاء متجر» button stayed shut with «إنشاء متجر للمالك بس», and `/team` showed no role at all.
// `useTeamRole` asked `auth.getUser()`, which goes to the network and answers `null` for a moment after a
// signup or a reload — and its `null` was read as the final answer «viewer», with no retry and no listener
// for the session that landed a moment later.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CHECKING, roleForSession, roleFromRead } from "./role";

const source = readFileSync(join(process.cwd(), "lib/auth/role.ts"), "utf8");

describe("the role waits for the session", () => {
  it("reads the stored session and does not go to the network for it", async () => {
    let asked = 0;
    const answer = await roleForSession({
      session: async () => "u-owner",
      whoami: async () => {
        asked += 1;
        return null;
      },
      readMemberships: async () => ({ rows: [{ role: "owner" }] }),
    });
    expect(answer).toEqual({ role: "owner", status: "ready", loading: false, message: null });
    expect(asked).toBe(0);
  });

  it("takes the user the network answers with when the stored session is not written yet", async () => {
    const answer = await roleForSession({
      session: async () => null,
      whoami: async () => "u-late",
      readMemberships: async (uid) => ({ rows: uid === "u-late" ? [{ role: "owner" }] : [] }),
    });
    expect(answer.role).toBe("owner");
    expect(answer.status).toBe("ready");
  });

  it("answers «still checking» — not «viewer» — when neither source has a user yet", async () => {
    const answer = await roleForSession({ session: async () => null, whoami: async () => null, readMemberships: async () => ({ rows: [{ role: "owner" }] }) });
    expect(answer.role).toBeNull();
    expect(answer.loading).toBe(true);
    expect(answer.status).toBe("loading");
    expect(answer.message).toBe(CHECKING);
  });

  it("says the account is not on this store when the session is confirmed and there is no row", async () => {
    const answer = await roleForSession({ session: async () => "u-1", whoami: async () => null, readMemberships: async () => ({ rows: [] }) });
    expect(answer.role).toBe("viewer");
    expect(answer.status).toBe("no_rows");
    expect(answer.message).toContain("مفيش عضوية");
  });

  it("says the read failed instead of calling the person a viewer", () => {
    const answer = roleFromRead(null, { message: "permission denied" });
    expect(answer.role).toBe("viewer");
    expect(answer.status).toBe("error");
    expect(answer.message).toContain("مش قادر أقرا صلاحيتك");
    expect(answer.message).not.toContain("للمالك بس");
  });
});

describe("the hook", () => {
  it("asks the stored session and listens for the one that lands late", () => {
    expect(source).toContain("getSession()");
    expect(source).toContain("onAuthStateChange");
    // The old dead end: a missing user became the final role.
    expect(source).not.toContain("if (!uid) {\n        if (alive) setRole(\"viewer\");");
    expect(source).toContain("SESSION_WAIT_MS");
  });

  it("keeps the same four answers the screens already read", () => {
    for (const key of ["canManage", "canEdit", "loading", "role"]) expect(source).toContain(`${key}:`);
    // And the new ones, so a screen can say why the button is shut.
    expect(source).toContain("status: state.status");
    expect(source).toContain("message: state.message");
  });
});
