import { describe, expect, it } from "vitest";
import { ApiError, get, post } from "@/lib/api";
import { getDb } from "@/mocks/db";

async function signIn(email: string, code = "123456") {
  const r = await post<{ requires2fa: boolean }>("/auth/login", { email, password: "correct-horse-7" });
  if (r.requires2fa) await post("/auth/2fa/verify", { code });
}

describe("mock API business rules", () => {
  it("locks the locked account with 423", async () => {
    await expect(post("/auth/login", { email: "locked@sportsmedia.example", password: "x" })).rejects.toMatchObject({ status: 423 });
  });

  it("requires 2FA for approvers", async () => {
    const u = getDb().users.find((x) => x.role === "approver")!;
    const r = await post<{ requires2fa: boolean }>("/auth/login", { email: u.email, password: "correct-horse-7" });
    expect(r.requires2fa).toBe(true);
    await expect(get("/me")).rejects.toBeInstanceOf(ApiError);
  });

  it("pause-all needs the PAUSE word and a permitted role", async () => {
    const approver = getDb().users.find((x) => x.role === "approver")!;
    await signIn(approver.email);
    await expect(post("/publishing/pause", { reason: "Other", confirm: "pause?" })).rejects.toMatchObject({ status: 422 });
    await post("/publishing/pause", { reason: "Other", confirm: "PAUSE" });
    expect(getDb().publishing.globalPaused).toBe(true);
  });

  it("editors get 403 when pausing", async () => {
    const editor = getDb().users.find((x) => x.role === "editor")!;
    await signIn(editor.email);
    await expect(post("/publishing/pause", { reason: "Other", confirm: "PAUSE" })).rejects.toMatchObject({ status: 403 });
  });

  it("never auto-retries unknown deliveries", async () => {
    const approver = getDb().users.find((x) => x.role === "approver")!;
    await signIn(approver.email);
    const unknown = getDb().jobs.filter((j) => j.status === "unknown").map((j) => j.id);
    expect(unknown.length).toBeGreaterThan(0);
    await get("/deliveries");
    for (const id of unknown) expect(getDb().jobs.find((j) => j.id === id)!.status).toBe("unknown");
  });
});
