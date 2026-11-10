-- ============================================================
-- 005_views_functions.sql — View, Function และ Trigger ที่ระบบใช้จริง
-- ------------------------------------------------------------
-- View 3 ตัว (รองรับหน้าเว็บโดยตรง):
--   v_published_books       → หน้าคลังสาธารณะ (library) + รายละเอียดเล่ม
--   v_department_stats      → หน้าแดชบอร์ดแอดมิน (สรุปรายแผนก)
--   v_storage_by_department → หน้าข้อมูลจัดเก็บของแอดมิน
--
-- Function 3 ตัว:
--   set_updated_at()        → trigger อัปเดต updated_at อัตโนมัติ
--   fn_dept_path(id)        → "คณะ > สาขา > แผนก" (แสดงบนหน้าเว็บ)
--   fn_next_round(work_id)  → เลขรอบถัดไปของผลงาน (ใช้ตอนส่งแก้ไข)
-- ============================================================

SET client_encoding = 'UTF8';

BEGIN;

/* ============================================================
   View 1: v_published_books — ผลงานที่เผยแพร่แล้วพร้อมไฟล์ EPUB ล่าสุด
   ============================================================ */
CREATE VIEW v_published_books AS
SELECT
  w.id               AS work_id,
  w.title,
  w.abstract,
  w.keywords,
  w.doc_type,
  w.academic_year,
  w.department_id,
  d.name             AS department_name,
  w.advisor_id,
  u.fullname         AS advisor_name,
  w.download_count,
  w.published_at,
  f.stored_name      AS epub_stored_name,
  f.size_bytes       AS epub_size_bytes,
  (SELECT count(*) FROM work_members m WHERE m.work_id = w.id) AS member_count
FROM works w
JOIN departments d ON d.id = w.department_id
JOIN users u ON u.id = w.advisor_id
LEFT JOIN LATERAL (
  /* EPUB จากการแปลงที่สำเร็จล่าสุดของผลงาน */
  SELECT cf.stored_name, cf.size_bytes
  FROM conversions c
  JOIN files cf ON cf.id = c.output_file_id
  WHERE c.work_id = w.id AND c.status = 'success'
  ORDER BY c.finished_at DESC
  LIMIT 1
) f ON TRUE
WHERE w.status = 'published';

COMMENT ON VIEW v_published_books IS 'ผลงานเผยแพร่แล้ว (ปกกรมท่า) พร้อมชื่อไฟล์ EPUB ล่าสุด — ใช้กับหน้าคลังสาธารณะ';

/* ============================================================
   View 2: v_department_stats — สรุปจำนวนอาจารย์/นักศึกษา/ผลงานรายแผนก
   ============================================================ */
CREATE VIEW v_department_stats AS
SELECT
  d.id   AS department_id,
  d.code,
  d.name,
  d.level,
  (SELECT count(*) FROM users u
    WHERE u.department_id = d.id AND u.role = 'student' AND u.is_active) AS student_count,
  (SELECT count(*) FROM teacher_departments td
    JOIN users u2 ON u2.id = td.teacher_id
    WHERE td.department_id = d.id AND u2.role = 'teacher' AND u2.is_active) AS teacher_count,
  (SELECT count(*) FROM works w WHERE w.department_id = d.id) AS work_count,
  (SELECT count(*) FROM works w WHERE w.department_id = d.id AND w.status = 'published') AS published_count,
  (SELECT count(*) FROM works w
    WHERE w.department_id = d.id AND w.status IN ('submitted', 'returned')) AS pending_count
FROM departments d;

COMMENT ON VIEW v_department_stats IS 'สถิติรายหน่วยงาน — หน้าแดชบอร์ดแอดมินกรองเฉพาะ level = department';

/* ============================================================
   View 3: v_storage_by_department — สรุปพื้นที่จัดเก็บรายแผนก
   ============================================================ */
CREATE VIEW v_storage_by_department AS
SELECT
  d.id AS department_id,
  d.name AS department_name,
  count(f.id) FILTER (WHERE f.kind = 'pdf')  AS pdf_count,
  COALESCE(sum(f.size_bytes) FILTER (WHERE f.kind = 'pdf'), 0)::BIGINT AS pdf_bytes,
  count(f.id) FILTER (WHERE f.kind = 'epub') AS epub_count,
  COALESCE(sum(f.size_bytes) FILTER (WHERE f.kind = 'epub'), 0)::BIGINT AS epub_bytes,
  COALESCE(sum(f.size_bytes), 0)::BIGINT AS total_bytes
FROM departments d
LEFT JOIN works w ON w.department_id = d.id
LEFT JOIN files f ON f.work_id = w.id
WHERE d.level = 'department'
GROUP BY d.id, d.name;

COMMENT ON VIEW v_storage_by_department IS 'สรุปการใช้พื้นที่จัดเก็บรายแผนก (PDF ทุกรอบ + EPUB เผยแพร่) — หน้าข้อมูลจัดเก็บของแอดมิน';

/* ============================================================
   Function: set_updated_at — trigger updated_at อัตโนมัติ
   ============================================================ */
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_users_updated       BEFORE UPDATE ON users       FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_works_updated        BEFORE UPDATE ON works        FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_conversions_updated  BEFORE UPDATE ON conversions  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

/* ============================================================
   Function: fn_dept_path — เส้นทางเต็มของหน่วยงาน
   เช่น fn_dept_path(100) = 'คณะเทคโนโลยีอุตสาหกรรม > สาขาวิชาเทคโนโลยีสารสนเทศ > แผนกเทคโนโลยีสารสนเทศ'
   ============================================================ */
CREATE OR REPLACE FUNCTION fn_dept_path(p_id INTEGER)
RETURNS TEXT AS $$
DECLARE
  parts   TEXT[] := ARRAY[]::TEXT[];
  current departments%ROWTYPE;
  depth   INTEGER := 0;
BEGIN
  SELECT * INTO current FROM departments WHERE id = p_id;
  IF NOT FOUND THEN RETURN NULL; END IF;

  WHILE current.id IS NOT NULL AND depth < 10 LOOP
    parts := current.name || parts;
    EXIT WHEN current.parent_id IS NULL;
    SELECT * INTO current FROM departments WHERE id = current.parent_id;
    depth := depth + 1;
  END LOOP;

  RETURN array_to_string(parts, ' > ');
END;
$$ LANGUAGE plpgsql STABLE;

/* ============================================================
   Function: fn_next_round — เลขรอบถัดไปของผลงาน (ใช้ตอนส่งแก้ไข)
   เช่น fn_next_round(101) = 3 (เคยส่งแล้ว 2 รอบ)
   ============================================================ */
CREATE OR REPLACE FUNCTION fn_next_round(p_work_id INTEGER)
RETURNS INTEGER AS $$
  SELECT COALESCE(MAX(round_no), 0) + 1 FROM work_rounds WHERE work_id = p_work_id;
$$ LANGUAGE sql STABLE;

COMMIT;

-- ตรวจผล:
--   SELECT * FROM v_published_books ORDER BY published_at DESC;
--   SELECT fn_dept_path(100);
--   SELECT fn_next_round(101);
