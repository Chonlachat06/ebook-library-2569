/* ============================================================
   pages/admin-departments.js — คณะ/สาขา/แผนก (admin/departments.html)
   สร้างหน่วยงาน + แผนผังต้นไม้ + สรุปรายแผนก
   ============================================================ */
(function () {
  'use strict';

  Auth.require(['admin']).then(function (user) {
    if (!user) return;

    var form = document.getElementById('create-department-form');
    var msg = document.getElementById('create-department-message');
    var levelSel = document.getElementById('dept-level');
    var facultySel = document.getElementById('parent-faculty');
    var branchSel = document.getElementById('parent-branch');
    var treeContainer = document.getElementById('departments-tree-container');
    var treeTpl = document.getElementById('department-tree-template');

    var LEVEL_LABEL = { faculty: 'คณะ', branch: 'สาขา', department: 'แผนก' };

    /* ---------- โหลดหน่วยงานทั้งหมด ---------- */
    function loadDepartments(cb) {
      API.get('/api/departments').then(function (res) {
        cb(res.status === 200 ? res.body : []);
      });
    }

    /* เติมตัวเลือกหน่วยงานแม่ */
    function fillParents(all) {
      facultySel.innerHTML = '<option value="">— ไม่มี (ใช้เมื่อสร้างคณะ) —</option>';
      branchSel.innerHTML = '<option value="">— ไม่มี (ใช้เมื่อสร้างคณะหรือสาขา) —</option>';
      all.forEach(function (d) {
        if (d.level === 'faculty') {
          var o = document.createElement('option');
          o.value = d.id;
          o.textContent = d.name;
          facultySel.appendChild(o);
        }
        if (d.level === 'branch') {
          var o2 = document.createElement('option');
          o2.value = d.id;
          o2.textContent = d.name + ' (' + d.code + ')';
          branchSel.appendChild(o2);
        }
      });
      onLevelChange();
    }

    /* ความสัมพันธ์สาขา ↔ คณะ: เลือกคณะแล้วกรองสาขาลูก */
    facultySel.addEventListener('change', filterBranches);
    function filterBranches() {
      var fid = facultySel.value;
      var current = branchSel.value;
      loadDepartments(function (all) {
        branchSel.innerHTML = '<option value="">— ไม่มี (ใช้เมื่อสร้างคณะหรือสาขา) —</option>';
        all.filter(function (d) { return d.level === 'branch' && (!fid || d.parentId === parseInt(fid, 10)); })
          .forEach(function (d) {
            var o = document.createElement('option');
            o.value = d.id;
            o.textContent = d.name + ' (' + d.code + ')';
            branchSel.appendChild(o);
          });
        branchSel.value = current;
      });
    }

    function onLevelChange() {
      var lv = levelSel.value;
      facultySel.disabled = lv === 'faculty';
      branchSel.disabled = lv !== 'department';
      if (lv === 'branch') branchSel.value = '';
    }
    levelSel.addEventListener('change', onLevelChange);

    /* ---------- สร้างหน่วยงาน ---------- */
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      Validation.clearAll(form);
      UI.formMessage(msg, '');
      var code = document.getElementById('dept-code');
      var name = document.getElementById('dept-name');
      var ok = true;
      ok = Validation.checkRequired(code, 'รหัสหน่วยงาน') && ok;
      ok = Validation.checkRequired(name, 'ชื่อหน่วยงาน') && ok;
      var lv = levelSel.value;
      var parentId = null;
      if (lv === 'branch') parentId = facultySel.value;
      if (lv === 'department') parentId = branchSel.value;
      if (lv !== 'faculty' && !parentId) {
        UI.formMessage(msg, 'ต้องเลือกหน่วยงานระดับบนก่อนสร้าง' + LEVEL_LABEL[lv], 'error');
        return;
      }
      if (!ok) return;

      API.post('/api/admin/departments', {
        level: lv,
        code: code.value.trim().toUpperCase(),
        name: name.value.trim(),
        parentId: parentId
      }).then(function (res) {
        if (res.status !== 200) {
          UI.formMessage(msg, 'สร้างไม่สำเร็จ: ' + (res.body.error || ''), 'error');
          return;
        }
        UI.formMessage(msg, 'สร้าง' + LEVEL_LABEL[res.body.level] + ' "' + res.body.name + '" เรียบร้อย', 'success');
        form.reset();
        onLevelChange();
        loadAll();
      });
    });

    /* ---------- แผนผังต้นไม้ ---------- */
    function buildTree(nodes, all, q) {
      var frag = document.createDocumentFragment();
      nodes.forEach(function (n) {
        var matchSelf = !q || n.name.indexOf(q) !== -1 || n.code.indexOf(q) !== -1;
        var childFrag = buildTree(n.children, all, q);
        var hasMatchingChild = childFrag.childNodes.length > 0;
        if (!matchSelf && !hasMatchingChild) return;
        var node = treeTpl.content.firstElementChild.cloneNode(true);
        node.querySelector('.node-level').textContent = LEVEL_LABEL[n.level] || n.level;
        node.querySelector('.node-name').textContent = n.name;
        node.querySelector('.node-code').textContent = '(' + n.code + ')';
        if (n.level === 'department') {
          var count = document.createElement('span');
          count.className = 'node-count';
          count.textContent = n.worksCount + ' ผลงาน';
          node.querySelector('summary').appendChild(count);
        }
        node.querySelector('.node-children').appendChild(childFrag);
        /* ปุ่มแก้ไขชื่อ (โหมดสาธิต: แจ้งว่ายังไม่เปิดใช้) */
        node.querySelector('.edit-dept-btn').addEventListener('click', function () {
          window.alert('โหมดสาธิต: การแก้ไขชื่อหน่วยงานจะเปิดใช้เมื่อเชื่อมฐานข้อมูลจริง (Phase 5)');
        });
        node.querySelector('.view-members-btn').addEventListener('click', function () {
          window.alert('สมาชิกของ ' + n.name + ':\nดูรายชื่อได้ที่หน้าบัญชีอาจารย์/จัดการนักศึกษา');
        });
        frag.appendChild(node);
      });
      return frag;
    }

    /* ---------- โหลดทั้งหมด ---------- */
    function loadAll() {
      loadDepartments(fillParents);
      var q = document.getElementById('department-search').value.trim();
      API.get('/api/admin/departments/tree').then(function (res) {
        if (res.status !== 200) return;
        var existing = UI.qsAll('.tree-node, .empty-state', treeContainer);
        existing.forEach(function (el) { el.remove(); });
        var frag = buildTree(res.body, null, q);
        if (!frag.childNodes.length) {
          var p = document.createElement('p');
          p.className = 'empty-state';
          p.textContent = 'ไม่พบหน่วยงานที่ตรงกับคำค้น';
          treeContainer.appendChild(p);
        } else {
          treeContainer.appendChild(frag);
        }
      });
      /* สรุปรายแผนก */
      API.get('/api/admin/dashboard').then(function (res) {
        if (res.status !== 200) return;
        var tbody = document.querySelector('#department-stats-table tbody');
        tbody.innerHTML = '';
        res.body.departments.forEach(function (row) {
          var tr = document.createElement('tr');
          tr.innerHTML =
            '<td>' + UI.esc(row.name) + '</td>' +
            '<td>' + UI.esc(row.branchName) + '</td>' +
            '<td>' + UI.esc(row.facultyName) + '</td>' +
            '<td>' + row.teachers + '</td>' +
            '<td>' + row.students + '</td>' +
            '<td>' + row.total + '</td>' +
            '<td>' + row.published + '</td>';
          tbody.appendChild(tr);
        });
      });
    }

    document.getElementById('department-filter-form').addEventListener('submit', function (e) {
      e.preventDefault();
      loadAll();
    });

    loadAll();
  });
})();
