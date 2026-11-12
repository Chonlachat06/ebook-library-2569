#!/usr/bin/env bash
# ============================================================
# tests/phase7-library-test.sh — ทดสอบระบบคลังเอกสาร เต็มรูปแบบ (Phase 7)
# ------------------------------------------------------------
# ครอบคลุม: รูปปกจริงจาก EPUB, ข้อมูลเล่มเสริม, ตัวอ่านออนไลน์
#
# วิธีใช้ (สภาพแวดล้อมทดสอบ):
#   1) ต้องมีผลงานที่เผยแพร่แล้วอย่างน้อย 1 เล่มที่มีไฟล์ EPUB
#      (ข้อมูล seed 101/102/107/109 + ผลงานทดสอบ Phase 6 ก็ได้)
#      ถ้าสกัดปกยังไม่เคยรัน: npm run covers
#   2) เซิร์ฟเวอร์เปิดอยู่ (npm start — ต้อง restart หลังแก้โค้ด backend)
#   3) ./tests/phase7-library-test.sh | tee tests/phase7-library-test-results.txt
#
# หมายเหตุ:
# - สคริปต์นี้ "ไม่" แก้ข้อมูลถาวร (ดาวน์โหลด 1 ครั้งต่อเล่มทดสอบ
#   ถือเป็นพฤติกรรมปกติของระบบ)
# - เล่มทดสอบหลัก = ผลงานแรกสุดของคลัง (published ล่าสุด)
# ============================================================
set -u
BASE="${BASE:-http://127.0.0.1:3000}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
JARS="$(mktemp -d)"
TMP="$(mktemp -d)"
trap 'rm -rf "$JARS" "$TMP"' EXIT

PASS=0; FAIL=0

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
oknum() { # คำอธิบาย ค่าที่ได้จริง ต้องเป็นตัวเลข > ค่าที่คาดหวัง
  case "$3" in (*[!0-9]*|"") FAIL=$((FAIL+1)); printf 'FAIL  %s\n     ได้รับ: %s (ไม่ใช่ตัวเลข)\n' "$1" "$3";; esac
  if [ "$3" -gt "$2" ] 2>/dev/null; then PASS=$((PASS+1)); printf 'PASS  %s\n' "$1"
  else FAIL=$((FAIL+1))
    printf 'FAIL  %s\n     ต้องมากกว่า: %s\n     ได้รับ : %s\n' "$1" "$2" "$3"; fi
}
okhas() { # คำอธิบาย ข้อความที่ต้องมี ค่าที่ได้จริง
  if printf '%s' "$3" | grep -qF "$2"; then PASS=$((PASS+1)); printf 'PASS  %s\n' "$1"
  else FAIL=$((FAIL+1))
    printf 'FAIL  %s\n     ต้องมีคำว่า: %s\n     ได้รับ : %s\n' "$1" "$2" "$3"; fi
}
oknothas() { # คำอธิบาย ข้อความที่ห้ามมี ค่าที่ได้จริง
  if printf '%s' "$3" | grep -qF "$2"; then FAIL=$((FAIL+1))
    printf 'FAIL  %s\n     ห้ามมีคำว่า: %s\n     ได้รับ : %s\n' "$1" "$2" "$3"
  else PASS=$((PASS+1)); printf 'PASS  %s\n' "$1"; fi
}
hdrval() { tr -d '\r' < "$TMP/headers.txt" | grep -i "^$1:" | head -1 | cut -d' ' -f2-; }
section() { printf '\n===== %s =====\n' "$1"; }

# ---------- ตรวจว่าเซิร์ฟเวอร์เปิดอยู่ ----------
req GET /api/health /dev/null
if [ "$CODE" != "200" ]; then
  echo "เซิร์ฟเวอร์ยังไม่พร้อมที่ $BASE (health=$CODE) — เปิดก่อนรันสคริปต์นี้"
  exit 1
fi

# เลือกเล่มทดสอบ = เล่มแรกของคลัง (เผยแพร่ล่าสุด) ที่ hasCover+hasEpub
req GET "/api/library?perPage=50" /dev/null
TOTAL="$(jq1 '.total')"
FIRST_ID="$(printf '%s' "$BODY" | jq -r '[.items[] | select(.hasCover==true and .hasEpub==true)][0].id // empty' 2>/dev/null)"
ALL_COVER="$(printf '%s' "$BODY" | jq -r '[.items[] | select(.hasCover != true)] | length' 2>/dev/null)"

# ============================================================
section "1) ความพร้อมระบบและสถานะปกในคลัง"
# ============================================================
req GET /api/health /dev/null
ok "GET /api/health ตอบ 200 และเชื่อมฐานข้อมูลได้" '{"ok":true,"db":true}' "$BODY"
oknum "คลังสาธารณะมีเล่มเผยแพร่แล้วอย่างน้อย 1 เล่ม" "0" "$TOTAL"
[ -n "$FIRST_ID" ] || FIRST_ID=""
ok "มีเล่มที่พร้อมทดสอบ (มีปก + EPUB) สำหรับชุดทดสอบ" "yes" "$([ -n "$FIRST_ID" ] && echo yes || echo no)"
ok "ทุกเล่มในคลังมี hasCover=true (สกัดปกครบทุกเล่ม)" "0" "$ALL_COVER"
ok "โฟลเดอร์ storage/covers มีไฟล์ปกอย่างน้อย 1 ไฟล์" "yes" \
  "$([ -n "$(find "$ROOT/storage/covers" -name '*.png' 2>/dev/null | head -1)" ] && echo yes || echo no)"

# ============================================================
section "2) API รูปปก (GET /api/library/:id/cover)"
# ============================================================
dl "/api/library/$FIRST_ID/cover" /dev/null
ok "ปกของเล่มที่เผยแพร่แล้วตอบ 200" "200" "$CODE"
ok "Content-Type เป็น image/png" "image/png" "$(hdrval Content-Type)"
ok "รูปปกเป็น PNG จริง (magic number PNG)" "yes" \
  "$([ "$(head -c 8 "$TMP/out.bin" | xxd -p)" = "89504e470d0a1a0a" ] && echo yes || echo no)"
oknum "ขนาดไฟล์ปก > 1KB" "1000" "$(stat -c %s "$TMP/out.bin")"
okhas "ปกรูปสามารถแคชได้ (Cache-Control มี max-age)" "max-age" "$(hdrval Cache-Control)"
okhas "ส่งแบบ inline (ไม่ใช่ attachment)" "inline" "$(hdrval Content-Disposition)"
dl "/api/library/99999/cover" /dev/null
ok "ปกของเล่มที่ไม่มีอยู่ตอบ 404" "404" "$CODE"
dl "/api/library/116/cover" /dev/null
ok "ปกของเล่มที่ยังไม่เผยแพร่ (อนุมัติแล้ว #116) ตอบ 404" "404" "$CODE"

# ============================================================
section "3) ข้อมูลเล่มเสริมใน API (detail + list)"
# ============================================================
req GET "/api/library/$FIRST_ID" /dev/null
ok "GET /api/library/:id ตอบ 200" "200" "$CODE"
ok "รายละเอียดมี hasCover=true" "true" "$(jq1 '.hasCover')"
ok "รายละเอียดมี epub.sizeBytes" "yes" \
  "$([ -n "$(jq1 '.epub.sizeBytes' | grep -v null)" ] && echo yes || echo no)"
ok "รายละเอียดมี fileChecks.pages" "yes" \
  "$([ -n "$(jq1 '.fileChecks.pages' | grep -v null)" ] && echo yes || echo no)"
ok "รายละเอียดมี publishedAt" "yes" \
  "$([ -n "$(jq1 '.publishedAt' | grep -v null)" ] && echo yes || echo no)"
ok "รายละเอียดมี downloadCount (ตัวเลข >= 0)" "yes" \
  "$(jq1 '.downloadCount' | grep -qE '^[0-9]+$' && echo yes || echo no)"
req GET /api/library /dev/null
okhas "รายการคลังส่ง hasCover ในทุก item" "hasCover" "$BODY"

# ============================================================
section "4) โหมดอ่านออนไลน์ไม่นับยอดดาวน์โหลด"
# ============================================================
req GET "/api/library/$FIRST_ID" /dev/null
BEFORE="$(jq1 '.downloadCount')"
dl "/api/library/$FIRST_ID/epub?inline=1" /dev/null
ok "โหลด EPUB โหมด inline ตอบ 200" "200" "$CODE"
okhas "โหมด inline ส่งแบบ inline" "inline" "$(hdrval Content-Disposition)"
ok "ไฟล์ EPUB เป็น ZIP จริง (magic PK)" "yes" \
  "$([ "$(head -c 2 "$TMP/out.bin")" = "PK" ] && echo yes || echo no)"
req GET "/api/library/$FIRST_ID" /dev/null
ok "ยอดดาวน์โหลดไม่เพิ่มจากการอ่านออนไลน์" "$BEFORE" "$(jq1 '.downloadCount')"
dl "/api/library/$FIRST_ID/epub" /dev/null
ok "ดาวน์โหลด EPUB ปกติตอบ 200" "200" "$CODE"
okhas "โหมดปกติส่งแบบ attachment" "attachment" "$(hdrval Content-Disposition)"
req GET "/api/library/$FIRST_ID" /dev/null
AFTER="$(jq1 '.downloadCount')"
case "$BEFORE:$AFTER" in
  *[!0-9:]*) ok "ยอดดาวน์โหลดเพิ่ม 1 จากการดาวน์โหลดจริง" "?" "$BEFORE:$AFTER";;
  *) ok "ยอดดาวน์โหลดเพิ่ม 1 จากการดาวน์โหลดจริง" "$((BEFORE+1))" "$AFTER";;
esac

# ============================================================
section "5) หน้าตัวอ่านออนไลน์ (read.html) + epub.js self-host"
# ============================================================
dl "/library/read.html?id=$FIRST_ID" /dev/null
ok "GET /library/read.html ตอบ 200" "200" "$CODE"
okhas "หน้าอ่านมีพื้นที่เรนเดอร์ reader-view" 'id="reader-view"' "$(cat "$TMP/out.bin")"
okhas "โหลด epub.js จากเซิร์ฟเวอร์ตัวเอง (self-host)" '/js/vendor/epub.min.js' "$(cat "$TMP/out.bin")"
okhas "โหลด JSZip จากเซิร์ฟเวอร์ตัวเอง" '/js/vendor/jszip.min.js' "$(cat "$TMP/out.bin")"
oknothas "ไม่มีการอ้างอิง CDN ภายนอก" 'cdn.jsdelivr' "$(cat "$TMP/out.bin")"
dl "/js/vendor/epub.min.js" /dev/null
ok "GET /js/vendor/epub.min.js ตอบ 200" "200" "$CODE"
oknum "ขนาด epub.min.js > 100KB" "100000" "$(stat -c %s "$TMP/out.bin")"
dl "/js/vendor/jszip.min.js" /dev/null
ok "GET /js/vendor/jszip.min.js ตอบ 200" "200" "$CODE"
dl "/library/book.html?id=$FIRST_ID" /dev/null
ok "GET /library/book.html ตอบ 200" "200" "$CODE"
okhas "หน้ารายละเอียดมีแถวขนาด E-Book" 'book-epub-size' "$(cat "$TMP/out.bin")"
okhas "หน้ารายละเอียดมีแถวจำนวนหน้า" 'book-pages' "$(cat "$TMP/out.bin")"
okhas "หน้ารายละเอียดมีแถววันที่เผยแพร่" 'book-published' "$(cat "$TMP/out.bin")"
okhas "หน้ารายละเอียดมีแถวยอดดาวน์โหลด" 'book-downloads' "$(cat "$TMP/out.bin")"
dl "/library/" /dev/null
ok "GET /library/ (ชั้นหนังสือ) ตอบ 200" "200" "$CODE"

# ============================================================
section "6) CSP เอื้อตัวอ่าน EPUB ในเบราว์เซอร์"
# ============================================================
dl "/library/read.html?id=$FIRST_ID" /dev/null
CSP="$(hdrval Content-Security-Policy)"
okhas "img-src เปิด blob: (รูปใน EPUB)" "img-src 'self' data: blob:" "$CSP"
okhas "font-src เปิด blob: (ฟอนต์ใน EPUB)" "font-src 'self' data: blob:" "$CSP"
okhas "frame-src เปิด blob: (iframe ของ epub.js)" "frame-src 'self' data: blob:" "$CSP"
okhas "style-src เปิด blob: (stylesheet ใน EPUB)" "style-src 'self' 'unsafe-inline' blob:" "$CSP"

# ============================================================
section "7) สคริปต์สกัดปกย้อนหลัง (npm run covers)"
# ============================================================
ok "สคริปต์ extract-covers.js มีอยู่" "yes" \
  "$([ -s "$ROOT/server/scripts/extract-covers.js" ] && echo yes || echo no)"
ok "package.json มี npm script covers" "yes" \
  "$(grep -q '"covers": "node server/scripts/extract-covers.js"' "$ROOT/package.json" && echo yes || echo no)"

# ============================================================
printf '\n===== สรุปผล =====\n'
printf 'ผ่าน: %d คำสั่ง\nพลาด: %d คำสั่ง\n' "$PASS" "$FAIL"
[ "$FAIL" -eq 0 ] && echo "สรุป: ผ่านทั้งหมด ✅" || echo "สรุป: มีคำสั่งที่พลาด ❌"
exit $([ "$FAIL" -eq 0 ] && echo 0 || echo 1)
