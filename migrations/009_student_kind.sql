-- ============================================================
-- 009_student_kind.sql — แยกประเภท "นักเรียน" / "นักศึกษา"
-- ------------------------------------------------------------
-- นักเรียน = นักเรียน (ระดับ ปวช.)
-- นักศึกษา = นักศึกษา (ระดับ ปวส.)
-- เก็บในคอลัมน์ student_kind ของ users (เฉพาะ role = student)
-- ============================================================
BEGIN;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS student_kind VARCHAR(20) NOT NULL DEFAULT 'college';

ALTER TABLE users
  ADD CONSTRAINT users_student_kind_check
  CHECK (role <> 'student' OR student_kind IN ('school', 'college'));

COMMIT;
