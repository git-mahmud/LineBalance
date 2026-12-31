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
    if (!op) return false;
    op.samples.push(seconds);
    state.timings.push({
      lineId: line.id,
      operationId,
      operatorId,
      seconds,
      date: new Date().toISOString(),
    });
    return true;
  }

  const db = getSupabase();
  check(
    await db.from("timings").insert({
      line_id: Number(lineId),
      operation_id: Number(operationId),
      operator_id: Number(operatorId),
      seconds,
      recorded_by: recordedBy || "timer",
    }),
    "addTiming"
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
      .select("id")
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
  };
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
