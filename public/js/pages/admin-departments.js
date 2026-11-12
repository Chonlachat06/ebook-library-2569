/* ============================================================
   pages/admin-departments.js — แผนก (admin/departments.html)
   สร้าง/ลบแผนก + แผนผัง + สรุปรายแผนก
   ============================================================ */
(function () {
  'use strict';

  Auth.require(['admin']).then(function (user) {
    if (!user) return;

    var form = document.getElementById('create-department-form');
    var msg = document.getElementById('create-department-message');
    var treeContainer = document.getElementById('departments-tree-container');
    var treeTpl = document.getElementById('department-tree-template');

    /* ---------- โหลดหน่วยงานทั้งหมด ---------- */
    function loadDepartments(cb) {
      API.get('/api/departments').then(function (res) {
        cb(res.status === 200 ? res.body : []);
      });
    }

    /* ---------- สร้างแผนก ---------- */
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      Validation.clearAll(form);
      UI.formMessage(msg, '');
      var code = document.getElementById('dept-code');
      var name = document.getElementById('dept-name');
      var ok = true;
      ok = Validation.checkRequired(code, 'รหัสแผนก') && ok;
      ok = Validation.checkRequired(name, 'ชื่อแผนก') && ok;
      if (!ok) return;

      API.post('/api/admin/departments', {
        level: 'department',
        code: code.value.trim().toUpperCase(),
        name: name.value.trim()
      }).then(function (res) {
        if (res.status !== 200) {
          UI.formMessage(msg, 'สร้างไม่สำเร็จ: ' + (res.body.error || ''), 'error');
          return;
        }
        UI.formMessage(msg, 'สร้างแผนก "' + res.body.name + '" เรียบร้อย', 'success');
        form.reset();
        loadAll();
      });
    });

    /* ---------- แผนผัง ---------- */
    function buildTree(nodes, q) {
      var frag = document.createDocumentFragment();
      nodes.forEach(function (n) {
        var matchSelf = !q || n.name.indexOf(q) !== -1 || n.code.indexOf(q) !== -1;
        var childFrag = buildTree(n.children || [], q);
        var hasMatchingChild = childFrag.childNodes.length > 0;
        if (!matchSelf && !hasMatchingChild) return;
        var node = treeTpl.content.firstElementChild.cloneNode(true);

        var levelSpan = node.querySelector('.node-level');
        if (levelSpan) levelSpan.textContent = 'แผนก';
        node.querySelector('.node-name').textContent = n.name;
        node.querySelector('.node-code').textContent = '(' + n.code + ')';
        var count = document.createElement('span');
        count.className = 'node-count';
        count.textContent = n.worksCount + ' ผลงาน';
        node.querySelector('summary').appendChild(count);

        node.querySelector('.node-children').appendChild(childFrag);

        /* ปุ่มลบแผนก */
        var delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn btn-outline btn-small delete-dept-btn';
        delBtn.textContent = 'ลบแผนก';
        delBtn.addEventListener('click', function () {
          if (!window.confirm('ยืนยันการลบแผนก ' + n.name + '?\\n\\nลบได้เฉพาะแผนกที่ไม่มีผลงาน/ผู้ใช้/หน่วยงานย่อย')) return;
          API.del('/api/admin/departments/' + n.id).then(function (res) {
            if (res.status !== 200) {
              window.alert(res.body.error || 'ลบไม่สำเร็จ');
              return;
            }
            loadAll();
          });
        });
        var actions = node.querySelector('.node-actions');
        if (actions) actions.appendChild(delBtn);

        /* ปุ่มดูสมาชิก */
        var viewBtn = node.querySelector('.view-members-btn');
        if (viewBtn) viewBtn.addEventListener('click', function () {
          window.alert('สมาชิกของ ' + n.name + ':\\nดูรายชื่อได้ที่หน้าบัญชีอาจารย์/จัดการนักศึกษา');
        });

        frag.appendChild(node);
      });
      return frag;
    }

    /* ---------- โหลดทั้งหมด ---------- */
    function loadAll() {
      var q = document.getElementById('department-search').value.trim();
      API.get('/api/admin/departments/tree').then(function (res) {
        if (res.status !== 200) return;
        var existing = UI.qsAll('.tree-node, .empty-state', treeContainer);
        existing.forEach(function (el) { el.remove(); });
        var frag = buildTree(res.body, q);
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
