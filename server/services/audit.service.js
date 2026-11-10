/* ============================================================
   audit.service.js — บันทึกการใช้งาน (audit_logs)
   ทุกกิจกรรมสำคัญบันทึกพร้อมผู้ใช้ + IP เพื่อตรวจสอบย้อนหลัง
   ============================================================ */
'use strict';

/* เพิ่มบันทึก — executor คือ pool, client (ในทรานสแอกชัน) หรือฟังก์ชัน query */
async function addLog(executor, userId, action, detail, ip) {
  try {
    const exec = typeof executor === 'function' ? executor : executor.query.bind(executor);
    await exec(
      'INSERT INTO audit_logs (user_id, action, detail, ip) VALUES ($1, $2, $3, $4)',
      [userId || null, action, detail || '', ip || null]
    );
  } catch (err) {
    /* การบันทึกต้องไม่ทำให้งานหลักล้มเหลว */
    console.error('[audit] บันทึกไม่สำเร็จ:', err.message);
  }
}

module.exports = { addLog };
