BEGIN;

ALTER TABLE departments DROP CONSTRAINT IF EXISTS dept_parent_rule;

UPDATE departments
   SET parent_id = NULL
 WHERE level = 'department';

DELETE FROM departments
 WHERE level IN ('faculty', 'branch');

ALTER TABLE departments ADD CONSTRAINT dept_parent_rule CHECK (
  level = 'department' AND parent_id IS NULL
);

COMMIT;
