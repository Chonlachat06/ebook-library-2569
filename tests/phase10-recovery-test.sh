#!/usr/bin/env bash
# ============================================================
# tests/phase10-recovery-test.sh — ทดสอบการกู้งานแปลงที่ค้าง (Phase 10)
# ------------------------------------------------------------
# ตรวจว่าเมื่อเซิร์ฟเวอร์รีสตาร์ตกลางงานแปลง ระบบจะปิดงานที่ค้าง
# (status=processing / work=converting) เป็น failed + convert_failed
# เพื่อให้อาจารย์กด "แปลงใหม่" ได้ — และล้าง container/โฟลเดอร์ชั่วคราว
#
# วิธีใช้: เปิดเซิร์ฟเวอร์ (npm start) แล้วรัน
#   ./tests/phase10-recovery-test.sh | tee tests/phase10-recovery-test-results.txt
# สคริปต์จะสร้างผลงานชั่วคราว #990 แล้วลบทิ้งเมื่อจบ (ไม่แตะข้อมูลอื่น)
# ============================================================
set -u
BASE="${BASE:-http://127.0.0.1:3000}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DB_NAME="$(grep -E '^DB_NAME=' "$ROOT/.env" 2>/dev/null | head -1 | cut -d= -f2)"
DB_NAME="${DB_NAME:-ebook_library}"
PASS=0; FAIL=0

ok() {
  if [ "$2" = "$3" ]; then PASS=$((PASS+1)); printf 'PASS  %s\n' "$1"
  else FAIL=$((FAIL+1))
    printf 'FAIL  %s\n     คาดหวัง: %s\n     ได้รับ : %s\n' "$1" "$2" "$3"; fi
}
okhas() {
  if printf '%s' "$3" | grep -qF "$2"; then PASS=$((PASS+1)); printf 'PASS  %s\n' "$1"
  else FAIL=$((FAIL+1))
    printf 'FAIL  %s\n     ต้องมีคำว่า: %s\n     ได้รับ : %s\n' "$1" "$2" "$3"; fi
}
psqlq() { podman exec ebook-pg psql -U postgres -d "$DB_NAME" -At -c "$1" 2>/dev/null; }
cleanup() {
  psqlq "DELETE FROM works WHERE id = 990;" >/dev/null 2>&1
  rm -f "$ROOT/storage/originals/990-r1.pdf"
}
trap cleanup EXIT

section() { printf '\n===== %s =====\n' "$1"; }

# ---------- 0) เซิร์ฟเวอร์ + ฐานข้อมูลพร้อม ----------
section "0) ความพร้อมของระบบ"
CODE=$(curl -sS -o /dev/null -w '%{http_code}' "$BASE/api/health" 2>/dev/null)
ok "GET /api/health ตอบ 200" "200" "$CODE"
if ! podman container exists ebook-pg >/dev/null 2>&1; then
  echo "ไม่พบ container ebook-pg — ต้องมีฐานข้อมูลสำหรับตรวจผลโดยตรง"
  exit 1
fi

# ---------- 1) จำลองงานที่ค้างหลังรีสตาร์ต ----------
section "1) สร้างงานแปลงค้างจำลอง (เสมือนเซิร์ฟเวอร์หยุดกลางทาง)"
cleanup
cp "$ROOT/tests/fixtures/thai-multipage.pdf" "$ROOT/storage/originals/990-r1.pdf"
psqlq "
INSERT INTO works (id,title,abstract,keywords,doc_type,academic_year,department_id,advisor_id,status,current_round,submitted_at,approved_at)
VALUES (990,'ทดสอบกู้งานแปลงที่ค้างหลังรีสตาร์ต','ทดสอบ startup recovery','ทดสอบ, recovery','project','2569',100,2,'approved',1,now(),now());
INSERT INTO files (work_id,kind,original_name,stored_name,size_bytes,mime_type,pages,has_text_layer)
VALUES (990,'pdf','990-r1.pdf','990-r1.pdf',57569,'application/pdf',3,true);
INSERT INTO work_rounds (work_id,round_no,pdf_file_id,submitted_at)
SELECT 990,1,id,now() FROM files WHERE stored_name='990-r1.pdf';
INSERT INTO conversions (work_id,round_id,requested_by,status,progress,steps_done,needed_ocr,started_at,log_text)
SELECT 990,r.id,2,'processing',55,3,false,now() - interval '2 minutes',
       ARRAY['[ระบบ] เริ่มงานแปลงงาน #990','[pdf2epubEX] กำลังแปลงเป็น EPUB 3 Fixed Layout...']
FROM work_rounds r WHERE r.work_id=990;
" >/dev/null
CONV_ID=$(psqlq "SELECT id FROM conversions WHERE work_id=990 ORDER BY id DESC LIMIT 1;")
ok "สร้างงานแปลงค้างสถานะ processing สำเร็จ" "yes" \
  "$([ -n "$CONV_ID" ] && [ "$(psqlq "SELECT status FROM conversions WHERE id=$CONV_ID;")" = processing ] && echo yes || echo no)"

TMPDIR_FAKE="$ROOT/storage/temp/conv-$CONV_ID-test"
mkdir -p "$TMPDIR_FAKE"
touch "$TMPDIR_FAKE/stale.pdf"

# ---------- 2) เรียกตัวกู้งาน (โค้ดเดียวกับตอนเซิร์ฟเวอร์บูต) ----------
section "2) กู้งานค้างด้วย recoverInterruptedJobs()"
ROWS=$(cd "$ROOT" && node -e "
const r = require('./server/services/conversion-runner.service');
const { pool } = require('./server/db');
r.recoverInterruptedJobs().then(async (rows) => {
  console.log(rows.length);
  await pool.end();
}).catch((e) => { console.error(e.message); process.exit(1); });
" 2>/dev/null)
ok "พบและกู้งานค้าง 1 งาน" "1" "$ROWS"

DB_STATUS=$(psqlq "SELECT status FROM conversions WHERE id=$CONV_ID;")
ok "งานแปลงค้างถูกปิดเป็น failed" "failed" "$DB_STATUS"
okhas "ข้อความแจ้งสาเหตุระบุการรีสตาร์ต" "รีสตาร์ต" "$(psqlq "SELECT error_message FROM conversions WHERE id=$CONV_ID;")"
ok "ระยะเวลาแสดงว่าไม่ทราบ (หยุดกลางทาง)" "ไม่ทราบ (หยุดกลางทาง)" \
  "$(psqlq "SELECT duration_text FROM conversions WHERE id=$CONV_ID;")"
ok "ผลงานถูกเปลี่ยนเป็น convert_failed (กดแปลงใหม่ได้)" "convert_failed" \
  "$(psqlq "SELECT status FROM works WHERE id=990;")"
okhas "บันทึก audit log การกู้งาน" "รีสตาร์ตระหว่างแปลง" \
  "$(psqlq "SELECT detail FROM audit_logs WHERE action='convert_fail' AND detail LIKE '%งานแปลง #$CONV_ID%' ORDER BY id DESC LIMIT 1;")"
ok "ล้างโฟลเดอร์ชั่วคราวของงานค้างแล้ว" "no" \
  "$([ -d "$TMPDIR_FAKE" ] && echo yes || echo no)"

# ---------- 3) เรียกซ้ำต้องไม่ทำอะไร (idempotent) ----------
section "3) เรียกตัวกู้อีกครั้งต้องไม่แตะงานที่ปิดแล้ว"
ROWS2=$(cd "$ROOT" && node -e "
const r = require('./server/services/conversion-runner.service');
const { pool } = require('./server/db');
r.recoverInterruptedJobs().then(async (rows) => {
  console.log(rows.length);
  await pool.end();
}).catch((e) => { console.error(e.message); process.exit(1); });
" 2>/dev/null)
ok "ไม่มีงานค้างให้กู้เพิ่ม" "0" "$ROWS2"

# ---------- 4) ทำความสะอาดข้อมูลทดสอบ ----------
section "4) ลบข้อมูลทดสอบ"
cleanup
ok "ลบผลงานทดสอบ #990 แล้ว" "0" "$(psqlq "SELECT count(*) FROM works WHERE id=990;")"

section "สรุปผลการทดสอบ"
printf '\nผ่าน: %d รายการ\nไม่ผ่าน: %d รายการ\nรวม: %d รายการ\n' \
  "$PASS" "$FAIL" "$((PASS+FAIL))"
if [ "$FAIL" -gt 0 ]; then
  printf '\n===> มีรายการที่ไม่ผ่าน กรุณาตรวจรายการ FAIL ด้านบน\n'
  exit 1
fi
printf '\n===> ผ่านการทดสอบทั้งหมด\n'
exit 0
