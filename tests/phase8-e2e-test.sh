#!/usr/bin/env bash
# ============================================================
# tests/phase8-e2e-test.sh — ทดสอบบูรณาการครบวงจร (Phase 8: E2E)
# ------------------------------------------------------------
# วิธีใช้:
#   ./tests/phase8-e2e-test.sh | tee tests/phase8-e2e-test-results.txt
#
# สคริปต์นี้ "รีเซ็ตสภาพแวดล้อมเอง" ก่อนรันทุกครั้ง:
#   1) หยุดเซิร์ฟเวอร์เดิม → ล้างฐานข้อมูล → migrate + seed ใหม่
#   2) ลบไฟล์ผลงาน id ≥ 113 ที่ค้างใน storage (จากการทดสอบรอบก่อน)
#   3) เริ่มเซิร์ฟเวอร์ใหม่ แล้วรันเวิร์กโฟลว์เต็ม:
#      นักศึกษาส่งผลงาน (ไฟล์จริงชื่อไทย) → อาจารย์ส่งกลับ → นักศึกษา
#      แก้ไขรอบ 2 → อาจารย์อนุมัติ → สั่งแปลง PDF→EPUB จริง (รอจบ) →
#      ระบบสกัดปกอัตโนมัติ → เผยแพร่ในคลัง → อ่านออนไลน์ (inline) →
#      ดาวน์โหลด (นับยอด) → แดชบอร์ดทุกบทบาท + ปูมการใช้งาน →
#      ผู้ดูแลสั่งสำรองข้อมูล (ตรวจ graceful degradation กรณีไม่มี pg_dump
#      — การสำรองจริงพิสูจน์แล้วใน phase5 ผ่าน 171/171)
#
# หมายเหตุ:
# - การแปลงใช้เครื่องมือสำเร็จรูปจริงตลอดสาย (OCRmyPDF ถ้าจำเป็น,
#   pdf2epubEX ผ่าน Podman, EPUBCheck บน Java) — งานละ ~10-30 วินาที
#   สคริปต์ poll รอจนงานจบ ไม่ใช้ sleep ตายตัว
# - ผลงานทดสอบจะได้รหัส #113 เสมอ (seed สดจบที่ #112)
# ============================================================
set -u
BASE="${BASE:-http://127.0.0.1:3000}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
JARS="$(mktemp -d)"
TMP="$(mktemp -d)"
SRVLOG="${SRVLOG:-/tmp/opencode/phase8-server.log}"
trap 'rm -rf "$JARS" "$TMP"' EXIT

PASS=0; FAIL=0

# ---------- ตัวช่วย (รูปแบบเดียวกับ phase5/phase6) ----------
req() { # METHOD PATH JAR [JSON]
  local m="$1" p="$2" jar="$3" data="${4:-}" out
  if [ -n "$data" ]; then
    out=$(curl -sS -w $'\n%{http_code}' -X "$m" -b "$jar" -c "$jar" \
      -H 'Content-Type: application/json' -d "$data" "$BASE$p" 2>/dev/null)
  else
    out=$(curl -sS -w $'\n%{http_code}' -X "$m" -b "$jar" -c "$jar" "$BASE$p" 2>/dev/null)
  fi
  CODE="${out##*$'\n'}"; BODY="${out%$'\n'*}"
}
up() { # PATH JAR [ตัวเลือก curl เพิ่ม เช่น -F ...]
  local p="$1" jar="$2"; shift 2
  local out
  out=$(curl -sS -w $'\n%{http_code}' -b "$jar" -c "$jar" "$@" "$BASE$p" 2>/dev/null)
  CODE="${out##*$'\n'}"; BODY="${out%$'\n'*}"
}
dl() { # PATH JAR — ดาวน์โหลดไฟล์ เก็บ header ที่ $TMP/headers.txt ไฟล์ที่ $TMP/out.bin
  CODE=$(curl -sS -D "$TMP/headers.txt" -o "$TMP/out.bin" -w '%{http_code}' \
    -b "$2" -c "$2" "$BASE$1" 2>/dev/null)
}
jq1() { printf '%s' "$BODY" | jq -r "$1" 2>/dev/null; }
ok() { # คำอธิบาย ค่าที่คาดหวัง ค่าที่ได้จริง
  if [ "$2" = "$3" ]; then PASS=$((PASS+1)); printf 'PASS  %s\n' "$1"
  else FAIL=$((FAIL+1))
    printf 'FAIL  %s\n     คาดหวัง: %s\n     ได้รับ : %s\n' "$1" "$2" "$3"; fi
}
okhas() { # คำอธิบาย ข้อความที่ต้องมี ค่าที่ได้จริง
  if printf '%s' "$3" | grep -qF "$2"; then PASS=$((PASS+1)); printf 'PASS  %s\n' "$1"
  else FAIL=$((FAIL+1))
    printf 'FAIL  %s\n     ต้องมีคำว่า: %s\n     ได้รับ : %s\n' "$1" "$2" "$3"; fi
}
oknum() { # คำอธิบาย ค่าขั้นต่ำ ค่าที่ได้จริง (ต้องมากกว่าหรือเท่ากับ)
  if [ "$3" -ge "$2" ] 2>/dev/null; then PASS=$((PASS+1)); printf 'PASS  %s\n' "$1"
  else FAIL=$((FAIL+1))
    printf 'FAIL  %s\n     ต้องได้อย่างน้อย: %s\n     ได้รับ : %s\n' "$1" "$2" "$3"; fi
}
hdrval() { tr -d '\r' < "$TMP/headers.txt" | grep -i "^$1:" | head -1 | cut -d' ' -f2-; }
section() { printf '\n===== %s =====\n' "$1"; }

# poll จนงานแปลงจบ (สำเร็จ/ล้มเหลว) — คืนค่าผ่านตัวแปร
# LAST_STATUS / SEEN_PROCESSING / MAX_STEPS / FINAL_BODY
waitconv() { # CONV_ID JAR
  local id="$1" jar="$2" tries=0
  LAST_STATUS=""; SEEN_PROCESSING="no"; MAX_STEPS=0; FINAL_BODY=""
  while [ "$tries" -lt 150 ]; do
    req GET "/api/teacher/conversions/$id" "$jar"
    FINAL_BODY="$BODY"
    LAST_STATUS="$(jq1 '.status')"
    if [ "$LAST_STATUS" = "processing" ]; then
      SEEN_PROCESSING="yes"
      local s
      s="$(jq1 '.stepsDone')"
      case "$s" in (*[!0-9]*|"") : ;; (*) [ "$s" -gt "$MAX_STEPS" ] && MAX_STEPS="$s" ;; esac
    fi
    if [ "$LAST_STATUS" = "success" ] || [ "$LAST_STATUS" = "failed" ]; then return 0; fi
    sleep 1; tries=$((tries+1))
  done
  return 1
}

S10="$JARS/student10.jar" # นักศึกษา 66010001 (แผนก 100)
T1="$JARS/teacher1.jar"   # อาจารย์ teacher1 (แผนก 100 + สิทธิ์ดู 101)
A="$JARS/admin.jar"       # ผู้ดูแลระบบ (admin)

# ============================================================
section "0) รีเซ็ตสภาพแวดล้อมทดสอบ (ฐานข้อมูล + ไฟล์ค้าง + เซิร์ฟเวอร์)"
# ============================================================
printf 'หยุดเซิร์ฟเวอร์เดิม (ถ้ามี)...\n'
SRV_PIDS="$(pgrep -f "[s]erver/app.js" || true)"
[ -n "$SRV_PIDS" ] && kill $SRV_PIDS 2>/dev/null
for _ in $(seq 1 30); do
  pgrep -f "[s]erver/app.js" >/dev/null 2>&1 || break
  sleep 0.5
done
ok "หยุดเซิร์ฟเวอร์เดิมสำเร็จ" "yes" \
  "$(pgrep -f "[s]erver/app.js" >/dev/null 2>&1 && echo no || echo yes)"

printf 'ล้างฐานข้อมูลและสร้างใหม่จาก seed...\n'
podman exec ebook-pg psql -U postgres -c 'DROP DATABASE IF EXISTS ebook_library;' >/dev/null 2>&1
podman exec ebook-pg psql -U postgres -c 'CREATE DATABASE ebook_library OWNER ebook_app;' >/dev/null 2>&1
if ( cd "$ROOT" && npm run --silent migrate >/dev/null 2>&1 && npm run --silent seed >/dev/null 2>&1 ); then
  DB_RESET="yes"
else
  DB_RESET="no"
fi
ok "DROP/CREATE + migrate + seed สำเร็จ" "yes" "$DB_RESET"
[ "$DB_RESET" = "no" ] && { echo "ไม่สามารถรีเซ็ตฐานข้อมูลได้ — ยกเลิกการทดสอบ"; exit 1; }

printf 'ลบไฟล์ผลงาน id ≥ 113 ที่ค้างจากการทดสอบรอบก่อน...\n'
CLEAN_N=0
for f in "$ROOT"/storage/originals/*.pdf; do
  [ -e "$f" ] || continue
  n="$(basename "$f")"; n="${n%%-*}"
  case "$n" in (*[!0-9]*|"") continue ;; esac
  if [ "$n" -ge 113 ]; then rm -f "$f"; CLEAN_N=$((CLEAN_N+1)); fi
done
for f in "$ROOT"/storage/epub/*.epub "$ROOT"/storage/covers/*.png; do
  [ -e "$f" ] || continue
  n="$(basename "$f")"; n="${n%%.*}"
  case "$n" in (*[!0-9]*|"") continue ;; esac
  if [ "$n" -ge 113 ]; then rm -f "$f"; CLEAN_N=$((CLEAN_N+1)); fi
done
rm -f "$ROOT"/storage/temp/* 2>/dev/null; rm -f "$ROOT"/storage/temp/.gitkeep.tmp 2>/dev/null
LEFTOVER="$(find "$ROOT/storage/originals" "$ROOT/storage/epub" "$ROOT/storage/covers" \
  -type f 2>/dev/null | while read -r f; do
    n="$(basename "$f")"; n="${n%%[-.]*}"
    case "$n" in (*[!0-9]*|"") continue ;; esac
    [ "$n" -ge 113 ] && echo "$f"
  done | head -1)"
printf '     (ลบไฟล์ค้างทิ้ง %s ไฟล์)\n' "$CLEAN_N"
ok "ไม่เหลือไฟล์ id ≥ 113 ค้างใน storage" "yes" "$([ -z "$LEFTOVER" ] && echo yes || echo no)"

if ( cd "$ROOT" && npm run --silent covers >/dev/null 2>&1 ); then COV_OK=yes; else COV_OK=no; fi
ok "สกัดปกย้อนหลัง (npm run covers) รันได้ (idempotent)" "yes" "$COV_OK"
for n in 101 102 107 109; do
  ok "ปกของเล่ม seed #$n มีอยู่บนดิสก์" "yes" \
    "$([ -s "$ROOT/storage/covers/$n.png" ] && echo yes || echo no)"
done

printf 'เริ่มเซิร์ฟเวอร์ใหม่ (log: %s)...\n' "$SRVLOG"
# เริ่มแบบแยกออกจาก process tree ของสคริปต์ เพื่อให้ทำงานต่อหลังสคริปต์จบ
# 1) systemd-run --user (เซิร์ฟเวอร์อยู่กับ systemd โดยตรง) 2) fallback setsid nohup
systemctl --user stop ebook-e2e-server.service >/dev/null 2>&1
systemctl --user reset-failed ebook-e2e-server.service >/dev/null 2>&1
if command -v systemd-run >/dev/null 2>&1 && \
   systemd-run --user --unit=ebook-e2e-server --working-directory="$ROOT" \
     /bin/sh -c "exec npm start >> '$SRVLOG' 2>&1" >/dev/null 2>&1; then
  SRV_MODE="systemd"
else
  ( cd "$ROOT" && setsid nohup npm start > "$SRVLOG" 2>&1 < /dev/null & )
  SRV_MODE="setsid"
fi
printf '     (โหมดเริ่มเซิร์ฟเวอร์: %s)\n' "$SRV_MODE"
READY=no
for _ in $(seq 1 60); do
  c="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 2 "$BASE/api/health" 2>/dev/null || true)"
  [ "$c" = "200" ] && { READY=yes; break; }
  sleep 0.5
done
ok "เซิร์ฟเวอร์ใหม่พร้อมใช้งาน (health 200)" "yes" "$READY"
[ "$READY" = "no" ] && { echo "เซิร์ฟเวอร์ไม่ขึ้น — ดู log ที่ $SRVLOG"; exit 1; }

# ============================================================
section "1) สภาพตั้งต้นหลังรีเซ็ต (ข้อมูล seed)"
# ============================================================
req GET /api/health /dev/null
ok "GET /api/health ตอบ 200 เชื่อมฐานข้อมูลได้" '{"ok":true,"db":true}' "$BODY"

req GET /api/library /dev/null
ok "คลังสาธารณะเริ่มต้น = 4 เล่ม (101/102/107/109)" "4" "$(jq1 '.total')"
ok "ทุกเล่มในชั้นมีปก (hasCover)" "yes" \
  "$(printf '%s' "$BODY" | jq -e 'all(.items[]; .hasCover == true)' >/dev/null 2>&1 && echo yes || echo no)"

req GET '/api/library?perPage=100' /dev/null
ok "รหัสเล่มที่เผยแพร่ตรง seed" "101,102,107,109" "$(jq1 '[.items[].id] | sort | join(",")')"

# ============================================================
section "2) นักศึกษาส่งผลงานใหม่ (อัปโหลด PDF จริง ชื่อไทย)"
# ============================================================
req POST /api/auth/login "$S10" '{"username":"66010001","password":"demo1234"}'
ok "ล็อกอินนักศึกษา 66010001 (แผนก 100)" "200|student" "$CODE|$(jq1 '.user.role')"
req GET /api/student/dashboard "$S10"
ok "แดชบอร์ด: เป็นสมาชิก 4 ผลงานก่อนเริ่ม (101/104/105/106)" "4" "$(jq1 '.stats.total')"

cp "$ROOT/tests/fixtures/thai-normal.pdf" "$TMP/โครงงานบูรณาการระบบ.pdf"
up /api/student/works "$S10" \
  -F 'title=การทดสอบบูรณาการระบบระบบคลังเอกสาร' \
  -F 'docType=project' \
  -F 'academicYear=2569' \
  -F 'abstract=บทคัดย่อทดสอบเวิร์กโฟลว์ครบวงจรตั้งแต่ส่ง ตรวจ แปลง จนเผยแพร่ในคลัง' \
  -F 'keywords=บูรณาการ, E2E, คลัง' \
  -F 'memberCodes=66010003' \
  -F "file=@$TMP/โครงงานบูรณาการระบบ.pdf;type=application/pdf"
ok "อัปโหลดสำเร็จ → ได้รหัสผลงาน #113" "200|113" "$CODE|$(jq1 '.id')"
ok "สถานะเริ่มต้น 'รอตรวจ'" "submitted|รอตรวจ" "$(jq1 '.status')|$(jq1 '.statusLabel')"
ok "บันทึกชื่อไฟล์ต้นฉบับภาษาไทย" "โครงงานบูรณาการระบบ.pdf" "$(jq1 '.file.fileName')"
ok "ตรวจเป็นไฟล์ PDF จริง (จำนวนหน้า/ชั้นข้อความบันทึกตอนสั่งแปลง)" "true" "$(jq1 '.fileChecks.isPdf')"
ok "ไฟล์เก็บจริงที่ storage/originals/113-r1.pdf" "yes" \
  "$([ -s "$ROOT/storage/originals/113-r1.pdf" ] && echo yes || echo no)"
ok "โฟลเดอร์ temp ไม่มีไฟล์ค้าง" "yes" \
  "$([ -z "$(ls -A "$ROOT/storage/temp" | grep -v '^\.gitkeep$')" ] && echo yes || echo no)"

req GET /api/student/works "$S10"
ok "ผลงานของฉันเพิ่มเป็น 5 รายการ" "5" "$(jq1 'length')"
req GET /api/student/works/113 "$S10"
ok "ดูรายละเอียด #113 ได้ (รอบ 1)" "200|1|submitted" \
  "$CODE|$(jq1 '.rounds | length')|$(jq1 '.status')"

# ============================================================
section "3) อาจารย์ตรวจและส่งกลับแก้ไข (รอบ 1)"
# ============================================================
req POST /api/auth/login "$T1" '{"username":"teacher1","password":"demo1234"}'
ok "ล็อกอินอาจารย์ teacher1" "200|teacher" "$CODE|$(jq1 '.user.role')"
req GET /api/teacher/dashboard "$T1"
ok "แดชบอร์ด: งานรอตรวจ 4 (seed 104,105,112 + ใหม่ #113)" "4" "$(jq1 '.stats.pendingReview')"
req GET /api/teacher/review-queue "$T1"
ok "คิวตรวจเห็น #113 เพิ่มเข้ามา" "4|yes" \
  "$(jq1 '.total')|$(printf '%s' "$BODY" | jq -e '[.items[].id] | index(113) != null' >/dev/null 2>&1 && echo yes || echo no)"

req POST /api/teacher/works/113/review "$T1" \
  '{"decision":"return","comment":"บทที่ 2 ยังไม่ครบ กรุณาเพิ่มรูปและตารางประกอบ"}'
ok "ส่งกลับ #113 สำเร็จ" "200|returned|ถูกส่งกลับ" \
  "$CODE|$(jq1 '.status')|$(jq1 '.statusLabel')"

req GET /api/student/dashboard "$S10"
ok "แดชบอร์ดนักศึกษาเห็นสถานะถูกส่งกลับ 2 เล่ม (105 + 113)" "2" "$(jq1 '.stats.returned')"
req GET /api/student/works/113 "$S10"
ok "นักศึกษาเห็นความเห็นของอาจารย์" \
  "1|return|บทที่ 2 ยังไม่ครบ กรุณาเพิ่มรูปและตารางประกอบ" \
  "$(jq1 '.reviews | length')|$(jq1 '.reviews[0].decision')|$(jq1 '.reviews[0].comment')"

# ============================================================
section "4) นักศึกษาแก้ไขและส่งรอบที่ 2"
# ============================================================
up "/api/student/works/113/resubmit" "$S10" \
  -F 'note=เพิ่มรูปและตารางประกอบครบทุกบทแล้ว' \
  -F "file=@$ROOT/tests/fixtures/thai-tables-images.pdf;type=application/pdf"
ok "ส่งแก้ไขรอบที่ 2 สำเร็จ" "200|2|submitted" \
  "$CODE|$(jq1 '.currentRound')|$(jq1 '.status')"
ok "ไฟล์รอบ 2 เก็บจริงที่ storage/originals/113-r2.pdf" "yes" \
  "$([ -s "$ROOT/storage/originals/113-r2.pdf" ] && echo yes || echo no)"
ok "ไฟล์รอบ 1 ยังอยู่ (เก็บประวัติการแก้ไข)" "yes" \
  "$([ -s "$ROOT/storage/originals/113-r1.pdf" ] && echo yes || echo no)"

req GET /api/student/works/113 "$S10"
ok "ประวัติรอบของ #113 = 2 รอบ (ไฟล์ล่าสุดรอบ 2)" "2|2" \
  "$(jq1 '.rounds | length')|$(jq1 '.file.round')"

req GET /api/teacher/review-queue "$T1"
ok "คิวตรวจยังเห็น #113 (ส่งแก้ไขรอบ 2)" "4|yes" \
  "$(jq1 '.total')|$(printf '%s' "$BODY" | jq -e '[.items[].id] | index(113) != null' >/dev/null 2>&1 && echo yes || echo no)"

# ============================================================
section "5) อาจารย์อนุมัติ → สั่งแปลงจริง → เผยแพร่อัตโนมัติ"
# ============================================================
req POST /api/teacher/works/113/review "$T1" \
  '{"decision":"approve","comment":"แก้ไขครบถ้วนแล้ว ผ่านการตรวจ"}'
ok "อนุมัติ #113 สำเร็จ" "200|approved|อนุมัติแล้ว" \
  "$CODE|$(jq1 '.status')|$(jq1 '.statusLabel')"

req GET /api/teacher/review-queue "$T1"
ok "คิวตรวจเหลือ 3 (104,105,112)" "3" "$(jq1 '.total')"

req GET /api/teacher/conversions/approved "$T1"
ok "รายการรอสั่งแปลงเห็น #113" "yes" \
  "$(printf '%s' "$BODY" | jq -e '[.[].id] | index(113) != null' >/dev/null 2>&1 && echo yes || echo no)"

req POST /api/teacher/conversions "$T1" '{"workId":113}'
ok "สั่งแปลง #113 → เข้าสถานะ processing ทันที" "200|processing" "$CODE|$(jq1 '.status')"
ok "ไฟล์รอบ 2 มีชั้นข้อความ ไม่ต้องใช้ OCR" "false" "$(jq1 '.neededOcr')"
CONV_ID="$(jq1 '.id')"
if [ -z "$CONV_ID" ] || [ "$CONV_ID" = "null" ]; then CONV_ID=205; fi

req GET /api/teacher/works/113 "$T1"
ok "ผลงาน #113 เปลี่ยนสถานะเป็น 'กำลังแปลง'" "converting" "$(jq1 '.status')"

printf 'รองานแปลงจบ (poll ทุก 1 วินาที สูงสุด 150 ครั้ง)...\n'
if waitconv "$CONV_ID" "$T1"; then WC=ok; else WC=timeout; fi
ok "งานแปลงจบภายในเวลา" "ok" "$WC"
BODY="$FINAL_BODY"
ok "งานแปลง #113 สำเร็จ (status=success)" "success" "$(jq1 '.status')"
ok "ครบทั้ง 5 ขั้นตอนการแปลง" "5" "$(jq1 '.stepsDone')"
ok "EPUBCheck ผ่าน: 0 errors 0 warnings" "0|0" \
  "$(jq1 '.epubcheck.errors')|$(jq1 '.epubcheck.warnings')"
okhas "ปูมการทำงานมีขั้นตอนเผยแพร่" "เผยแพร่" "$(jq1 '.log | join("\n")')"
okhas "ปูมการทำงานมีขั้นตอนสกัดปก" "[ปก]" "$(jq1 '.log | join("\n")')"
printf '     (เห็นสถานะ processing ระหว่างแปลง = %s)\n' "$SEEN_PROCESSING"

ok "ไฟล์ EPUB เก็บจริงที่ storage/epub/113.epub (>1KB)" "yes" \
  "$([ "$(stat -c%s "$ROOT/storage/epub/113.epub" 2>/dev/null || echo 0)" -gt 1000 ] && echo yes || echo no)"
ok "ระบบสกัดปกอัตโนมัติ → storage/covers/113.png เป็น PNG จริง" "yes" \
  "$([ "$(head -c 8 "$ROOT/storage/covers/113.png" 2>/dev/null | xxd -p)" = "89504e470d0a1a0a" ] && echo yes || echo no)"

req GET /api/teacher/works/113 "$T1"
ok "ผลงาน #113 เผยแพร่อัตโนมัติหลังแปลงสำเร็จ" "published|เผยแพร่แล้ว" \
  "$(jq1 '.status')|$(jq1 '.statusLabel')"
ok "มีข้อมูลวันที่เผยแพร่ (publishedAt)" "yes" \
  "$([ -n "$(jq1 '.publishedAt')" ] && [ "$(jq1 '.publishedAt')" != "null" ] && echo yes || echo no)"

# ============================================================
section "6) คลังสาธารณะ: ใช้งานเล่มใหม่ #113"
# ============================================================
req GET /api/library /dev/null
ok "คลังสาธารณะเพิ่มเป็น 5 เล่ม" "5" "$(jq1 '.total')"
ok "การ์ด #113 ในชั้นมีปกจริง (hasCover)" "yes" \
  "$(printf '%s' "$BODY" | jq -e '[.items[] | select(.id == 113)][0].hasCover == true' >/dev/null 2>&1 && echo yes || echo no)"

req GET /api/library/113 /dev/null
ok "รายละเอียด #113: ไฟล์ EPUB 113.epub" "113.epub" "$(jq1 '.epub.fileName')"
ok "จำนวนหน้าตามไฟล์รอบล่าสุด = 3" "3" "$(jq1 '.fileChecks.pages')"
ok "ยอดดาวน์โหลดเริ่มต้น 0" "0" "$(jq1 '.downloadCount')"
ok "เห็นสมาชิก 2 คน (ผู้ส่ง + 66010003)" "2" "$(jq1 '.memberNames | length')"

dl /api/library/113/cover /dev/null
ok "ปก #113 ตอบ 200 เป็น image/png" "200|image/png" "$CODE|$(hdrval Content-Type)"
ok "เนื้อไฟล์ปกเป็น PNG จริง (magic number)" "yes" \
  "$([ "$(head -c 8 "$TMP/out.bin" | xxd -p)" = "89504e470d0a1a0a" ] && echo yes || echo no)"

dl "/api/library/113/epub?inline=1" /dev/null
ok "อ่านออนไลน์ (inline) → 200 เป็น attachment ไม่ได้" "200|inline" \
  "$CODE|$(hdrval Content-Disposition | grep -q 'inline' && echo inline || echo attachment)"
req GET /api/library/113 /dev/null
ok "อ่านออนไลน์ไม่นับยอดดาวน์โหลด" "0" "$(jq1 '.downloadCount')"

dl /api/library/113/epub /dev/null
ok "ดาวน์โหลด EPUB → 200 เป็น application/epub+zip" \
  "200|application/epub+zip" "$CODE|$(hdrval Content-Type)"
ok "ขนาด EPUB ที่ได้รับ > 1000 ไบต์" "yes" \
  "$([ "$(stat -c%s "$TMP/out.bin")" -gt 1000 ] && echo yes || echo no)"
req GET /api/library/113 /dev/null
ok "ยอดดาวน์โหลดเพิ่มเป็น 1" "1" "$(jq1 '.downloadCount')"

dl /api/library/113/pdf /dev/null
ok "ดาวน์โหลด PDF ต้นฉบับ → 200 เป็น application/pdf" \
  "200|application/pdf" "$CODE|$(hdrval Content-Type)"
req GET /api/library/113 /dev/null
ok "ยอมดาวน์โหลดนับเฉพาะ E-Book (PDF ต้นฉบับไม่นับ) ยังเป็น 1" "1" "$(jq1 '.downloadCount')"

req GET "/api/search?q=$(jq -rn --arg x 'บูรณาการ' '$x|@uri')" /dev/null
ok "ค้นหาคำใหม่ 'บูรณาการ' เจอ #113" "1|113" "$(jq1 '.total')|$(jq1 '.items[0].id')"
req GET /api/library/113/related /dev/null
ok "ผลงานที่เกี่ยวข้อง (แผนก 100) ≥ 1 เล่ม" "yes" \
  "$([ "$(jq1 'length')" -ge 1 ] 2>/dev/null && echo yes || echo no)"

req GET /api/student/works/113 "$S10"
ok "นักศึกษาเห็นประวัติการตรวจ 2 รอบ (return → approve)" "2|return|approve" \
  "$(jq1 '.reviews | length')|$(jq1 '.reviews[0].decision')|$(jq1 '.reviews[1].decision')"

# ============================================================
section "7) แดชบอร์ดทุกบทบาท + ปูมการใช้งาน"
# ============================================================
req GET /api/student/dashboard "$S10"
ok "แดชบอร์ดนักศึกษา: เผยแพร่แล้ว 2 เล่ม (101 + 113)" "2" "$(jq1 '.stats.published')"
ok "แดชบอร์ดนักศึกษา: งานล่าสุดคือ #113" "113" "$(jq1 '.latest.id')"

req GET /api/teacher/dashboard "$T1"
ok "แดชบอร์ดอาจารย์: งานรอตรวจคงเหลือ 3" "3" "$(jq1 '.stats.pendingReview')"
req GET '/api/teacher/group-library?status=published' "$T1"
ok "คลังกลุ่มเห็นเล่มเผยแพร่แล้ว 4 (101,102,113 แผนก 100 + 107 แผนก 101)" "4" "$(jq1 '.total')"

req POST /api/auth/login "$A" '{"username":"admin","password":"demo1234"}'
ok "ล็อกอินผู้ดูแลระบบ admin" "200|admin" "$CODE|$(jq1 '.user.role')"
req GET /api/admin/dashboard "$A"
ok "แดชบอร์ดแอดมิน: ผลงานรวม 13 (seed 12 + #113)" "13" "$(jq1 '.works.total')"
ok "แดชบอร์ดแอดมิน: เผยแพร่แล้ว 5 เล่ม" "5" "$(jq1 '.works.published')"

req GET '/api/admin/logs?action=book_approve&perPage=10' "$A"
ok "ปูม: บันทึกการอนุมัติผลงาน #113" "yes" \
  "$(printf '%s' "$BODY" | grep -q 'อนุมัติผลงาน #113' && echo yes || echo no)"
req GET '/api/admin/logs?action=convert_success&perPage=10' "$A"
ok "ปูม: บันทึกการแปลงสำเร็จของ #113" "yes" \
  "$(printf '%s' "$BODY" | grep -q '113' && echo yes || echo no)"
req GET '/api/admin/logs?action=download&perPage=10' "$A"
oknum "ปูม: บันทึกการดาวน์โหลด #113 ≥ 2 รายการ" "2" "$(jq1 '.total')"
req GET '/api/admin/logs?q=113&perPage=10' "$A"
oknum "ค้นปูมด้วย '113' เจอหลายเหตุการณ์ (ส่ง/ตรวจ/แปลง/เผยแพร่)" "4" "$(jq1 '.total')"

# ============================================================
section "8) ผู้ดูแลระบบ — สำรองข้อมูล"
# ============================================================
# หมายเหตุ: เครื่องทดสอบนี้ไม่ได้ติดตั้ง postgresql-client (pg_dump)
# จึงข้ามการสำรอง "จริง" — การสำรอง/กู้คืนเต็มรูปแบบพิสูจน์แล้วใน phase5
# (pg_dump + pg_restore + tar จริง ผ่าน 171/171) E2E นี้ตรวจว่าระบบ
# "ปฏิเสธอย่างปลอดภัย" เมื่อเครื่องไม่มีเครื่องมือ แทนการพังกลางทาง
req GET /api/admin/backups "$A"
ok "รายการไฟล์สำรอง (จาก seed) เรียกดูได้" "yes" \
  "$([ "$(jq1 'length')" -ge 1 ] 2>/dev/null && echo yes || echo no)"
req POST /api/admin/backups "$A" \
  '{"parts":["database","files"],"note":"สำรองหลังทดสอบ E2E Phase 8"}'
ok "เครื่องไม่มี pg_dump → ปฏิเสธ 400" "400" "$CODE"
okhas "ข้อความไทยชี้แจงวิธีแก้ (ติดตั้ง postgresql-client)" "ติดตั้ง postgresql-client" "$(jq1 '.error')"
req POST /api/admin/backups "$A" '{"parts":["ไม่มีส่วนนี้"]}'
ok "เลือกส่วนสำรองไม่ถูกต้อง → 400 ข้อความไทย" "400" "$CODE"
printf '     (ข้ามการสำรองจริง: เครื่องนี้ไม่มี pg_dump — พิสูจน์เต็มรูปแบบแล้วใน phase5)\n'

# ============================================================
printf '\n===== สรุปผล =====\n'
printf 'ผ่าน: %d / ทั้งหมด %d\n' "$PASS" "$((PASS+FAIL))"
if [ "$FAIL" -gt 0 ]; then
  printf 'ไม่ผ่าน: %d รายการ\n' "$FAIL"
  exit 1
fi
printf 'ทุกรายการผ่าน\n'
