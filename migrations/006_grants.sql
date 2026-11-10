-- ============================================================
-- 006_grants.sql — สิทธิ์ของบัญชีแอปพลิเคชัน (ebook_app)
-- ------------------------------------------------------------
-- หลักการ "สิทธิน้อยที่สุดที่ใช้งานได้" (least privilege):
--   ebook_app ทำได้เฉพาะ SELECT / INSERT / UPDATE / DELETE ของข้อมูล
--   ไม่สามารถ DROP / TRUNCATE / ALTER โครงสร้าง (เป็นงานของผู้ดูแล)
--
-- หมายเหตุ: รันด้วยผู้ดูแล (postgres) หรือเจ้าของฐานข้อมูลก็ได้
--   ถ้ารันในชื่อ ebook_app เอง คำสั่ง GRANT เป็นแบบไม่ทำอันตราย
-- ============================================================

SET client_encoding = 'UTF8';

BEGIN;

GRANT USAGE ON SCHEMA public TO ebook_app;

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ebook_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ebook_app;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO ebook_app;

/* ตาราง/ลำดับที่จะถูกสร้างในอนาคต (กันเผื่อ) */
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ebook_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO ebook_app;

COMMIT;

-- ตรวจผล (รันด้วยบัญชี ebook_app):
--   SELECT count(*) FROM works;                    -- อ่านได้ (12)
--   DROP TABLE audit_logs;                         -- ต้องถูกปฏิเสธ: must be owner
