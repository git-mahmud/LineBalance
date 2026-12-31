// All calculations and suggestion rules (deterministic rules only, no AI)

export const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;

export const standard = (line, o) =>
  avg(o.samples) * (line.rating / 100) * (1 + line.allowance / 100);

export function measure(line, stations) {
  const op = (id) => line.operations.find((o) => o.id === id);
  const times = stations.map((s) =>
    s.operators.length
      ? s.ops.reduce((t, id) => t + standard(line, op(id)), 0) / s.operators.length
      : Infinity
  );
  const longest = Math.max(...times);
  const people = stations.reduce((n, s) => n + s.operators.length, 0);
  if (!Number.isFinite(longest)) {
    return { capacity: 0, balance: 0, longest: null, bottleneck: -1 };
  }
  const total = line.operations.reduce((t, o) => t + standard(line, o), 0);
  return {
    capacity: Math.floor(3600 / longest + 1e-9),
    balance: Math.round((total / (people * longest)) * 1000) / 10,
    longest,
    bottleneck: times.indexOf(longest),
  };
}

// "Before": each present operator stays on their main (first) skill
export function before(line) {
  const stations = line.operations.map((o) => ({
    ops: [o.id],
    operators: line.operators
      .filter((p) => p.present && p.skills[0] === o.id)
      .map((p) => p.id),
  }));
  return measure(line, stations);
}

export function suggest(line) {
  const present = line.operators.filter((p) => p.present);
  const can = (id) => present.filter((p) => p.skills.includes(id));
  const used = new Set();
  const stations = [];

  // 1. Fewest qualified people first
  for (const o of [...line.operations].sort(
    (a, b) => can(a.id).length - can(b.id).length
  )) {
    const p = can(o.id)
      .filter((op) => !used.has(op.id))
      .sort((a, b) => a.skills.length - b.skills.length)[0];
    if (p) {
      used.add(p.id);
      stations.push({ ops: [o.id], operators: [p.id], reason: "skill" });
    }
  }

  // 2. Combine with a neighbouring step: same machine type and the operator has the skill
  let changed = true;
  while (changed) {
    changed = false;
    line.operations.forEach((o, i) => {
      if (stations.some((s) => s.ops.includes(o.id))) return;
      for (const n of [line.operations[i - 1], line.operations[i + 1]]) {
        if (!n || n.machine !== o.machine) continue;
        const s = stations.find((st) => st.ops.includes(n.id));
        if (
          s &&
          present.find((p) => p.id === s.operators[0]).skills.includes(o.id)
        ) {
          s.ops.push(o.id);
          s.reason = "combined";
          changed = true;
          return;
        }
      }
    });
  }

  const order = (id) => line.operations.findIndex((o) => o.id === id);
  stations.forEach((s) => s.ops.sort((a, b) => order(a) - order(b)));
  stations.sort((a, b) => order(a.ops[0]) - order(b.ops[0]));
  const missing = line.operations
    .filter((o) => !stations.some((s) => s.ops.includes(o.id)))
    .map((o) => o.name);

  // 3. Spare operators go to the current bottleneck, if skilled and a machine is free
  while (!missing.length) {
    const s = stations[measure(line, stations).bottleneck];
    if (!s) break;
    const limit = Math.min(
      ...s.ops.map((id) => line.operations[order(id)].machines)
    );
    const p =
      s.operators.length < limit &&
      present.find(
        (op) => !used.has(op.id) && s.ops.every((id) => op.skills.includes(id))
      );
    if (!p) break;
    used.add(p.id);
    s.operators.push(p.id);
    s.reason = "help";
  }

  return { stations, missing };
}

// Check a plan that the supervisor edited
export function valid(line, stations) {
  if (!Array.isArray(stations) || !stations.length) return false;
  const seen = new Set();
  return stations.every((s) => {
    if (!Array.isArray(s.ops) || !s.ops.length || !Array.isArray(s.operators)) {
      return false;
    }
    const ops = s.ops.map((id) => line.operations.find((o) => o.id === id));
    if (ops.some((o) => !o)) return false;
    const limit = Math.min(...ops.map((o) => o.machines));
    return (
      s.operators.length > 0 &&
      s.operators.length <= limit &&
      s.operators.every((pid) => {
        const p = line.operators.find((op) => op.id === pid);
        if (!p || !p.present || seen.has(pid)) return false;
        seen.add(pid);
        return s.ops.every((id) => p.skills.includes(id));
      })
    );
  });
}
