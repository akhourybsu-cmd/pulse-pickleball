import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";

const edge = vi.hoisted(() => ({ serve: vi.fn(), createClient: vi.fn(), insert: vi.fn() }));
vi.mock("https://deno.land/std@0.190.0/http/server.ts", () => ({ serve: edge.serve }));
vi.mock("https://esm.sh/@supabase/supabase-js@2.50.0", () => ({ createClient: edge.createClient }));

const config: Record<string, string> = {
  SUPABASE_URL: "https://example.test",
  SUPABASE_SERVICE_ROLE_KEY: "local-worker",
  SUPABASE_SECRET_KEYS: JSON.stringify({ current: "sb_secret_fixture" }),
};
const message = { type: "checkin_reminder", title: "Check in", message: "Court 3" };
const trusted = { Authorization: "Bearer local-worker" };
let run: (request: Request) => Promise<Response>;
beforeAll(async () => {
  await import("../../supabase/functions/send-tournament-notification/index");
  run = edge.serve.mock.calls[0][0];
});
beforeEach(() => {
  vi.stubGlobal("Deno", { env: { get: (key: string) => config[key] } });
  edge.createClient.mockReset().mockReturnValue({
    from: (table: string) => {
      expect(table).toBe("user_notifications");
      return { insert: edge.insert };
    },
  });
  edge.insert.mockReset().mockImplementation((rows: unknown[]) => ({
    select: async () => ({ data: rows, error: null }),
  }));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function post(body: unknown, headers: Record<string, string>) {
  return run(new Request("https://example.test/notify", {
    method: "POST", headers, body: JSON.stringify(body),
  }));
}

it("rejects untrusted callers before parsing the payload or creating a database client", async () => {
  for (const token of ["", "Bearer player", "Bearer anon"]) {
    const request = new Request("https://example.test/notify", {
      method: "POST", headers: { Authorization: token }, body: "invalid",
    });
    expect((await run(request)).status).toBe(401);
    expect(request.bodyUsed).toBe(false);
  }
  expect(edge.createClient).not.toHaveBeenCalled();
});

it("keeps preflight open and rejects non-POST requests without sending anything", async () => {
  expect((await run(new Request("https://example.test", { method: "OPTIONS" }))).status).toBe(200);
  expect((await run(new Request("https://example.test", { headers: trusted }))).status).toBe(405);
  expect(edge.createClient).not.toHaveBeenCalled();
});

it("rejects missing messages and malformed recipient lists before writing", async () => {
  for (const body of [null, {}, message, { ...message, userIds: "player" }, { ...message, userIds: [""] }]) {
    expect((await post(body, trusted)).status).toBe(400);
  }
  expect(edge.createClient).not.toHaveBeenCalled();
});

it("delivers once per recipient and reports unsupported email without claiming it was sent", async () => {
  const response = await post({
    ...message, userId: "a", userIds: ["a", "b", "b"], tournamentId: "t", sendEmail: true,
  }, trusted);
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({
    count: 2, emailStatus: "unsupported",
    notifications: [
      { user_id: "a", link: "/tournament/t", priority: "urgent" },
      { user_id: "b", metadata: { tournament_id: "t" } },
    ],
  });
  expect(edge.insert).toHaveBeenCalledTimes(1);
});

it("accepts a configured managed server key for an in-app notification", async () => {
  const response = await post({ ...message, userId: "a" }, { apikey: "sb_secret_fixture" });
  expect(await response.json()).toMatchObject({ success: true, count: 1, emailStatus: "not_requested" });
});

it("reports storage failure without exposing internal details", async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  edge.insert.mockReturnValue({ select: async () => ({ error: { message: "private database details" } }) });
  const response = await post({ ...message, userId: "a" }, trusted);
  expect(response.status).toBe(500);
  expect(await response.json()).toEqual({ error: "Unable to create notifications" });
});
