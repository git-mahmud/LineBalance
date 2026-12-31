import { hashPassword } from "./auth.js";

// Made-up sample data only (no real factory or personal data)
export function createSeedState() {
  return {
    users: ["admin", "supervisor", "timer"].map((role, idx) => ({
      id: idx + 1,
      name: role,
      email: `${role}@demo.test`,
      role,
      passwordHash: hashPassword("demo123"),
    })),
    lines: [
      {
        id: 1,
        name: "Demo shirt line (made-up data)",
        hours: 8,
        target: 600,
        rating: 100,
        allowance: 0,
        operations: [
          ["Collar", 30, "Single needle"],
          ["Sleeve", 45, "Overlock"],
          ["Side seam", 60, "Overlock"],
          ["Cuff", 40, "Single needle"],
          ["Hem", 35, "Single needle"],
        ].map(([name, s, machine], i) => ({
          id: i + 1,
          name,
          machine,
          machines: 2,
          samples: [s, s, s],
        })),
        operators: [[1], [2], [3], [4, 5], [5], [2, 3]].map((skills, i) => ({
          id: i + 1,
          code: "OP-0" + (i + 1),
          present: true,
          skills,
        })),
      },
    ],
    plans: [],
    timings: [],
  };
}
