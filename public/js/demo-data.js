/* ============================================================
   demo-data.js — โหมดสาธิต (Demo Mode) ของระบบระบบคลังเอกสาร
   ------------------------------------------------------------
   หน้าที่: เมื่อ Backend (Phase 5: Node.js + Express + PostgreSQL)
   ยังไม่เปิดใช้งาน api.js จะเรียกใช้ข้อมูลจากไฟล์นี้แทนอัตโนมัติ
   เมื่อ Backend พร้อม ข้อมูลจริงจะมาแทนที่ทันทีโดยไม่ต้องแก้ไฟล์อื่น

   บัญชีทดสอบ (โหมดสาธิต) — รหัสผ่านทุกบัญชี: demo1234
   - นักศึกษา:  66010001 (สมชาย — มีผลงานหลายสถานะให้ทดลอง)
   - นักศึกษาใหม่: 66010002 (ถูกบังคับให้เปลี่ยนรหัสผ่านครั้งแรก)
   - อาจารย์:   teacher1 (ดูแลแผนกเทคโนโลยีสารสนเทศ + สิทธิ์ view แผนกช่างไฟฟ้า)
   - ผู้ดูแลระบบ: admin

   ข้อมูลที่แก้ไขในโหมดสาธิต (ส่งผลงาน, อนุมัติ ฯลฯ) จะถูกเก็บใน
   localStorage (คีย์ ebook-demo-state-v1) เพื่อให้ทดลองข้ามหน้าได้จริง
   ล้างข้อมูลทดลอง: เรียก DemoData.reset() ใน Console ของเบราว์เซอร์
   ============================================================ */
(function () {
  'use strict';

  var STATE_KEY = 'ebook-demo-state-v1';
  var SESSION_KEY = 'ebook-demo-session-v1';
  var PAGE_SIZE_DEFAULT = 12;
  var LIST_PAGE_SIZE = 10;

  /* ---------- ข้อมูลเริ่มต้น: โครงหน่วยงาน (แผนก) ---------- */
  var seedDepartments = [
    { id: 100, level: 'department', code: 'ICT', name: 'แผนกเทคโนโลยีสารสนเทศ', parentId: null },
    { id: 101, level: 'department', code: 'ELE', name: 'แผนกช่างไฟฟ้า', parentId: null },
    { id: 102, level: 'department', code: 'ELE-E', name: 'แผนกช่างอิเล็กทรอนิกส์', parentId: null },
    { id: 103, level: 'department', code: 'ACC', name: 'แผนกการบัญชี', parentId: null }
  ];

  /* ---------- ข้อมูลเริ่มต้น: ผู้ใช้ (รหัสผ่าน demo1234 ทุกบัญชี) ---------- */
  var seedUsers = [
    { id: 1, username: 'admin', password: 'demo1234', fullname: 'ผู้ดูแลระบบระบบคลังเอกสาร', role: 'admin', email: 'admin@college.ac.th', active: true, departmentIds: [], mustChangePassword: false },
    { id: 2, username: 'teacher1', password: 'demo1234', fullname: 'อาจารย์สมศักดิ์ ใจดีทำ', role: 'teacher', email: 'somsak@college.ac.th', active: true, departmentIds: [100], mustChangePassword: false },
    { id: 3, username: 'teacher2', password: 'demo1234', fullname: 'อาจารย์วิภา ลักษณะดี', role: 'teacher', email: 'wipa@college.ac.th', active: true, departmentIds: [101, 102], mustChangePassword: false },
    { id: 4, username: 'teacher3', password: 'demo1234', fullname: 'อาจารย์ประเสริฐ บัญชีดี', role: 'teacher', email: 'prasert@college.ac.th', active: true, departmentIds: [103], mustChangePassword: false },
    { id: 10, username: '66010001', password: 'demo1234', fullname: 'นายสมชาย ใจดี', role: 'student', email: '', active: true, studentKind: 'college', departmentId: 100, mustChangePassword: false },
    { id: 11, username: '66010002', password: 'demo1234', fullname: 'นางสาวสมหญิง ใจงาม', role: 'student', email: '', active: true, studentKind: 'college', departmentId: 100, mustChangePassword: true },
    { id: 12, username: '66010003', password: 'demo1234', fullname: 'นายสมพงษ์ เรียนดี', role: 'student', email: '', active: true, studentKind: 'college', departmentId: 100, mustChangePassword: false },
    { id: 13, username: '66010004', password: 'demo1234', fullname: 'นายสมศักดิ์ มานะกิจ', role: 'student', email: '', active: true, studentKind: 'college', departmentId: 100, mustChangePassword: false },
    { id: 20, username: '66020001', password: 'demo1234', fullname: 'นางสาวปิยะมล ช่างไฟดี', role: 'student', email: '', active: true, studentKind: 'college', departmentId: 101, mustChangePassword: false },
    { id: 21, username: '66020002', password: 'demo1234', fullname: 'นายวิชัย ไฟฟ้ากิจ', role: 'student', email: '', active: true, studentKind: 'college', departmentId: 101, mustChangePassword: false },
    { id: 22, username: '66021001', password: 'demo1234', fullname: 'นายธนกฤต อิเล็กดี', role: 'student', email: '', active: true, studentKind: 'college', departmentId: 102, mustChangePassword: false },
    { id: 30, username: '66030001', password: 'demo1234', fullname: 'นายอนุชา บัญชีการ', role: 'student', email: '', active: true, studentKind: 'college', departmentId: 103, mustChangePassword: false }
  ];

  /* ---------- ตัวช่วยพื้นฐาน ---------- */
  function deptById(id) {
    for (var i = 0; i < state.departments.length; i++) {
      if (state.departments[i].id === id) return state.departments[i];
    }
    return null;
  }

  function userById(id) {
    for (var i = 0; i < state.users.length; i++) {
      if (state.users[i].id === id) return state.users[i];
    }
    return null;
  }

  function userByUsername(username) {
    for (var i = 0; i < state.users.length; i++) {
      if (state.users[i].username === username) return state.users[i];
    }
    return null;
  }

  function deptName(id) {
    var d = deptById(id);
    return d ? d.name : '—';
  }

  /* เส้นทางเต็มของแผนก เช่น "คณะเทคโนโลยีอุตสาหกรรม > สาขา... > แผนก..." */
  function deptPath(id) {
    var parts = [];
    var d = deptById(id);
    var guard = 0;
    while (d && guard < 5) {
      parts.unshift(d.name);
      d = d.parentId ? deptById(d.parentId) : null;
      guard++;
    }
    return parts.join(' > ');
  }

  function publicUser(u) {
    if (!u) return null;
    var out = {
      id: u.id,
      username: u.username,
      fullname: u.fullname,
      displayName: u.fullname,
      role: u.role,
      email: u.email,
      active: u.active,
      mustChangePassword: !!u.mustChangePassword
    };
    if (u.role === 'student') {
      out.departmentId = u.departmentId;
      out.departmentName = deptName(u.departmentId);
      out.studentKind = u.studentKind || 'college';
    }
    if (u.role === 'teacher') {
      out.departmentIds = u.departmentIds.slice();
    }
    return out;
  }

  function nowIso() {
    return new Date().toISOString();
  }

  /* ---------- ข้อมูลเริ่มต้น: ผลงาน 12 เล่ม (ครอบคลุมสถานะทั้ง 6) ----------
     สถานะ: submitted | returned | approved | converting | published | convert_failed */
  var seedWorks = [
    {
      id: 101,
      title: 'การพัฒนาระบบสั่งอาหารออนไลน์สำหรับร้านอาหารในวิทยาลัย',
      docType: 'project', academicYear: '2568', departmentId: 100, advisorId: 2,
      members: [10, 12],
      abstract: 'โครงงานนี้พัฒนาเว็บไซต์สั่งอาหารล่วงหน้าสำหรับร้านอาหารภายในวิทยาลัย เพื่อลดเวลารอคอยระหว่างพักกลางวัน พร้อมระบบรายงานยอดขายรายวันสำหรับผู้ดูแลร้าน ทดสอบใช้งานจริงกับร้านอาหารในวิทยาลัย 2 ร้าน',
      keywords: 'เว็บไซต์, สั่งอาหาร, ฐานข้อมูล, PHP',
      status: 'published', currentRound: 2, downloadCount: 34,
      submittedAt: '2026-01-12T09:15:00', approvedAt: '2026-01-20T14:30:00', publishedAt: '2026-01-21T10:05:00',
      rounds: [
        { round: 1, fileName: '101-r1.pdf', sizeBytes: 2453500, submittedAt: '2026-01-12T09:15:00', note: '' },
        { round: 2, fileName: '101-r2.pdf', sizeBytes: 2518200, submittedAt: '2026-01-16T13:40:00', note: 'แก้ไขหน้าปกและบทคัดย่อตามที่อาจารย์แนะนำ' }
      ],
      reviews: [
        { id: 11, reviewerId: 2, decision: 'return', comment: 'หน้าปกยังไม่มีชื่ออาจารย์ที่ปรึกษา และบทคัดย่อยาวเกิน 1 หน้า กรุณาแก้ไขแล้วส่งใหม่', createdAt: '2026-01-14T10:20:00' },
        { id: 12, reviewerId: 2, decision: 'approve', comment: 'แก้ไขครบถ้วนแล้ว ผ่านการตรวจ อนุมัติให้แปลงเป็น E-Book', createdAt: '2026-01-20T14:30:00' }
      ],
      fileChecks: { isPdf: true, pages: 48, hasTextLayer: true },
      epub: { fileName: '101.epub', sizeBytes: 3120000, epubcheckErrors: 0, epubcheckWarnings: 1 }
    },
    {
      id: 102,
      title: 'ระบบควบคุมการเปิด-ปิดไฟอัตโนมัติด้วย Arduino และเซนเซอร์ตรวจจับการเคลื่อนไหว',
      docType: 'project', academicYear: '2567', departmentId: 100, advisorId: 2,
      members: [12, 13],
      abstract: 'ออกแบบและสร้างวงจรควบคุมไฟอัตโนมัติด้วยไมโครคอนโทรลเลอร์ Arduino ร่วมกับเซนเซอร์ PIR ตรวจจับการเคลื่อนไหว ติดตั้งทดสอบในห้องปฏิบัติการ สามารถลดการใช้พลังงานไฟฟ้าได้ราว 18 เปอร์เซ็นต์',
      keywords: 'Arduino, เซนเซอร์ PIR, ประหยัดพลังงาน, ระบบฝังตัว',
      status: 'published', currentRound: 1, downloadCount: 21,
      submittedAt: '2025-01-10T10:00:00', approvedAt: '2025-01-18T15:20:00', publishedAt: '2025-01-19T09:00:00',
      rounds: [
        { round: 1, fileName: '102-r1.pdf', sizeBytes: 3120500, submittedAt: '2025-01-10T10:00:00', note: '' }
      ],
      reviews: [
        { id: 21, reviewerId: 2, decision: 'approve', comment: 'งานเรียบร้อยดี ภาพวงจรชัดเจน อนุมัติ', createdAt: '2025-01-18T15:20:00' }
      ],
      fileChecks: { isPdf: true, pages: 42, hasTextLayer: true },
      epub: { fileName: '102.epub', sizeBytes: 3890000, epubcheckErrors: 0, epubcheckWarnings: 0 }
    },
    {
      id: 103,
      title: 'ระบบจัดการคิวยืม-คืนอุปกรณ์ห้องปฏิบัติการด้วยคิวอาร์โค้ด',
      docType: 'project', academicYear: '2569', departmentId: 100, advisorId: 2,
      members: [12, 13],
      abstract: 'พัฒนาระบบยืม-คืนอุปกรณ์ด้วยคิวอาร์โค้ด เพื่อแทนการลงสมุดมือ บันทึกประวัติการยืมและแจ้งเตือนเมื่อครบกำหนดคืนอัตโนมัติ ใช้งานร่วมกับอุปกรณ์มือถือของผู้ดูแลห้องปฏิบัติการ',
      keywords: 'คิวอาร์โค้ด, ยืม-คืน, ห้องปฏิบัติการ, เว็บแอปพลิเคชัน',
      status: 'approved', currentRound: 1, downloadCount: 0,
      submittedAt: '2026-10-28T09:30:00', approvedAt: '2026-11-03T14:10:00', publishedAt: null,
      rounds: [
        { round: 1, fileName: '103-r1.pdf', sizeBytes: 2874000, submittedAt: '2026-10-28T09:30:00', note: '' }
      ],
      reviews: [
        { id: 31, reviewerId: 2, decision: 'approve', comment: 'ระบบทำงานได้ครบทุกฟังก์ชัน รายงานเรียบร้อย อนุมัติให้แปลงเป็น E-Book', createdAt: '2026-11-03T14:10:00' }
      ],
      fileChecks: { isPdf: true, pages: 51, hasTextLayer: true },
      epub: null
    },
    {
      id: 104,
      title: 'ระบบลงทะเบียนการใช้ห้องปฏิบัติการคอมพิวเตอร์ผ่านเว็บไซต์',
      docType: 'project', academicYear: '2569', departmentId: 100, advisorId: 2,
      members: [10, 13],
      abstract: 'เว็บไซต์ลงทะเบียนใช้ห้องปฏิบัติการล่วงหน้า แสดงตารางการใช้งานของแต่ละช่วงเวลา พร้อมสรุปสถิติการใช้ห้องรายเดือนเพื่อการวางแผนจัดซื้ออุปกรณ์',
      keywords: 'จองห้อง, ห้องปฏิบัติการ, สถิติการใช้งาน',
      status: 'submitted', currentRound: 1, downloadCount: 0,
      submittedAt: '2026-11-08T13:45:00', approvedAt: null, publishedAt: null,
      rounds: [
        { round: 1, fileName: '104-r1.pdf', sizeBytes: 2210600, submittedAt: '2026-11-08T13:45:00', note: '' }
      ],
      reviews: [],
      fileChecks: { isPdf: true, pages: 39, hasTextLayer: true },
      epub: null
    },
    {
      id: 105,
      title: 'เว็บไซต์รวบรวมผลงานนักศึกษาแผนกเทคโนโลยีสารสนเทศ',
      docType: 'project', academicYear: '2569', departmentId: 100, advisorId: 2,
      members: [10],
      abstract: 'เว็บไซต์แสดงผลงานนักศึกษารุ่นต่าง ๆ ของแผนก จัดหมวดตามปีการศึกษาและกลุ่มผู้จัดทำ เพื่อเป็นตัวอย่างให้นักศึกษารุ่นใหม่ศึกษา',
      keywords: 'ผลงานนักศึกษา, เว็บไซต์, แกลเลอรี',
      status: 'returned', currentRound: 1, downloadCount: 0,
      submittedAt: '2026-11-05T10:20:00', approvedAt: null, publishedAt: null,
      rounds: [
        { round: 1, fileName: '105-r1.pdf', sizeBytes: 1988400, submittedAt: '2026-11-05T10:20:00', note: '' }
      ],
      reviews: [
        { id: 41, reviewerId: 2, decision: 'return', comment: 'บทที่ 3 ข้อความล้นขอบกระดาษหลายหน้า และเอกสารอ้างอิงยังไม่เรียงตามรูปแบบที่แผนกกำหนด กรุณาแก้ไขแล้วส่งไฟล์ใหม่', createdAt: '2026-11-07T16:05:00' }
      ],
      fileChecks: { isPdf: true, pages: 44, hasTextLayer: true },
      epub: null
    },
    {
      id: 106,
      title: 'ระบบแจ้งเตือนการดื่มน้ำและบันทึกสุขภาพประจำวันด้วยไมโครคอนโทรลเลอร์',
      docType: 'project', academicYear: '2569', departmentId: 100, advisorId: 2,
      members: [10, 13],
      abstract: 'ออกแบบอุปกรณ์เตือนการดื่มน้ำตามเวลาที่ตั้งไว้ พร้อมแอปพลิเคชันบันทึกจำนวนน้ำดื่มรายวัน เชื่อมต่อผ่านบลูทูธ เพื่อส่งเสริมสุขภาพของนักศึกษา',
      keywords: 'ไมโครคอนโทรลเลอร์, บลูทูธ, สุขภาพ',
      status: 'converting', currentRound: 1, downloadCount: 0,
      submittedAt: '2026-11-02T14:00:00', approvedAt: '2026-11-06T11:30:00', publishedAt: null,
      rounds: [
        { round: 1, fileName: '106-r1.pdf', sizeBytes: 2653300, submittedAt: '2026-11-02T14:00:00', note: '' }
      ],
      reviews: [
        { id: 51, reviewerId: 2, decision: 'approve', comment: 'ผลงานเป็นไปตามข้อกำหนด อนุมัติและสั่งแปลงเป็น E-Book แล้ว', createdAt: '2026-11-06T11:30:00' }
      ],
      fileChecks: { isPdf: true, pages: 46, hasTextLayer: true },
      epub: null
    },
    {
      id: 107,
      title: 'การติดตั้งระบบผลิตไฟฟ้าจากเซลล์สุริยะขนาดเล็กสำหรับบ้านเรือน',
      docType: 'project', academicYear: '2568', departmentId: 101, advisorId: 3,
      members: [20, 21],
      abstract: 'ศึกษาและติดตั้งระบบผลิตไฟฟ้าพลังงานแสงอาทิตย์ขนาด 300 วัตต์สำหรับบ้านเรือน พร้อมวัดผลการผลิตไฟฟ้าเปรียบเทียบรายเดือน และวิเคราะห์ระยะคืนทุน',
      keywords: 'เซลล์สุริยะ, พลังงานทดแทน, การคืนทุน',
      status: 'published', currentRound: 2, downloadCount: 12,
      submittedAt: '2026-01-25T09:00:00', approvedAt: '2026-02-02T10:15:00', publishedAt: '2026-02-03T08:30:00',
      rounds: [
        { round: 1, fileName: '107-r1.pdf', sizeBytes: 4021500, submittedAt: '2026-01-25T09:00:00', note: '' },
        { round: 2, fileName: '107-r2.pdf', sizeBytes: 4187600, submittedAt: '2026-01-30T14:20:00', note: 'เพิ่มตารางวัดผลเดือนกุมภาพันธ์' }
      ],
      reviews: [
        { id: 61, reviewerId: 3, decision: 'return', comment: 'แผนผังการต่อวงจรอินเวอร์เตอร์ไม่ตรงกับที่ติดตั้งจริง กรุณาตรวจสอบใหม่', createdAt: '2026-01-28T13:00:00' },
        { id: 62, reviewerId: 3, decision: 'approve', comment: 'แก้ไขแล้ว ข้อมูลครบถ้วน อนุมัติ', createdAt: '2026-02-02T10:15:00' }
      ],
      fileChecks: { isPdf: true, pages: 55, hasTextLayer: true },
      epub: { fileName: '107.epub', sizeBytes: 5230000, epubcheckErrors: 0, epubcheckWarnings: 2 }
    },
    {
      id: 108,
      title: 'ชุดทดลองควบคุมมอเตอร์ไฟฟ้ากระแสตรงด้วยรีเลย์และตัวต้านทานปรับค่า',
      docType: 'project', academicYear: '2569', departmentId: 102, advisorId: 3,
      members: [22],
      abstract: 'สร้างชุดทดลองบนแผงไม้สำหรับสอนการควบคุมความเร็วมอเตอร์กระแสตรง ใช้รีเลย์และตัวต้านทานปรับค่า พร้อมคู่มือการทดลอง 5 บท สำหรับใช้ในรายวิชาเครื่องไฟฟ้า',
      keywords: 'มอเตอร์กระแสตรง, รีเลย์, ชุดทดลอง',
      status: 'convert_failed', currentRound: 1, downloadCount: 0,
      submittedAt: '2026-10-20T10:10:00', approvedAt: '2026-10-26T15:45:00', publishedAt: null,
      rounds: [
        { round: 1, fileName: '108-r1.pdf', sizeBytes: 3560800, submittedAt: '2026-10-20T10:10:00', note: '' }
      ],
      reviews: [
        { id: 71, reviewerId: 3, decision: 'approve', comment: 'ชุดทดลองใช้งานได้จริงในชั่วโมงเรียน อนุมัติให้แปลงเป็น E-Book', createdAt: '2026-10-26T15:45:00' }
      ],
      fileChecks: { isPdf: true, pages: 35, hasTextLayer: false },
      epub: null
    },
    {
      id: 109,
      title: 'การวิเคราะห์ต้นทุนและพฤติกรรมลูกค้าของร้านกาแฟในวิทยาลัย',
      docType: 'research', academicYear: '2567', departmentId: 103, advisorId: 4,
      members: [30],
      abstract: 'งานวิจัยเชิงสำรวจพฤติกรรมลูกค้าร้านกาแฟในวิทยาลัย กลุ่มตัวอย่าง 180 คน วิเคราะห์ต้นทุนต่อแก้วและจุดคุ้มทุน พร้อมข้อเสนอแนะด้านการจัดการสต็อกวัตถุดิบ',
      keywords: 'ต้นทุน, จุดคุ้มทุน, ร้านกาแฟ, พฤติกรรมผู้บริโภค',
      status: 'published', currentRound: 1, downloadCount: 8,
      submittedAt: '2025-02-08T09:45:00', approvedAt: '2025-02-15T16:00:00', publishedAt: '2025-02-16T09:20:00',
      rounds: [
        { round: 1, fileName: '109-r1.pdf', sizeBytes: 1875300, submittedAt: '2025-02-08T09:45:00', note: '' }
      ],
      reviews: [
        { id: 81, reviewerId: 4, decision: 'approve', comment: 'การวิเคราะห์ถูกต้องตามหลักการบัญชีบริหาร อนุมัติ', createdAt: '2025-02-15T16:00:00' }
      ],
      fileChecks: { isPdf: true, pages: 62, hasTextLayer: true },
      epub: { fileName: '109.epub', sizeBytes: 2410000, epubcheckErrors: 0, epubcheckWarnings: 0 }
    },
    {
      id: 110,
      title: 'การศึกษาการใช้โปรแกรมบัญชีสำเร็จรูปในกิจการรายย่อยในอำเภอเมือง',
      docType: 'project', academicYear: '2569', departmentId: 103, advisorId: 4,
      members: [30],
      abstract: 'สำรวจการใช้โปรแกรมบัญชีสำเร็จรูปของกิจการรายย่อย 30 แห่ง ศึกษาปัญหาการใช้งาน ต้นทุน และผลต่อการจัดทำรายงานภาษี พร้อมเสนอแนวทางสนับสนุนจากสถาบันการศึกษา',
      keywords: 'โปรแกรมบัญชี, กิจการรายย่อย, ภาษี',
      status: 'submitted', currentRound: 1, downloadCount: 0,
      submittedAt: '2026-11-09T11:15:00', approvedAt: null, publishedAt: null,
      rounds: [
        { round: 1, fileName: '110-r1.pdf', sizeBytes: 2144000, submittedAt: '2026-11-09T11:15:00', note: '' }
      ],
      reviews: [],
      fileChecks: { isPdf: true, pages: 47, hasTextLayer: true },
      epub: null
    },
    {
      id: 111,
      title: 'การออกแบบและติดตั้งตู้ควบคุมไฟฟ้าสำหรับเครื่องสูบน้ำอัตโนมัติ',
      docType: 'project', academicYear: '2569', departmentId: 101, advisorId: 3,
      members: [20],
      abstract: 'ออกแบบตู้ควบคุมไฟฟ้าสำหรับเครื่องสูบน้ำขนาด 2 แรงม้า ทำงานอัตโนมัติตามระดับน้ำในถัง พร้อมระบบป้องกันการทำงานแบบแห้งน้ำ ทดสอบการทำงานต่อเนื่อง 72 ชั่วโมง',
      keywords: 'ตู้ควบคุมไฟฟ้า, เครื่องสูบน้ำ, ระบบอัตโนมัติ',
      status: 'approved', currentRound: 1, downloadCount: 0,
      submittedAt: '2026-11-04T09:00:00', approvedAt: '2026-11-09T15:30:00', publishedAt: null,
      rounds: [
        { round: 1, fileName: '111-r1.pdf', sizeBytes: 3391000, submittedAt: '2026-11-04T09:00:00', note: '' }
      ],
      reviews: [
        { id: 91, reviewerId: 3, decision: 'approve', comment: 'ตู้ควบคุมทำงานปลอดภัยตามมาตรฐาน อนุมัติให้แปลง E-Book', createdAt: '2026-11-09T15:30:00' }
      ],
      fileChecks: { isPdf: true, pages: 40, hasTextLayer: true },
      epub: null
    },
    {
      id: 112,
      title: 'ระบบจองห้องประชุมออนไลน์สำหรับบุคลากรสถานศึกษา',
      docType: 'project', academicYear: '2569', departmentId: 100, advisorId: 2,
      members: [11],
      abstract: 'พัฒนาระบบจองห้องประชุมผ่านเว็บไซต์ แสดงสถานะการใช้งานแบบเรียลไทม์ ส่งอีเมลยืนยันการจอง และสรุปสถิติการใช้ห้องประชุมประจำเดือน',
      keywords: 'จองห้องประชุม, เว็บไซต์, สถิติการใช้งาน',
      status: 'submitted', currentRound: 1, downloadCount: 0,
      submittedAt: '2026-11-10T08:30:00', approvedAt: null, publishedAt: null,
      rounds: [
        { round: 1, fileName: '112-r1.pdf', sizeBytes: 2331000, submittedAt: '2026-11-10T08:30:00', note: '' }
      ],
      reviews: [],
      fileChecks: { isPdf: true, pages: 43, hasTextLayer: true },
      epub: null
    }
  ];

  /* ---------- ข้อมูลเริ่มต้น: ประวัติการแปลง E-Book ---------- */
  var seedConversions = [
    { id: 201, workId: 101, status: 'success', stepsDone: 5, neededOcr: false,
      startedAt: '2026-01-20T15:02:00', finishedAt: '2026-01-20T15:05:12', durationText: '3 นาที 12 วินาที',
      epubcheck: { errors: 0, warnings: 1 }, errorMessage: null,
      log: ['[ระบบ] เริ่มงานแปลงงาน #101', '[ตรวจ PDF] 48 หน้า มีชั้นข้อความ ไม่ต้อง OCR', '[pdf2epubEX] แปลงเป็น EPUB 3 Fixed Layout เรียบร้อย', '[EPUBCheck] ผ่าน: 0 errors, 1 warning', '[เผยแพร่] บันทึกลงระบบคลังเอกสาร เรียบร้อย'] },
    { id: 202, workId: 102, status: 'success', stepsDone: 5, neededOcr: false,
      startedAt: '2025-01-18T16:00:00', finishedAt: '2025-01-18T16:03:40', durationText: '3 นาที 40 วินาที',
      epubcheck: { errors: 0, warnings: 0 }, errorMessage: null,
      log: ['[ระบบ] เริ่มงานแปลงงาน #102', '[ตรวจ PDF] 42 หน้า มีชั้นข้อความ ไม่ต้อง OCR', '[pdf2epubEX] แปลงเป็น EPUB 3 Fixed Layout เรียบร้อย', '[EPUBCheck] ผ่าน: 0 errors, 0 warnings', '[เผยแพร่] บันทึกลงระบบคลังเอกสาร เรียบร้อย'] },
    { id: 203, workId: 107, status: 'success', stepsDone: 5, neededOcr: false,
      startedAt: '2026-02-02T11:00:00', finishedAt: '2026-02-02T11:06:58', durationText: '6 นาที 58 วินาที',
      epubcheck: { errors: 0, warnings: 2 }, errorMessage: null,
      log: ['[ระบบ] เริ่มงานแปลงงาน #107', '[ตรวจ PDF] 55 หน้า มีชั้นข้อความ ไม่ต้อง OCR', '[pdf2epubEX] แปลงเป็น EPUB 3 Fixed Layout เรียบร้อย', '[EPUBCheck] ผ่าน: 0 errors, 2 warnings', '[เผยแพร่] บันทึกลงระบบคลังเอกสาร เรียบร้อย'] },
    { id: 204, workId: 109, status: 'success', stepsDone: 5, neededOcr: false,
      startedAt: '2025-02-15T17:10:00', finishedAt: '2025-02-15T17:13:05', durationText: '3 นาที 5 วินาที',
      epubcheck: { errors: 0, warnings: 0 }, errorMessage: null,
      log: ['[ระบบ] เริ่มงานแปลงงาน #109', '[ตรวจ PDF] 62 หน้า มีชั้นข้อความ ไม่ต้อง OCR', '[pdf2epubEX] แปลงเป็น EPUB 3 Fixed Layout เรียบร้อย', '[EPUBCheck] ผ่าน: 0 errors, 0 warnings', '[เผยแพร่] บันทึกลงระบบคลังเอกสาร เรียบร้อย'] },
    { id: 206, workId: 108, status: 'failed', stepsDone: 4, neededOcr: true,
      startedAt: '2026-10-26T16:20:00', finishedAt: '2026-10-26T16:42:30', durationText: '22 นาที 30 วินาที',
      epubcheck: { errors: 1, warnings: 0 },
      errorMessage: 'EPUBCheck พบข้อผิดพลาด: OPF-015 ขนาดหน้า (viewport) ไม่ถูกต้อง หลังแปลงรอบ OCR กรุณาสั่งแปลงใหม่',
      log: ['[ระบบ] เริ่มงานแปลงงาน #108', '[ตรวจ PDF] 35 หน้า เป็นไฟล์สแกน ไม่มีชั้นข้อความ', '[OCRmyPDF] กำลังเพิ่มชั้นข้อความภาษาไทย+อังกฤษ เสร็จสิ้น', '[pdf2epubEX] แปลงเป็น EPUB เรียบร้อย', '[EPUBCheck] ไม่ผ่าน: 1 error (OPF-015)', '[ระบบ] ทำเครื่องหมายงานว่าแปลงไม่สำเร็จ — ไฟล์ PDF ต้นฉบับยังถูกเก็บไว้'] }
  ];

  /* งานแปลงที่กำลังดำเนินการ (งาน #106) — จะคืบหน้าตามเวลาจริงเมื่อเปิดดู */
  seedConversions.push(
    { id: 205, workId: 106, status: 'processing', stepsDone: 3, neededOcr: false,
      startedAt: new Date(Date.now() - 2600).toISOString(), finishedAt: null, durationText: null,
      epubcheck: null, errorMessage: null,
      log: ['[ระบบ] เริ่มงานแปลงงาน #106', '[ตรวจ PDF] 46 หน้า มีชั้นข้อความ ไม่ต้อง OCR', '[pdf2epubEX] กำลังแปลงเป็น EPUB 3 Fixed Layout...'] }
  );

  /* ---------- ข้อมูลเริ่มต้น: สิทธิ์ข้ามแผนก ---------- */
  var seedGrants = [
    { id: 1, userId: 2, departmentId: 101, level: 'view',
      reason: 'รักษาการแทนหัวหน้าแผนกช่างไฟฟ้า ช่วงลาคลอด (พ.ย. 2569)',
      grantedBy: 1, createdAt: '2026-10-28T09:00:00' }
  ];

  /* ---------- ข้อมูลเริ่มต้น: ไฟล์สำรอง ---------- */
  var seedBackups = [
    { id: 1, fileName: 'ebook-backup-2026-10-31-0300.tar.gz', createdAt: '2026-10-31T03:00:00',
      sizeBytes: 128450000, parts: ['database', 'files'], note: 'สำรองอัตโนมัติรายสัปดาห์' },
    { id: 2, fileName: 'ebook-backup-2026-11-07-0300.tar.gz', createdAt: '2026-11-07T03:00:00',
      sizeBytes: 131002000, parts: ['database', 'files'], note: '' }
  ];

  /* ---------- ข้อมูลเริ่มต้น: ไฟล์ไม่มีเจ้าของ (จะพบเมื่อกดสแกน) ---------- */
  var seedOrphans = [
    { id: 'o1', fileName: 'uploads__tmp_66010999.pdf', kind: 'pdf', sizeBytes: 1240000, modifiedAt: '2026-10-02T14:22:00' },
    { id: 'o2', fileName: 'conv-retry-9x2.pdf', kind: 'pdf', sizeBytes: 3041000, modifiedAt: '2026-11-01T08:41:00' }
  ];

  /* ---------- ข้อมูลเริ่มต้น: บันทึกการใช้งาน (Audit Log) ---------- */
  var seedLogs = [
    { id: 1, ts: '2026-10-20T08:32:11', userId: 1, action: 'login', detail: 'เข้าสู่ระบบ (ผู้ดูแลระบบ)', ip: '10.16.1.20' },
    { id: 2, ts: '2026-10-20T08:45:03', userId: 1, action: 'dept_create', detail: 'สร้างคณะเทคโนโลยีอุตสาหกรรม (IND)', ip: '10.16.1.20' },
    { id: 3, ts: '2026-10-20T08:47:30', userId: 1, action: 'dept_create', detail: 'สร้างสาขาวิชาเทคโนโลยีสารสนเทศ (ICT-B)', ip: '10.16.1.20' },
    { id: 4, ts: '2026-10-21T09:02:15', userId: 1, action: 'user_create', detail: 'สร้างบัญชีอาจารย์ teacher1 (แผนกเทคโนโลยีสารสนเทศ)', ip: '10.16.1.20' },
    { id: 5, ts: '2026-10-22T13:11:41', userId: 2, action: 'user_create', detail: 'สร้างบัญชีนักศึกษา 66010001 (แผนกเทคโนโลยีสารสนเทศ)', ip: '10.16.2.15' },
    { id: 6, ts: '2026-10-23T10:05:52', userId: 10, action: 'password_change', detail: 'เปลี่ยนรหัสผ่านครั้งแรกสำเร็จ', ip: '10.16.40.21' },
    { id: 7, ts: '2026-10-24T16:40:09', userId: 99, action: 'login_failed', detail: 'พยายามเข้าสู่ระบบด้วยรหัสผู้ใช้ 66010005 ไม่สำเร็จ', ip: '10.16.41.7' },
    { id: 8, ts: '2026-10-28T09:00:33', userId: 1, action: 'access_grant', detail: 'ให้สิทธิ์อาจารย์สมศักดิ์ ใจดีทำ เข้าถึงแผนกช่างไฟฟ้า (View)', ip: '10.16.1.20' },
    { id: 9, ts: '2026-10-28T09:31:18', userId: 10, action: 'book_submit', detail: 'ส่งผลงาน #103 "ระบบจัดการคิวยืม-คืนอุปกรณ์..."', ip: '10.16.40.21' },
    { id: 10, ts: '2026-11-03T14:10:44', userId: 2, action: 'book_approve', detail: 'อนุมัติผลงาน #103', ip: '10.16.2.15' },
    { id: 11, ts: '2026-11-05T10:20:02', userId: 10, action: 'book_submit', detail: 'ส่งผลงาน #105 "เว็บไซต์รวบรวมผลงานนักศึกษา..."', ip: '10.16.40.21' },
    { id: 12, ts: '2026-11-07T16:05:30', userId: 2, action: 'book_return', detail: 'ส่งกลับผลงาน #105 พร้อมข้อเสนอแนะแก้ไขเอกสารอ้างอิง', ip: '10.16.2.15' },
    { id: 13, ts: '2026-11-08T09:12:07', userId: 3, action: 'convert_start', detail: 'สั่งแปลงงาน #108 เป็น E-Book', ip: '10.16.2.16' },
    { id: 14, ts: '2026-11-08T09:34:52', userId: 3, action: 'convert_fail', detail: 'งานแปลง #206 ล้มเหลว (EPUBCheck พบ 1 error)', ip: '10.16.2.16' },
    { id: 15, ts: '2026-11-09T15:30:21', userId: 3, action: 'book_approve', detail: 'อนุมัติผลงาน #111', ip: '10.16.2.16' },
    { id: 16, ts: '2026-11-10T03:00:00', userId: 1, action: 'backup', detail: 'สำรองข้อมูลอัตโนมัติ (ฐานข้อมูล + ไฟล์)', ip: '127.0.0.1' }
  ];

  /* ---------- จัดการสถานะ (localStorage) ---------- */
  function buildSeedState() {
    return {
      version: 1,
      departments: JSON.parse(JSON.stringify(seedDepartments)),
      users: JSON.parse(JSON.stringify(seedUsers)),
      works: JSON.parse(JSON.stringify(seedWorks)),
      conversions: JSON.parse(JSON.stringify(seedConversions)),
      grants: JSON.parse(JSON.stringify(seedGrants)),
      backups: JSON.parse(JSON.stringify(seedBackups)),
      orphanFiles: JSON.parse(JSON.stringify(seedOrphans)),
      logs: JSON.parse(JSON.stringify(seedLogs)),
      seq: { user: 100, work: 200, review: 200, conversion: 300, grant: 10, backup: 10, log: 100, dept: 500 }
    };
  }

  function loadState() {
    try {
      var raw = window.localStorage.getItem(STATE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || parsed.version !== 1 || !parsed.works || !parsed.users) return null;
      return parsed;
    } catch (e) {
      return null;
    }
  }

  var state = loadState() || buildSeedState();

  function save() {
    try {
      window.localStorage.setItem(STATE_KEY, JSON.stringify(state));
    } catch (e) {
      /* เครื่องไม่รองรับ localStorage — โหมดสาธิตยังใช้งานได้แบบในหน้าเดียว */
    }
  }

  function reset() {
    try {
      window.localStorage.removeItem(STATE_KEY);
      window.localStorage.removeItem(SESSION_KEY);
    } catch (e) { /* ไม่มีผล */ }
    state = buildSeedState();
    save();
  }

  /* ตัวเลขถัดไปของแต่ละชนิด */
  function nextId(kind) {
    var n = state.seq[kind] || 1;
    state.seq[kind] = n + 1;
    return n;
  }

  /* เพิ่มบันทึกการใช้งาน */
  function addLog(userId, action, detail) {
    state.logs.push({
      id: nextId('log'),
      ts: nowIso().slice(0, 19),
      userId: userId,
      action: action,
      detail: detail,
      ip: '10.16.0.' + (Math.floor(Math.random() * 200) + 10)
    });
  }

  /* ---------- ระบบ Session (โหมดสาธิต) ---------- */
  function getSessionUser() {
    try {
      var raw = window.localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || !parsed.userId) return null;
      return userById(parsed.userId);
    } catch (e) {
      return null;
    }
  }

  function setSession(userId) {
    try {
      window.localStorage.setItem(SESSION_KEY, JSON.stringify({ userId: userId, at: nowIso() }));
    } catch (e) { /* ไม่มีผล */ }
  }

  function clearSession() {
    try {
      window.localStorage.removeItem(SESSION_KEY);
    } catch (e) { /* ไม่มีผล */ }
  }

  /* ---------- ชั้น Query: ตัวสร้าง View ของผลงาน ---------- */
  function workById(id) {
    for (var i = 0; i < state.works.length; i++) {
      if (state.works[i].id === id) return state.works[i];
    }
    return null;
  }

  function memberNames(w) {
    var names = [];
    for (var i = 0; i < w.members.length; i++) {
      var u = userById(w.members[i]);
      if (u) names.push(u.fullname);
    }
    return names;
  }

  function currentFile(w) {
    return w.rounds[w.rounds.length - 1] || null;
  }

  /* view แบบย่อ — ใช้กับตาราง/รายการ */
  function workBrief(w) {
    return {
      id: w.id,
      title: w.title,
      docType: w.docType,
      academicYear: w.academicYear,
      departmentId: w.departmentId,
      departmentName: deptName(w.departmentId),
      status: w.status,
      statusLabel: STATUS_LABEL[w.status] || w.status,
      memberNames: memberNames(w),
      advisorName: userById(w.advisorId) ? userById(w.advisorId).fullname : '—',
      submittedAt: w.submittedAt,
      approvedAt: w.approvedAt,
      currentRound: w.currentRound,
      hasEpub: !!w.epub,
      downloadCount: w.downloadCount
    };
  }

  /* view แบบเต็ม — ใช้กับหน้ารายละเอียด/โมดัลตรวจ */
  function workDetail(w) {
    var out = workBrief(w);
    out.abstract = w.abstract;
    out.keywords = w.keywords;
    out.approvedAt = w.approvedAt;
    out.publishedAt = w.publishedAt;
    out.fileChecks = w.fileChecks;
    out.epub = w.epub;
    out.file = currentFile(w);
    out.rounds = w.rounds;
    out.reviews = [];
    for (var i = 0; i < w.reviews.length; i++) {
      var r = w.reviews[i];
      var reviewer = userById(r.reviewerId);
      out.reviews.push({
        id: r.id,
        reviewerName: reviewer ? reviewer.fullname : '—',
        decision: r.decision,
        comment: r.comment,
        createdAt: r.createdAt
      });
    }
    return out;
  }

  var STATUS_LABEL = {
    submitted: 'รอตรวจ',
    returned: 'ถูกส่งกลับ',
    approved: 'อนุมัติแล้ว',
    converting: 'กำลังแปลง',
    published: 'เผยแพร่แล้ว',
    convert_failed: 'แปลงไม่สำเร็จ'
  };

  var CONV_LABEL = {
    queued: 'รอคิว', processing: 'กำลังแปลง', ocr: 'กำลัง OCR',
    success: 'สำเร็จ', failed: 'ล้มเหลว'
  };

  /* ---------- สิทธิ์การมองเห็นผลงานตามบทบาท ---------- */
  function deptIdsOf(user) {
    if (!user) return [];
    if (user.role === 'admin') return null; /* เห็นทุกแผนก */
    if (user.role === 'teacher') {
      var ids = user.departmentIds.slice();
      for (var i = 0; i < state.grants.length; i++) {
        if (state.grants[i].userId === user.id && ids.indexOf(state.grants[i].departmentId) === -1) {
          ids.push(state.grants[i].departmentId);
        }
      }
      return ids;
    }
    return user.departmentId ? [user.departmentId] : [];
  }

  /* แผนกที่อาจารย์ "ดูแลโดยตรง" (ไม่รวมสิทธิ์ view ข้ามแผนก) */
  function ownedDeptIds(user) {
    return (user && user.role === 'teacher') ? user.departmentIds.slice() : [];
  }

  function canSeeWork(user, w) {
    if (!user) return false;
    if (user.role === 'admin') return true;
    var ids = deptIdsOf(user);
    return ids.indexOf(w.departmentId) !== -1;
  }

  /* อาจารย์ตรวจได้เฉพาะแผนกที่ดูแลโดยตรง (สิทธิ์ view ดูได้อย่างเดียว) */
  function canReviewWork(user, w) {
    if (!user) return false;
    if (user.role === 'admin') return false;
    if (user.role !== 'teacher') return false;
    return ownedDeptIds(user).indexOf(w.departmentId) !== -1;
  }

  /* ---------- การแบ่งหน้าแบบทั่วไป ---------- */
  function paginate(list, page, perPage) {
    page = Math.max(1, parseInt(page, 10) || 1);
    perPage = perPage || LIST_PAGE_SIZE;
    var total = list.length;
    var pages = Math.max(1, Math.ceil(total / perPage));
    if (page > pages) page = pages;
    var start = (page - 1) * perPage;
    return {
      items: list.slice(start, start + perPage),
      page: page,
      perPage: perPage,
      total: total,
      pages: pages
    };
  }

  function containsThai(text, q) {
    if (!q) return true;
    if (!text) return false;
    return String(text).toLowerCase().indexOf(String(q).toLowerCase().trim()) !== -1;
  }

  /* ---------- คลังสาธารณะ (เฉพาะ published) + ตัวกรอง ---------- */
  function queryLibrary(params) {
    var list = [];
    for (var i = 0; i < state.works.length; i++) {
      var w = state.works[i];
      if (w.status !== 'published') continue;
      if (params.year && params.year !== 'all' && w.academicYear !== params.year) continue;
      if (params.departmentId && w.departmentId !== parseInt(params.departmentId, 10)) continue;
      if (params.q && !containsThai(w.title, params.q) &&
          !containsThai(w.abstract, params.q) && !containsThai(w.keywords, params.q)) continue;
      if (params.docType && params.docType !== 'all' && w.docType !== params.docType) continue;
      list.push(w);
    }
    list.sort(function (a, b) { return b.publishedAt > a.publishedAt ? 1 : -1; });
    var page = paginate(list.map(workBrief), params.page, PAGE_SIZE_DEFAULT);
    page.items = page.items.map(function (b) {
      var w = workById(b.id);
      b.file = currentFile(w);
      return b;
    });
    return page;
  }

  /* ---------- ค้นหาทั่วไป (นักศึกษาเห็นเฉพาะ published ของทุกแผนก) ---------- */
  function querySearch(user, params) {
    return queryLibrary(params);
  }

  /* ---------- รายละเอียดเล่มในคลัง ---------- */
  function getBook(id) {
    var w = workById(id);
    if (!w || w.status !== 'published') return null;
    var d = workDetail(w);
    d.file = currentFile(w);
    return d;
  }

  /* ผลงานเกี่ยวข้อง: แผนกเดียวกัน เผยแพร่แล้ว ยกเว้นตัวเอง สูงสุด 4 เล่ม */
  function relatedBooks(id) {
    var w = workById(id);
    if (!w) return [];
    var out = [];
    for (var i = 0; i < state.works.length && out.length < 4; i++) {
      var o = state.works[i];
      if (o.id === w.id || o.departmentId !== w.departmentId || o.status !== 'published') continue;
      out.push(workBrief(o));
    }
    return out;
  }

  /* ---------- ฝั่งนักศึกษา ---------- */
  function myWorks(userId) {
    var out = [];
    for (var i = 0; i < state.works.length; i++) {
      var w = state.works[i];
      if (w.members.indexOf(userId) !== -1) out.push(workDetail(w));
    }
    out.sort(function (a, b) { return a.submittedAt < b.submittedAt ? 1 : -1; });
    return out;
  }

  function studentDashboard(user) {
    var works = myWorks(user.id);
    var stats = { total: works.length, submitted: 0, returned: 0, approved: 0, published: 0, converting: 0, convertFailed: 0 };
    var latest = null;
    for (var i = 0; i < works.length; i++) {
      stats[works[i].status === 'convert_failed' ? 'convertFailed' : works[i].status] += 1;
      if (!latest || works[i].submittedAt > latest.submittedAt) latest = works[i];
    }
    return { user: publicUser(user), stats: stats, latest: latest, works: works };
  }

  /* สร้างผลงานใหม่จากฟอร์มส่งผลงาน */
  function createWork(user, form) {
    /* ตรวจรหัสสมาชิกทุกคน: ต้องมีบัญชี เป็นนักศึกษา และแผนกเดียวกัน */
    var memberIds = [user.id];
    var seen = {};
    seen[user.id] = true;
    var codes = form.memberCodes || [];
    for (var i = 0; i < codes.length; i++) {
      var code = String(codes[i] || '').trim();
      if (!code) continue;
      var digits = (code.match(/[0-9]{5,}/) || [''])[0];
      if (!digits) return { error: 'ช่องสมาชิกที่ ' + (i + 2) + ' ไม่พบรหัสนักศึกษา (ต้องขึ้นต้นด้วยตัวเลข เช่น 66010002)' };
      var mu = userByUsername(digits);
      if (!mu || mu.role !== 'student') return { error: 'รหัสนักศึกษา ' + digits + ' ไม่มีบัญชีในระบบ' };
      if (mu.departmentId !== user.departmentId) {
        return { error: 'รหัสนักศึกษา ' + digits + ' (' + deptName(mu.departmentId) + ') อยู่คนละแผนกกับคุณ — ผลงานต้องจัดทำร่วมกันในแผนกเดียวกัน' };
      }
      if (!seen[mu.id]) { seen[mu.id] = true; memberIds.push(mu.id); }
    }
    /* อาจารย์ที่ปรึกษา: ใช้อาจารย์แผนกเดียวกันรายแรก (ถ้าฟอร์มไม่ได้เลือก) */
    var advisorId = parseInt(form.advisorId, 10) || null;
    if (!advisorId) {
      for (var t = 0; t < state.users.length; t++) {
        if (state.users[t].role === 'teacher' && state.users[t].departmentIds.indexOf(user.departmentId) !== -1) {
          advisorId = state.users[t].id;
          break;
        }
      }
    }
    var w = {
      id: nextId('work'),
      title: form.title,
      docType: form.docType || 'project',
      academicYear: form.academicYear || '2569',
      departmentId: user.departmentId,
      advisorId: advisorId,
      members: memberIds,
      abstract: form.abstract || '',
      keywords: form.keywords || '',
      status: 'submitted',
      currentRound: 1,
      downloadCount: 0,
      submittedAt: nowIso().slice(0, 19),
      approvedAt: null,
      publishedAt: null,
      rounds: [{ round: 1, fileName: form.fileName, sizeBytes: form.sizeBytes || 0, submittedAt: nowIso().slice(0, 19), note: '' }],
      reviews: [],
      fileChecks: { isPdf: true, pages: form.pages || 40, hasTextLayer: form.hasTextLayer !== false },
      epub: null
    };
    state.works.push(w);
    addLog(user.id, 'book_submit', 'ส่งผลงาน #' + w.id + ' "' + w.title + '"');
    save();
    return workDetail(w);
  }

  /* นักศึกษาส่งไฟล์แก้ไขรอบถัดไป */
  function resubmitWork(userId, workId, fileName, sizeBytes, note) {
    var w = workById(workId);
    if (!w) return { error: 'ไม่พบผลงานนี้' };
    if (w.members.indexOf(userId) === -1) return { error: 'คุณไม่ใช่สมาชิกของผลงานนี้' };
    if (w.status !== 'returned') return { error: 'ผลงานนี้ไม่ได้อยู่ในสถานะ "ถูกส่งกลับ" — ส่งแก้ไขไม่ได้' };
    w.currentRound += 1;
    w.status = 'submitted';
    w.submittedAt = nowIso().slice(0, 19);
    w.rounds.push({ round: w.currentRound, fileName: fileName, sizeBytes: sizeBytes || 0, submittedAt: w.submittedAt, note: note || '' });
    addLog(userId, 'book_resubmit', 'ส่งผลงานแก้ไขรอบที่ ' + w.currentRound + ' (#' + w.id + ')');
    save();
    return workDetail(w);
  }

  /* ---------- ฝั่งอาจารย์ ---------- */
  function teacherDashboard(user) {
    var ids = deptIdsOf(user);
    var owned = ownedDeptIds(user);
    var pending = [], converting = [], failed = [];
    var groups = [];
    var i, w;
    for (i = 0; i < state.works.length; i++) {
      w = state.works[i];
      if (ids.indexOf(w.departmentId) === -1) continue;
      if (w.status === 'submitted' || w.status === 'returned') pending.push(workBrief(w));
      if (w.status === 'converting') converting.push(workBrief(w));
      if (w.status === 'convert_failed') failed.push(workBrief(w));
    }
    /* กลุ่มที่ดูแล: นักศึกษาในแผนกที่ดูแลโดยตรง */
    var students = [];
    for (i = 0; i < state.users.length; i++) {
      var u = state.users[i];
      if (u.role === 'student' && owned.indexOf(u.departmentId) !== -1) students.push(u);
    }
    var byDept = {};
    for (i = 0; i < students.length; i++) {
      var key = students[i].departmentId;
      if (!byDept[key]) byDept[key] = { departmentId: key, departmentName: deptName(key), role: 'owned', students: [], works: 0, published: 0, pending: 0 };
      byDept[key].students.push(publicUser(students[i]));
    }
    /* แผนกที่ได้รับสิทธิ์ข้ามแผนก (view) */
    for (i = 0; i < state.grants.length; i++) {
      var gDept = state.grants[i].departmentId;
      if (state.grants[i].userId === user.id && !byDept[gDept]) {
        byDept[gDept] = { departmentId: gDept, departmentName: deptName(gDept), role: 'granted', students: [], works: 0, published: 0, pending: 0 };
      }
    }
    for (i = 0; i < state.works.length; i++) {
      w = state.works[i];
      if (byDept[w.departmentId]) {
        byDept[w.departmentId].works++;
        if (w.status === 'published') byDept[w.departmentId].published++;
        if (w.status === 'submitted' || w.status === 'returned') byDept[w.departmentId].pending++;
      }
    }
    for (var k in byDept) groups.push(byDept[k]);
    return {
      user: publicUser(user),
      stats: {
        pendingReview: pending.length,
        converting: converting.length,
        convertFailed: failed.length,
        published: state.works.filter(function (x) { return owned.indexOf(x.departmentId) !== -1 && x.status === 'published'; }).length
      },
      pending: pending, converting: converting, failed: failed, groups: groups
    };
  }

  /* คิวตรวจผลงาน (อาจารย์: แผนกที่ดูแล, สถานะ submitted/returned) */
  function reviewQueue(user, params) {
    var owned = ownedDeptIds(user);
    var out = [];
    for (var i = 0; i < state.works.length; i++) {
      var w = state.works[i];
      if (owned.indexOf(w.departmentId) === -1) continue;
      if (w.status !== 'submitted' && w.status !== 'returned') continue;
      if (params.status && params.status !== 'all' && w.status !== params.status) continue;
      if (params.year && params.year !== 'all' && w.academicYear !== params.year) continue;
      if (params.q && !containsThai(w.title, params.q)) continue;
      out.push(workBrief(w));
    }
    return paginate(out, params.page, LIST_PAGE_SIZE);
  }

  /* รายชื่อนักศึกษาในกลุ่มที่ดูแล + ค้นหา */
  function teacherStudents(user, params) {
    var owned = ownedDeptIds(user);
    var out = [];
    for (var i = 0; i < state.users.length; i++) {
      var u = state.users[i];
      if (u.role !== 'student' || owned.indexOf(u.departmentId) === -1) continue;
      if (params.q && !containsThai(u.fullname, params.q) && !containsThai(u.username, params.q)) continue;
      var worksCount = 0, publishedCount = 0;
      for (var j = 0; j < state.works.length; j++) {
        var w = state.works[j];
        if (w.members.indexOf(u.id) !== -1) { worksCount++; if (w.status === 'published') publishedCount++; }
      }
      var p = publicUser(u);
      p.worksCount = worksCount;
      p.publishedCount = publishedCount;
      out.push(p);
    }
    return out;
  }

  /* ---------- การตรวจผลงาน ---------- */
  function reviewWork(user, workId, decision, comment) {
    var w = workById(workId);
    if (!w) return { error: 'ไม่พบผลงานนี้' };
    if (!canReviewWork(user, w)) return { error: 'คุณไม่มีสิทธิ์ตรวจผลงานของแผนกนี้' };
    if (w.status !== 'submitted' && w.status !== 'returned') {
      return { error: 'ผลงานนี้ตรวจไปแล้ว (สถานะปัจจุบัน: ' + (STATUS_LABEL[w.status] || w.status) + ')' };
    }
    var r = { id: nextId('review'), reviewerId: user.id, decision: decision, comment: comment || '', createdAt: nowIso().slice(0, 19) };
    w.reviews.push(r);
    if (decision === 'approve') {
      w.status = 'approved';
      w.approvedAt = r.createdAt;
    } else {
      w.status = 'returned';
    }
    addLog(user.id, decision === 'approve' ? 'book_approve' : 'book_return',
      (decision === 'approve' ? 'อนุมัติผลงาน #' : 'ส่งกลับผลงาน #') + w.id);
    save();
    return workDetail(w);
  }

  /* ---------- การแปลง E-Book ---------- */
  function approvedWorksFor(user) {
    var ids = deptIdsOf(user);
    var out = [];
    for (var i = 0; i < state.works.length; i++) {
      var w = state.works[i];
      if (ids.indexOf(w.departmentId) === -1) continue;
      if (w.status === 'approved' || w.status === 'converting' ||
          w.status === 'published' || w.status === 'convert_failed') {
        out.push(workBrief(w));
      }
    }
    return out;
  }

  function conversionHistory(user, params) {
    var ids = deptIdsOf(user);
    var out = [];
    for (var i = 0; i < state.conversions.length; i++) {
      var c = state.conversions[i];
      var w = workById(c.workId);
      if (!w || ids.indexOf(w.departmentId) === -1) continue;
      if (params.status && params.status !== 'all' && c.status !== params.status) continue;
      var v = {
        id: c.id, workId: c.workId, workTitle: w.title,
        departmentName: deptName(w.departmentId),
        status: c.status, statusLabel: CONV_LABEL[c.status] || c.status,
        stepsDone: c.stepsDone, neededOcr: c.neededOcr, startedAt: c.startedAt,
        finishedAt: c.finishedAt, durationText: c.durationText
      };
      out.push(v);
    }
    out.sort(function (a, b) { return a.startedAt < b.startedAt ? 1 : -1; });
    return out;
  }

  function conversionDetail(id) {
    var c = null;
    for (var i = 0; i < state.conversions.length; i++) {
      if (state.conversions[i].id === id) { c = state.conversions[i]; break; }
    }
    if (!c) return null;
    var w = workById(c.workId);
    return {
      id: c.id, workId: c.workId, workTitle: w ? w.title : '—',
      status: c.status, statusLabel: CONV_LABEL[c.status] || c.status,
      neededOcr: c.neededOcr, startedAt: c.startedAt, finishedAt: c.finishedAt,
      durationText: c.durationText, epubcheck: c.epubcheck,
      errorMessage: c.errorMessage, log: c.log.slice(),
      file: w ? currentFile(w) : null
    };
  }

  /* ความคืบหน้าปลอมของงาน converting — เดินหน้าตามเวลาจริง */
  function tickConversion(c) {
    if (c.status !== 'processing') return;
    var elapsed = Date.now() - new Date(c.startedAt).getTime();
    var stepDur = 4000; /* โหมดสาธิต: 1 ขั้น ~4 วินาที */
    var step = Math.floor(elapsed / stepDur);
    var steps = [
      '[ระบบ] เริ่มงานแปลงงาน #' + c.workId,
      '[ตรวจ PDF] พบชั้นข้อความ — ไม่ต้องใช้ OCR',
      '[pdf2epubEX] กำลังแปลงเป็น EPUB 3 Fixed Layout...',
      '[EPUBCheck] กำลังตรวจสอบความถูกต้องของ EPUB...',
      '[เผยแพร่] บันทึกลงระบบคลังเอกสาร เรียบร้อย'
    ];
    if (c.log.length < steps.length) {
      c.log = steps.slice(0, Math.max(1, Math.min(step + 1, steps.length)));
      c.stepsDone = c.log.length;
    }
    if (step >= steps.length) {
      c.status = 'success';
      c.finishedAt = nowIso();
      c.durationText = 'ประมาณ ' + Math.round(elapsed / 1000) + ' วินาที';
      c.epubcheck = { errors: 0, warnings: 1 };
      var w = workById(c.workId);
      if (w) {
        w.status = 'published';
        w.publishedAt = nowIso().slice(0, 19);
        w.epub = { fileName: w.id + '.epub', sizeBytes: Math.round((currentFile(w) ? currentFile(w).sizeBytes : 2000000) * 1.28), epubcheckErrors: 0, epubcheckWarnings: 1 };
      }
      save();
    }
  }

  function startConversion(user, workId) {
    var w = workById(workId);
    if (!w) return { error: 'ไม่พบผลงานนี้' };
    if (w.status !== 'approved' && w.status !== 'convert_failed') {
      return { error: 'สั่งแปลงได้เฉพาะผลงานที่อนุมัติแล้ว หรือที่แปลงไม่สำเร็จแล้วสั่งใหม่' };
    }
    var ids = deptIdsOf(user);
    if (ids.indexOf(w.departmentId) === -1) return { error: 'คุณไม่มีสิทธิ์สั่งแปลงผลงานของแผนกนี้' };
    var c = {
      id: nextId('conversion'), workId: w.id, status: 'processing',
      stepsDone: 1, neededOcr: !w.fileChecks.hasTextLayer,
      startedAt: nowIso(), finishedAt: null, durationText: null, epubcheck: null,
      errorMessage: null,
      log: ['[ระบบ] เริ่มงานแปลงงาน #' + w.id,
            '[ตรวจ PDF] ' + (w.fileChecks.hasTextLayer ? 'พบชั้นข้อความ — ไม่ต้องใช้ OCR' : 'เป็นไฟล์สแกน ไม่มีชั้นข้อความ ต้องใช้ OCR')]
    };
    state.conversions.push(c);
    w.status = 'converting';
    addLog(user.id, 'convert_start', 'สั่งแปลงงาน #' + w.id + ' เป็น E-Book');
    save();
    return conversionDetail(c.id);
  }

  /* โหมดสาธิต: งาน OCR จะจำลองล้มเหลวที่ขั้น EPUBCheck เหมือนงาน #108 */
  function retryConversion(user, conversionId) {
    var c = null;
    for (var i = 0; i < state.conversions.length; i++) {
      if (state.conversions[i].id === conversionId) { c = state.conversions[i]; break; }
    }
    if (!c) return { error: 'ไม่พบประวัติการแปลงนี้' };
    var w = workById(c.workId);
    if (!w) return { error: 'ไม่พบผลงานของงานแปลงนี้' };
    if (c.status !== 'failed') return { error: 'สั่งแปลงใหม่ได้เฉพาะงานที่ล้มเหลว' };
    return startConversion(user, w.id);
  }

  /* ---------- คลังของกลุ่ม (อาจารย์: ทุกสถานะในแผนกที่เห็น) ---------- */
  function groupLibrary(user, params) {
    var ids = deptIdsOf(user);
    var out = [];
    for (var i = 0; i < state.works.length; i++) {
      var w = state.works[i];
      if (ids.indexOf(w.departmentId) === -1) continue;
      if (params.status && params.status !== 'all' && w.status !== params.status) continue;
      if (params.year && params.year !== 'all' && w.academicYear !== params.year) continue;
      if (params.departmentId && params.departmentId !== 'all' && w.departmentId !== parseInt(params.departmentId, 10)) continue;
      if (params.q && !containsThai(w.title, params.q)) continue;
      var b = workBrief(w);
      b.file = currentFile(w);
      out.push(b);
    }
    out.sort(function (a, b) { return a.submittedAt < b.submittedAt ? 1 : -1; });
    return paginate(out, params.page, PAGE_SIZE_DEFAULT);
  }

  /* ---------- ฝั่งผู้ดูแลระบบ ---------- */
  function adminDashboard() {
    var s = { total: 0, submitted: 0, returned: 0, approved: 0, converting: 0, published: 0, convertFailed: 0 };
    var i, w;
    for (i = 0; i < state.works.length; i++) {
      w = state.works[i];
      s.total++;
      s[w.status === 'convert_failed' ? 'convertFailed' : w.status]++;
    }
    var users = { total: state.users.length, students: 0, teachers: 0, admins: 0 };
    for (i = 0; i < state.users.length; i++) {
      users[state.users[i].role === 'admin' ? 'admins' : state.users[i].role + 's']++;
    }
    /* สรุปตามแผนก */
    var depts = [];
    for (i = 0; i < state.departments.length; i++) {
      var d = state.departments[i];
      if (d.level !== 'department') continue;
      var parts = deptPath(d.id).split(' > ');
      var row = {
        id: d.id, name: d.name,
        facultyName: parts.length > 2 ? parts[0] : '—',
        branchName: parts.length > 2 ? parts[1] : (parts[1] || '—'),
        total: 0, published: 0, pending: 0, teachers: 0, students: 0
      };
      for (var j = 0; j < state.works.length; j++) {
        w = state.works[j];
        if (w.departmentId !== d.id) continue;
        row.total++;
        if (w.status === 'published') row.published++;
        if (w.status === 'submitted' || w.status === 'returned') row.pending++;
      }
      for (j = 0; j < state.users.length; j++) {
        var u = state.users[j];
        if (u.role === 'student' && u.departmentId === d.id) row.students++;
        if (u.role === 'teacher' && u.departmentIds.indexOf(d.id) !== -1) row.teachers++;
      }
      depts.push(row);
    }
    /* พื้นที่จัดเก็บรวม */
    var pdfBytes = 0, epubBytes = 0;
    for (i = 0; i < state.works.length; i++) {
      w = state.works[i];
      for (var k = 0; k < w.rounds.length; k++) pdfBytes += w.rounds[k].sizeBytes;
      if (w.epub) epubBytes += w.epub.sizeBytes;
    }
    return {
      works: s, users: users, departments: depts, grantsCount: state.grants.length,
      storage: { pdfBytes: pdfBytes, epubBytes: epubBytes, totalBytes: pdfBytes + epubBytes },
      conversions: { total: state.conversions.length, processing: state.conversions.filter(function (c) { return c.status === 'processing'; }).length, failed: state.conversions.filter(function (c) { return c.status === 'failed'; }).length }
    };
  }

  /* ต้นไม้หน่วยงาน */
  function departmentTree() {
    function buildNode(d) {
      var children = [];
      for (var i = 0; i < state.departments.length; i++) {
        if (state.departments[i].parentId === d.id) children.push(buildNode(state.departments[i]));
      }
      var count = 0;
      if (d.level === 'department') {
        for (var j = 0; j < state.works.length; j++) {
          if (state.works[j].departmentId === d.id) count++;
        }
      }
      return { id: d.id, level: d.level, code: d.code, name: d.name, worksCount: count, children: children };
    }
    var roots = [];
    for (var i = 0; i < state.departments.length; i++) {
      if (!state.departments[i].parentId) roots.push(buildNode(state.departments[i]));
    }
    return roots;
  }

  function createDepartment(user, form) {
    var d = { id: nextId('dept'), level: 'department', code: form.code, name: form.name, parentId: null };
    state.departments.push(d);
    addLog(user.id, 'dept_create', 'สร้างหน่วยงาน ' + form.name + ' (' + form.code + ')');
    save();
    return d;
  }

  function deleteDepartment(user, id) {
    var d = null;
    for (var i = 0; i < state.departments.length; i++) {
      if (state.departments[i].id === id) { d = state.departments[i]; break; }
    }
    if (!d) return { error: 'ไม่พบหน่วยงานนี้' };
    for (var j = 0; j < state.departments.length; j++) {
      if (state.departments[j].parentId === id) return { error: 'ลบไม่ได้เพราะมีหน่วยงานย่อย' };
    }
    for (var k = 0; k < state.works.length; k++) {
      if (state.works[k].departmentId === id) return { error: 'ลบไม่ได้เพราะมีผลงานผูกอยู่' };
    }
    for (var u = 0; u < state.users.length; u++) {
      if (state.users[u].departmentId === id) return { error: 'ลบไม่ได้เพราะมีผู้ใช้ผูกอยู่' };
    }
    state.departments = state.departments.filter(function (x) { return x.id !== id; });
    addLog(user.id, 'dept_delete', 'ลบหน่วยงาน ' + d.name + ' (' + d.code + ')');
    save();
    return { ok: true, id: id };
  }

  /* ---------- จัดการบัญชีผู้ใช้ ---------- */
  function genPassword() {
    var chars = 'abcdefghjkmnpqrstuvwxyz23456789';
    var out = '';
    for (var i = 0; i < 8; i++) out += chars.charAt(Math.floor(Math.random() * chars.length));
    return out;
  }

  function createStudent(admin, form) {
    if (!admin || admin.role !== 'admin') return { error: 'เฉพาะผู้ดูแลระบบเท่านั้นที่สร้างบัญชีได้' };
    if (userByUsername(form.username)) return { error: 'รหัสนักศึกษานี้มีในระบบแล้ว' };
    var deptId = parseInt(form.departmentId, 10);
    var dept = deptById(deptId);
    if (!dept || dept.level !== 'department') return { error: 'ไม่พบแผนกที่เลือก' };
    var pwd = form.password || genPassword();
    var u = {
      id: nextId('user'), username: form.username, password: pwd,
      fullname: form.fullname, role: 'student', email: form.email || '', active: true,
      studentKind: form.studentKind === 'school' ? 'school' : 'college',
      departmentId: deptId, mustChangePassword: true
    };
    state.users.push(u);
    addLog(admin.id, 'user_create', 'สร้างบัญชีนักศึกษา ' + u.username + ' (' + deptName(deptId) + ')');
    save();
    var p = publicUser(u);
    p.generatedPassword = pwd;
    return p;
  }

  function listStudents(params) {
    var out = [];
    for (var i = 0; i < state.users.length; i++) {
      var u = state.users[i];
      if (u.role !== 'student') continue;
      if (params.departmentId && u.departmentId !== parseInt(params.departmentId, 10)) continue;
      if (params.q && !containsThai(u.fullname, params.q) && !containsThai(u.username, params.q)) continue;
      var worksCount = 0, publishedCount = 0;
      for (var j = 0; j < state.works.length; j++) {
        var w = state.works[j];
        if (w.members.indexOf(u.id) !== -1) { worksCount++; if (w.status === 'published') publishedCount++; }
      }
      var p = publicUser(u);
      p.worksCount = worksCount;
      p.publishedCount = publishedCount;
      out.push(p);
    }
    return out;
  }

  function deleteStudent(admin, studentId) {
    if (!admin || admin.role !== 'admin') return { error: 'เฉพาะผู้ดูแลระบบเท่านั้นที่ลบบัญชีได้' };
    var u = userById(studentId);
    if (!u || u.role !== 'student') return { error: 'ไม่พบบัญชีนักศึกษานี้' };
    var worksCount = 0;
    for (var i = 0; i < state.works.length; i++) {
      if (state.works[i].members.indexOf(u.id) !== -1) worksCount++;
    }
    if (worksCount > 0) {
      return { error: 'ลบบัญชีไม่ได้เพราะนักศึกษามีผลงานผูกอยู่ ' + worksCount + ' รายการ — ใช้ "ปิดใช้งานบัญชี" แทน' };
    }
    state.users = state.users.filter(function (x) { return x.id !== studentId; });
    addLog(admin.id, 'user_delete', 'ลบบัญชีนักศึกษา ' + u.username);
    save();
    return { ok: true, id: studentId, username: u.username };
  }

  function deleteTeacher(admin, teacherId) {
    if (!admin || admin.role !== 'admin') return { error: 'เฉพาะผู้ดูแลระบบเท่านั้นที่ลบบัญชีได้' };
    var u = userById(teacherId);
    if (!u || u.role !== 'teacher') return { error: 'ไม่พบบัญชีอาจารย์นี้' };
    for (var i = 0; i < state.works.length; i++) {
      if (state.works[i].advisorId === teacherId) {
        return { error: 'ลบบัญชีไม่ได้เพราะอาจารย์มีข้อมูลผูกอยู่ (ผลงานที่ปรึกษา) — ใช้ "ปิดใช้งานบัญชี" แทน' };
      }
    }
    for (var j = 0; j < state.grants.length; j++) {
      if (state.grants[j].grantedBy === teacherId) {
        return { error: 'ลบบัญชีไม่ได้เพราะอาจารย์มีข้อมูลผูกอยู่ (สิทธิ์ที่ให้ไว้) — ใช้ "ปิดใช้งานบัญชี" แทน' };
      }
    }
    state.users = state.users.filter(function (x) { return x.id !== teacherId; });
    addLog(admin.id, 'user_delete', 'ลบบัญชีอาจารย์ ' + u.username);
    save();
    return { ok: true, id: teacherId, username: u.username };
  }

  function canManageStudent(actor, u) {
    if (!actor) return false;
    if (actor.role === 'admin') return true;
    return actor.role === 'teacher' && ownedDeptIds(actor).indexOf(u.departmentId) !== -1;
  }

  function toggleStudentActive(actor, studentId) {
    var u = userById(studentId);
    if (!u || u.role !== 'student') return { error: 'ไม่พบบัญชีนักศึกษานี้' };
    if (!canManageStudent(actor, u)) return { error: 'ไม่อยู่ในแผนกที่คุณดูแล' };
    u.active = !u.active;
    addLog(actor.id, 'user_update', (u.active ? 'เปิดใช้งาน' : 'ปิดใช้งาน') + 'บัญชีนักศึกษา ' + u.username);
    save();
    return publicUser(u);
  }

  function resetStudentPassword(actor, studentId) {
    var u = userById(studentId);
    if (!u || u.role !== 'student') return { error: 'ไม่พบบัญชีนักศึกษานี้' };
    if (!canManageStudent(actor, u)) return { error: 'ไม่อยู่ในแผนกที่คุณดูแล' };
    var pwd = genPassword();
    u.password = pwd;
    u.mustChangePassword = true;
    addLog(actor.id, 'password_reset', 'ตั้งรหัสผ่านใหม่ให้นักศึกษา ' + u.username);
    save();
    return { id: u.id, username: u.username, fullname: u.fullname, generatedPassword: pwd };
  }

  function listTeachers() {
    var out = [];
    for (var i = 0; i < state.users.length; i++) {
      var u = state.users[i];
      if (u.role !== 'teacher') continue;
      var p = publicUser(u);
      p.departmentNames = u.departmentIds.map(deptName);
      p.worksApproved = state.works.filter(function (w) {
        return u.departmentIds.indexOf(w.departmentId) !== -1 && (w.status === 'published' || w.status === 'converting');
      }).length;
      out.push(p);
    }
    return out;
  }

  function createTeacher(admin, form) {
    if (userByUsername(form.username)) return { error: 'รหัสผู้ใช้นี้มีในระบบแล้ว' };
    var deptIds = (form.departmentIds || []).map(function (x) { return parseInt(x, 10); });
    if (!deptIds.length) return { error: 'กรุณาเลือกแผนกที่อาจารย์ดูแลอย่างน้อย 1 แผนก' };
    var pwd = form.password || genPassword();
    var u = {
      id: nextId('user'), username: form.username, password: pwd,
      fullname: form.fullname, role: 'teacher', email: form.email || '',
      active: true, departmentIds: deptIds, mustChangePassword: true
    };
    state.users.push(u);
    addLog(admin.id, 'user_create', 'สร้างบัญชีอาจารย์ ' + u.username + ' (' + deptIds.map(deptName).join(', ') + ')');
    save();
    var p = publicUser(u);
    p.generatedPassword = pwd;
    return p;
  }

  function updateTeacherDepartments(admin, teacherId, deptIds) {
    var u = userById(teacherId);
    if (!u || u.role !== 'teacher') return { error: 'ไม่พบบัญชีอาจารย์นี้' };
    u.departmentIds = (deptIds || []).map(function (x) { return parseInt(x, 10); });
    addLog(admin.id, 'user_update', 'ปรับแผนกที่ดูแลของอาจารย์ ' + u.username);
    save();
    return publicUser(u);
  }

  function resetTeacherPassword(admin, teacherId) {
    var u = userById(teacherId);
    if (!u || u.role !== 'teacher') return { error: 'ไม่พบบัญชีอาจารย์นี้' };
    var pwd = genPassword();
    u.password = pwd;
    u.mustChangePassword = true;
    addLog(admin.id, 'password_reset', 'ตั้งรหัสผ่านใหม่ให้อาจารย์ ' + u.username);
    save();
    return { id: u.id, username: u.username, fullname: u.fullname, generatedPassword: pwd };
  }

  function toggleTeacherActive(admin, teacherId) {
    var u = userById(teacherId);
    if (!u || u.role !== 'teacher') return { error: 'ไม่พบบัญชีอาจารย์นี้' };
    u.active = !u.active;
    addLog(admin.id, 'user_update', (u.active ? 'เปิดใช้งาน' : 'ปิดใช้งาน') + 'บัญชีอาจารย์ ' + u.username);
    save();
    return publicUser(u);
  }

  /* ---------- สิทธิ์ข้ามแผนก ---------- */
  function listGrants() {
    var out = [];
    for (var i = 0; i < state.grants.length; i++) {
      var g = state.grants[i];
      var u = userById(g.userId);
      out.push({
        id: g.id, userId: g.userId,
        teacherName: u ? u.fullname : '—',
        teacherUsername: u ? u.username : '—',
        departmentId: g.departmentId, departmentName: deptName(g.departmentId),
        level: g.level, reason: g.reason,
        grantedByName: userById(g.grantedBy) ? userById(g.grantedBy).fullname : '—',
        createdAt: g.createdAt
      });
    }
    return out;
  }

  function grantAccess(admin, form) {
    var userId = parseInt(form.userId, 10);
    var deptId = parseInt(form.departmentId, 10);
    var u = userById(userId);
    if (!u || u.role !== 'teacher') return { error: 'เลือกอาจารย์ก่อน' };
    if (u.departmentIds.indexOf(deptId) !== -1) return { error: 'อาจารย์ท่านนี้ดูแลแผนกนี้อยู่แล้ว' };
    for (var i = 0; i < state.grants.length; i++) {
      if (state.grants[i].userId === userId && state.grants[i].departmentId === deptId) {
        return { error: 'มีสิทธิ์นี้อยู่แล้วในระบบ' };
      }
    }
    var g = { id: nextId('grant'), userId: userId, departmentId: deptId, level: form.level, reason: form.reason || '', grantedBy: admin.id, createdAt: nowIso().slice(0, 19) };
    state.grants.push(g);
    addLog(admin.id, 'access_grant', 'ให้สิทธิ์' + u.fullname + ' เข้าถึง' + deptName(deptId) + ' (' + (form.level === 'review' ? 'Review' : 'View') + ')');
    save();
    return g;
  }

  function revokeGrant(admin, grantId) {
    for (var i = 0; i < state.grants.length; i++) {
      if (state.grants[i].id === grantId) {
        var g = state.grants[i];
        state.grants.splice(i, 1);
        addLog(admin.id, 'access_revoke', 'เพิกถอนสิทธิ์ข้ามแผนก #' + grantId + ' (' + deptName(g.departmentId) + ')');
        save();
        return { ok: true };
      }
    }
    return { error: 'ไม่พบสิทธิ์นี้' };
  }

  /* ---------- ข้อมูลจัดเก็บ ---------- */
  function storageOverview() {
    var pdfBytes = 0, epubBytes = 0;
    var largest = [];
    for (var i = 0; i < state.works.length; i++) {
      var w = state.works[i];
      for (var k = 0; k < w.rounds.length; k++) {
        pdfBytes += w.rounds[k].sizeBytes;
        largest.push({ fileName: w.rounds[k].fileName, sizeBytes: w.rounds[k].sizeBytes, kind: 'pdf', workId: w.id, workTitle: w.title });
      }
      if (w.epub) {
        epubBytes += w.epub.sizeBytes;
        largest.push({ fileName: w.epub.fileName, sizeBytes: w.epub.sizeBytes, kind: 'epub', workId: w.id, workTitle: w.title });
      }
    }
    largest.sort(function (a, b) { return b.sizeBytes - a.sizeBytes; });
    /* สรุปรายแผนก: จำนวน/ขนาด PDF และ EPUB แยกตามแผนกของผลงาน */
    var byDept = {};
    for (var i = 0; i < state.departments.length; i++) {
      var dd = state.departments[i];
      if (dd.level !== 'department') continue;
      byDept[dd.id] = { departmentId: dd.id, departmentName: dd.name, pdfCount: 0, pdfBytes: 0, epubCount: 0, epubBytes: 0 };
    }
    for (var j = 0; j < state.works.length; j++) {
      var wk = state.works[j];
      var row = byDept[wk.departmentId];
      if (!row) continue;
      for (var k2 = 0; k2 < wk.rounds.length; k2++) {
        row.pdfCount++;
        row.pdfBytes += wk.rounds[k2].sizeBytes;
      }
      if (wk.epub) {
        row.epubCount++;
        row.epubBytes += wk.epub.sizeBytes;
      }
    }
    var breakdown = [];
    for (var key in byDept) {
      var r2 = byDept[key];
      r2.totalBytes = r2.pdfBytes + r2.epubBytes;
      breakdown.push(r2);
    }
    breakdown.sort(function (a, b) { return b.totalBytes - a.totalBytes; });
    /* เติมแผนก/วันที่ให้รายการไฟล์ใหญ่สุด */
    for (var f = 0; f < largest.length; f++) {
      var lw = workById(largest[f].workId);
      largest[f].departmentName = lw ? deptName(lw.departmentId) : '—';
      largest[f].storedAt = lw ? (lw.publishedAt || lw.submittedAt) : null;
      largest[f].published = lw ? lw.status === 'published' : false;
    }
    return {
      totalBytes: pdfBytes + epubBytes,
      quotaBytes: 10 * 1024 * 1024 * 1024,
      pdfCount: largest.filter(function (x) { return x.kind === 'pdf'; }).length,
      epubCount: largest.filter(function (x) { return x.kind === 'epub'; }).length,
      breakdown: breakdown,
      largestFiles: largest.slice(0, 10),
      orphanCount: state.orphanFiles.length
    };
  }

  function scanOrphans(admin) {
    var found = state.orphanFiles.slice();
    addLog(admin.id, 'storage_scan', 'สแกนหาไฟล์ไม่มีเจ้าของ พบ ' + found.length + ' ไฟล์');
    save();
    return found;
  }

  function cleanOrphans(admin, fileIds) {
    if (!fileIds || !fileIds.length) return { error: 'ยังไม่ได้เลือกไฟล์ที่จะลบ' };
    var removed = 0;
    var bytes = 0;
    state.orphanFiles = state.orphanFiles.filter(function (f) {
      if (fileIds.indexOf(f.id) !== -1) {
        removed++;
        bytes += f.sizeBytes;
        return false;
      }
      return true;
    });
    addLog(admin.id, 'storage_clean', 'ลบไฟล์ไม่มีเจ้าของ ' + removed + ' ไฟล์ (คืนพื้นที่ ' + Math.round(bytes / 1024 / 1024) + ' MB)');
    save();
    return { removedCount: removed, freedBytes: bytes };
  }

  function verifyIntegrity(admin) {
    addLog(admin.id, 'storage_verify', 'ตรวจความถูกต้องของไฟล์ พบ 2 ไฟล์มีปัญหา');
    save();
    return {
      totalChecked: state.works.length,
      problems: [
        { workId: 108, workTitle: workById(108).title, issue: 'EPUB ไม่ผ่าน EPUBCheck — ไฟล์ถูกลบออกจากคลังแล้ว มีเฉพาะ PDF ต้นฉบับ' },
        { workId: 112, workTitle: workById(112).title, issue: 'ไฟล์รอบล่าสุดยังไม่มี checksum ในฐานข้อมูล (ส่งเมื่อวันนี้)' }
      ]
    };
  }

  /* ---------- บันทึกการใช้งาน ---------- */
  function ACTION_LABELS() {
    return {
      login: 'เข้าสู่ระบบ', login_failed: 'เข้าสู่ระบบไม่สำเร็จ', logout: 'ออกจากระบบ',
      password_change: 'เปลี่ยนรหัสผ่าน', password_reset: 'ตั้งรหัสผ่านใหม่',
      book_submit: 'ส่งผลงาน', book_resubmit: 'ส่งผลงานแก้ไข', book_approve: 'อนุมัติผลงาน', book_return: 'ส่งกลับผลงาน',
      convert_start: 'เริ่มแปลง E-Book', convert_fail: 'แปลงไม่สำเร็จ',
      user_create: 'สร้างบัญชีผู้ใช้', user_update: 'แก้ไขบัญชีผู้ใช้', user_delete: 'ลบบัญชีผู้ใช้',
      dept_create: 'สร้างหน่วยงาน', access_grant: 'ให้สิทธิ์ข้ามแผนก', access_revoke: 'เพิกถอนสิทธิ์',
      backup: 'สำรองข้อมูล', restore: 'กู้คืนข้อมูล',
      storage_scan: 'สแกนไฟล์', storage_clean: 'ลบไฟล์ไม่มีเจ้าของ', storage_verify: 'ตรวจความถูกต้องไฟล์'
    };
  }

  function queryLogs(params) {
    var out = [];
    for (var i = state.logs.length - 1; i >= 0; i--) {
      var l = state.logs[i];
      if (params.action && params.action !== 'all' && l.action !== params.action) continue;
      if (params.userId && l.userId !== parseInt(params.userId, 10)) continue;
      if (params.date && l.ts.slice(0, 10) !== params.date) continue;
      if (params.from && l.ts.slice(0, 10) < params.from) continue;
      if (params.to && l.ts.slice(0, 10) > params.to) continue;
      if (params.q && !containsThai(l.detail, params.q)) continue;
      var u = userById(l.userId);
      out.push({
        id: l.id, ts: l.ts, action: l.action,
        actionLabel: (ACTION_LABELS()[l.action] || l.action),
        userName: u ? u.fullname : 'ไม่ทราบตัวตน',
        userRole: u ? u.role : null,
        detail: l.detail, ip: l.ip
      });
    }
    return paginate(out, params.page, params.perPage || LIST_PAGE_SIZE);
  }

  /* ---------- สำรอง/กู้คืนข้อมูล ---------- */
  function listBackups() {
    return state.backups.slice().sort(function (a, b) { return a.createdAt < b.createdAt ? 1 : -1; });
  }

  function runBackup(admin, parts, note) {
    var b = {
      id: nextId('backup'),
      fileName: 'ebook-backup-' + nowIso().slice(0, 10).replace(/-/g, '-') + '-' + nowIso().slice(11, 13) + nowIso().slice(14, 16) + '.tar.gz',
      createdAt: nowIso(),
      sizeBytes: 128000000 + Math.floor(Math.random() * 5000000),
      parts: parts, note: note || ''
    };
    state.backups.push(b);
    addLog(admin.id, 'backup', 'สำรองข้อมูลสำเร็จ (' + parts.join(' + ') + ')');
    save();
    return b;
  }

  function restoreBackup(admin, backupId, confirmText) {
    if (confirmText !== 'กู้คืน') return { error: 'กรุณาพิมพ์คำ "กู้คืน" ให้ถูกต้องเพื่อยืนยัน' };
    var b = null;
    for (var i = 0; i < state.backups.length; i++) {
      if (state.backups[i].id === backupId) { b = state.backups[i]; break; }
    }
    if (!b) return { error: 'ไม่พบไฟล์สำรองนี้' };
    addLog(admin.id, 'restore', 'กู้คืนข้อมูลจาก ' + b.fileName);
    save();
    return { ok: true, fileName: b.fileName, restoredAt: nowIso() };
  }

  /* ---------- การเข้าสู่ระบบ (โหมดสาธิต) ---------- */
  function login(username, password) {
    var u = userByUsername(String(username || '').trim());
    if (!u || u.password !== password) {
      addLog(u ? u.id : 0, 'login_failed', 'พยายามเข้าสู่ระบบด้วยรหัสผู้ใช้ ' + username + ' ไม่สำเร็จ');
      save();
      return { error: 'รหัสผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' };
    }
    if (!u.active) return { error: 'บัญชีนี้ถูกระงับการใช้งาน' };
    setSession(u.id);
    addLog(u.id, 'login', 'เข้าสู่ระบบ (' + (u.role === 'student' ? 'นักศึกษา' : u.role === 'teacher' ? 'อาจารย์' : 'ผู้ดูแลระบบ') + ')');
    save();
    return { user: publicUser(u) };
  }

  function logout() {
    var u = getSessionUser();
    if (u) addLog(u.id, 'logout', 'ออกจากระบบ');
    clearSession();
    save();
    return { ok: true };
  }

  function changePassword(userId, oldPwd, newPwd) {
    var u = userById(userId);
    if (!u) return { error: 'ไม่พบผู้ใช้นี้' };
    if (u.password !== oldPwd) return { error: 'รหัสผ่านเดิมไม่ถูกต้อง' };
    if (!newPwd || newPwd.length < 8) return { error: 'รหัสผ่านใหม่ต้องยาวอย่างน้อย 8 ตัวอักษร' };
    u.password = newPwd;
    if (u.mustChangePassword) {
      u.mustChangePassword = false;
      addLog(u.id, 'password_change', 'เปลี่ยนรหัสผ่านครั้งแรกสำเร็จ');
    } else {
      addLog(u.id, 'password_change', 'เปลี่ยนรหัสผ่านสำเร็จ');
    }
    save();
    return { ok: true };
  }

  function forgotPassword(identifier) {
    var u = null;
    for (var i = 0; i < state.users.length; i++) {
      if (state.users[i].username === identifier || state.users[i].email === identifier) { u = state.users[i]; break; }
    }
    if (!u) return { error: 'ไม่พบบัญชีที่ตรงกับข้อมูลที่ระบุ' };
    if (!u.active) return { error: 'บัญชีนี้ถูกระงับการใช้งาน' };
    var pwd = genPassword();
    u.password = pwd;
    u.mustChangePassword = true;
    addLog(u.id, 'password_reset', 'กู้รหัสผ่านบัญชี ' + u.username);
    save();
    return { username: u.username, generatedPassword: pwd };
  }

  /* ---------- Router กลาง: api.js เรียกผ่าน DemoData.request() ----------
     คืนค่า { status, body } เลียนแบบ HTTP ของ Backend จริง (Phase 5) */
  function request(method, path, body) {
    var user = getSessionUser();
    body = body || {};
    var p = String(path || '');
    var m = String(method || 'GET').toUpperCase();

    function ok(data) { return { status: 200, body: data }; }
    function bad(msg) { return { status: 400, body: { error: msg } }; }
    function deny(msg) { return { status: 403, body: { error: msg || 'ไม่มีสิทธิ์เข้าถึง' } }; }
    function notFound() { return { status: 404, body: { error: 'ไม่พบข้อมูล' } }; }

    /* --- สาธารณะ --- */
    if (m === 'POST' && p === '/api/auth/login') {
      var r = login(body.username, body.password);
      return r.error ? bad(r.error) : ok(r);
    }
    if (m === 'POST' && p === '/api/auth/logout') { return ok(logout()); }
    if (m === 'GET' && p === '/api/auth/me') {
      if (!user) return { status: 401, body: { error: 'ยังไม่ได้เข้าสู่ระบบ' } };
      return ok({ user: publicUser(user) });
    }
    if (m === 'POST' && p === '/api/auth/forgot-password') {
      var fr = forgotPassword(body.identifier);
      return fr.error ? bad(fr.error) : ok(fr);
    }
    if (m === 'POST' && p === '/api/auth/change-password' && user) {
      var cr = changePassword(user.id, body.oldPassword, body.newPassword);
      return cr.error ? bad(cr.error) : ok(cr);
    }

    /* บัญชีใหม่ที่ยังไม่เปลี่ยนรหัส — อนุญาตเฉพาะเปลี่ยนรหัส */
    if (user && user.mustChangePassword && p !== '/api/auth/change-password') {
      return { status: 403, body: { error: 'กรุณาเปลี่ยนรหัสผ่านก่อนใช้งานส่วนอื่น', mustChangePassword: true } };
    }

    /* --- คลังสาธารณะ --- */
    if (m === 'GET' && p === '/api/library') return ok(queryLibrary(body));
    if (m === 'GET' && p.indexOf('/api/library/') === 0 && p.indexOf('/related') !== -1) {
      return ok(relatedBooks(parseInt(p.split('/')[3], 10)));
    }
    if (m === 'GET' && p.indexOf('/api/library/') === 0) {
      var book = getBook(parseInt(p.split('/')[3], 10));
      return book ? ok(book) : notFound();
    }
    if (m === 'GET' && p === '/api/search') return ok(querySearch(user, body));
    if (m === 'GET' && p === '/api/departments') {
      return ok(state.departments.map(function (d) {
        return { id: d.id, level: d.level, code: d.code, name: d.name, parentId: d.parentId, path: deptPath(d.id) };
      }));
    }
    if (m === 'GET' && p === '/api/advisors' && user) {
      var ids = deptIdsOf(user);
      return ok(state.users.filter(function (u) {
        return u.role === 'teacher' && (user.role === 'admin' || ids.indexOf((u.departmentIds[0])) !== -1);
      }).map(publicUser));
    }

    /* --- ฝั่งนักศึกษา --- */
    if (!user) return { status: 401, body: { error: 'ยังไม่ได้เข้าสู่ระบบ' } };

    if (m === 'GET' && p === '/api/student/dashboard') {
      if (user.role !== 'student') return deny('หน้านี้สำหรับนักศึกษาเท่านั้น');
      return ok(studentDashboard(user));
    }
    if (m === 'GET' && p === '/api/student/works') {
      if (user.role !== 'student') return deny('หน้านี้สำหรับนักศึกษาเท่านั้น');
      return ok(myWorks(user.id));
    }
    if (m === 'GET' && p.indexOf('/api/student/works/') === 0) {
      var own = myWorks(user.id).filter(function (w) { return w.id === parseInt(p.split('/')[4], 10); });
      return own.length ? ok(own[0]) : notFound();
    }
    if (m === 'POST' && p === '/api/student/works') {
      if (user.role !== 'student') return deny('เฉพาะนักศึกษาส่งผลงานได้');
      if (!body.title || !body.fileName) return bad('กรอกชื่อเรื่องและแนบไฟล์ PDF ก่อนส่ง');
      return ok(createWork(user, body));
    }
    if (m === 'POST' && p.indexOf('/api/student/works/') === 0 && p.indexOf('/resubmit') !== -1) {
      var rr = resubmitWork(user.id, parseInt(p.split('/')[4], 10), body.fileName, body.sizeBytes, body.note);
      return rr.error ? bad(rr.error) : ok(rr);
    }

    /* --- ฝั่งอาจารย์ --- */
    if (m === 'GET' && p === '/api/teacher/dashboard') {
      if (user.role !== 'teacher' && user.role !== 'admin') return deny('หน้านี้สำหรับอาจารย์เท่านั้น');
      return ok(teacherDashboard(user));
    }
    if (m === 'GET' && p === '/api/teacher/review-queue') {
      if (user.role !== 'teacher') return deny('เฉพาะอาจารย์ตรวจผลงานได้');
      return ok(reviewQueue(user, body));
    }
    if (m === 'GET' && p.indexOf('/api/teacher/works/') === 0) {
      var wid = parseInt(p.split('/')[4], 10);
      var tw = workById(wid);
      if (!tw || !canSeeWork(user, tw)) return notFound();
      return ok(workDetail(tw));
    }
    if (m === 'POST' && p.indexOf('/api/teacher/works/') === 0 && p.indexOf('/review') !== -1) {
      if (user.role !== 'teacher') return deny('เฉพาะอาจารย์ตรวจผลงานได้');
      var rv = reviewWork(user, parseInt(p.split('/')[4], 10), body.decision, body.comment);
      return rv.error ? bad(rv.error) : ok(rv);
    }
    if (m === 'GET' && p === '/api/teacher/students') {
      if (user.role !== 'teacher') return deny('เฉพาะอาจารย์ดูรายชื่อนักศึกษาได้');
      return ok(teacherStudents(user, body));
    }
    if (m === 'POST' && p === '/api/teacher/students') {
      return deny('เฉพาะผู้ดูแลระบบเท่านั้นที่สร้างบัญชีได้');
    }
    if (m === 'POST' && p.indexOf('/api/teacher/students/') === 0 && p.indexOf('/reset-password') !== -1) {
      var rp = resetStudentPassword(user, parseInt(p.split('/')[4], 10));
      return rp.error ? bad(rp.error) : ok(rp);
    }
    if (m === 'POST' && p.indexOf('/api/teacher/students/') === 0 && p.indexOf('/toggle-active') !== -1) {
      var tg = toggleStudentActive(user, parseInt(p.split('/')[4], 10));
      return tg.error ? bad(tg.error) : ok(tg);
    }
    if (m === 'GET' && p === '/api/teacher/conversions/approved') {
      if (user.role !== 'teacher') return deny('เฉพาะอาจารย์สั่งแปลงได้');
      return ok(approvedWorksFor(user));
    }
    if (m === 'GET' && p === '/api/teacher/conversions') {
      if (user.role !== 'teacher') return deny('เฉพาะอาจารย์เห็นประวัติการแปลงได้');
      /* เดินเวลาให้งาน converting คืบหน้า */
      for (var ci = 0; ci < state.conversions.length; ci++) tickConversion(state.conversions[ci]);
      return ok(conversionHistory(user, body));
    }
    if (m === 'GET' && p.indexOf('/api/teacher/conversions/') === 0) {
      var cd = conversionDetail(parseInt(p.split('/')[4], 10));
      if (cd) tickConversion(state.conversions.filter(function (c) { return c.id === cd.id; })[0]);
      return (function () { var d2 = conversionDetail(parseInt(p.split('/')[4], 10)); return d2 ? ok(d2) : notFound(); })();
    }
    if (m === 'POST' && p === '/api/teacher/conversions') {
      if (user.role !== 'teacher') return deny('เฉพาะอาจารย์สั่งแปลงได้');
      var sc = startConversion(user, parseInt(body.workId, 10));
      return sc.error ? bad(sc.error) : ok(sc);
    }
    if (m === 'POST' && p.indexOf('/api/teacher/conversions/') === 0 && p.indexOf('/retry') !== -1) {
      var tc = retryConversion(user, parseInt(p.split('/')[4], 10));
      return tc.error ? bad(tc.error) : ok(tc);
    }
    if (m === 'GET' && p === '/api/teacher/group-library') {
      if (user.role !== 'teacher' && user.role !== 'admin') return deny('หน้านี้สำหรับอาจารย์เท่านั้น');
      return ok(groupLibrary(user, body));
    }

    /* --- ฝั่งผู้ดูแลระบบ --- */
    if (user.role !== 'admin') return deny('เฉพาะผู้ดูแลระบบเข้าถึงส่วนนี้ได้');

    if (m === 'GET' && p === '/api/admin/dashboard') return ok(adminDashboard());
    if (m === 'GET' && p === '/api/admin/departments/tree') return ok(departmentTree());
    if (m === 'POST' && p === '/api/admin/departments') {
      var dr = createDepartment(user, body);
      return dr.error ? bad(dr.error) : ok(dr);
    }
    if (m === 'DELETE' && p.indexOf('/api/admin/departments/') === 0) {
      var ddel = deleteDepartment(user, parseInt(p.split('/')[4], 10));
      return ddel.error ? bad(ddel.error) : ok(ddel);
    }
    if (m === 'GET' && p === '/api/admin/teachers') return ok(listTeachers());
    if (m === 'POST' && p === '/api/admin/teachers') {
      var tr = createTeacher(user, body);
      return tr.error ? bad(tr.error) : ok(tr);
    }
    if (m === 'POST' && p.indexOf('/api/admin/teachers/') === 0 && p.indexOf('/departments') !== -1) {
      return ok(updateTeacherDepartments(user, parseInt(p.split('/')[4], 10), body.departmentIds));
    }
    if (m === 'POST' && p.indexOf('/api/admin/teachers/') === 0 && p.indexOf('/reset-password') !== -1) {
      var rt = resetTeacherPassword(user, parseInt(p.split('/')[4], 10));
      return rt.error ? bad(rt.error) : ok(rt);
    }
    if (m === 'POST' && p.indexOf('/api/admin/teachers/') === 0 && p.indexOf('/toggle-active') !== -1) {
      var tt = toggleTeacherActive(user, parseInt(p.split('/')[4], 10));
      return tt.error ? bad(tt.error) : ok(tt);
    }
    if (m === 'DELETE' && p.indexOf('/api/admin/teachers/') === 0) {
      var dt = deleteTeacher(user, parseInt(p.split('/')[4], 10));
      return dt.error ? bad(dt.error) : ok(dt);
    }
    if (m === 'GET' && p === '/api/admin/students') return ok(listStudents(body));
    if (m === 'POST' && p === '/api/admin/students') {
      var st = createStudent(user, body);
      return st.error ? bad(st.error) : ok(st);
    }
    if (m === 'POST' && p.indexOf('/api/admin/students/') === 0 && p.indexOf('/reset-password') !== -1) {
      var rsp = resetStudentPassword(user, parseInt(p.split('/')[4], 10));
      return rsp.error ? bad(rsp.error) : ok(rsp);
    }
    if (m === 'POST' && p.indexOf('/api/admin/students/') === 0 && p.indexOf('/toggle-active') !== -1) {
      var tsp = toggleStudentActive(user, parseInt(p.split('/')[4], 10));
      return tsp.error ? bad(tsp.error) : ok(tsp);
    }
    if (m === 'DELETE' && p.indexOf('/api/admin/students/') === 0) {
      var ds = deleteStudent(user, parseInt(p.split('/')[4], 10));
      return ds.error ? bad(ds.error) : ok(ds);
    }
    if (m === 'GET' && p === '/api/admin/grants') return ok(listGrants());
    if (m === 'POST' && p === '/api/admin/grants') {
      var gr = grantAccess(user, body);
      return gr.error ? bad(gr.error) : ok(gr);
    }
    if (m === 'DELETE' && p.indexOf('/api/admin/grants/') === 0) {
      var vg = revokeGrant(user, parseInt(p.split('/')[4], 10));
      return vg.error ? bad(vg.error) : ok(vg);
    }
    if (m === 'GET' && p === '/api/admin/storage') return ok(storageOverview());
    if (m === 'POST' && p === '/api/admin/storage/scan') return ok(scanOrphans(user));
    if (m === 'POST' && p === '/api/admin/storage/clean') {
      var co = cleanOrphans(user, body.fileIds);
      return co.error ? bad(co.error) : ok(co);
    }
    if (m === 'POST' && p === '/api/admin/storage/verify') return ok(verifyIntegrity(user));
    if (m === 'GET' && p === '/api/admin/logs') return ok(queryLogs(body));
    if (m === 'GET' && p === '/api/admin/logs/actions') return ok(ACTION_LABELS());
    if (m === 'GET' && p === '/api/admin/backups') return ok(listBackups());
    if (m === 'POST' && p === '/api/admin/backups') return ok(runBackup(user, body.parts || ['database', 'files'], body.note));
    if (m === 'POST' && p.indexOf('/api/admin/backups/') === 0 && p.indexOf('/restore') !== -1) {
      var rs = restoreBackup(user, parseInt(p.split('/')[4], 10), body.confirmText);
      return rs.error ? bad(rs.error) : ok(rs);
    }
    if (m === 'GET' && p === '/api/admin/users') {
      return ok(state.users.map(publicUser));
    }

    return notFound();
  }

  /* ---------- เปิดให้ api.js เรียกใช้ ---------- */
  window.DemoData = {
    request: request,
    reset: reset,
    getSessionUser: function () { return publicUser(getSessionUser()); },
    login: login,
    logout: logout,
    state: function () { return state; }
  };
})();
