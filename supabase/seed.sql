-- LineBalance Synthetic Demo Data (Made-up data only)
-- Run AFTER supabase/schema.sql in Supabase SQL Editor.

BEGIN;

-- 1. Demo users (public demo password for all three accounts: demo123)
INSERT INTO public.app_users (name, email, password_hash, role)
VALUES
  ('admin', 'admin@demo.test', '76cbd518f6dab1231bbc4a0a35dbb83a:66ecb176eb45c9f5f804baa76e64fd8f99e51664989afc4e41163f6d3c529c0f', 'admin'),
  ('supervisor', 'supervisor@demo.test', '5af7f7288b00e089b27290db6dcd91b6:bfa8afebadf3cc709a3491baf2e5a24782b2aea5c3e3fa8823dbb9babd169960', 'supervisor'),
  ('timer', 'timer@demo.test', '54c16ca5a7d2d829996d445bb6af2c6b:b042191ebf19dc6672487ad1fc81446d6d615399a26ef3596dd92028fcb39ca6', 'timer')
ON CONFLICT (email) DO NOTHING;

-- 2. Demo shirt line (id = 1)
INSERT INTO public.lines (id, name, hours, target, rating, allowance)
VALUES (1, 'Demo shirt line (made-up data)', 8, 600, 100, 0)
ON CONFLICT (id) DO NOTHING;

-- 3. Operations (only insert if line 1 has none yet)
INSERT INTO public.operations (id, line_id, seq_order, name, machine, machines)
SELECT v.id, 1, v.seq_order, v.name, v.machine, v.machines
FROM (VALUES
  (1, 0, 'Collar', 'Single needle', 2),
  (2, 1, 'Sleeve', 'Overlock', 2),
  (3, 2, 'Side seam', 'Overlock', 2),
  (4, 3, 'Cuff', 'Single needle', 2),
  (5, 4, 'Hem', 'Single needle', 2)
) AS v(id, seq_order, name, machine, machines)
WHERE NOT EXISTS (SELECT 1 FROM public.operations WHERE line_id = 1);

-- 4. Operators (only insert if line 1 has none yet)
INSERT INTO public.operators (id, line_id, code, present)
SELECT v.id, 1, v.code, true
FROM (VALUES
  (1, 'OP-01'),
  (2, 'OP-02'),
  (3, 'OP-03'),
  (4, 'OP-04'),
  (5, 'OP-05'),
  (6, 'OP-06')
) AS v(id, code)
WHERE NOT EXISTS (SELECT 1 FROM public.operators WHERE line_id = 1);

-- 5. Operator skills (skill_order = 0 is main skill for "Before" baseline)
INSERT INTO public.operator_skills (operator_id, operation_id, skill_order)
SELECT v.operator_id, v.operation_id, v.skill_order
FROM (VALUES
  (1, 1, 0),
  (2, 2, 0),
  (3, 3, 0),
  (4, 4, 0),
  (4, 5, 1),
  (5, 5, 0),
  (6, 2, 0),
  (6, 3, 1)
) AS v(operator_id, operation_id, skill_order)
WHERE EXISTS (SELECT 1 FROM public.operators WHERE id = v.operator_id)
  AND EXISTS (SELECT 1 FROM public.operations WHERE id = v.operation_id)
ON CONFLICT (operator_id, operation_id) DO NOTHING;

-- 6. Initial 3 timings per operation (worked example: 30, 45, 60, 40, 35)
INSERT INTO public.timings (line_id, operation_id, operator_id, seconds, recorded_by)
SELECT 1, v.operation_id, v.operator_id, v.seconds, 'seed'
FROM (VALUES
  (1, 1, 30), (1, 1, 30), (1, 1, 30),
  (2, 2, 45), (2, 2, 45), (2, 2, 45),
  (3, 3, 60), (3, 3, 60), (3, 3, 60),
  (4, 4, 40), (4, 4, 40), (4, 4, 40),
  (5, 5, 35), (5, 5, 35), (5, 5, 35)
) AS v(operation_id, operator_id, seconds)
WHERE NOT EXISTS (SELECT 1 FROM public.timings WHERE line_id = 1);

-- 7. Sync identity sequences so subsequent inserts get clean IDs
SELECT setval(pg_get_serial_sequence('public.app_users', 'id'), COALESCE((SELECT MAX(id) FROM public.app_users), 1), true);
SELECT setval(pg_get_serial_sequence('public.lines', 'id'), COALESCE((SELECT MAX(id) FROM public.lines), 1), true);
SELECT setval(pg_get_serial_sequence('public.operations', 'id'), COALESCE((SELECT MAX(id) FROM public.operations), 1), true);
SELECT setval(pg_get_serial_sequence('public.operators', 'id'), COALESCE((SELECT MAX(id) FROM public.operators), 1), true);
SELECT setval(pg_get_serial_sequence('public.timings', 'id'), COALESCE((SELECT MAX(id) FROM public.timings), 1), true);
SELECT setval(pg_get_serial_sequence('public.plans', 'id'), COALESCE((SELECT MAX(id) FROM public.plans), 1), true);

COMMIT;
