# Deploy: Frontend บน Vercel + Backend/DB บนโน๊ตบุ๊ค

## ภาพรวม
- **Vercel**: เสิร์ฟ Frontend (ไฟล์ static ใน `public/`)
- **โน๊ตบุ๊ค**: รัน Backend (Node.js + Express) + PostgreSQL (Podman) + ไฟล์จัดเก็บ
- **Tunnel**: เปิด Backend ให้ Vercel เข้าถึงได้ผ่าน HTTPS public URL

## ขั้นตอนที่คุณ (ผู้ใช้) ต้องทำเอง

### 1) ติดตั้ง Tunnel (เลือกอย่างใดอย่างหนึ่ง)
- **ngrok**: https://ngrok.com/download → สมัครฟรี → ได้ authtoken
- หรือ **Cloudflare Tunnel**: https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/

### 2) รัน Backend บนโน๊ตบุ๊ค
```bash
cd /home/chonlachatchaichana/Projects/ebook-library
# เปิด PostgreSQL (Podman)
podman start ebook-pg
# รันเซิร์ฟเวอร์
npm start
```
Backend จะรันที่ `http://localhost:3000`

### 3) เปิด Tunnel
```bash
# ngrok
ngrok http 3000
```
จะได้ URL เช่น `https://abc123.ngrok-free.app` → นี่คือ Backend URL

### 4) ตั้งค่า Frontend
แก้ไขไฟล์ `public/js/config.js`:
```js
window.API_BASE = 'https://abc123.ngrok-free.app';
```
แล้ว commit + push ไป Vercel

### 5) ตั้งค่า Backend env (.env)
เพิ่ม/แก้:
```
FRONTEND_ORIGIN=https://your-app.vercel.app
```
restart Backend

### 6) Deploy Frontend บน Vercel
- Push repo ไป GitHub
- Import ใน Vercel → Framework: Other, Output Directory: `public`
- ตั้งโดเมนตามต้องการ

## ข้อจำกัด
- โน๊ตบุ๊คต้องเปิดอยู่ตลอดเวลาที่ใช้งานเว็บ
- Free tunnel (ngrok) URL เปลี่ยนทุกครั้งที่ restart → ต้องอัปเดต config.js ใหม่
- ไฟล์จัดเก็บ (PDF/EPUB) อยู่บนโน๊ตบุ๊ค — ถ้าโน๊ตบุ๊คปิด, ดาวน์โหลดไม่ได้

## สิ่งที่ผม (Agent) จัดการให้แล้ว
- `api.js` รองรับ `window.API_BASE` + `credentials: 'include'`
- Backend CORS รองรับ `FRONTEND_ORIGIN`
- `vercel.json` พร้อมสำหรับ Vercel
- `public/js/config.js` สำหรับตั้งค่า Backend URL
