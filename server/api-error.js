/* ============================================================
   api-error.js — คลาสข้อผิดพลาดพร้อมรหัสสถานะ HTTP
   ข้อความภาษาไทย ตรงคำที่ demo-data.js ใช้ทั้งระบบ
   ============================================================ */
'use strict';

class ApiError extends Error {
  constructor(status, message, extra) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.extra = extra || null;
  }
}

module.exports = { ApiError };
