const test = require("node:test");
const assert = require("node:assert");
const { measure, before, suggest } = require("./logic");
const seed = require("./seed");
const app = require("./server");

const demo = () => seed().lines[0];

test("worked example: 60 pieces before, 80 after", () => {
  const line = demo();
  assert.equal(before(line).capacity, 60);
  const m = measure(line, suggest(line).stations);
  assert.equal(m.capacity, 80);
  assert.equal(m.balance, 77.8);
});
test("absent operator is not assigned", () => {
  const line = demo(); line.operators[4].present = false;
  const plan = suggest(line);
  assert.ok(plan.stations.every(s => !s.operators.includes(5)));
  assert.deepEqual(plan.missing, []);
});
test("missing skill gives a warning", () => {
  const line = demo(); line.operators[0].present = false;
  assert.deepEqual(suggest(line).missing, ["Collar"]);
});
test("API: bad timing rejected and roles checked", async () => {
  const server = app.listen(0), url = "http://localhost:" + server.address().port;
  const call = (path, body, token) => fetch(url + path, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token }, body: JSON.stringify(body) });
  const login = async role => (await (await call("/api/login", { email: role + "@demo.test", password: "demo123" })).json()).token;
  const timer = await login("timer");
  for (const seconds of [0, -5]) assert.equal((await call("/api/timings", { lineId: 1, operationId: 1, operatorId: 1, seconds }, timer)).status, 400);
  assert.equal((await call("/api/lines", { name: "x" }, timer)).status, 403);
  server.close();
});
