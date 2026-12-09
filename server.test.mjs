import assert from "node:assert/strict";
import { test } from "node:test";
import { triage } from "./server.mjs";

test("returns manual review when AI times out", async () => {
  const startedAt = Date.now();
  const response = await triage({ text: "Где доставка? [timeout]" });

  assert.deepEqual(response, {
    statusCode: 200,
    body: { status: "manual_review", topic: null, draft: null },
  });
  assert.ok(Date.now() - startedAt < 1_000, "request must not wait for the full mock delay");
});

test("rejects empty input", async () => {
  assert.deepEqual(await triage({ text: "   " }), {
    statusCode: 400,
    body: { status: "invalid_input" },
  });
});
