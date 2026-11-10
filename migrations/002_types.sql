-- ============================================================
-- 002_types.sql — ชนิดข้อมูลแบบ ENUM + Collation ภาษาไทย
-- ------------------------------------------------------------
-- กำหนดค่าที่ระบบยอมรับเป็น ENUM เพื่อป้องกันข้อมูลนอกระบบ
--   dept_level       : faculty (คณะ) / branch (สาขา) / department (แผนก)
--   user_role        : admin / teacher / student
--   work_status      : สถานะผลงาน 6 แบบตามข้อกำหนด
--                      submitted → returned / approved → converting → published
--                      (และ convert_failed เมื่อแปลงไม่สำเร็จ)
--   doc_type         : project (โครงงาน) / research (งานวิจัย)
--   review_decision  : approve (อนุมัติ) / return (ส่งกลับแก้ไข)
--   conversion_status: pending / processing / success / failed
--   file_kind        : pdf (ต้นฉบับ) / epub (E-Book)
--   access_level     : view (ดูได้) / review (ตรวจได้) — สิทธิ์ข้ามแผนก
--
-- Collation "thai" (ICU) : ทำให้ ORDER BY ชื่อ/ชื่อเรื่องภาษาไทย
--   เรียงถูกต้องตามลำดับพยัญชนะไทย (ก ข ค...) แทนลำดับ code point
-- ============================================================

SET client_encoding = 'UTF8';

BEGIN;

CREATE TYPE dept_level       AS ENUM ('faculty', 'branch', 'department');
CREATE TYPE user_role        AS ENUM ('admin', 'teacher', 'student');
CREATE TYPE work_status      AS ENUM ('submitted', 'returned', 'approved',
                                       'converting', 'published', 'convert_failed');
CREATE TYPE doc_type         AS ENUM ('project', 'research');
CREATE TYPE review_decision  AS ENUM ('approve', 'return');
CREATE TYPE conversion_status AS ENUM ('pending', 'processing', 'success', 'failed');
CREATE TYPE file_kind        AS ENUM ('pdf', 'epub');
CREATE TYPE access_level     AS ENUM ('view', 'review');

/* Collation ภาษาไทย — ถ้าเซิร์ฟเวอร์ไม่มี ICU ให้ข้ามอย่างปลอดภัย
   (ระบบยังใช้งานได้ แต่การเรียงลำดับภาษาไทยใช้ค่าเริ่มต้น) */
DO $$
BEGIN
  CREATE COLLATION IF NOT EXISTS "thai" (provider = icu, locale = 'th');
  RAISE NOTICE 'สร้าง ICU collation "thai" เรียบร้อย — ORDER BY ภาษาไทยเรียงตามพยัญชนะไทย';
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'ข้ามการสร้าง collation "thai" (%), ระบบใช้ collation เริ่มต้น', SQLERRM;
END $$;

COMMIT;

-- ตรวจผล:
--   SELECT typname FROM pg_type WHERE typname IN
--     ('dept_level','user_role','work_status','doc_type','review_decision',
--      'conversion_status','file_kind','access_level');
--   SELECT collname FROM pg_collation WHERE collname = 'thai';
