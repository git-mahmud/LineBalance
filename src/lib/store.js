import { createClient } from "@supabase/supabase-js";
import { avg } from "./logic.js";
import { createSeedState } from "./seedData.js";

let memState = null;
let supabaseClient = null;

export function getStorageMode() {
  return process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.SUPABASE_SERVICE_ROLE_KEY
    ? "supabase"
    : "memory";
}

function getSupabase() {
  if (!supabaseClient) {
    supabaseClient = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.SUPABASE_SERVICE_ROLE_KEY,
      { auth: { persistSession: false, autoRefreshToken: false } }
    );
  }
  return supabaseClient;
}

function getMem() {
  if (!memState) memState = createSeedState();
  return memState;
}

export function resetMemoryStore() {
  memState = createSeedState();
}

export async function checkHealth() {
  const storage = getStorageMode();
  if (storage === "memory") {
    return { ok: true, storage, dbReachable: true };
  }
  try {
    const db = getSupabase();
    const res = await db.from("lines").select("id").limit(1);
    if (res.error) {
      console.error("[Supabase health error]", res.error);
      return { ok: false, storage, dbReachable: false };
    }
    return { ok: true, storage, dbReachable: true };
  } catch (err) {
    console.error("[Supabase health exception]", err);
    return { ok: false, storage, dbReachable: false };
  }
}

export async function resetDemoLine() {
  const seed = createSeedState().lines[0];
  if (getStorageMode() === "memory") {
    const state = getMem();
    const idx = state.lines.findIndex((l) => l.id === 1);
    if (idx >= 0) {
      state.lines[idx] = structuredClone(seed);
    } else {
      state.lines.unshift(structuredClone(seed));
    }
    state.plans = state.plans.filter((p) => p.lineId !== 1);
    state.timings = state.timings.filter((t) => t.lineId !== 1);
    return { id: 1 };
  }

  const db = getSupabase();
  check(
    await db.from("lines").upsert(
      {
        id: 1,
        name: seed.name,
        hours: seed.hours,
        target: seed.target,
        rating: seed.rating,
        allowance: seed.allowance,
      },
      { onConflict: "id" }
    ),
    "resetDemoLine:upsertLine"
  );

  check(
    await db.from("plans").delete().eq("line_id", 1),
    "resetDemoLine:deletePlans"
  );
  check(
    await db.from("timings").delete().eq("line_id", 1),
    "resetDemoLine:deleteTimings"
  );
  check(
    await db.from("operators").delete().eq("line_id", 1),
    "resetDemoLine:deleteOperators"
  );
  check(
    await db.from("operations").delete().eq("line_id", 1),
    "resetDemoLine:deleteOperations"
  );

  const insertedOps = check(
    await db
      .from("operations")
      .insert(
        seed.operations.map((o, seqOrder) => ({
          line_id: 1,
          seq_order: seqOrder,
          name: o.name,
          machine: o.machine,
          machines: o.machines,
        }))
      )
      .select("id, seq_order")
      .order("seq_order", { ascending: true }),
    "resetDemoLine:insertOps"
  );

  const insertedOperators = check(
    await db
      .from("operators")
      .insert(
        seed.operators.map((p) => ({
          line_id: 1,
          code: p.code,
          present: p.present,
        }))
      )
      .select("id, code")
      .order("id", { ascending: true }),
    "resetDemoLine:insertOperators"
  );

  const opIdByIdx = new Map(insertedOps.map((o, idx) => [idx + 1, o.id]));
  const operatorIdByCode = new Map(
    insertedOperators.map((p) => [p.code, p.id])
  );

  const skillRows = [];
  for (const p of seed.operators) {
    const realOpId = operatorIdByCode.get(p.code);
    p.skills.forEach((seedOpId, skillOrder) => {
      const realOperationId = opIdByIdx.get(seedOpId);
      if (realOpId && realOperationId) {
        skillRows.push({
          operator_id: realOpId,
          operation_id: realOperationId,
          skill_order: skillOrder,
        });
      }
    });
  }
  if (skillRows.length) {
    check(
      await db.from("operator_skills").insert(skillRows),
      "resetDemoLine:insertSkills"
    );
  }

  const timingRows = [];
  seed.operations.forEach((o, idx) => {
    const realOperationId = opIdByIdx.get(idx + 1);
    const firstOperatorId = insertedOperators[idx]?.id || null;
    for (const s of o.samples) {
      timingRows.push({
        line_id: 1,
        operation_id: realOperationId,
        operator_id: firstOperatorId,
        seconds: s,
        recorded_by: "reset",
      });
    }
  });
  if (timingRows.length) {
    check(
      await db.from("timings").insert(timingRows),
      "resetDemoLine:insertTimings"
    );
  }

  return { id: 1 };
}

function check(res, context) {
  if (res.error) {
    console.error(`[Supabase error: ${context}]`, res.error);
    throw new Error(`Database operation failed (${context}).`);
  }
  return res.data;
}

export async function getUserByEmail(email) {
  const normalized = String(email || "").trim().toLowerCase();
  if (getStorageMode() === "memory") {
    return getMem().users.find((u) => u.email.toLowerCase() === normalized) || null;
  }
  const db = getSupabase();
  const res = await db
    .from("app_users")
    .select("id, name, email, role, password_hash")
    .eq("email", normalized)
    .maybeSingle();
  const row = check(res, "getUserByEmail");
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    passwordHash: row.password_hash,
  };
}

export async function listUsers() {
  if (getStorageMode() === "memory") {
    return getMem().users.map(({ passwordHash: _ph, ...u }) => u);
  }
  const db = getSupabase();
  const res = await db
    .from("app_users")
    .select("id, name, email, role")
    .order("id", { ascending: true });
  return check(res, "listUsers");
}

export async function createUser({ name, email, passwordHash, role }) {
  const normalized = String(email || "").trim().toLowerCase();
  if (getStorageMode() === "memory") {
    const state = getMem();
    if (state.users.some((u) => u.email.toLowerCase() === normalized)) {
      return { duplicate: true };
    }
    state.users.push({
      id: state.users.length + 1,
      name,
      email: normalized,
      role,
      passwordHash,
    });
    return { ok: true };
  }
  const db = getSupabase();
  const existing = await getUserByEmail(normalized);
  if (existing) return { duplicate: true };
  const res = await db
    .from("app_users")
    .insert({ name, email: normalized, password_hash: passwordHash, role });
  check(res, "createUser");
  return { ok: true };
}

export async function deleteUser(userId, requesterEmail) {
  const id = Number(userId);
  if (!Number.isInteger(id) || id <= 0) return { notFound: true };
  if (getStorageMode() === "memory") {
    const state = getMem();
    const idx = state.users.findIndex((u) => u.id === id);
    if (idx < 0) return { notFound: true };
    if (
      state.users[idx].email.toLowerCase() ===
      String(requesterEmail || "").toLowerCase()
    ) {
      return { selfDelete: true };
    }
    state.users.splice(idx, 1);
    return { ok: true };
  }
  const db = getSupabase();
  const row = check(
    await db
      .from("app_users")
      .select("id, email")
      .eq("id", id)
      .maybeSingle(),
    "deleteUser:lookup"
  );
  if (!row) return { notFound: true };
  if (row.email.toLowerCase() === String(requesterEmail || "").toLowerCase()) {
    return { selfDelete: true };
  }
  check(
    await db.from("app_users").delete().eq("id", id),
    "deleteUser:delete"
  );
  return { ok: true };
}

export async function listLines() {
  if (getStorageMode() === "memory") {
    return getMem().lines.map(({ id, name }) => ({ id, name }));
  }
  const db = getSupabase();
  const res = await db
    .from("lines")
    .select("id, name")
    .order("id", { ascending: true });
  return check(res, "listLines");
}

export async function getLine(lineId) {
  const id = Number(lineId);
  if (!Number.isInteger(id) || id <= 0) return null;

  if (getStorageMode() === "memory") {
    const line = getMem().lines.find((l) => l.id === id);
    return line ? structuredClone(line) : null;
  }

  const db = getSupabase();
  const lineRow = check(
    await db.from("lines").select("*").eq("id", id).maybeSingle(),
    "getLine:line"
  );
  if (!lineRow) return null;

  const ops = check(
    await db
      .from("operations")
      .select("id, seq_order, name, machine, machines")
      .eq("line_id", id)
      .order("seq_order", { ascending: true })
      .order("id", { ascending: true }),
    "getLine:operations"
  );

  const operators = check(
    await db
      .from("operators")
      .select("id, code, present")
      .eq("line_id", id)
      .order("id", { ascending: true }),
    "getLine:operators"
  );

  const opIds = ops.map((o) => o.id);
  const operatorIds = operators.map((p) => p.id);

  const timings = opIds.length
    ? check(
        await db
          .from("timings")
          .select("operation_id, seconds")
          .eq("line_id", id)
          .order("id", { ascending: true }),
        "getLine:timings"
      )
    : [];

  const skills = operatorIds.length
    ? check(
        await db
          .from("operator_skills")
          .select("operator_id, operation_id, skill_order")
          .in("operator_id", operatorIds)
          .order("skill_order", { ascending: true }),
        "getLine:skills"
      )
    : [];

  const samplesByOp = new Map();
  for (const t of timings) {
    const list = samplesByOp.get(t.operation_id) || [];
    list.push(Number(t.seconds));
    samplesByOp.set(t.operation_id, list);
  }

  const skillsByOperator = new Map();
  for (const s of skills) {
    const list = skillsByOperator.get(s.operator_id) || [];
    list.push(s.operation_id);
    skillsByOperator.set(s.operator_id, list);
  }

  return {
    id: lineRow.id,
    name: lineRow.name,
    hours: Number(lineRow.hours),
    target: Number(lineRow.target),
    rating: Number(lineRow.rating),
    allowance: Number(lineRow.allowance),
    operations: ops.map((o) => ({
      id: o.id,
      name: o.name,
      machine: o.machine,
      machines: Number(o.machines),
      samples: samplesByOp.get(o.id) || [],
    })),
    operators: operators.map((p) => ({
      id: p.id,
      code: p.code,
      present: Boolean(p.present),
      skills: skillsByOperator.get(p.id) || [],
    })),
  };
}

export async function createLine({ name }) {
  if (getStorageMode() === "memory") {
    const state = getMem();
    const id = Math.max(0, ...state.lines.map((l) => l.id)) + 1;
    state.lines.push({
      id,
      name,
      hours: 8,
      target: 400,
      rating: 100,
      allowance: 0,
      operations: [],
      operators: [],
    });
    return { id };
  }
  const db = getSupabase();
  const row = check(
    await db
      .from("lines")
      .insert({ name, hours: 8, target: 400, rating: 100, allowance: 0 })
      .select("id")
      .single(),
    "createLine"
  );
  return { id: row.id };
}

export async function renameLine(lineId, name) {
  const id = Number(lineId);
  if (getStorageMode() === "memory") {
    const line = getMem().lines.find((l) => l.id === id);
    if (!line) return false;
    line.name = name;
    return true;
  }
  const db = getSupabase();
  const row = check(
    await db
      .from("lines")
      .update({ name })
      .eq("id", id)
      .select("id")
      .maybeSingle(),
    "renameLine"
  );
  return Boolean(row);
}

export async function deleteLine(lineId) {
  const id = Number(lineId);
  if (getStorageMode() === "memory") {
    const state = getMem();
    if (state.lines.length <= 1) return { lastLine: true };
    const idx = state.lines.findIndex((l) => l.id === id);
    if (idx < 0) return { notFound: true };
    state.lines.splice(idx, 1);
    state.plans = state.plans.filter((p) => p.lineId !== id);
    state.timings = state.timings.filter((t) => t.lineId !== id);
    return { ok: true };
  }
  const db = getSupabase();
  const all = check(
    await db.from("lines").select("id"),
    "deleteLine:count"
  );
  if (!all.some((l) => l.id === id)) return { notFound: true };
  if (all.length <= 1) return { lastLine: true };
  check(
    await db.from("lines").delete().eq("id", id),
    "deleteLine:delete"
  );
  return { ok: true };
}

export async function updateLineSetup(
  lineId,
  { hours, rating, allowance, operations, operators }
) {
  const id = Number(lineId);
  if (getStorageMode() === "memory") {
    const line = getMem().lines.find((l) => l.id === id);
    if (!line) return false;
    const mappedOps = operations.map((o) => {
      const old = line.operations.find((x) => x.id === o.id);
      const same =
        old &&
        (old.samples.length ? Math.round(avg(old.samples) * 10) / 10 : null) ===
          o.seconds;
      return {
        id: o.id,
        name: o.name,
        machine: o.machine,
        machines: o.machines,
        samples: same
          ? old.samples
          : o.seconds === null
          ? []
          : [o.seconds],
      };
    });
    const opIds = mappedOps.map((o) => o.id);
    const mappedOperators = operators.map((p) => ({
      id: p.id,
      code: p.code,
      present: Boolean(p.present),
      skills: (p.skills || []).filter((sid) => opIds.includes(sid)),
    }));
    Object.assign(line, {
      hours,
      rating,
      allowance,
      operations: mappedOps,
      operators: mappedOperators,
    });
    return true;
  }

  const existing = await getLine(id);
  if (!existing) return false;

  const db = getSupabase();
  check(
    await db
      .from("lines")
      .update({ hours, rating, allowance })
      .eq("id", id),
    "updateLineSetup:line"
  );

  const existingOpIds = new Set(existing.operations.map((o) => o.id));
  const incomingExistingOpIds = new Set(
    operations.filter((o) => existingOpIds.has(o.id)).map((o) => o.id)
  );
  const opsToDelete = [...existingOpIds].filter(
    (oid) => !incomingExistingOpIds.has(oid)
  );
  if (opsToDelete.length) {
    check(
      await db.from("operations").delete().in("id", opsToDelete),
      "updateLineSetup:deleteOps"
    );
  }

  const opIdMap = new Map();
  for (let seqOrder = 0; seqOrder < operations.length; seqOrder += 1) {
    const o = operations[seqOrder];
    const old = existing.operations.find((x) => x.id === o.id);
    const same =
      old &&
      (old.samples.length ? Math.round(avg(old.samples) * 10) / 10 : null) ===
        o.seconds;

    let realOpId;
    if (old) {
      check(
        await db
          .from("operations")
          .update({
            seq_order: seqOrder,
            name: o.name,
            machine: o.machine,
            machines: o.machines,
          })
          .eq("id", o.id)
          .eq("line_id", id),
        "updateLineSetup:updateOp"
      );
      realOpId = o.id;
    } else {
      const inserted = check(
        await db
          .from("operations")
          .insert({
            line_id: id,
            seq_order: seqOrder,
            name: o.name,
            machine: o.machine,
            machines: o.machines,
          })
          .select("id")
          .single(),
        "updateLineSetup:insertOp"
      );
      realOpId = inserted.id;
    }
    opIdMap.set(o.id, realOpId);

    if (!same) {
      if (old) {
        check(
          await db.from("timings").delete().eq("operation_id", realOpId),
          "updateLineSetup:clearTimings"
        );
      }
      if (o.seconds !== null) {
        check(
          await db.from("timings").insert({
            line_id: id,
            operation_id: realOpId,
            operator_id: null,
            seconds: o.seconds,
            recorded_by: "setup",
          }),
          "updateLineSetup:insertTiming"
        );
      }
    }
  }

  const existingOperatorIds = new Set(existing.operators.map((p) => p.id));
  const incomingExistingOperatorIds = new Set(
    operators.filter((p) => existingOperatorIds.has(p.id)).map((p) => p.id)
  );
  const operatorsToDelete = [...existingOperatorIds].filter(
    (pid) => !incomingExistingOperatorIds.has(pid)
  );
  if (operatorsToDelete.length) {
    check(
      await db.from("operators").delete().in("id", operatorsToDelete),
      "updateLineSetup:deleteOperators"
    );
  }

  for (const p of operators) {
    let realOperatorId;
    if (existingOperatorIds.has(p.id)) {
      check(
        await db
          .from("operators")
          .update({ code: p.code, present: Boolean(p.present) })
          .eq("id", p.id)
          .eq("line_id", id),
        "updateLineSetup:updateOperator"
      );
      realOperatorId = p.id;
      check(
        await db
          .from("operator_skills")
          .delete()
          .eq("operator_id", realOperatorId),
        "updateLineSetup:clearSkills"
      );
    } else {
      const inserted = check(
        await db
          .from("operators")
          .insert({
            line_id: id,
            code: p.code,
            present: Boolean(p.present),
          })
          .select("id")
          .single(),
        "updateLineSetup:insertOperator"
      );
      realOperatorId = inserted.id;
    }

    const mappedSkillIds = [
      ...new Set(
        (p.skills || []).map((sid) => opIdMap.get(sid)).filter(Boolean)
      ),
    ];
    if (mappedSkillIds.length) {
      check(
        await db.from("operator_skills").insert(
          mappedSkillIds.map((operationId, skillOrder) => ({
            operator_id: realOperatorId,
            operation_id: operationId,
            skill_order: skillOrder,
          }))
        ),
        "updateLineSetup:insertSkills"
      );
    }
  }

  return true;
}

export async function addTiming({
  lineId,
  operationId,
  operatorId,
  seconds,
  recordedBy,
}) {
  if (getStorageMode() === "memory") {
    const state = getMem();
    const line = state.lines.find((l) => l.id === Number(lineId));
    const op = line?.operations.find((o) => o.id === Number(operationId));
    if (!op) return null;
    op.samples.push(seconds);
    const id =
      state.timings.reduce((max, t) => Math.max(max, t.id || 0), 0) + 1;
    const entry = {
      id,
      lineId: line.id,
      operationId: Number(operationId),
      operatorId: Number(operatorId),
      seconds,
      recordedBy: recordedBy || "timer",
      recordedAt: new Date().toISOString(),
    };
    state.timings.push(entry);
    return entry;
  }

  const db = getSupabase();
  const row = check(
    await db
      .from("timings")
      .insert({
        line_id: Number(lineId),
        operation_id: Number(operationId),
        operator_id: Number(operatorId),
        seconds,
        recorded_by: recordedBy || "timer",
      })
      .select("id, line_id, operation_id, operator_id, seconds, recorded_by, recorded_at")
      .single(),
    "addTiming"
  );
  return {
    id: row.id,
    lineId: row.line_id,
    operationId: row.operation_id,
    operatorId: row.operator_id,
    seconds: Number(row.seconds),
    recordedBy: row.recorded_by,
    recordedAt: row.recorded_at,
  };
}

export async function listTimings(lineId, limit = 20) {
  const id = Number(lineId);
  if (!Number.isInteger(id) || id <= 0) return [];
  if (getStorageMode() === "memory") {
    return getMem()
      .timings.filter((t) => t.lineId === id)
      .slice(-limit)
      .reverse()
      .map((t) => ({ ...t }));
  }
  const db = getSupabase();
  const rows = check(
    await db
      .from("timings")
      .select("id, line_id, operation_id, operator_id, seconds, recorded_by, recorded_at")
      .eq("line_id", id)
      .order("id", { ascending: false })
      .limit(limit),
    "listTimings"
  );
  return rows.map((r) => ({
    id: r.id,
    lineId: r.line_id,
    operationId: r.operation_id,
    operatorId: r.operator_id,
    seconds: Number(r.seconds),
    recordedBy: r.recorded_by,
    recordedAt: r.recorded_at,
  }));
}

export async function deleteTiming(timingId) {
  const id = Number(timingId);
  if (!Number.isInteger(id) || id <= 0) return false;
  if (getStorageMode() === "memory") {
    const state = getMem();
    const idx = state.timings.findIndex((t) => t.id === id);
    if (idx < 0) return false;
    const [removed] = state.timings.splice(idx, 1);
    const line = state.lines.find((l) => l.id === removed.lineId);
    const op = line?.operations.find((o) => o.id === removed.operationId);
    if (op) {
      const sampleIdx = op.samples.lastIndexOf(removed.seconds);
      if (sampleIdx >= 0) op.samples.splice(sampleIdx, 1);
    }
    return true;
  }
  const db = getSupabase();
  const existing = check(
    await db.from("timings").select("id").eq("id", id).maybeSingle(),
    "deleteTiming:lookup"
  );
  if (!existing) return false;
  check(
    await db.from("timings").delete().eq("id", id),
    "deleteTiming:delete"
  );
  return true;
}

export async function updateAttendance(lineId, presentIds) {
  const id = Number(lineId);
  if (getStorageMode() === "memory") {
    const line = getMem().lines.find((l) => l.id === id);
    if (!line) return false;
    line.operators.forEach((p) => {
      p.present = presentIds.includes(p.id);
    });
    return true;
  }

  const db = getSupabase();
  const operators = check(
    await db.from("operators").select("id").eq("line_id", id),
    "updateAttendance:fetch"
  );
  for (const op of operators) {
    check(
      await db
        .from("operators")
        .update({ present: presentIds.includes(op.id) })
        .eq("id", op.id),
      "updateAttendance:update"
    );
  }
  return true;
}

export async function createPlan({
  lineId,
  target,
  stations,
  missing,
  before,
  after,
  takt,
}) {
  const id = Number(lineId);
  if (getStorageMode() === "memory") {
    const state = getMem();
    const line = state.lines.find((l) => l.id === id);
    if (!line) return null;
    line.target = target;
    const plan = {
      planId: state.plans.length + 1,
      lineId: id,
      stations,
      missing,
      before,
      after,
      target,
      takt,
      status: "suggested",
      decidedBy: null,
      decidedAt: null,
      createdAt: new Date().toISOString(),
    };
    state.plans.push(plan);
    return structuredClone(plan);
  }

  const db = getSupabase();
  check(
    await db.from("lines").update({ target }).eq("id", id),
    "createPlan:updateTarget"
  );
  const row = check(
    await db
      .from("plans")
      .insert({
        line_id: id,
        stations,
        missing,
        before_metrics: before,
        after_metrics: after,
        target,
        takt,
        status: "suggested",
      })
      .select("id, created_at")
      .single(),
    "createPlan:insert"
  );
  return {
    planId: row.id,
    lineId: id,
    stations,
    missing,
    before,
    after,
    target,
    takt,
    status: "suggested",
    decidedBy: null,
    decidedAt: null,
    createdAt: row.created_at,
  };
}

export async function listPlans(lineId, limit = 10) {
  const id = Number(lineId);
  if (!Number.isInteger(id) || id <= 0) return [];
  if (getStorageMode() === "memory") {
    return getMem()
      .plans.filter((p) => p.lineId === id)
      .slice(-limit)
      .reverse()
      .map((p) => structuredClone(p));
  }

  const db = getSupabase();
  const rows = check(
    await db
      .from("plans")
      .select("*")
      .eq("line_id", id)
      .order("id", { ascending: false })
      .limit(limit),
    "listPlans"
  );
  return rows.map((row) => ({
    planId: row.id,
    lineId: row.line_id,
    stations: row.stations,
    missing: row.missing,
    before: row.before_metrics,
    after: row.after_metrics,
    target: Number(row.target),
    takt: Number(row.takt),
    status: row.status,
    decidedBy: row.decided_by,
    decidedAt: row.decided_at,
    createdAt: row.created_at,
  }));
}

export async function getPlan(planId) {
  const id = Number(planId);
  if (!Number.isInteger(id) || id <= 0) return null;
  if (getStorageMode() === "memory") {
    const plan = getMem().plans.find((p) => p.planId === id);
    return plan ? structuredClone(plan) : null;
  }

  const db = getSupabase();
  const row = check(
    await db.from("plans").select("*").eq("id", id).maybeSingle(),
    "getPlan"
  );
  if (!row) return null;
  return {
    planId: row.id,
    lineId: row.line_id,
    stations: row.stations,
    missing: row.missing,
    before: row.before_metrics,
    after: row.after_metrics,
    target: Number(row.target),
    takt: Number(row.takt),
    status: row.status,
    decidedBy: row.decided_by,
    decidedAt: row.decided_at,
  };
}

export async function decidePlan(planId, { status, stations, after, decidedBy }) {
  const id = Number(planId);
  const decidedAt = new Date().toISOString();
  if (getStorageMode() === "memory") {
    const plan = getMem().plans.find((p) => p.planId === id);
    if (!plan) return false;
    Object.assign(plan, { status, stations, after, decidedBy, decidedAt });
    return true;
  }

  const db = getSupabase();
  check(
    await db
      .from("plans")
      .update({
        status,
        stations,
        after_metrics: after,
        decided_by: decidedBy,
        decided_at: decidedAt,
      })
      .eq("id", id),
    "decidePlan"
  );
  return true;
}
