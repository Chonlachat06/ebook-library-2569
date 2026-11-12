/* ============================================================
   api.js — ชั้นขนส่งข้อมูลของระบบระบบคลังเอกสาร
   ------------------------------------------------------------
   ลำดับการทำงาน:
   1. ส่งคำขอจริงไปที่ Backend (/api/*) ผ่าน fetch
   2. ถ้า Backend ยังไม่เปิด (ยังไม่มี Node.js/Express — Phase 5)
      จะเปลี่ยนเป็น "โหมดสาธิต" อัตโนมัติโดยใช้ demo-data.js
      ผู้ใช้ไม่ต้องแก้ไฟล์ใด ๆ เมื่อ Backend พร้อมเปิดใช้งาน

   การใช้งานจากหน้าเว็บ:
     API.get('/api/library', { page: 1 })
     API.post('/api/auth/login', { username: ..., password: ... })
   ทุกฟังก์ชันคืน Promise ของ { status, body } เสมอ
   ============================================================ */
(function () {
  'use strict';

  var API_BASE = (typeof window !== 'undefined' && window.API_BASE) ? String(window.API_BASE).replace(/\/$/, '') : '';

  /* สถานะโหมด: null = ยังไม่รู้, true = ใช้ข้อมูลสาธิต, false = ใช้ Backend จริง */
  var demoMode = null;
  var demoListeners = [];

  function buildQuery(query) {
    if (!query) return '';
    var parts = [];
    for (var key in query) {
      if (query[key] === undefined || query[key] === null || query[key] === '') continue;
      parts.push(encodeURIComponent(key) + '=' + encodeURIComponent(query[key]));
    }
    return parts.length ? '?' + parts.join('&') : '';
  }

  function notifyDemoMode() {
    for (var i = 0; i < demoListeners.length; i++) {
      try { demoListeners[i](); } catch (e) { /* ไม่มีผล */ }
    }
  }

  /* คำขอจริงผ่าน fetch — คืน Promise หรือ null ถ้า Backend ไม่น่าจะมี */
  function realFetch(method, path, body, query) {
    var url = API_BASE + path + buildQuery(query);
    var options = {
      method: method,
      credentials: 'include',
      headers: { 'Accept': 'application/json' }
    };
    if (body && (method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE')) {
      options.headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(body);
    }
    return fetch(url, options).then(function (res) {
      return res.json().then(function (data) {
        /* ได้ JSON จริง → ใช้ Backend */
        demoMode = false;
        return { status: res.status, body: data };
      });
    }).catch(function () {
      /* ตอบกลับไม่ใช่ JSON (เช่น 404 จาก static server) → Backend ยังไม่มี */
      throw new Error('no-backend');
    });
  }

  function demoCall(method, path, body, query) {
    /* รวม query เข้ากับ body เพราะ DemoData รับพารามิเตอร์แบบรวมศูนย์ */
    var params = {};
    for (var k in (query || {})) params[k] = query[k];
    for (var k2 in (body || {})) params[k2] = body[k2];
    return DemoData.request(method, path, params);
  }

  /* ยืนยันโหมดก่อนอัปโหลด (ใช้เมื่อยังไม่เคยเรียก API ใด ๆ) */
  function ensureMode() {
    if (demoMode !== null) return Promise.resolve(demoMode === true);
    return realFetch('GET', '/api/departments', null, {})
      .then(function () { return false; })
      .catch(function () {
        if (demoMode !== true) {
          demoMode = true;
          notifyDemoMode();
        }
        return true;
      });
  }

  /* อัปโหลดไฟล์จริงผ่าน XMLHttpRequest เพื่อรายงานความคืบหน้าได้ */
  function xhrUpload(path, fields, file, onProgress) {
    return new Promise(function (resolve) {
      var fd = new FormData();
      for (var k in (fields || {})) {
        var v = fields[k];
        if (v === undefined || v === null) continue;
        if (Array.isArray(v)) {
          /* array = ฟิลด์ซ้ำหลายค่า (เช่น memberCodes) ห้ามปล่อยให้ stringify เป็น "a,b" */
          for (var i = 0; i < v.length; i++) fd.append(k, v[i]);
        } else {
          fd.append(k, v);
        }
      }
      fd.append('file', file, file.name);

      var xhr = new XMLHttpRequest();
      xhr.open('POST', path);
      xhr.setRequestHeader('Accept', 'application/json');
      xhr.upload.onprogress = function (e) {
        if (e.lengthComputable && typeof onProgress === 'function') {
          onProgress(Math.round((e.loaded / e.total) * 100));
        }
      };
      xhr.onload = function () {
        var body = {};
        try { body = JSON.parse(xhr.responseText); } catch (e) { body = {}; }
        resolve({ status: xhr.status, body: body });
      };
      xhr.onerror = function () {
        resolve({ status: 0, body: { error: 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองใหม่' } });
      };
      xhr.send(fd);
    });
  }

  /* ฟังก์ชันหลักที่หน้าเว็บเรียกใช้ */
  function request(method, path, body, query) {
    if (demoMode === true) {
      return Promise.resolve(demoCall(method, path, body, query));
    }
    return realFetch(method, path, body, query).catch(function () {
      if (demoMode !== true) {
        demoMode = true;
        notifyDemoMode();
      }
      return demoCall(method, path, body, query);
    });
  }

  /* ---------- API สาธารณะ ---------- */
  window.API = {
    get: function (path, query) { return request('GET', path, null, query || {}); },
    post: function (path, body, query) { return request('POST', path, body || {}, query || {}); },
    put: function (path, body) { return request('PUT', path, body || {}); },
    del: function (path, body) { return request('DELETE', path, body || {}); },

    /* โหมดสาธิตหรือไม่ (ใช้หลังเรียก API อย่างน้อยหนึ่งครั้ง) */
    isDemoMode: function () { return demoMode === true; },

    /* ลงทะเบียน callback เมื่อเข้าสู่โหมดสาธิต (เช่น แสดงป้ายแจ้งเตือน) */
    onDemoMode: function (fn) {
      if (typeof fn === 'function') demoListeners.push(fn);
      if (demoMode === true) {
        try { fn(); } catch (e) { /* ไม่มีผล */ }
      }
    },

    /* ---------- อัปโหลดไฟล์จริง (multipart/form-data) ----------
       โหมดจริง: ส่งไฟล์จริงผ่าน XHR พร้อมแถบความคืบหน้า
       โหมดสาธิต: ส่งเฉพาะ metadata (fileName/sizeBytes) เหมือนเดิม */
    upload: function (path, fields, file, onProgress) {
      return ensureMode().then(function (isDemo) {
        if (isDemo) {
          var meta = {};
          for (var k in (fields || {})) meta[k] = fields[k];
          meta.fileName = file.name;
          meta.sizeBytes = file.size;
          return request('POST', path, meta);
        }
        return xhrUpload(path, fields, file, onProgress);
      });
    },

    /* ---------- ดาวน์โหลดไฟล์ ----------
       โหมดสาธิต: สร้างไฟล์ .txt แจ้งว่าเป็นข้อมูลจำลอง
       โหมดจริง (Backend): เปิด URL ตรง ๆ */
    download: function (url, fileName) {
      if (demoMode !== false) {
        var blob = new Blob(
          ['[โหมดสาธิต] นี่คือไฟล์จำลองแทน ' + fileName + '\n' +
           'ไฟล์จริง (PDF/EPUB) จะถูกดาวน์โหลดเมื่อระบบ Backend เชื่อมต่อฐานข้อมูลและคลังไฟล์จริง (Phase 5-6)'],
          { type: 'text/plain;charset=utf-8' }
        );
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = fileName + '.txt';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 3000);
        return;
      }
      window.location.href = url;
    }
  };
})();
