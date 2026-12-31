// Ensure automated tests run safely against synthetic in-memory seed data
delete process.env.NEXT_PUBLIC_SUPABASE_URL;
delete process.env.SUPABASE_SERVICE_ROLE_KEY;

import test from "node:test";
import assert from "node:assert/strict";

import { before, measure, suggest } from "./src/lib/logic.js";
import { createSeedState } from "./src/lib/seedData.js";
import { resetMemoryStore } from "./src/lib/store.js";

import { POST as loginPost } from "./src/app/api/login/route.js";
import { POST as timingsPost } from "./src/app/api/timings/route.js";
import { GET as linesGet, POST as linesPost } from "./src/app/api/lines/route.js";
import { GET as lineByIdGet } from "./src/app/api/lines/[id]/route.js";
import { PUT as setupPut } from "./src/app/api/lines/[id]/setup/route.js";
import { PUT as attendancePut } from "./src/app/api/lines/[id]/attendance/route.js";
import { POST as planPost } from "./src/app/api/lines/[id]/plan/route.js";
import { PATCH as planPatch } from "./src/app/api/plans/[id]/route.js";

const demoLine = () => createSeedState().lines[0];

const jsonReq = (url, method, body, token) =>
  new Request(url, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

const ctx = (id) => ({ params: Promise.resolve({ id: String(id) }) });

async function loginAs(role) {
  const res = await loginPost(
    jsonReq("http://localhost/api/login", "POST", {
      email: `${role}@demo.test`,
      password: "demo123",
    })
  );
  assert.equal(res.status, 200);
  const data = await res.json();
  return data.token;
}

test("worked example: 60 pieces before, 80 after", () => {
  const line = demoLine();
  assert.equal(before(line).capacity, 60);
  const m = measure(line, suggest(line).stations);
  assert.equal(m.capacity, 80);
  assert.equal(m.balance, 77.8);
});

test("absent operator is not assigned and adjacent steps combine", () => {
  const line = demoLine();
  line.operators[4].present = false; // OP-05 absent
  const plan = suggest(line);
  assert.ok(plan.stations.every((s) => !s.operators.includes(5)));
  assert.deepEqual(plan.missing, []);
});

test("missing skill gives a clear warning", () => {
  const line = demoLine();
  line.operators[0].present = false; // OP-01 absent (only Collar operator)
  assert.deepEqual(suggest(line).missing, ["Collar"]);
});

test("API: unauthenticated requests return 401 and roles are enforced", async () => {
  resetMemoryStore();
  const unauthRes = await linesGet(jsonReq("http://localhost/api/lines", "GET"));
  assert.equal(unauthRes.status, 401);

  const timerToken = await loginAs("timer");
  const supervisorToken = await loginAs("supervisor");

  // Bad timings rejected with 400
  for (const seconds of [0, -5]) {
    const badTiming = await timingsPost(
      jsonReq(
        "http://localhost/api/timings",
        "POST",
        { lineId: 1, operationId: 1, operatorId: 1, seconds },
        timerToken
      )
    );
    assert.equal(badTiming.status, 400);
  }

  // Wrong role blocked with 403
  const forbiddenCreateLine = await linesPost(
    jsonReq("http://localhost/api/lines", "POST", { name: "x" }, timerToken)
  );
  assert.equal(forbiddenCreateLine.status, 403);

  const forbiddenSetup = await setupPut(
    jsonReq(
      "http://localhost/api/lines/1/setup",
      "PUT",
      { hours: 8, rating: 100, allowance: 0, operations: [], operators: [] },
      supervisorToken
    ),
    ctx(1)
  );
  assert.equal(forbiddenSetup.status, 403);
});

test("API: supervisor attendance, replanning, and plan acceptance flow", async () => {
  resetMemoryStore();
  const supervisorToken = await loginAs("supervisor");

  const lineRes = await lineByIdGet(
    jsonReq("http://localhost/api/lines/1", "GET", undefined, supervisorToken),
    ctx(1)
  );
  assert.equal(lineRes.status, 200);

  // Mark OP-05 absent (keep 1, 2, 3, 4, 6)
  const attRes = await attendancePut(
    jsonReq(
      "http://localhost/api/lines/1/attendance",
      "PUT",
      { present: [1, 2, 3, 4, 6] },
      supervisorToken
    ),
    ctx(1)
  );
  assert.equal(attRes.status, 200);

  const planRes = await planPost(
    jsonReq(
      "http://localhost/api/lines/1/plan",
      "POST",
      { target: 600 },
      supervisorToken
    ),
    ctx(1)
  );
  assert.equal(planRes.status, 200);
  const plan = await planRes.json();
  assert.deepEqual(plan.missing, []);
  assert.ok(plan.after.capacity > 0);

  const acceptRes = await planPatch(
    jsonReq(
      `http://localhost/api/plans/${plan.planId}`,
      "PATCH",
      { status: "accepted" },
      supervisorToken
    ),
    ctx(plan.planId)
  );
  assert.equal(acceptRes.status, 200);
  const accepted = await acceptRes.json();
  assert.equal(accepted.ok, true);
  assert.equal(accepted.capacity, plan.after.capacity);
});
