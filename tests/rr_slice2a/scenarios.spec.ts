import { randomUUID } from "node:crypto";
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import {
  call,
  guest,
  participantDatabase,
  players,
  schedule,
  seats,
  seed,
  snapshot,
} from "./harness";

let db: PGlite;
beforeAll(async () => {
  db = await participantDatabase();
}, 30000);
afterAll(async () => {
  await db?.close();
});
beforeEach(async () => {
  await seed(db);
});

const rows = async () =>
  (
    await db.query(
      "SELECT * FROM round_robin_schedule ORDER BY supersedes_schedule_id NULLS FIRST"
    )
  ).rows;
const counted = async () =>
  (await db.query("SELECT id FROM round_robin_schedule_counted")).rows;
it("denies anonymous callers and signed-in non-organizers", async () => {
  const before = await snapshot(db);
  await expect(call(db, { actor: null })).rejects.toMatchObject({
    code: "42501",
  });
  await expect(call(db, { actor: players[1] })).rejects.toThrow(
    "not_authorized"
  );
  expect(await snapshot(db)).toEqual(before);
});
it("rejects an unknown action", async () => {
  await expect(call(db, { action: "bogus" })).rejects.toThrow("invalid_action");
});
it("previews repairs without writing schedule, roster, audit or request data", async () => {
  await schedule(db, 2);
  const before = await snapshot(db);
  expect(await call(db, { preview: true })).toMatchObject({
    preview: true,
    schedule_version: 0,
    plan: { ok: true },
  });
  expect(await snapshot(db)).toEqual(before);
});
it("replays a completed request exactly once", async () => {
  const request = randomUUID();
  const result = await call(db, { request });
  expect(result.schedule_version).toBe(1);
  const after = await snapshot(db);
  expect(await call(db, { request })).toEqual(result);
  expect(await snapshot(db)).toEqual(after);
});
it("rejects a request id reused with different inputs", async () => {
  const request = randomUUID();
  await call(db, { request });
  await expect(call(db, { request, action: "injure" })).rejects.toThrow(
    "idempotency_conflict"
  );
});
it("rejects a stale schedule version", async () => {
  await expect(call(db, { version: -1 })).rejects.toThrow("stale_version");
});
it("finish_and_record preserves the scored match and locks it into standings", async () => {
  const id = await schedule(db, 1, true);
  await call(db, { resolution: "finish_and_record" });
  expect(await rows()).toMatchObject([
    {
      id,
      locked_at: expect.any(Date),
      team1_score: 11,
      team2_score: 7,
      a1_player_id: players[0],
    },
  ]);
  expect(await counted()).toEqual([{ id }]);
});
it("abandon keeps an uncounted historical row", async () => {
  const id = await schedule(db);
  await call(db, { resolution: "abandon" });
  expect(await rows()).toMatchObject([
    {
      id,
      abandoned: true,
      voided_at: expect.any(Date),
      a1_player_id: players[0],
    },
  ]);
  expect(await counted()).toEqual([]);
});
it("restart_with_substitute links both ends of the chain and uses the chosen player", async () => {
  const id = await schedule(db);
  await call(db, { resolution: "restart_with_substitute", substitute: 4 });
  const history = await rows();
  expect(history).toHaveLength(2);
  expect(history).toMatchObject([
    {
      id,
      abandoned: true,
      superseded_by_schedule_id: history[1].id,
      a1_player_id: players[0],
    },
    {
      supersedes_schedule_id: id,
      a1_player_id: players[4],
      team1_score: null,
      voided_at: null,
    },
  ]);
});
it("rejects a replacement already playing on the court", async () => {
  await schedule(db, 2);
  const before = await snapshot(db);
  await expect(call(db, { action: "replace", substitute: 1 })).rejects.toThrow(
    "duplicate_participant_identity"
  );
  expect(await snapshot(db)).toEqual(before);
});
it("rejects an invalid guest gender", async () => {
  await expect(
    call(db, { action: "replace", substitute: 5, gender: "invalid" })
  ).rejects.toThrow("guest_gender_invalid");
});
it("swaps the guest into the actual seat, disables ratings and audits the change", async () => {
  const id = await schedule(db, 2);
  await call(db, { action: "replace", substitute: 5 });
  expect(await rows()).toMatchObject([
    { id, a1_player_id: null, a1_guest_id: guest, a2_player_id: players[1] },
  ]);
  expect(
    (await db.query("SELECT rating_eligible FROM round_robin_events")).rows
  ).toEqual([{ rating_eligible: false }]);
  expect(
    (
      await db.query(
        "SELECT changes FROM round_robin_audit WHERE change_type='rating_eligibility_change'"
      )
    ).rows
  ).toMatchObject([
    {
      changes: {
        before: true,
        after: false,
        substitute_participant_id: seats[5],
      },
    },
  ]);
});
it("rejects restoring a player whose replacement remains active", async () => {
  await db.query(
    "UPDATE round_robin_players SET status='injured',replacement_participant_id=$1 WHERE id=$2",
    [seats[4], seats[0]]
  );
  await expect(call(db, { action: "restore" })).rejects.toThrow(
    "restore_replacement_conflict"
  );
});
it("restores without inventing games when no future rounds remain", async () => {
  await db.query(
    "UPDATE round_robin_players SET status='withdrawn' WHERE id=$1",
    [seats[0]]
  );
  const response = await call(db, { action: "restore" });
  expect(response.plan.regen?.reason).toBe("no_future_rounds");
  expect(
    (
      await db.query(
        "SELECT active,status FROM round_robin_players WHERE id=$1",
        [seats[0]]
      )
    ).rows
  ).toEqual([{ active: true, status: "active" }]);
  expect(await rows()).toEqual([]);
});
it("requests reoptimization without writing anything", async () => {
  const before = await snapshot(db);
  expect(
    (await call(db, { mode: "reoptimize", preview: true })).plan.code
  ).toBe("reoptimization_required");
  await expect(call(db, { mode: "reoptimize" })).rejects.toMatchObject({
    message: "planner_failed",
    detail: expect.stringContaining("reoptimization_required"),
  });
  expect(await snapshot(db)).toEqual(before);
});
it("counts only scored, canonical, non-bye matches", async () => {
  const id = await schedule(db, 1, true);
  for (const [index, set] of [
    "voided_at=now()",
    "abandoned=true",
    "superseded_by_schedule_id=$2",
    "is_bye=true",
    "team1_score=null",
  ].entries()) {
    const row = await schedule(db, index + 2, true);
    await db.query(
      `UPDATE round_robin_schedule SET ${set} WHERE id=$1`,
      index === 2 ? [row, id] : [row]
    );
  }
  expect(await counted()).toEqual([{ id }]);
});
it("blocks a different caller from replaying a completed request", async () => {
  const request = randomUUID();
  await call(db, { request });
  await expect(call(db, { request, actor: players[1] })).rejects.toThrow(
    "not_authorized"
  );
});
it("restarts with a guest without leaving an empty seat or a rated match", async () => {
  await schedule(db);
  const result = await call(db, {
    action: "injure",
    resolution: "restart_with_substitute",
    substitute: 5,
  });
  expect(result).toMatchObject({
    rating_eligibility_change: { before: true, after: false },
  });
  expect((await rows())[1]).toMatchObject({
    a1_player_id: null,
    a1_guest_id: guest,
    b1_player_id: players[2],
  });
  await expect(call(db, { action: "restore" })).rejects.toThrow(
    "restore_replacement_conflict"
  );
});
it("does not abandon a locked result", async () => {
  await schedule(db, 1, true);
  await db.exec("UPDATE round_robin_schedule SET locked_at=now()");
  const before = await snapshot(db);
  await expect(call(db, { resolution: "abandon" })).rejects.toThrow(
    "match_locked"
  );
  expect(await snapshot(db)).toEqual(before);
});
it("rolls back a stale externally planned change to a scored court", async () => {
  const id = await schedule(db, 2, true);
  const before = await snapshot(db);
  await expect(
    call(db, {
      plan: {
        ok: true,
        action: "withdraw",
        plan: [
          {
            op: "swap_identity",
            schedule_id: id,
            from_profile_id: players[0],
            to_profile_id: players[4],
          },
        ],
      },
    })
  ).rejects.toThrow("stale_version");
  expect(await snapshot(db)).toEqual(before);
});
it("requests a fresh plan when every player is already on court next round", async () => {
  await schedule(db, 2);
  await db.query(
    "UPDATE round_robin_players SET status='removed' WHERE id IN ($1,$2)",
    [seats[4], seats[5]]
  );
  const before = await snapshot(db);
  expect((await call(db, { preview: true })).plan.code).toBe(
    "reoptimization_required"
  );
  expect(await snapshot(db)).toEqual(before);
});
