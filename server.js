const express = require("express");
const crypto = require("crypto");
const path = require("path");
const { avg, standard, measure, before, suggest, valid } = require("./logic");

const hash = (password, salt = crypto.randomBytes(16).toString("hex")) => salt + ":" + crypto.scryptSync(password, salt, 32).toString("hex");
const users = ["admin", "supervisor", "timer"].map(role => ({ name: role, email: role + "@demo.test", role, passwordHash: hash("demo123") }));
const sessions = new Map();
let state = require("./seed")(), pool;

// Uses PostgreSQL when DATABASE_URL is set, otherwise memory
async function start() {
  if (!process.env.DATABASE_URL) return;
  const { Pool } = require("pg");
  pool = new Pool({ connectionString: process.env.DATABASE_URL });
  await pool.query("CREATE TABLE IF NOT EXISTS app_state (id int PRIMARY KEY, data jsonb NOT NULL)");
  const { rows } = await pool.query("SELECT data FROM app_state WHERE id = 1");
  if (rows.length) { state = rows[0].data; users.splice(0, users.length, ...state.users); }
}
async function save() {
  if (pool) await pool.query("INSERT INTO app_state VALUES (1, $1) ON CONFLICT (id) DO UPDATE SET data = $1", [JSON.stringify({ ...state, users })]);
}

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, "public"), { extensions: ["html"] }));

const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };
const allow = (...roles) => (req, res, next) => {
  const user = sessions.get((req.headers.authorization || "").slice(7));
  if (!user) return res.status(401).json({ message: "Please log in." });
  if (roles.length && !roles.includes(user.role)) return res.status(403).json({ message: "Access denied." });
  req.user = user; next();
};
const findLine = id => state.lines.find(l => l.id === +id) || fail(404, "Line not found.");
const view = l => ({
  ...l,
  operations: l.operations.map(({ samples, ...o }) => ({
    ...o, count: samples.length,
    seconds: samples.length ? Math.round(avg(samples) * 10) / 10 : null,
    standard: samples.length ? Math.round(standard(l, { samples }) * 10) / 10 : null
  }))
});
const num = (v, min, max, message) => (typeof v === "number" && v >= min && v <= max) ? v : fail(400, message);

app.post("/api/login", (req, res) => {
  const { email, password } = req.body || {};
  const user = users.find(u => u.email === email);
  if (!user || hash(String(password), user.passwordHash.split(":")[0]) !== user.passwordHash) fail(401, "Wrong email or password.");
  const token = crypto.randomBytes(24).toString("hex");
  sessions.set(token, user);
  res.json({ token, role: user.role });
});

app.get("/api/users", allow("admin"), (req, res) => res.json(users.map(({ passwordHash, ...u }) => u)));
app.post("/api/users", allow("admin"), async (req, res) => {
  const { name, email, password, role } = req.body;
  if (!name || !email || String(password || "").length < 8 || !["admin", "supervisor", "timer"].includes(role)) fail(400, "Give name, email, role and a password of 8+ characters.");
  if (users.some(u => u.email === email)) fail(400, "Email already used.");
  users.push({ name, email, role, passwordHash: hash(password) });
  await save(); res.json({ ok: true });
});

app.get("/api/lines", allow(), (req, res) => res.json(state.lines.map(({ id, name }) => ({ id, name }))));
app.get("/api/lines/:id", allow(), (req, res) => res.json(view(findLine(req.params.id))));
app.post("/api/lines", allow("admin"), async (req, res) => {
  const name = String(req.body.name || "").trim() || fail(400, "Enter a product name.");
  const id = state.lines.length + 1;
  state.lines.push({ id, name, hours: 8, target: 400, rating: 100, allowance: 0, operations: [], operators: [] });
  await save(); res.json({ id });
});

app.put("/api/lines/:id/setup", allow("admin"), async (req, res) => {
  const line = findLine(req.params.id), b = req.body;
  if (!Array.isArray(b.operations) || !Array.isArray(b.operators)) fail(400, "Bad data.");
  const hours = num(b.hours, 1, 24, "Working hours must be 1 to 24.");
  const rating = num(b.rating, 50, 150, "Rating must be 50 to 150.");
  const allowance = num(b.allowance, 0, 100, "Allowance must be 0 to 100.");
  const operations = b.operations.map(o => {
    const name = String(o.name || "").trim() || fail(400, "Every task needs a name.");
    const old = line.operations.find(x => x.id === o.id);
    const same = old && (old.samples.length ? Math.round(avg(old.samples) * 10) / 10 : null) === o.seconds;
    return {
      id: num(o.id, 1, 1e9, "Bad task."), name, machine: String(o.machine || "").trim() || "Single needle",
      machines: num(o.machines, 1, 20, "Machines must be 1 to 20."),
      samples: same ? old.samples : o.seconds === null ? [] : [num(o.seconds, 0.1, 3600, "Time must be above 0 and at most 3600 seconds.")]
    };
  });
  const ids = operations.map(o => o.id);
  const operators = b.operators.map(p => ({ id: p.id, code: String(p.code), present: !!p.present, skills: (p.skills || []).filter(id => ids.includes(id)) }));
  Object.assign(line, { hours, rating, allowance, operations, operators });
  await save(); res.json({ ok: true });
});

app.post("/api/timings", allow("timer"), async (req, res) => {
  const { lineId, operationId, operatorId } = req.body;
  const line = findLine(lineId);
  const op = line.operations.find(o => o.id === operationId) || fail(404, "Task not found.");
  if (!line.operators.some(p => p.id === operatorId)) fail(404, "Operator not found.");
  const seconds = num(req.body.seconds, 0.1, 3600, "Time must be above 0 and at most 3600 seconds.");
  op.samples.push(seconds);
  state.timings.push({ lineId: line.id, operationId, operatorId, seconds, date: new Date().toISOString() });
  await save(); res.json({ ok: true });
});

app.put("/api/lines/:id/attendance", allow("supervisor"), async (req, res) => {
  const line = findLine(req.params.id), present = req.body.present;
  if (!Array.isArray(present)) fail(400, "Bad data.");
  line.operators.forEach(p => p.present = present.includes(p.id));
  await save(); res.json({ ok: true });
});

app.post("/api/lines/:id/plan", allow("supervisor"), async (req, res) => {
  const line = findLine(req.params.id);
  if (!line.operations.length || line.operations.some(o => !o.samples.length)) fail(400, "Every task needs at least one timing.");
  if (req.body && req.body.target !== undefined) line.target = num(req.body.target, 1, 100000, "Target must be above 0.");
  const { stations, missing } = suggest(line);
  const after = missing.length ? { capacity: 0, balance: 0, bottleneck: -1 } : measure(line, stations);
  const plan = {
    planId: state.plans.length + 1, lineId: line.id, stations, missing, before: before(line), after,
    target: line.target, takt: Math.round(line.hours * 3600 / line.target * 10) / 10, status: "suggested"
  };
  state.plans.push(plan); await save(); res.json(plan);
});

app.patch("/api/plans/:id", allow("supervisor"), async (req, res) => {
  const plan = state.plans.find(p => p.planId === +req.params.id) || fail(404, "Plan not found.");
  const { status, assignments } = req.body;
  if (!["accepted", "rejected"].includes(status)) fail(400, "Bad status.");
  if (status === "accepted") {
    const line = findLine(plan.lineId);
    if (plan.missing.length) fail(400, "This plan is not complete.");
    const stations = plan.stations.map((s, i) => ({ ...s, operators: Array.isArray(assignments?.[i]) ? assignments[i] : s.operators }));
    if (!valid(line, stations)) fail(400, "Not allowed: check skills, machines and that every step has someone.");
    plan.stations = stations; plan.after = measure(line, stations);
  }
  Object.assign(plan, { status, decidedBy: req.user.email, decidedAt: new Date().toISOString() });
  await save(); res.json({ ok: true, capacity: plan.after.capacity });
});

app.use((err, req, res, next) => res.status(err.status || 500).json({ message: err.status ? err.message : "Server error." }));

module.exports = app;
if (require.main === module) start().then(() => app.listen(process.env.PORT || 3000, () => console.log("LineBalance running on http://localhost:" + (process.env.PORT || 3000))));
