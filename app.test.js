// Ensure automated tests run safely against synthetic in-memory seed data
delete process.env.NEXT_PUBLIC_SUPABASE_URL;
delete process.env.SUPABASE_SERVICE_ROLE_KEY;

import test from "node:test";
import assert from "node:assert/strict";

import { before, measure, suggest, valid } from "./src/lib/logic.js";
import { createSeedState } from "./src/lib/seedData.js";
import { resetMemoryStore } from "./src/lib/store.js";

import { GET as healthGet } from "./src/app/api/health/route.js";
import { POST as demoResetPost } from "./src/app/api/demo/reset/route.js";
import { POST as loginPost } from "./src/app/api/login/route.js";
import { GET as timingsGet, POST as timingsPost } from "./src/app/api/timings/route.js";
import { DELETE as timingDelete } from "./src/app/api/timings/[id]/route.js";
import { GET as usersGet, POST as usersPost } from "./src/app/api/users/route.js";
import { DELETE as userDelete } from "./src/app/api/users/[id]/route.js";
import { GET as linesGet, POST as linesPost } from "./src/app/api/lines/route.js";
import {
  DELETE as lineDelete,
  GET as lineByIdGet,
  PATCH as linePatch,
} from "./src/app/api/lines/[id]/route.js";
import { GET as linePlansGet } from "./src/app/api/lines/[id]/plans/route.js";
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

test("API: health check and admin-only demo reset work", async () => {
  resetMemoryStore();
  const healthRes = await healthGet();
  assert.equal(healthRes.status, 200);
  assert.deepEqual(await healthRes.json(), {
    ok: true,
    storage: "memory",
    dbReachable: true,
  });

  const adminToken = await loginAs("admin");
  const supervisorToken = await loginAs("supervisor");

  // Supervisor cannot reset demo data
  const forbiddenReset = await demoResetPost(
    jsonReq("http://localhost/api/demo/reset", "POST", undefined, supervisorToken)
  );
  assert.equal(forbiddenReset.status, 403);

  // Mutate line 1 attendance, then reset via admin
  await attendancePut(
    jsonReq(
      "http://localhost/api/lines/1/attendance",
      "PUT",
      { present: [1] },
      supervisorToken
    ),
    ctx(1)
  );

  const resetRes = await demoResetPost(
    jsonReq("http://localhost/api/demo/reset", "POST", undefined, adminToken)
  );
  assert.equal(resetRes.status, 200);

  const lineRes = await lineByIdGet(
    jsonReq("http://localhost/api/lines/1", "GET", undefined, supervisorToken),
    ctx(1)
  );
  const line = await lineRes.json();
  assert.equal(line.operators.filter((p) => p.present).length, 6);
  assert.equal(line.operations.length, 5);
});

test("API: plan persistence/history, valid() stale-op guard, timing undo, and admin line/user management", async () => {
  resetMemoryStore();
  const adminToken = await loginAs("admin");
  const supervisorToken = await loginAs("supervisor");
  const timerToken = await loginAs("timer");

  // 1. valid() safely returns false on deleted/unknown operation ID
  const line = demoLine();
  assert.equal(valid(line, [{ ops: [999], operators: [1] }]), false);

  // 2. Plan persistence & history via GET /api/lines/1/plans
  const pRes = await planPost(
    jsonReq("http://localhost/api/lines/1/plan", "POST", { target: 600 }, supervisorToken),
    ctx(1)
  );
  const createdPlan = await pRes.json();
  await planPatch(
    jsonReq(`http://localhost/api/plans/${createdPlan.planId}`, "PATCH", { status: "accepted" }, supervisorToken),
    ctx(createdPlan.planId)
  );
  const historyRes = await linePlansGet(
    jsonReq("http://localhost/api/lines/1/plans", "GET", undefined, adminToken),
    ctx(1)
  );
  assert.equal(historyRes.status, 200);
  const historyData = await historyRes.json();
  assert.equal(historyData.activePlan.planId, createdPlan.planId);
  assert.equal(historyData.plans.length, 1);

  // 3. Timing log & undo
  const tSave = await timingsPost(
    jsonReq("http://localhost/api/timings", "POST", { lineId: 1, operationId: 1, operatorId: 1, seconds: 90 }, timerToken)
  );
  assert.equal(tSave.status, 200);
  const savedTiming = (await tSave.json()).timing;

  const supListTimings = await timingsGet(
    jsonReq("http://localhost/api/timings?lineId=1", "GET", undefined, supervisorToken)
  );
  assert.equal(supListTimings.status, 403);

  const timerList = await timingsGet(
    jsonReq("http://localhost/api/timings?lineId=1", "GET", undefined, timerToken)
  );
  assert.equal((await timerList.json()).timings.length, 1);

  const tDel = await timingDelete(
    jsonReq(`http://localhost/api/timings/${savedTiming.id}`, "DELETE", undefined, timerToken),
    ctx(savedTiming.id)
  );
  assert.equal(tDel.status, 200);

  const lineAfterUndo = await (
    await lineByIdGet(jsonReq("http://localhost/api/lines/1", "GET", undefined, timerToken), ctx(1))
  ).json();
  assert.equal(lineAfterUndo.operations[0].seconds, 30);

  // 4. Admin line rename & delete + last-line protection
  assert.equal(
    (await lineDelete(jsonReq("http://localhost/api/lines/1", "DELETE", undefined, adminToken), ctx(1))).status,
    400
  );
  const newLineRes = await linesPost(
    jsonReq("http://localhost/api/lines", "POST", { name: "Trouser Line" }, adminToken)
  );
  const newLineId = (await newLineRes.json()).id;
  assert.equal(
    (await linePatch(jsonReq(`http://localhost/api/lines/${newLineId}`, "PATCH", { name: "Denim Line" }, adminToken), ctx(newLineId))).status,
    200
  );
  assert.equal(
    (await lineDelete(jsonReq(`http://localhost/api/lines/${newLineId}`, "DELETE", undefined, adminToken), ctx(newLineId))).status,
    200
  );

  // 5. Admin user create/delete + self-delete block
  assert.equal(
    (await userDelete(jsonReq("http://localhost/api/users/1", "DELETE", undefined, adminToken), ctx(1))).status,
    400
  );
  assert.equal(
    (
      await usersPost(
        jsonReq(
          "http://localhost/api/users",
          "POST",
          { name: "New Sup", email: "new@demo.test", password: "password123", role: "supervisor" },
          adminToken
        )
      )
    ).status,
    200
  );
  const users = await (await usersGet(jsonReq("http://localhost/api/users", "GET", undefined, adminToken))).json();
  const createdUser = users.find((u) => u.email === "new@demo.test");
  assert.ok(createdUser);
  assert.equal(
    (await userDelete(jsonReq(`http://localhost/api/users/${createdUser.id}`, "DELETE", undefined, adminToken), ctx(createdUser.id))).status,
    200
  );
});
