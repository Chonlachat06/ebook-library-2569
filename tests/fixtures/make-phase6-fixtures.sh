#!/usr/bin/env bash
# ============================================================
# tests/fixtures/make-phase6-fixtures.sh — สร้างชุดไฟล์ทดสอบ Phase 6
# ------------------------------------------------------------
# สร้างด้วยเครื่องมือสำเร็จรูปในเครื่องเท่านั้น (Chrome headless,
# poppler-utils, ImageMagick) — ไม่มีสคริปต์แปลง PDF→EPUB ใด ๆ ที่นี่
#
# ไฟล์ที่ได้:
#   thai-normal.pdf        ไทยทั่วไป 3 หน้า (มีชั้นข้อความ) — ใช้ต่อจาก Phase 0
#   thai-tables-images.pdf ตาราง + รูปภาพ 3 หน้า (มีชั้นข้อความ)
#   thai-scanned.pdf       ไฟล์ "สแกน" 3 หน้า (ภาพล้วน ไม่มีชั้นข้อความ → ต้อง OCR)
#   one-page.pdf           1 หน้า (ทดสอบปฏิเสธก่อนแปลง)
# ============================================================
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
OUT="$ROOT/tests/fixtures"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

CHROME="$(command -v google-chrome || command -v google-chrome-stable || true)"
if [ -z "$CHROME" ]; then
  echo "ไม่พบ google-chrome — ติดตั้งก่อนสร้างไฟล์ทดสอบ" >&2
  exit 1
fi
for bin in pdftoppm pdfinfo pdftotext magick; do
  command -v "$bin" >/dev/null || { echo "ไม่พบ $bin (poppler-utils / ImageMagick)" >&2; exit 1; }
done

print_pdf() { # html out
  "$CHROME" --headless --disable-gpu --no-sandbox --no-pdf-header-footer \
    --print-to-pdf="$2" "file://$1" >/dev/null 2>&1
}

mkdir -p "$OUT" "$TMP/thai-normal" "$TMP/thai-tables" "$TMP/thai-scan" "$TMP/one-page"

# ---------- 1) thai-normal.pdf — ไทยทั่วไป (3 หน้า) ----------
cat > "$TMP/thai-normal/doc.html" <<'HTML'
<!DOCTYPE html><html lang="th"><head><meta charset="utf-8"><style>
@page { size: A4; margin: 18mm 16mm }
body { font-family: "Noto Sans Thai"; line-height: 1.9 }
h1 { font-size: 22pt } h2 { font-size: 16pt; border-bottom: 2px solid #1d3557; padding-bottom: 4px }
.page { page-break-after: always } .page:last-child { page-break-after: auto }
</style></head><body>
<div class="page">
  <h1>โครงงานทดสอบระบบแปลง E-Book (ไทยทั่วไป)</h1>
  <p>เอกสารนี้ใช้ทดสอบการแปลงไฟล์ PDF เป็น EPUB ของระบบระบบคลังเอกสาร โดยมีข้อความภาษาไทย
  ครบทั้งสระบน สระล่าง และวรรณยุกต์ เช่น ที่ นี้ ปู่ มี้ ก๋า เป็ด นกไก่ อยู่ในไร่ของป้าสมศรี</p>
  <h2>บทที่ 1 บทนำ</h2>
  <p>ความเป็นมาของโครงงาน ระบบคลังจัดเก็บเล่มโครงงานและงานวิจัยในรูปแบบ E-Book
  ช่วยลดการใช้กระดาษและทำให้การค้นหาผลงานสะดวกยิ่งขึ้น</p>
</div>
<div class="page">
  <h2>บทที่ 2 ระเบียบวิธีดำเนินงาน</h2>
  <p>อธิบายขั้นตอนการทำงานของระบบ ตั้งแต่การส่งไฟล์ PDF การตรวจรับ การแปลงเป็น EPUB
  ไปจนถึงการเผยแพร่ผ่านคลังสาธารณะของสถานศึกษา</p>
  <ul>
    <li>นักศึกษาส่งผลงานเป็นไฟล์ PDF</li>
    <li>อาจารย์ที่ปรึกษาตรวจและอนุมัติ</li>
    <li>ระบบแปลงเป็น EPUB พร้อมตรวจด้วย EPUBCheck</li>
    <li>เผยแพร่สู่ระบบคลังเอกสาร สาธารณะ</li>
  </ul>
</div>
<div class="page">
  <h2>บทที่ 3 สรุปผลการทดสอบ</h2>
  <p>ผลการทดสอบแสดงว่าข้อความไทยคงความถูกต้องหลังแปลง ฟอนต์ถูกฝังในไฟล์ EPUB
  และสามารถค้นหาข้อความภาษาไทยได้จริง</p>
  <p>จบเอกสาร</p>
</div>
</body></html>
HTML
print_pdf "$TMP/thai-normal/doc.html" "$OUT/thai-normal.pdf"

# ---------- 2) thai-tables-images.pdf — ตาราง + รูปภาพ ----------
magick -size 420x260 gradient:#1d3557-#a8dadc chart-th.png >/dev/null 2>&1
magick -size 420x260 gradient:#e76f51-#f4a261 chart-eng.png >/dev/null 2>&1
cat > "$TMP/thai-tables/doc.html" <<HTML
<!DOCTYPE html><html lang="th"><head><meta charset="utf-8"><style>
@page { size: A4; margin: 18mm 16mm }
body { font-family: "Noto Sans Thai"; line-height: 1.8 }
h1 { font-size: 20pt } h2 { font-size: 15pt; color: #1d3557 }
.page { page-break-after: always } .page:last-child { page-break-after: auto }
table { border-collapse: collapse; width: 100% }
th { background: #1d3557; color: #fff; padding: 6px 10px }
td { border: 1px solid #999; padding: 6px 10px }
img { width: 420px }
</style></head><body>
<div class="page">
  <h1>โครงงานทดสอบตารางและรูปภาพ</h1>
  <h2>ตารางเปรียบเทียบเครื่องมือแปลงไฟล์</h2>
  <table>
    <tr><th>ขั้นตอน</th><th>เครื่องมือ</th><th>หมายเหตุ</th></tr>
    <tr><td>ตรวจ PDF</td><td>pdfinfo / pdftotext</td><td>นับหน้า และชั้นข้อความ</td></tr>
    <tr><td>OCR</td><td>OCRmyPDF + Tesseract</td><td>ภาษาไทย+อังกฤษ</td></tr>
    <tr><td>แปลง</td><td>pdf2epubEX</td><td>EPUB 3 Fixed Layout</td></tr>
    <tr><td>ตรวจสอบ</td><td>EPUBCheck</td><td>ต้อง 0 error</td></tr>
  </table>
</div>
<div class="page">
  <h2>รูปภาพประกอบ (ภาพเดียว)</h2>
  <img src="chart-th.png" alt="แผนภาพระบบ">
  <p>ภาพประกอบหน้านี้ใช้ทดสอบการฝังรูปภาพลง EPUB แบบ Fixed Layout</p>
</div>
<div class="page">
  <h2>รูปภาพเพิ่มเติม</h2>
  <img src="chart-eng.png" alt="แผนภาพเปรียบเทียบ">
  <table>
    <tr><th>รายการ</th><th>จำนวนหน้า</th><th>ขนาดโดยประมาณ</th></tr>
    <tr><td>เอกสารทดสอบ</td><td>3 หน้า</td><td>A4</td></tr>
    <tr><td>ความละเอียดภาพ</td><td>150 dpi</td><td>—</td></tr>
  </table>
</div>
</body></html>
HTML
print_pdf "$TMP/thai-tables/doc.html" "$OUT/thai-tables-images.pdf"

# ---------- 3) thai-scanned.pdf — ภาพล้วน (ไม่มีชั้นข้อความ) ----------
pdftoppm -r 150 -png "$OUT/thai-normal.pdf" "$TMP/thai-scan/page"
{
  echo '<!DOCTYPE html><html lang="th"><head><meta charset="utf-8"><style>'
  echo '@page { size: A4; margin: 0 }'
  echo 'body { margin: 0 }'
  echo '.p { page-break-after: always } .p:last-child { page-break-after: auto }'
  echo 'img { width: 100%; display: block }'
  echo '</style></head><body>'
  for img in "$TMP"/thai-scan/page-*.png; do
    echo "<div class=\"p\"><img src=\"file://$img\" alt=\"\"></div>"
  done
  echo '</body></html>'
} > "$TMP/thai-scan/doc.html"
print_pdf "$TMP/thai-scan/doc.html" "$OUT/thai-scanned.pdf"

# ---------- 4) one-page.pdf — 1 หน้า ----------
cat > "$TMP/one-page/doc.html" <<'HTML'
<!DOCTYPE html><html lang="th"><head><meta charset="utf-8"><style>
@page { size: A4; margin: 20mm } body { font-family: "Noto Sans Thai"; line-height: 1.9 }
</style></head><body>
<h1>เอกสารหน้าเดียว</h1>
<p>ไฟล์นี้มีเพียงหน้าเดียว ใช้ทดสอบว่าระบบปฏิเสธก่อนเริ่มแปลง
เพราะ pdf2epubEX ไม่รองรับ PDF หน้าเดียว (nav.xhtml จะอ้างหน้าที่สองที่ไม่มีจริง)</p>
</body></html>
HTML
print_pdf "$TMP/one-page/doc.html" "$OUT/one-page.pdf"

# ---------- ตรวจสอบผลลัพธ์ ----------
for f in thai-normal thai-tables-images thai-scanned one-page; do
  PAGES=$(pdfinfo "$OUT/$f.pdf" | awk '/^Pages:/ {print $2}')
  CHARS=$(pdftotext "$OUT/$f.pdf" - | tr -d '[:space:]' | wc -c | tr -d ' ')
  echo "$f.pdf: หน้า=$PAGES ตัวอักษรที่ดึงได้=$CHARS ขนาด=$(stat -c%s "$OUT/$f.pdf") ไบต์"
done

# thai-scanned ต้องไม่มีข้อความเลย (เป็นภาพล้วน)
if pdftotext "$OUT/thai-scanned.pdf" - | tr -d '[:space:]' | grep -q .; then
  echo "คำเตือน: thai-scanned.pdf ยังมีข้อความอยู่ — ไม่เหมาะทดสอบ OCR" >&2
  exit 1
fi
echo "สร้างไฟล์ทดสอบครบที่ $OUT"
