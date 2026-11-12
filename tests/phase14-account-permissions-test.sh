#!/usr/bin/env bash
# ============================================================
# tests/phase14-account-permissions-test.sh
# ตรวจสิทธิ์บัญชี: แอดมินเท่านั้นสร้าง/ลบ (อาจารย์+นักศึกษา)
# ------------------------------------------------------------
# ต้องเปิดเซิร์ฟเวอร์ที่ BASE (ค่าเริ่มต้น http://127.0.0.1:3000)
# สคริปต์สร้างบัญชีชั่วคราวแล้วลบทิ้งเอง — รันซ้ำได้โดยไม่ทิ้งข้อมูล
#   ./tests/phase14-account-permissions-test.sh \
#     | tee tests/phase14-account-permissions-test-results.txt
# ============================================================
set -u
BASE="${BASE:-http://127.0.0.1:3000}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TMP="$(mktemp -d)"
A="$TMP/admin.jar"
T="$TMP/teacher.jar"
PASS=0; FAIL=0
STUDENT_ID=""
TEACHER_ID=""

cleanup() {
  if [ -n "$STUDENT_ID" ]; then
    curl -sS -b "$A" -X DELETE "$BASE/api/admin/students/$STUDENT_ID" >/dev/null 2>&1 || true
  fi
  if [ -n "$TEACHER_ID" ]; then
    curl -sS -b "$A" -X DELETE "$BASE/api/admin/teachers/$TEACHER_ID" >/dev/null 2>&1 || true
  fi
  rm -rf "$TMP"
}
trap cleanup EXIT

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
oknothas() {
  if printf '%s' "$3" | grep -qF "$2"; then FAIL=$((FAIL+1))
    printf 'FAIL  %s\n     ต้องไม่มีคำว่า: %s\n' "$1" "$2"
  else PASS=$((PASS+1)); printf 'PASS  %s\n' "$1"; fi
}
section() { printf '\n===== %s =====\n' "$1"; }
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
jq1() { printf '%s' "$BODY" | jq -r "$1" 2>/dev/null; }

section "0) ความพร้อม"
req GET /api/health /dev/null
ok "GET /api/health ตอบ 200" "200" "$CODE"
req POST /api/auth/login "$A" '{"username":"admin","password":"demo1234"}'
ok "ล็อกอิน admin" "200|admin" "$CODE|$(jq1 '.user.role')"
req POST /api/auth/login "$T" '{"username":"teacher1","password":"demo1234"}'
ok "ล็อกอิน teacher1" "200|teacher" "$CODE|$(jq1 '.user.role')"

section "1) หน้าเว็บ: แอดมินมีหน้าบัญชีนักศึกษา / อาจารย์ไม่มีฟอร์มสร้าง"
HTML=$(curl -sS --max-time 5 "$BASE/admin/students.html" 2>/dev/null || true)
okhas "admin/students.html มีฟอร์มสร้างบัญชี" 'id="create-student-form"' "$HTML"
okhas "admin/students.html มีปุ่มลบบัญชี" 'id="delete-account-btn"' "$HTML"
okhas "admin/students.html มีเมนูบัญชีนักศึกษา" 'aria-current="page">บัญชีนักศึกษา' "$HTML"
HTML=$(curl -sS --max-time 5 "$BASE/teacher/students.html" 2>/dev/null || true)
oknothas "teacher/students.html ไม่มีฟอร์มสร้างบัญชี" 'id="create-student-form"' "$HTML"
okhas "teacher/students.html แจ้งว่าสร้าง/ลบเป็นสิทธิ์แอดมิน" 'ผู้ดูแลระบบเท่านั้น' "$HTML"
JS=$(curl -sS --max-time 5 "$BASE/js/pages/teacher-students.js" 2>/dev/null || true)
oknothas "teacher-students.js ไม่มีการสร้างบัญชีนักศึกษา" "API.post('/api/teacher/students'," "$JS"

section "2) อาจารย์สร้างและลบบัญชีไม่ได้"
req POST /api/teacher/students "$T" \
  '{"username":"66019997","fullname":"นายทดสอบ ห้ามสร้าง","departmentId":100}'
ok "อาจารย์สร้างบัญชีนักศึกษา → 403" "403" "$CODE"
okhas "ข้อความระบุเฉพาะผู้ดูแลระบบ" "เฉพาะผู้ดูแลระบบเท่านั้นที่สร้างบัญชีได้" "$BODY"
req DELETE /api/admin/students/10 "$T"
ok "อาจารย์เรียกเส้นทางลบบัญชีของแอดมิน → 403" "403" "$CODE"
req DELETE /api/admin/teachers/2 "$T"
ok "อาจารย์ลบบัญชีอาจารย์ → 403" "403" "$CODE"

section "3) แอดมินสร้าง/จัดการ/ลบบัญชีนักศึกษา"
STUDENT_USER="9$(date +%s%N | cut -c1-9)"
req POST /api/admin/students "$A" \
  "{\"username\":\"$STUDENT_USER\",\"fullname\":\"นายทดสอบ สิทธิ์แอดมิน\",\"departmentId\":100,\"email\":\"phase14@example.ac.th\"}"
ok "แอดมินสร้างบัญชีนักศึกษา → 200" "200|student|100" \
  "$CODE|$(jq1 '.role')|$(jq1 '.departmentId')"
STUDENT_ID=$(jq1 '.id')
ok "บัญชีใหม่ต้องเปลี่ยนรหัสผ่านครั้งแรก" "true" "$(jq1 '.mustChangePassword')"
req GET "/api/admin/students?q=$STUDENT_USER" "$A"
ok "รายชื่อนักศึกษาของแอดมินเห็นบัญชีใหม่" "1" "$(jq1 'length')"
req POST "/api/teacher/students/$STUDENT_ID/reset-password" "$T" '{}'
ok "อาจารย์รีเซ็ตรหัสผ่านนักศึกษาในแผนกได้" "200|yes" \
  "$CODE|$([ -n "$(jq1 '.generatedPassword')" ] && echo yes || echo no)"
req POST "/api/teacher/students/$STUDENT_ID/toggle-active" "$T" '{}'
ok "อาจารย์ปิดใช้งานบัญชีนักศึกษาได้" "200|false" "$CODE|$(jq1 '.active')"
req POST "/api/teacher/students/$STUDENT_ID/toggle-active" "$T" '{}'
ok "อาจารย์เปิดใช้งานบัญชีคืนได้" "200|true" "$CODE|$(jq1 '.active')"
req DELETE "/api/admin/students/$STUDENT_ID" "$A"
ok "แอดมินลบบัญชีนักศึกษาที่ไม่มีผลงาน → 200" "200|true" "$CODE|$(jq1 '.ok')"
STUDENT_ID=""

section "4) ป้องกันการลบข้อมูลที่มีอยู่จริง"
req DELETE /api/admin/students/10 "$A"
ok "ลบนักศึกษาที่มีผลงาน → 409" "409" "$CODE"
okhas "แนะนำให้ปิดใช้งานแทน" 'ใช้ "ปิดใช้งานบัญชี" แทน' "$(jq1 '.error')"
req DELETE /api/admin/teachers/2 "$A"
ok "ลบอาจารย์ที่มีผลงาน/ประวัติ → 409" "409" "$CODE"
okhas "แจ้งรายการข้อมูลที่ผูกอยู่" 'ลบบัญชีไม่ได้เพราะอาจารย์มีข้อมูลผูกอยู่' "$BODY"

section "5) แอดมินสร้าง/ลบบัญชีอาจารย์"
TEACHER_USER="teacher14-$(date +%s)"
req POST /api/admin/teachers "$A" \
  "{\"username\":\"$TEACHER_USER\",\"fullname\":\"อาจารย์ทดสอบ สิทธิ์แอดมิน\",\"email\":\"phase14t@example.ac.th\",\"departmentIds\":[100]}"
ok "แอดมินสร้างบัญชีอาจารย์ → 200" "200|teacher" "$CODE|$(jq1 '.role')"
TEACHER_ID=$(jq1 '.id')
req DELETE "/api/admin/teachers/$TEACHER_ID" "$A"
ok "แอดมินลบบัญชีอาจารย์ที่ไม่มีข้อมูลผูก → 200" "200|true" "$CODE|$(jq1 '.ok')"
TEACHER_ID=""

section "6) Audit log และไฟล์ที่เสิร์ฟ"
req GET /api/admin/logs/actions "$A"
okhas "มีป้ายกิจกรรมลบบัญชีผู้ใช้" 'ลบบัญชีผู้ใช้' "$BODY"
for P in /admin/students.html /js/pages/admin-students.js /js/pages/admin-teachers.js; do
  C=$(curl -sS -o /dev/null -w '%{http_code}' --max-time 5 "$BASE$P" 2>/dev/null || true)
  ok "เสิร์ฟ $P → 200" "200" "$C"
done

printf '\nสรุป: ผ่าน %d / %d\n' "$PASS" "$((PASS+FAIL))"
[ "$FAIL" -eq 0 ]
