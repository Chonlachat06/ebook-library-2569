BEGIN;

ALTER TABLE departments DROP CONSTRAINT IF EXISTS dept_parent_rule;

DO $$
BEGIN
  UPDATE departments SET parent_id = NULL WHERE level::text = 'department';
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

DO $$
BEGIN
  DELETE FROM departments WHERE level::text IN ('faculty', 'branch');
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

ALTER TABLE departments ADD CONSTRAINT dept_parent_rule CHECK (
  level::text = 'department' AND parent_id IS NULL
);

COMMIT;
