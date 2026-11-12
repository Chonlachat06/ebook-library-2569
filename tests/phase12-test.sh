#!/usr/bin/env bash
# ============================================================
# tests/phase12-test.sh — ประสบการณ์เปิดหนังสือจริง + คลังไฟล์ PDF
# ------------------------------------------------------------
# ตรวจสามชั้น:
#   A) ไฟล์จริงที่เสิร์ฟ: โครงหน้า reader (กระดาษซ้าย/สันหนังสือ/พับหน้า/
#      โซนคลิก/ความคืบหน้า/เต็มหน้าจอ) และหน้าคลังไฟล์ PDF แยกจาก EPUB
#   B) API: คลัง PDF กรองเฉพาะไฟล์ PDF จริง + endpoint inline/attachment
#   C) เบราว์เซอร์จริงผ่าน Chrome DevTools Protocol (ไม่ใช้ CDN):
#      - จอใหญ่เปิดทีละหน้า เอกสารหน้าแรกอยู่ทางขวา ครึ่งซ้ายเป็นกระดาษว่าง
#      - มี iframe เดียว ไม่จับคู่สองหน้าแบบหนังสือนิทาน
#      - เล่มแนวนอน #114 และแนวตั้ง #107 ได้สัดส่วนหน้าตรงต้นฉบับ
#        (จำนวนหน้าของ reader = จำนวน section ใน EPUB ไม่ใช่หน้า PDF)
#      - เล่ม #113 หน้าสุดท้ายอยู่ขวาและปุ่มถัดไปถูกปิด
#      - มือถือหน้าเดียว เต็มความกว้าง ไม่มี scroll แนวนอน
#      - แอนิเมชันพับหน้า โซนคลิก คีย์ลัด ปุ่มปิดที่ขอบเล่ม
#      - คลัง PDF: ค้นหา/กรอง/ล้างตัวกรอง/เปิดอ่าน inline/ดาวน์โหลด
#      - บันทึกภาพหลักฐานลง tests/screenshots/phase12/
#
# ต้องมีเล่มทดสอบที่เผยแพร่แล้ว (#114, #113, #107) และเปิดเซิร์ฟเวอร์:
#   ./tests/phase12-test.sh | tee tests/phase12-test-results.txt
# ============================================================
set -u
BASE="${BASE:-http://127.0.0.1:3000}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TMP="$(mktemp -d)"
SHOT="$ROOT/tests/screenshots/phase12"
READER_HARNESS="$ROOT/tests/harness/phase12/reader-check.js"
PDF_HARNESS="$ROOT/tests/harness/phase12/pdf-check.js"
CHROME="${CHROME:-google-chrome}"
mkdir -p "$SHOT"

PASS=0; FAIL=0
CHROME_PID=""

ok() {
  if [ "$2" = "$3" ]; then PASS=$((PASS+1)); printf 'PASS  %s\n' "$1"
  else FAIL=$((FAIL+1))
    printf 'FAIL  %s\n     คาดหวัง: %s\n     ได้รับ : %s\n' "$1" "$2" "$3"; fi
}
okhas() {
  if printf '%s' "$3" | grep -qF "$2"; then PASS=$((PASS+1)); printf 'PASS  %s\n' "$1"
  else FAIL=$((FAIL+1))
    printf 'FAIL  %s\n     ต้องมีคำว่า: %s\n     ได้รับ (บางส่วน): %s\n' "$1" "$2" "$(printf '%s' "$3" | head -c 300)"; fi
}
oknothas() {
  if printf '%s' "$3" | grep -qF "$2"; then FAIL=$((FAIL+1))
    printf 'FAIL  %s\n     ต้องไม่มีคำว่า: %s\n' "$1" "$2"
  else PASS=$((PASS+1)); printf 'PASS  %s\n' "$1"; fi
}
section() { printf '\n===== %s =====\n' "$1"; }
cleanup() {
  if [ -n "$CHROME_PID" ]; then
    kill "$CHROME_PID" >/dev/null 2>&1 || true
    wait "$CHROME_PID" 2>/dev/null || true
    sleep 1
  fi
  rm -rf "$TMP" 2>/dev/null || true
}
trap cleanup EXIT

# ---------- 0) ความพร้อม ----------
section "0) ความพร้อมของระบบ เล่มทดสอบ และ API คลัง PDF"
CODE=$(curl -sS -o /dev/null -w '%{http_code}' --max-time 5 "$BASE/api/health" 2>/dev/null || true)
ok "GET /api/health ตอบ 200" "200" "$CODE"

for BOOK in 114 113 107; do
  BOOK_JSON=$(curl -sS --max-time 5 "$BASE/api/library/$BOOK" 2>/dev/null || true)
  TITLE=$(printf '%s' "$BOOK_JSON" | jq -r '.title // empty' 2>/dev/null)
  STATUS=$(printf '%s' "$BOOK_JSON" | jq -r '.status // empty' 2>/dev/null)
  if [ -z "$TITLE" ]; then
    echo "ไม่พบเล่ม #$BOOK — ต้องเตรียมข้อมูลทดสอบก่อน (ดู docs/TESTING.md)"
    exit 1
  fi
  ok "เล่มทดสอบ #$BOOK พร้อมอ่าน" "published" "$STATUS"
done

PDF_JSON=$(curl -sS --max-time 5 "$BASE/api/library/pdfs" 2>/dev/null || true)
PDF_TOTAL=$(printf '%s' "$PDF_JSON" | jq -r '.total // 0' 2>/dev/null)
ok "GET /api/library/pdfs ตอบรายการไฟล์ PDF" "yes" \
  "$([ "${PDF_TOTAL:-0}" -ge 3 ] && echo yes || echo no)"
ok "คลัง PDF กรองเฉพาะไฟล์ที่มี PDF จริง" "yes" \
  "$(printf '%s' "$PDF_JSON" | jq -r '[.items[] | select((.file.fileName // "") != "")] | length > 0' 2>/dev/null | grep -q true && echo yes || echo no)"
ok "คลัง PDF แสดงจำนวนหน้า" "yes" \
  "$(printf '%s' "$PDF_JSON" | jq -r '[.items[] | select(.pages != null and .pages > 0)] | length > 0' 2>/dev/null | grep -q true && echo yes || echo no)"
ok "คลัง PDF ไม่ปนผลงานที่ยังไม่เผยแพร่" "yes" \
  "$(printf '%s' "$PDF_JSON" | jq -r '[.items[] | select(.status != null and .status != "published")] | length == 0' 2>/dev/null | grep -q true && echo yes || echo no)"

INLINE_HEADERS=$(curl -sS -D - -o "$TMP/inline.pdf" --max-time 10 \
  "$BASE/api/library/114/pdf?inline=1" 2>/dev/null || true)
ATTACH_HEADERS=$(curl -sS -D - -o "$TMP/attach.pdf" --max-time 10 \
  "$BASE/api/library/114/pdf" 2>/dev/null || true)
ok "endpoint PDF ตอบไฟล์จริง (inline)" "yes" \
  "$([ -s "$TMP/inline.pdf" ] && head -c 4 "$TMP/inline.pdf" | grep -q '%PDF' && echo yes || echo no)"
ok "endpoint inline ใช้ Content-Type application/pdf" "yes" \
  "$(printf '%s' "$INLINE_HEADERS" | grep -qi '^content-type: application/pdf' && echo yes || echo no)"
ok "endpoint inline แสดงในเบราว์เซอร์ (inline)" "yes" \
  "$(printf '%s' "$INLINE_HEADERS" | grep -qi '^content-disposition: inline' && echo yes || echo no)"
ok "endpoint ดาวน์โหลดเป็น attachment" "yes" \
  "$(printf '%s' "$ATTACH_HEADERS" | grep -qi '^content-disposition: attachment' && echo yes || echo no)"

# ---------- 1) ไฟล์จริงที่เสิร์ฟ ----------
section "1) โครงหน้า reader: กระดาษซ้าย หน้าเดียวทางขวา แอนิเมชัน และโซนคลิก"
dl() { curl -sS --max-time 5 "$BASE$1" 2>/dev/null || true; }

HTML="$(dl "/library/read.html?id=114")"
for NEEDLE in 'id="reader-stage"' 'id="reader-paper"' 'id="reader-spine"' \
  'id="reader-flip"' 'id="reader-zone-prev"' 'id="reader-zone-next"' \
  'id="reader-progress"' 'id="reader-fullscreen-btn"' 'id="reader-cover"' \
  'id="reader-open-btn"'; do
  okhas "read.html มี $NEEDLE" "$NEEDLE" "$HTML"
done
okhas "read.html มีลิงก์ไปคลังไฟล์ PDF" 'href="/library/pdf.html"' "$HTML"
oknothas "read.html ไม่มีการอ้างอิง CDN ภายนอก" 'cdn.jsdelivr' "$HTML"

JS="$(dl "/js/pages/reader.js")"
for NEEDLE in 'BOOK_MIN_PAGE_WIDTH' 'readRatioFromBook' 'meta[name="viewport"]' \
  "spread: 'none'" 'is-turning-next' 'reader-stage--book' \
  'touchstart' 'requestFullscreen' 'reader-flip'; do
  okhas "reader.js มี $NEEDLE" "$NEEDLE" "$JS"
done
okhas "reader.js เปิด EPUB จาก endpoint inline" '/epub?inline=1' "$JS"
oknothas "reader.js ไม่มี debug global ค้างในโค้ด" '__readerDebug' "$JS"
oknothas "reader.js ไม่จับคู่สองหน้าแบบเดิม" 'handleNextPrePaginated' "$JS"

CSS="$(dl "/css/pages.css")"
for NEEDLE in '.reader-paper {' '.reader-stage[data-mode="book"] .reader-view' \
  '.reader-stage.is-turning-next .reader-view' '.reader-spine {' \
  '.reader-flip {' '@keyframes readerFlipNext' '.reader-zone--next {' \
  '.reader-stage[data-mode="single"] .reader-flip'; do
  okhas "pages.css มี $NEEDLE" "$NEEDLE" "$CSS"
done

section "2) หน้าคลังไฟล์ PDF แยกจากระบบคลังเอกสาร"
PDF_HTML="$(dl "/library/pdf.html")"
for NEEDLE in 'id="pdf-search-form"' 'id="pdf-list"' 'id="pdf-item-template"' \
  'id="pdf-pagination"' 'id="pdf-empty"'; do
  okhas "pdf.html มี $NEEDLE" "$NEEDLE" "$PDF_HTML"
done
okhas "pdf.html ไฮไลต์เมนูคลังไฟล์ PDF" 'href="/library/pdf.html" aria-current="page"' "$PDF_HTML"

PDF_JS="$(dl "/js/pages/pdf-library.js")"
okhas "pdf-library.js เรียก /api/library/pdfs" '/api/library/pdfs' "$PDF_JS"
okhas "pdf-library.js เปิดอ่านด้วย ?inline=1" '?inline=1' "$PDF_JS"
okhas "pdf-library.js ใช้ pagination ร่วมของเว็บ" 'renderPagination' "$PDF_JS"

# ---------- 3) เบราว์เซอร์จริง ----------
section "3) เบราว์เซอร์จริง: เปิดทีละหน้าทางขวา + คลังไฟล์ PDF"
"$CHROME" --headless=new --disable-gpu --no-sandbox --hide-scrollbars \
  --remote-debugging-port=0 --user-data-dir="$TMP/chrome-prof" \
  about:blank > "$TMP/chrome.log" 2>&1 &
CHROME_PID=$!

for _ in $(seq 1 80); do
  [ -s "$TMP/chrome-prof/DevToolsActivePort" ] && break
  sleep 0.25
done
CDP_PORT=$(head -1 "$TMP/chrome-prof/DevToolsActivePort" 2>/dev/null || true)
if [ -z "$CDP_PORT" ]; then
  echo "เปิด Chrome สำหรับทดสอบไม่สำเร็จ (remote debugging) — ดู $TMP/chrome.log"
  cat "$TMP/chrome.log" | head -20
  exit 1
fi

run_harness() {
  local name="$1" harness="$2"
  shift 2
  CDP_PORT="$CDP_PORT" BASE="$BASE" SHOT_DIR="$SHOT" env "$@" \
    node "$harness" > "$TMP/$name.txt" 2>&1
  local rc=$?
  cat "$TMP/$name.txt"

  local bpass bfail
  bpass=$(grep -c '^PASS ' "$TMP/$name.txt" 2>/dev/null || true)
  bfail=$(grep -c '^FAIL ' "$TMP/$name.txt" 2>/dev/null || true)
  PASS=$((PASS + ${bpass:-0}))
  FAIL=$((FAIL + ${bfail:-0}))

  if [ "$rc" -ne 0 ] && [ "${bfail:-0}" -eq 0 ]; then
    echo "หมายเหตุ: harness $name จบด้วยรหัส $rc — ตรวจข้อความผิดพลาดด้านบน"
    FAIL=$((FAIL + 1))
  fi
}

run_harness reader "$READER_HARNESS" \
  BOOK_ID=114 SHORT_BOOK_ID=113 PORTRAIT_BOOK_ID=107 \
  LONG_PAGES=156 SHORT_PAGES=3 PORTRAIT_PAGES=3

run_harness pdf "$PDF_HARNESS" EXPECTED_MIN=3

# ---------- 4) ภาพหลักฐาน ----------
section "4) ภาพหลักฐาน (tests/screenshots/phase12/)"
for f in reader-cover-desktop.png reader-book-desktop.png reader-flip-next.png \
  reader-book-next.png reader-tablet.png reader-cover-mobile.png \
  reader-single-mobile.png reader-short-desktop.png reader-short-last.png \
  reader-portrait-desktop.png pdf-library-desktop.png pdf-library-empty.png \
  pdf-library-mobile.png; do
  ok "มีภาพ $f" "yes" "$([ -s "$SHOT/$f" ] && echo yes || echo no)"
done

# ---------- สรุป ----------
printf '\n===== สรุปผลการทดสอบ =====\n\n'
printf 'ผ่าน: %d รายการ\n' "$PASS"
printf 'ไม่ผ่าน: %d รายการ\n' "$FAIL"
printf 'รวม: %d รายการ\n' "$((PASS + FAIL))"
if [ "$FAIL" -eq 0 ]; then
  printf '\n===> ผ่านการทดสอบทั้งหมด\n'
  exit 0
fi
printf '\n===> มีรายการที่ไม่ผ่าน\n'
exit 1
