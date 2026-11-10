-- ============================================================
-- 001_extensions.sql — ส่วนขยายของ PostgreSQL
-- Phase 4: PostgreSQL Database — ระบบคลังจัดเก็บเล่มโครงงานและงานวิจัย E-Book
-- ------------------------------------------------------------
-- pgcrypto : crypt()/gen_salt('bf') สำหรับแฮชรหัสผ่านแบบ bcrypt
--            ($2a$... — ตรวจสอบได้ด้วย bcryptjs ใน Backend Phase 5)
-- citext   : ชื่อผู้ใช้ไม่สนใจตัวพิมพ์ใหญ่-เล็ก (Admin = admin)
-- ============================================================
-- วิธีรัน (ทดสอบ): podman exec -i <container> psql -U postgres -d ebook_library \
--                     -v ON_ERROR_STOP=1 < migrations/001_extensions.sql
-- (Phase 5 จะมีสคริปต์ migrate.js รันไฟล์ใน migrations/ ตามลำดับหมายเลขอัตโนมัติ)
-- ============================================================

SET client_encoding = 'UTF8';

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS citext;

COMMIT;

-- ตรวจผล:
--   SELECT extname FROM pg_extension WHERE extname IN ('pgcrypto','citext');
