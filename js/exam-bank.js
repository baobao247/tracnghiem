/* ========== LUYỆN TRẮC NGHIỆM PRO — LOCAL EXAM BANK & ATTEMPT HISTORY ========== */
(function (root) {
  'use strict';

  const BANK_KEY = 'tracnghiem_bank_v4';
  const HISTORY_KEY = 'tracnghiem_history_v4';

  function loadBank() {
    try {
      const raw = localStorage.getItem(BANK_KEY);
      const list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list : [];
    } catch (e) {
      return [];
    }
  }

  function saveBank(list) {
    try { localStorage.setItem(BANK_KEY, JSON.stringify(list.slice(0, 25))); } catch (e) {}
  }

  function loadHistory() {
    try {
      const raw = localStorage.getItem(HISTORY_KEY);
      const list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list : [];
    } catch (e) {
      return [];
    }
  }

  function saveAttempt(entry) {
    const list = loadHistory();
    list.unshift(entry);
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, 30))); } catch (e) {}
  }

  function addExam(title, questions) {
    if (!questions || !questions.length) return null;
    const bank = loadBank();
    const cleanTitle = String(title || '').trim() || ('Đề thi (' + questions.length + ' câu)');
    const entry = {
      id: 'exam_' + Date.now().toString(36),
      title: cleanTitle,
      count: questions.length,
      questions: questions,
      savedAt: Date.now()
    };
    bank.unshift(entry);
    saveBank(bank);
    return entry;
  }

  function deleteExam(id) {
    const next = loadBank().filter(function (x) { return x.id !== id; });
    saveBank(next);
  }

  function renderBankDialog(onLoadExam, onConfirmDelete) {
    const container = document.getElementById('bankContent');
    if (!container) return;
    const bank = loadBank();
    const history = loadHistory();

    container.textContent = '';

    const hBank = document.createElement('h2');
    hBank.className = 'bank-section-title';
    hBank.textContent = 'Đề thi đã lưu cục bộ (' + bank.length + ')';
    container.appendChild(hBank);

    if (!bank.length) {
      const p = document.createElement('p');
      p.className = 'bank-empty';
      p.textContent = 'Chưa có đề nào trong kho. Sau khi "Xử lý đề", bấm "Lưu vào kho" để tái sử dụng nhanh bất kỳ lúc nào!';
      container.appendChild(p);
    } else {
      const listEl = document.createElement('div');
      listEl.className = 'bank-list';
      bank.forEach(function (item) {
        const row = document.createElement('div');
        row.className = 'bank-item';

        const info = document.createElement('div');
        info.className = 'bank-info';
        const t = document.createElement('div');
        t.className = 'bank-title';
        t.textContent = item.title;
        const m = document.createElement('div');
        m.className = 'bank-meta';
        m.textContent = item.count + ' câu · ' + new Date(item.savedAt).toLocaleDateString('vi-VN');
        info.appendChild(t);
        info.appendChild(m);

        const acts = document.createElement('div');
        acts.className = 'bank-actions';
        const runBtn = document.createElement('button');
        runBtn.type = 'button';
        runBtn.className = 'btn btn-primary btn-sm';
        runBtn.textContent = 'Mở đề';
        runBtn.addEventListener('click', function () { onLoadExam(item); });

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn btn-sm btn-danger-ghost';
        delBtn.textContent = 'Xóa';
        delBtn.addEventListener('click', function () {
          onConfirmDelete('Xóa đề "' + item.title + '" khỏi kho lưu trữ?', function () {
            deleteExam(item.id);
            renderBankDialog(onLoadExam, onConfirmDelete);
          });
        });

        acts.appendChild(runBtn);
        acts.appendChild(delBtn);
        row.appendChild(info);
        row.appendChild(acts);
        listEl.appendChild(row);
      });
      container.appendChild(listEl);
    }

    const hHist = document.createElement('h2');
    hHist.className = 'bank-section-title';
    hHist.style.marginTop = '18px';
    hHist.textContent = 'Lịch sử làm bài gần đây (' + history.length + ')';
    container.appendChild(hHist);

    if (!history.length) {
      const p2 = document.createElement('p');
      p2.className = 'bank-empty';
      p2.textContent = 'Chưa có lượt nộp bài nào.';
      container.appendChild(p2);
    } else {
      const hList = document.createElement('div');
      hList.className = 'bank-list';
      history.slice(0, 12).forEach(function (h) {
        const row = document.createElement('div');
        row.className = 'bank-item history-row';
        const left = document.createElement('div');
        left.className = 'bank-info';
        const lt = document.createElement('div');
        lt.className = 'bank-title';
        lt.textContent = h.title || 'Bài thi trắc nghiệm';
        const lm = document.createElement('div');
        lm.className = 'bank-meta';
        lm.textContent = new Date(h.at).toLocaleString('vi-VN') + ' · Thời gian ' + h.timeStr;
        left.appendChild(lt);
        left.appendChild(lm);

        const badge = document.createElement('span');
        badge.className = 'score-pill ' + (h.pct >= 80 ? 'ok' : h.pct >= 50 ? 'warn' : 'bad');
        badge.textContent = h.scoreText + ' (' + h.pct.toFixed(0) + '%)';

        row.appendChild(left);
        row.appendChild(badge);
        hList.appendChild(row);
      });
      container.appendChild(hList);
    }
  }

  root.TracNghiem = root.TracNghiem || {};
  root.TracNghiem.Bank = {
    loadBank: loadBank,
    addExam: addExam,
    deleteExam: deleteExam,
    saveAttempt: saveAttempt,
    renderBankDialog: renderBankDialog
  };
})(window);
