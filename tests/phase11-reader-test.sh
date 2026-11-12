#!/usr/bin/env bash
# ============================================================
# tests/phase11-reader-test.sh — ตัวอ่าน E-Book: ฉากเปิดปก + หน้าเล่มกึ่งกลาง
# ------------------------------------------------------------
# ตรวจสองชั้น:
#   A) ไฟล์จริงที่เสิร์ฟ: HTML/JS/CSS มีฉากเปิดปกและตรรกะจัดหน้ากึ่งกลาง
#   B) เบราว์เซอร์จริงผ่าน Chrome DevTools Protocol (ไม่ใช้ CDN):
#      - เปิดหน้า read.html?id=113 เห็นปกก่อนเนื้อหา
#      - คลิก «เปิดหนังสือ» แล้วเข้าสู่หน้าแรก
#      - หน้าเล่มอยู่กึ่งกลางทั้งเดสก์ท็อป 1440px และมือถือ 390px
#      - พลิกหน้าแล้วยังกึ่งกลาง + ตัวชี้หน้าเดินหน้า
#      - บันทึกภาพหลักฐานลง tests/screenshots/phase11/
#
# ต้องรันหลัง Phase 8 E2E (ให้มีเล่ม #113 เผยแพร่แล้ว) และเปิดเซิร์ฟเวอร์:
#   ./tests/phase11-reader-test.sh | tee tests/phase11-reader-test-results.txt
# ============================================================
set -u
BASE="${BASE:-http://127.0.0.1:3000}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TMP="$(mktemp -d)"
SHOT="$ROOT/tests/screenshots/phase11"
HARNESS="$ROOT/tests/harness/phase11/layout-check.js"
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
section "0) ความพร้อมของระบบและเล่มทดสอบ"
CODE=$(curl -sS -o /dev/null -w '%{http_code}' --max-time 5 "$BASE/api/health" 2>/dev/null || true)
ok "GET /api/health ตอบ 200" "200" "$CODE"

BOOK_JSON=$(curl -sS --max-time 5 "$BASE/api/library/113" 2>/dev/null || true)
TITLE=$(printf '%s' "$BOOK_JSON" | jq -r '.title // empty' 2>/dev/null)
if [ -z "$TITLE" ]; then
  echo "ไม่พบเล่ม #113 — ต้องรัน ./tests/phase8-e2e-test.sh ก่อน (สคริปต์นั้นเผยแพร่เล่มทดสอบ)"
  exit 1
fi
ok "เล่มทดสอบ #113 พร้อมอ่าน" "published" \
  "$(printf '%s' "$BOOK_JSON" | jq -r '.status // empty')"
ok "API ระบุว่ามีไฟล์ปกจริง" "true" \
  "$(printf '%s' "$BOOK_JSON" | jq -r '.hasCover')"

COVER_CODE=$(curl -sS -o "$TMP/cover.bin" -w '%{http_code}' --max-time 5 "$BASE/api/library/113/cover" 2>/dev/null || true)
ok "GET /api/library/113/cover ตอบ 200" "200" "$COVER_CODE"
ok "ไฟล์ปกเป็นภาพ PNG จริง" "yes" \
  "$(file -b --mime-type "$TMP/cover.bin" 2>/dev/null | grep -q '^image/png$' && echo yes || echo no)"

# ---------- 1) HTML/JS/CSS ที่เสิร์ฟจริง ----------
section "1) โครงหน้า reader: ฉากเปิดปก + ตรรกะจัดหน้ากึ่งกลาง"
dl() { curl -sS --max-time 5 "$BASE$1" 2>/dev/null || true; }

HTML="$(dl "/library/read.html?id=113")"
okhas "มีพื้นที่ฉากเปิดปก (reader-stage)" 'id="reader-stage"' "$HTML"
okhas "มีฉากเปิดปกก่อนเนื้อหา (reader-cover)" 'id="reader-cover"' "$HTML"
okhas "มีปุ่มเปิดหนังสือ" 'id="reader-open-btn"' "$HTML"
okhas "มีรูปปกในฉากเปิด" 'id="reader-cover-img"' "$HTML"
okhas "มีปกสำรองสำหรับเล่มที่ยังไม่มีรูปปก" 'id="reader-cover-fallback"' "$HTML"
oknothas "ไม่มีการอ้างอิง CDN ภายนอก" 'cdn.jsdelivr' "$HTML"

JS="$(dl "/js/pages/reader.js")"
okhas "JS มีตรรกะจัดหน้ากึ่งกลาง (data-reader-centered)" 'data-reader-centered' "$JS"
okhas "JS เลื่อนหน้าใน iframe ด้วย margin-left" 'marginLeft' "$JS"
okhas "JS มีแอนิเมชัน/สถานะเปิดปก" "reader-cover--opening" "$JS"

CSS="$(dl "/css/pages.css")"
okhas "CSS มีสไตล์ฉากเปิดปก" '.reader-cover {' "$CSS"
okhas "CSS มีท่าทางปกหมุนเปิด" '.reader-cover-book.is-opening .reader-cover-face' "$CSS"
okhas "CSS ซ่อนฉากเปิดเมื่อ hidden" '.reader-cover[hidden]' "$CSS"

# ---------- 2) ทดสอบในเบราว์เซอร์จริง (CDP + rAF shim) ----------
section "2) เบราว์เซอร์จริง: เปิดปก + วัดตำแหน่งหน้าเล่ม"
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

set +e
CDP_PORT="$CDP_PORT" BASE="$BASE" SHOT_DIR="$SHOT" \
  EXPECTED_TITLE="$TITLE" BOOK_ID=113 node "$HARNESS" > "$TMP/browser.txt" 2>&1
BROWSER_EXIT=$?
cat "$TMP/browser.txt"

B_PASS=$(grep -c '^PASS ' "$TMP/browser.txt" 2>/dev/null || true)
B_FAIL=$(grep -c '^FAIL ' "$TMP/browser.txt" 2>/dev/null || true)
PASS=$((PASS + ${B_PASS:-0}))
FAIL=$((FAIL + ${B_FAIL:-0}))

if [ "$BROWSER_EXIT" -ne 0 ] && [ "${B_FAIL:-0}" -eq 0 ]; then
  echo "หมายเหตุ: harness จบด้วยรหัส $BROWSER_EXIT — ตรวจข้อความผิดพลาดด้านบน"
  FAIL=$((FAIL + 1))
fi

# ---------- 3) ภาพหลักฐาน ----------
section "3) ภาพหลักฐาน (tests/screenshots/phase11/)"
for f in reader-cover.png reader-page1.png reader-cover-mobile.png reader-page1-mobile.png; do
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
