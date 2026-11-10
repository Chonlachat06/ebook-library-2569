-- ============================================================
-- 004_indexes.sql — ดัชนีเพื่อความเร็วในการค้นหาที่หน้าเว็บใช้จริง
-- ------------------------------------------------------------
-- จุดที่หน้าเว็บค้นบ่อย:
--   - คลังสาธารณะ: ผลงาน published เรียงใหม่สุด + กรองแผนก/ปี/คำค้น
--   - คิวตรวจของอาจารย์: works ตามแผนก + สถานะ
--   - Audit log: เรียงเวลาทวน + กรองผู้ใช้/กิจกรรม
--   - สิทธิ์ข้ามแผนก: ตรวจต่อคำขอทุกครั้ง (partial unique index)
-- ============================================================

SET client_encoding = 'UTF8';

BEGIN;

/* ---------- users ---------- */
CREATE INDEX idx_users_role         ON users (role);
CREATE INDEX idx_users_department   ON users (department_id);
CREATE INDEX idx_users_active       ON users (is_active) WHERE is_active;

/* ---------- departments ---------- */
CREATE INDEX idx_departments_parent ON departments (parent_id);

/* ---------- works ---------- */
CREATE INDEX idx_works_department   ON works (department_id);
CREATE INDEX idx_works_status       ON works (status);
CREATE INDEX idx_works_advisor      ON works (advisor_id);
CREATE INDEX idx_works_published_at ON works (published_at DESC);
CREATE INDEX idx_works_year         ON works (academic_year);
CREATE INDEX idx_works_title_trgm   ON works USING gin (to_tsvector('simple', coalesce(title,'') || ' ' || coalesce(abstract,'') || ' ' || coalesce(keywords,'')));

/* ---------- work_members / work_rounds ---------- */
CREATE INDEX idx_work_members_student ON work_members (student_id);
CREATE INDEX idx_work_rounds_work     ON work_rounds (work_id);

/* ---------- files ---------- */
CREATE INDEX idx_files_work         ON files (work_id);
CREATE INDEX idx_files_kind         ON files (kind);
CREATE INDEX idx_files_size         ON files (size_bytes DESC);

/* ---------- reviews ---------- */
CREATE INDEX idx_reviews_work       ON reviews (work_id);
CREATE INDEX idx_reviews_reviewer   ON reviews (reviewer_id);

/* ---------- conversions ---------- */
CREATE INDEX idx_conversions_work    ON conversions (work_id);
CREATE INDEX idx_conversions_status ON conversions (status);
CREATE INDEX idx_conversions_requested_by ON conversions (requested_by);

/* ---------- cross_dept_access ----------
   ดัชนีเดี่ยวนี้สำคัญมาก: อาจารย์ 1 คนมีสิทธิ์ "ที่ยังมีผล" ต่อแผนกหนึ่งได้แค่ 1 รายการ
   (ถ้าเพิกถอนแล้วให้ใหม่ได้อีก — แถวเก่ามี revoked_at ไม่ถูกนับ) */
CREATE INDEX idx_access_user        ON cross_dept_access (user_id);
CREATE INDEX idx_access_department  ON cross_dept_access (department_id);
CREATE UNIQUE INDEX uq_access_active ON cross_dept_access (user_id, department_id)
  WHERE revoked_at IS NULL;

/* ---------- audit_logs ---------- */
CREATE INDEX idx_audit_ts     ON audit_logs (ts DESC);
CREATE INDEX idx_audit_user  ON audit_logs (user_id);
CREATE INDEX idx_audit_action ON audit_logs (action);

/* ---------- backups / sessions ---------- */
CREATE INDEX idx_backups_created ON backups (created_at DESC);
CREATE INDEX idx_sessions_expire ON sessions (expire);

/* ---------- ดัชนีเรียงลำดับภาษาไทย (ICU) ----------
   สร้างเฉพาะเมื่อ collation "thai" มีอยู่ (002_types.sql) — ปลอดภัยกับทุกเซิร์ฟเวอร์ */
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_collation WHERE collname = 'thai') THEN
    CREATE INDEX idx_users_fullname_thai   ON users (fullname COLLATE "thai");
    CREATE INDEX idx_works_title_thai      ON works (title COLLATE "thai");
    CREATE INDEX idx_departments_name_thai ON departments (name COLLATE "thai");
    RAISE NOTICE 'สร้างดัชนีเรียงลำดับภาษาไทย (ICU collation "thai") เรียบร้อย';
  ELSE
    RAISE NOTICE 'ไม่พบ collation "thai" — ข้ามดัชนีภาษาไทย (ระบบใช้งานได้ปกติ)';
  END IF;
END $$;

COMMIT;

-- ตรวจผล:
--   SELECT indexname FROM pg_indexes WHERE schemaname = 'public' ORDER BY indexname;
