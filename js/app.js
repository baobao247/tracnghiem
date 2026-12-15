/* ========== LUYỆN TRẮC NGHIỆM PRO — APP CONTROLLER, THEME, DIALOGS ========== */
(function (root) {
  'use strict';

  const Parser = root.TracNghiem.Parser;
  const Samples = root.TracNghiem.Samples;
  const Bank = root.TracNghiem.Bank;
  const Engine = root.TracNghiem.Engine;

  const THEME_KEY = 'bari_theme';
  const LEGACY_DARK_KEY = 'quiz_dark_v3';

  let parsedQuestions = [];
  let parsedTitle = 'Đề thi trắc nghiệm';

  function $(id) { return document.getElementById(id); }

  function resolveTheme() {
    let stored = null;
    try {
      const qp = new URLSearchParams(location.search).get('theme');
      if (qp === 'dark' || qp === 'light') return qp;
      stored = localStorage.getItem(THEME_KEY);
      if (!stored && localStorage.getItem(LEGACY_DARK_KEY) === '1') stored = 'dark';
    } catch (e) {}
    if (stored === 'dark' || stored === 'light') return stored;
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  function applyTheme(mode) {
    const theme = mode || resolveTheme();
    const meta = document.querySelector('meta[name="color-scheme"]');
    let stored = null;
    try { stored = localStorage.getItem(THEME_KEY); } catch (e) {}
    if (meta) meta.content = (stored === 'dark' || stored === 'light') ? stored : 'light dark';
    document.documentElement.dataset.theme = theme;

    const btn = $('themeBtn');
    if (btn) {
      btn.setAttribute('aria-pressed', String(theme === 'dark'));
      btn.title = theme === 'dark' ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối';
      const sun = btn.querySelector('.icon-sun');
      const moon = btn.querySelector('.icon-moon');
      if (sun && moon) {
        sun.hidden = theme !== 'dark';
        moon.hidden = theme === 'dark';
      }
    }
  }

  function toggleTheme() {
    const cur = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
    const next = cur === 'dark' ? 'light' : 'dark';
    const osDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    try {
      if (next === osDark) localStorage.removeItem(THEME_KEY);
      else localStorage.setItem(THEME_KEY, next);
      localStorage.setItem(LEGACY_DARK_KEY, next === 'dark' ? '1' : '0');
    } catch (e) {}
    applyTheme(next);
  }

  function toast(msg, type) {
    const wrap = $('toastWrap');
    if (!wrap) return;
    const el = document.createElement('div');
    el.className = 'toast' + (type ? ' ' + type : '');
    el.setAttribute('role', 'status');
    const dot = document.createElement('span');
    dot.className = 'toast-dot';
    dot.textContent = type === 'error' ? '!' : type === 'success' ? '✓' : 'i';
    const span = document.createElement('span');
    span.textContent = String(msg || '');
    el.appendChild(dot);
    el.appendChild(span);
    wrap.appendChild(el);
    setTimeout(function () {
      el.classList.add('out');
      setTimeout(function () { el.remove(); }, 250);
    }, 2400);
  }

  function setupDialog(dlg) {
    if (!dlg || dlg._setupDone) return;
    dlg._setupDone = true;
    dlg.addEventListener('close', function () {
      setTimeout(function () { if (!dlg.open) dlg.returnValue = ''; }, 0);
    });
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      let pressedOut = false;
      const outside = function (e) {
        const r = dlg.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      dlg.addEventListener('pointerdown', function (e) { pressedOut = outside(e); });
      dlg.addEventListener('pointerup', function (e) { if (pressedOut && outside(e)) dlg.close(); });
    }
  }

  function openDialog(id) {
    const dlg = $(id);
    if (!dlg) return;
    setupDialog(dlg);
    if (!dlg.open) dlg.showModal();
  }

  function confirmAction(message, onConfirm, onCancel) {
    const dlg = $('confirmDialog');
    const msgEl = $('confirmDialogMsg');
    if (!dlg || !msgEl) return;
    setupDialog(dlg);
    msgEl.textContent = message;
    const onClose = function () {
      const val = dlg.returnValue;
      dlg.returnValue = '';
      dlg.removeEventListener('close', onClose);
      if (val === 'confirm' && onConfirm) onConfirm();
      else if (onCancel) onCancel();
    };
    dlg.addEventListener('close', onClose);
    dlg.showModal();
  }

  function renderPreview(questions) {
    const box = $('previewBox');
    const stats = $('previewStats');
    const list = $('previewList');
    if (!box || !stats || !list) return;

    box.classList.remove('hidden');
    stats.textContent = '';

    const noAns = questions.filter(function (q) { return q.correctIndex === -1; }).length;
    const tfCount = questions.filter(function (q) { return q.type === 'tf4'; }).length;

    const s1 = document.createElement('span');
    s1.className = 's';
    s1.textContent = '✓ ' + questions.length + ' câu hỏi';
    stats.appendChild(s1);

    if (tfCount > 0) {
      const stf = document.createElement('span');
      stf.className = 's info';
      stf.textContent = tfCount + ' câu Đúng/Sai (4 ý)';
      stats.appendChild(stf);
    }

    if (noAns > 0) {
      const s2 = document.createElement('span');
      s2.className = 's warn';
      s2.textContent = '⚠ ' + noAns + ' câu thiếu đáp án';
      stats.appendChild(s2);
    }

    list.textContent = '';
    questions.slice(0, 40).forEach(function (q, i) {
      const item = document.createElement('div');
      item.className = 'item' + (q.correctIndex === -1 ? ' warn' : '');
      const shortTxt = q.questionText.length > 85 ? q.questionText.slice(0, 85) + '…' : q.questionText;
      item.textContent = 'Câu ' + (i + 1) + (q.type === 'tf4' ? ' [Đ/S]' : '') + ': ' + shortTxt;
      list.appendChild(item);
    });
    if (questions.length > 40) {
      const more = document.createElement('div');
      more.className = 'item';
      more.textContent = '… và ' + (questions.length - 40) + ' câu khác';
      list.appendChild(more);
    }

    const actionRow = $('parsedActionRow');
    if (actionRow) actionRow.classList.remove('hidden');
  }

  async function processQuizInput(titleOverride) {
    const activeTab = document.querySelector('.input-tab.active').dataset.tab;
    const status = $('statusMsg');
    const progress = $('progressBar');
    const progressFill = $('progressFill');
    const btn = $('processBtn');

    btn.disabled = true;
    progress.classList.remove('hidden');
    progressFill.style.width = '10%';

    try {
      let rawText = '';
      if (activeTab === 'file') {
        const f = $('fileInput').files[0];
        if (!f) throw new Error('Vui lòng chọn file đề thi trước (.docx, .pdf, .txt, .md, .json)');
        parsedTitle = titleOverride || f.name.replace(/\.[^.]+$/, '');
        status.className = 'status-msg';
        status.textContent = 'Đang đọc tệp ' + f.name + '...';
        rawText = await Parser.extractTextFromFile(f, function (i, total) {
          progressFill.style.width = Math.round((i / total) * 65) + '%';
          status.textContent = 'Đang đọc trang ' + i + '/' + total + '...';
        });
      } else {
        rawText = $('pasteArea').value;
        if (!rawText.trim()) throw new Error('Vui lòng dán nội dung đề thi vào khung.');
        parsedTitle = titleOverride || 'Đề tự nhập';
        progressFill.style.width = '60%';
      }

      status.textContent = 'Đang phân tích cấu trúc câu hỏi...';
      progressFill.style.width = '85%';

      const qs = Parser.parseQuestions(rawText);
      if (!qs.length) {
        throw new Error('Không nhận diện được câu hỏi nào. Hãy kiểm tra định dạng (bấm ? để xem mẫu).');
      }

      parsedQuestions = qs; // Always update latest parsed array (fixes stale closure!)
      renderPreview(qs);

      const invalid = qs.filter(function (q) { return q.correctIndex === -1; }).length;
      if (invalid > 0) {
        status.className = 'status-msg error';
        status.textContent = 'Đã nhận diện ' + qs.length + ' câu, nhưng có ' + invalid + ' câu chưa tìm thấy đáp án đúng.';
      } else {
        status.className = 'status-msg success';
        status.textContent = 'Sẵn sàng! Đã phân tích ' + qs.length + ' câu hỏi. Bấm "Bắt đầu làm bài" bên dưới.';
      }
      progressFill.style.width = '100%';
      setTimeout(function () {
        progress.classList.add('hidden');
        progressFill.style.width = '0%';
      }, 450);
    } catch (err) {
      status.className = 'status-msg error';
      status.textContent = err.message;
      progressFill.style.width = '0%';
      progress.classList.add('hidden');
    } finally {
      btn.disabled = false;
    }
  }

  function showFileInfo(f) {
    const info = $('fileInfo');
    if (info) info.textContent = '📄 ' + f.name + ' · ' + (f.size / 1024).toFixed(1) + ' KB';
  }

  function bindEvents() {
    const hubLink = $('hubBackLink');
    if (hubLink) {
      const isLocal = location.protocol === 'file:' || /\/github\//i.test(location.pathname) || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
      hubLink.href = isLocal ? '../in4/index.html' : 'https://baobao247.github.io/in4/';
    }

    document.querySelectorAll('dialog').forEach(setupDialog);

    $('themeBtn').addEventListener('click', toggleTheme);
    window.addEventListener('storage', function (e) { if (e.key === THEME_KEY) applyTheme(); });
    if (window.matchMedia) {
      window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function () { applyTheme(); });
    }

    $('helpBtn').addEventListener('click', function () { openDialog('helpDialog'); });
    $('bankBtn').addEventListener('click', function () {
      Bank.renderBankDialog(
        function (exam) {
          $('bankDialog').close();
          parsedQuestions = exam.questions;
          parsedTitle = exam.title;
          Engine.startQuiz(parsedQuestions, { title: exam.title });
          toast('Đã mở đề "' + exam.title + '"', 'success');
        },
        function (msg, onYes) {
          confirmAction(msg, onYes);
        }
      );
      openDialog('bankDialog');
    });

    // Input tabs
    document.querySelectorAll('.input-tab').forEach(function (tab) {
      tab.addEventListener('click', function () {
        document.querySelectorAll('.input-tab').forEach(function (t) {
          const active = t === tab;
          t.classList.toggle('active', active);
          t.setAttribute('aria-selected', String(active));
        });
        const target = tab.dataset.tab;
        $('tabFile').classList.toggle('hidden', target !== 'file');
        $('tabPaste').classList.toggle('hidden', target !== 'paste');
      });
    });

    // Accessible Dropzone
    const dz = $('dropzone');
    const fi = $('fileInput');
    dz.addEventListener('click', function () { fi.click(); });
    dz.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        fi.click();
      }
    });
    dz.addEventListener('dragover', function (e) { e.preventDefault(); dz.classList.add('drag'); });
    dz.addEventListener('dragleave', function () { dz.classList.remove('drag'); });
    dz.addEventListener('drop', function (e) {
      e.preventDefault();
      dz.classList.remove('drag');
      const f = e.dataTransfer.files[0];
      if (!f) return;
      if (!/\.(docx|pdf|txt|md|json)$/i.test(f.name)) {
        toast('Chỉ hỗ trợ tệp .docx, .pdf, .txt, .md hoặc .json', 'error');
        return;
      }
      const dt = new DataTransfer();
      dt.items.add(f);
      fi.files = dt.files;
      showFileInfo(f);
    });
    fi.addEventListener('change', function () {
      if (fi.files[0]) showFileInfo(fi.files[0]);
    });

    $('processBtn').addEventListener('click', function () { processQuizInput(); });

    // Start Quiz button uses fresh module variable `parsedQuestions` (zero stale closure!)
    $('startQuizBtn').addEventListener('click', function () {
      if (!parsedQuestions.length) {
        toast('Hãy xử lý đề trước khi bắt đầu.', 'error');
        return;
      }
      Engine.startQuiz(parsedQuestions, { title: parsedTitle });
    });

    $('saveBankBtn').addEventListener('click', function () {
      if (!parsedQuestions.length) return;
      const entry = Bank.addExam(parsedTitle, parsedQuestions);
      if (entry) toast('Đã lưu "' + entry.title + '" vào kho đề cục bộ!', 'success');
    });

    // Sample buttons
    document.querySelectorAll('[data-sample]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const key = btn.dataset.sample;
        const sample = Samples[key];
        if (!sample) return;
        const pasteTab = document.querySelector('.input-tab[data-tab="paste"]');
        if (pasteTab) pasteTab.click();
        $('pasteArea').value = sample.text;
        processQuizInput(sample.title);
      });
    });

    // Global keyboard shortcuts
    document.addEventListener('keydown', function (e) {
      const inInput = e.target && e.target.matches('input, textarea, select');
      const hasDialog = Boolean(document.querySelector('dialog[open]'));
      if ((e.ctrlKey || e.metaKey) && e.key === '/') {
        e.preventDefault();
        openDialog('helpDialog');
        return;
      }
      if (hasDialog || inInput) return;
      Engine.handleShortcutKey(e);
    });

    try {
      const tabParam = new URLSearchParams(location.search).get('tab');
      if (tabParam === 'file' || tabParam === 'paste') {
        const targetTab = document.querySelector('.input-tab[data-tab="' + tabParam + '"]');
        if (targetTab) targetTab.click();
      }
    } catch (e) {}
  }

  function registerSW() {
    if (!('serviceWorker' in navigator)) return;
    const ok = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
    if (ok) navigator.serviceWorker.register('./sw.js').catch(function () {});
  }

  function init() {
    applyTheme();
    const appHooks = {
      toast: toast,
      openDialog: openDialog,
      confirmAction: confirmAction
    };
    Engine.init(appHooks);
    bindEvents();
    Engine.tryRestoreSession();
    registerSW();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
