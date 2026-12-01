/* ========== LUYỆN TRẮC NGHIỆM PRO — EXAM ENGINE (MCQ + TF4 + TIMER + FOCUS + FLAGS) ========== */
(function (root) {
  'use strict';

  const BANK_MOD = function () { return root.TracNghiem.Bank; };

  const SESSION_KEY = 'quiz_session_v3';

  let hooks = null;
  let cardObserver = null;
  let currentCardIdx = 0;
  let fiveMinWarned = false;

  let quiz = {
    title: 'Đề thi trắc nghiệm',
    questions: [],
    originalQuestions: [],
    fullExamQuestions: [],
    answers: [], // MCQ: number (-1 or 0..25); TF4: array of boolean|null
    flagged: [],
    practiceMode: false,
    focusMode: false,
    focusIdx: 0,
    timeLimitSec: 0, // 0 = count up; > 0 = countdown
    startTime: 0,
    elapsed: 0,
    timerId: null,
    showTimer: true,
    submitted: false
  };

  function $(id) { return document.getElementById(id); }

  function shuffleArray(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = a[i];
      a[i] = a[j];
      a[j] = t;
    }
    return a;
  }

  function idxToLetter(i) {
    return String.fromCharCode(65 + i);
  }

  function fmtTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return String(m).padStart(2, '0') + ':' + String(r).padStart(2, '0');
  }

  function cloneQuestion(q) {
    return {
      type: q.type === 'tf4' ? 'tf4' : 'mcq',
      questionText: q.questionText,
      options: q.options.slice(),
      letters: (q.letters || []).slice(),
      correctBool: q.correctBool ? q.correctBool.slice() : undefined,
      correctIndex: typeof q.correctIndex === 'number' ? q.correctIndex : -1,
      explanation: q.explanation || ''
    };
  }

  function isQuestionAnswered(q, ans) {
    if (q.type === 'tf4') {
      return Array.isArray(ans) && ans.some(function (v) { return v === true || v === false; });
    }
    return typeof ans === 'number' && ans >= 0;
  }

  function isQuestionCorrect(q, ans) {
    if (q.correctIndex === -1) return false;
    if (q.type === 'tf4') {
      if (!Array.isArray(ans) || !Array.isArray(q.correctBool)) return false;
      return q.correctBool.every(function (truth, idx) { return ans[idx] === truth; });
    }
    return ans === q.correctIndex;
  }

  /* ==================== START / RESET ==================== */
  function startQuiz(sourceQuestions, opts) {
    const options = opts || {};
    const doShuffleQ = options.shuffleQ !== undefined ? options.shuffleQ : Boolean($('shuffleQ') && $('shuffleQ').checked);
    const doShuffleOpt = options.shuffleOpt !== undefined ? options.shuffleOpt : Boolean($('shuffleOpt') && $('shuffleOpt').checked);
    const isPractice = options.practiceMode !== undefined ? options.practiceMode : Boolean($('practiceMode') && $('practiceMode').checked);
    const timeLimitMin = options.timeLimitMin !== undefined
      ? options.timeLimitMin
      : ($('timeLimitSelect') ? parseInt($('timeLimitSelect').value, 10) || 0 : 0);

    let qs = sourceQuestions.map(cloneQuestion);
    if (doShuffleQ) qs = shuffleArray(qs);
    if (doShuffleOpt) {
      qs = qs.map(function (q) {
        if (q.type === 'tf4') return q; // keep a) b) c) d) order for 4-statement TF
        const idxs = q.options.map(function (_, i) { return i; });
        const sh = shuffleArray(idxs);
        return {
          type: 'mcq',
          questionText: q.questionText,
          options: sh.map(function (i) { return q.options[i]; }),
          letters: sh.map(function (_, pos) { return idxToLetter(pos); }),
          correctIndex: q.correctIndex >= 0 ? sh.indexOf(q.correctIndex) : -1,
          explanation: q.explanation
        };
      });
    }

    stopTimer();
    fiveMinWarned = false;
    currentCardIdx = 0;

    quiz.title = options.title || quiz.title || 'Đề thi trắc nghiệm';
    quiz.questions = qs;
    quiz.originalQuestions = sourceQuestions.map(cloneQuestion);
    if (!options.isRetryWrong) {
      quiz.fullExamQuestions = sourceQuestions.map(cloneQuestion);
    }
    quiz.answers = qs.map(function (q) {
      return q.type === 'tf4' ? q.options.map(function () { return null; }) : -1;
    });
    quiz.flagged = qs.map(function () { return false; });
    quiz.practiceMode = isPractice;
    quiz.focusMode = options.focusMode !== undefined ? options.focusMode : Boolean($('focusModeOpt') && $('focusModeOpt').checked);
    quiz.focusIdx = 0;
    quiz.timeLimitSec = timeLimitMin > 0 ? timeLimitMin * 60 : 0;
    quiz.startTime = Date.now();
    quiz.elapsed = 0;
    quiz.submitted = false;

    $('uploadView').classList.add('hidden');
    $('quizView').classList.remove('hidden');
    $('navigator').classList.remove('hidden');
    if ($('navReopenBtn')) $('navReopenBtn').classList.add('hidden');
    if ($('reviewFilterBar')) $('reviewFilterBar').classList.add('hidden');
    if ($('submitBtn')) $('submitBtn').disabled = false;
    if ($('focusToggleBtn')) {
      $('focusToggleBtn').setAttribute('aria-pressed', String(quiz.focusMode));
      $('focusToggleBtn').classList.toggle('active', quiz.focusMode);
    }

    renderQuiz();
    renderNavigator();
    updateProgress();
    startTimer();
    saveSession();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ==================== RENDER QUIZ (SAFE DOM APIS + O(1) UPDATES) ==================== */
  function renderQuiz() {
    const container = $('questionsContainer');
    if (!container) return;
    container.textContent = '';

    if (cardObserver) {
      cardObserver.disconnect();
      cardObserver = null;
    }

    const frag = document.createDocumentFragment();
    quiz.questions.forEach(function (q, qi) {
      const card = document.createElement('article');
      card.className = 'question-card';
      card.id = 'qcard-' + qi;
      card.dataset.qi = String(qi);
      if (quiz.focusMode && qi !== quiz.focusIdx) card.classList.add('focus-hidden');

      const head = document.createElement('div');
      head.className = 'q-head-row';

      const title = document.createElement('div');
      title.className = 'q-title';
      const numBadge = document.createElement('span');
      numBadge.className = 'q-num';
      numBadge.textContent = 'Câu ' + (qi + 1);
      const qTxt = document.createElement('span');
      qTxt.textContent = q.questionText;
      title.appendChild(numBadge);
      title.appendChild(qTxt);

      const flagBtn = document.createElement('button');
      flagBtn.type = 'button';
      flagBtn.className = 'flag-btn' + (quiz.flagged[qi] ? ' flagged' : '');
      flagBtn.dataset.flag = String(qi);
      flagBtn.setAttribute('aria-pressed', String(Boolean(quiz.flagged[qi])));
      flagBtn.title = 'Cắm cờ xem lại câu này (F)';
      flagBtn.textContent = quiz.flagged[qi] ? '⚑ Đã cắm cờ' : '⚐ Cắm cờ';

      head.appendChild(title);
      head.appendChild(flagBtn);
      card.appendChild(head);

      const optsWrap = document.createElement('div');
      optsWrap.className = q.type === 'tf4' ? 'tf4-options' : 'q-options';

      if (q.type === 'tf4') {
        const curAns = Array.isArray(quiz.answers[qi]) ? quiz.answers[qi] : [];
        q.options.forEach(function (stmtText, si) {
          const row = document.createElement('div');
          row.className = 'tf4-row';
          row.dataset.q = String(qi);
          row.dataset.s = String(si);

          const stTxt = document.createElement('div');
          stTxt.className = 'tf4-stmt';
          const keySp = document.createElement('span');
          keySp.className = 'key';
          keySp.textContent = (q.letters && q.letters[si]) ? q.letters[si] : String.fromCharCode(97 + si) + ')';
          const sp = document.createElement('span');
          sp.textContent = ' ' + stmtText;
          stTxt.appendChild(keySp);
          stTxt.appendChild(sp);

          const btns = document.createElement('div');
          btns.className = 'tf4-choices';
          [true, false].forEach(function (val) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'tf4-btn' + (curAns[si] === val ? ' selected' : '');
            btn.dataset.q = String(qi);
            btn.dataset.s = String(si);
            btn.dataset.val = val ? 'true' : 'false';
            btn.textContent = val ? 'Đúng' : 'Sai';
            if (quiz.submitted) btn.disabled = true;
            btns.appendChild(btn);
          });

          row.appendChild(stTxt);
          row.appendChild(btns);
          optsWrap.appendChild(row);
        });
      } else {
        const chosen = quiz.answers[qi];
        const lockedInPractice = quiz.practiceMode && chosen !== -1;

        q.options.forEach(function (optText, oi) {
          const lbl = document.createElement('label');
          lbl.className = 'opt' + (chosen === oi ? ' selected' : '');
          if (quiz.practiceMode && chosen !== -1 && q.correctIndex >= 0) {
            if (oi === q.correctIndex) lbl.classList.add('correct-answer');
            else if (oi === chosen) lbl.classList.add('wrong-answer');
          }
          lbl.dataset.q = String(qi);
          lbl.dataset.o = String(oi);

          const inp = document.createElement('input');
          inp.type = 'radio';
          inp.name = 'q' + qi;
          inp.value = String(oi);
          inp.checked = chosen === oi;
          if (quiz.submitted || lockedInPractice) inp.disabled = true;

          const key = document.createElement('span');
          key.className = 'key';
          key.textContent = idxToLetter(oi) + '.';

          const txt = document.createElement('span');
          txt.textContent = optText;

          lbl.appendChild(inp);
          lbl.appendChild(key);
          lbl.appendChild(txt);
          optsWrap.appendChild(lbl);
        });
      }

      card.appendChild(optsWrap);

      // Focus navigation bar inside card when focusMode active
      if (quiz.focusMode) {
        const fNav = document.createElement('div');
        fNav.className = 'focus-nav-bar';
        const prevB = document.createElement('button');
        prevB.type = 'button';
        prevB.className = 'btn btn-sm';
        prevB.disabled = qi === 0;
        prevB.textContent = '← Câu trước';
        prevB.addEventListener('click', function () { goToQuestion(qi - 1); });

        const info = document.createElement('span');
        info.className = 'focus-counter';
        info.textContent = 'Câu ' + (qi + 1) + ' / ' + quiz.questions.length;

        const nextB = document.createElement('button');
        nextB.type = 'button';
        nextB.className = 'btn btn-primary btn-sm';
        nextB.disabled = qi === quiz.questions.length - 1;
        nextB.textContent = 'Câu tiếp →';
        nextB.addEventListener('click', function () { goToQuestion(qi + 1); });

        fNav.appendChild(prevB);
        fNav.appendChild(info);
        fNav.appendChild(nextB);
        card.appendChild(fNav);
      }

      frag.appendChild(card);
    });

    container.appendChild(frag);
    setupCardObserver();
  }

  function setupCardObserver() {
    if (!('IntersectionObserver' in window) || quiz.focusMode) return;
    cardObserver = new IntersectionObserver(function (entries) {
      let best = null;
      entries.forEach(function (ent) {
        if (ent.isIntersecting && (!best || ent.intersectionRatio > best.intersectionRatio)) {
          best = ent;
        }
      });
      if (best) {
        const qi = parseInt(best.target.dataset.qi, 10);
        if (!Number.isNaN(qi)) setCurrentNavDot(qi);
      }
    }, { rootMargin: '-15% 0px -55% 0px', threshold: [0.1, 0.5] });

    document.querySelectorAll('.question-card').forEach(function (card) {
      cardObserver.observe(card);
    });
  }

  /* ==================== NAVIGATOR (O(1) UPDATES) ==================== */
  function renderNavigator() {
    const grid = $('navGrid');
    if (!grid) return;
    grid.textContent = '';
    const frag = document.createDocumentFragment();
    quiz.questions.forEach(function (_, i) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = getNavDotClass(i);
      b.dataset.nav = String(i);
      b.textContent = String(i + 1);
      frag.appendChild(b);
    });
    grid.appendChild(frag);
  }

  function getNavDotClass(i) {
    let cls = 'nav-dot';
    if (i === currentCardIdx) cls += ' current';
    if (quiz.flagged[i]) cls += ' flagged';
    if (quiz.submitted) {
      const q = quiz.questions[i];
      if (q.correctIndex === -1) cls += ' invalid';
      else if (!isQuestionAnswered(q, quiz.answers[i])) cls += ' skipped';
      else if (isQuestionCorrect(q, quiz.answers[i])) cls += ' correct';
      else cls += ' wrong';
    } else if (isQuestionAnswered(quiz.questions[i], quiz.answers[i])) {
      cls += ' answered';
    }
    return cls;
  }

  function updateNavDot(i) {
    const b = document.querySelector('#navGrid .nav-dot[data-nav="' + i + '"]');
    if (b) b.className = getNavDotClass(i);
  }

  function setCurrentNavDot(qi) {
    const prev = currentCardIdx;
    currentCardIdx = qi;
    if (prev !== qi) updateNavDot(prev);
    updateNavDot(qi);
  }

  function goToQuestion(qi) {
    if (qi < 0 || qi >= quiz.questions.length) return;
    if (quiz.focusMode) {
      quiz.focusIdx = qi;
      document.querySelectorAll('.question-card').forEach(function (c, idx) {
        c.classList.toggle('focus-hidden', idx !== qi);
      });
      setCurrentNavDot(qi);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      setCurrentNavDot(qi);
      const card = $('qcard-' + qi);
      if (card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function toggleFlag(qi) {
    if (qi < 0 || qi >= quiz.questions.length) return;
    quiz.flagged[qi] = !quiz.flagged[qi];
    const btn = document.querySelector('#qcard-' + qi + ' .flag-btn');
    if (btn) {
      btn.classList.toggle('flagged', quiz.flagged[qi]);
      btn.setAttribute('aria-pressed', String(quiz.flagged[qi]));
      btn.textContent = quiz.flagged[qi] ? '⚑ Đã cắm cờ' : '⚐ Cắm cờ';
    }
    updateNavDot(qi);
    saveSession();
  }

  function handleContainerChange(e) {
    if (quiz.submitted) return;
    if (!e.target.matches('input[type="radio"]')) return;
    const label = e.target.closest('.opt');
    if (!label) return;
    const qi = parseInt(label.dataset.q, 10);
    const oi = parseInt(e.target.value, 10);
    const q = quiz.questions[qi];
    if (!q) return;

    // Anti-cheat lock in Practice Mode once already answered
    if (quiz.practiceMode && quiz.answers[qi] !== -1) return;

    quiz.answers[qi] = oi;
    const card = $('qcard-' + qi);
    if (card) {
      card.querySelectorAll('.opt').forEach(function (el, idx) {
        el.classList.toggle('selected', idx === oi);
        if (quiz.practiceMode) {
          el.querySelector('input').disabled = true;
          el.classList.remove('correct-answer', 'wrong-answer');
          if (q.correctIndex >= 0 && idx === q.correctIndex) el.classList.add('correct-answer');
          if (q.correctIndex >= 0 && idx === oi && oi !== q.correctIndex) el.classList.add('wrong-answer');
        }
      });

      if (quiz.practiceMode && q.explanation && !card.querySelector('.explain-box')) {
        const exp = document.createElement('div');
        exp.className = 'explain-box';
        exp.textContent = '💡 Giải thích: ' + q.explanation;
        card.appendChild(exp);
      }
    }

    updateProgress();
    updateNavDot(qi);
    saveSession();
  }

  function handleContainerClick(e) {
    const flagBtn = e.target.closest('.flag-btn');
    if (flagBtn) {
      toggleFlag(parseInt(flagBtn.dataset.flag, 10));
      return;
    }

    if (quiz.submitted) return;
    const tfBtn = e.target.closest('.tf4-btn');
    if (tfBtn) {
      const qi = parseInt(tfBtn.dataset.q, 10);
      const si = parseInt(tfBtn.dataset.s, 10);
      const val = tfBtn.dataset.val === 'true';
      const q = quiz.questions[qi];
      if (!q || q.type !== 'tf4') return;
      if (!Array.isArray(quiz.answers[qi])) quiz.answers[qi] = q.options.map(function () { return null; });
      if (quiz.practiceMode && quiz.answers[qi][si] !== null) return;

      quiz.answers[qi][si] = val;
      const row = tfBtn.closest('.tf4-row');
      if (row) {
        row.querySelectorAll('.tf4-btn').forEach(function (b) {
          const bVal = b.dataset.val === 'true';
          b.classList.toggle('selected', bVal === val);
          if (quiz.practiceMode) {
            b.disabled = true;
            if (q.correctBool && q.correctBool[si] !== null) {
              b.classList.toggle('correct-answer', bVal === q.correctBool[si]);
              b.classList.toggle('wrong-answer', bVal === val && val !== q.correctBool[si]);
            }
          }
        });
      }
      updateProgress();
      updateNavDot(qi);
      saveSession();
    }
  }

  /* ==================== PROGRESS & TIMER ==================== */
  function updateProgress() {
    const total = quiz.questions.length;
    const answered = quiz.questions.filter(function (q, i) {
      return isQuestionAnswered(q, quiz.answers[i]);
    }).length;
    const pct = total ? Math.round((answered / total) * 100) : 0;
    if ($('answeredCount')) $('answeredCount').textContent = String(answered);
    if ($('totalCount')) $('totalCount').textContent = String(total);
    if ($('percentDone')) $('percentDone').textContent = pct + '%';
    if ($('quizProgressFill')) $('quizProgressFill').style.width = pct + '%';
  }

  function startTimer() {
    stopTimer();
    const updateTick = function () {
      quiz.elapsed = Math.floor((Date.now() - quiz.startTime) / 1000);
      const tEl = $('timerText');
      const box = $('timerBox');
      if (!tEl || !box) return;

      if (quiz.timeLimitSec > 0) {
        const remaining = Math.max(0, quiz.timeLimitSec - quiz.elapsed);
        tEl.textContent = fmtTime(remaining);
        box.classList.toggle('timer-danger', remaining <= 60);
        box.classList.toggle('timer-warn', remaining <= 300 && remaining > 60);
        if (remaining <= 300 && remaining > 0 && !fiveMinWarned) {
          fiveMinWarned = true;
          hooks.toast('Còn dưới 5 phút làm bài!', 'info');
        }
        if (remaining <= 0 && !quiz.submitted) {
          hooks.toast('Hết giờ! Hệ thống tự động nộp bài.', 'info');
          submitQuiz();
        }
      } else {
        box.classList.remove('timer-danger', 'timer-warn');
        tEl.textContent = fmtTime(quiz.elapsed);
      }
    };
    updateTick();
    quiz.timerId = setInterval(updateTick, 1000);
  }

  function stopTimer() {
    if (quiz.timerId) {
      clearInterval(quiz.timerId);
      quiz.timerId = null;
    }
  }

  /* ==================== SUBMIT & REVIEW FILTER BAR ==================== */
  function submitQuiz(fromRestore) {
    if (quiz.submitted && !fromRestore) return;
    quiz.submitted = true;
    stopTimer();
    if ($('submitBtn')) $('submitBtn').disabled = true;

    let correct = 0, wrong = 0, skipped = 0, invalid = 0;

    quiz.questions.forEach(function (q, i) {
      const card = $('qcard-' + i);
      const a = quiz.answers[i];
      const answered = isQuestionAnswered(q, a);
      const ok = isQuestionCorrect(q, a);

      if (q.correctIndex === -1) invalid++;
      else if (!answered) skipped++;
      else if (ok) correct++;
      else wrong++;

      if (!card) return;
      card.classList.remove('invalid', 'skipped', 'correct', 'wrong', 'focus-hidden');
      if (q.correctIndex === -1) card.classList.add('invalid');
      else if (!answered) card.classList.add('skipped');
      else if (ok) card.classList.add('correct');
      else card.classList.add('wrong');

      if (q.type === 'tf4') {
        card.querySelectorAll('.tf4-row').forEach(function (row, si) {
          const userVal = Array.isArray(a) ? a[si] : null;
          const truth = q.correctBool ? q.correctBool[si] : null;
          row.querySelectorAll('.tf4-btn').forEach(function (b) {
            const bVal = b.dataset.val === 'true';
            b.disabled = true;
            b.classList.remove('selected', 'correct-answer', 'wrong-answer');
            if (truth !== null && bVal === truth) b.classList.add('correct-answer');
            if (truth !== null && bVal === userVal && userVal !== truth) b.classList.add('wrong-answer');
          });
        });
      } else {
        card.querySelectorAll('.opt').forEach(function (el, oi) {
          el.querySelector('input').disabled = true;
          el.classList.remove('selected', 'correct-answer', 'wrong-answer');
          if (q.correctIndex >= 0 && oi === q.correctIndex) el.classList.add('correct-answer');
          if (q.correctIndex >= 0 && oi === a && oi !== q.correctIndex) el.classList.add('wrong-answer');
        });
      }

      if (!card.querySelector('.answer-badge')) {
        const badge = document.createElement('div');
        badge.className = 'answer-badge';
        if (q.correctIndex === -1) {
          badge.classList.add('invalid');
          badge.textContent = '⚠ Câu hỏi chưa có đáp án đúng trong dữ liệu';
        } else if (ok) {
          badge.classList.add('ok');
          badge.textContent = '✓ Chính xác';
        } else if (!answered) {
          badge.classList.add('bad');
          badge.textContent = q.type === 'tf4'
            ? '⚠ Bỏ trống · Đáp án: ' + q.correctBool.map(function (v, idx) { return (q.letters[idx] || '') + (v ? 'Đ' : 'S'); }).join(' ')
            : '⚠ Bỏ trống · Đáp án đúng: ' + idxToLetter(q.correctIndex);
        } else {
          badge.classList.add('bad');
          badge.textContent = q.type === 'tf4'
            ? '✕ Chưa đúng · Đáp án: ' + q.correctBool.map(function (v, idx) { return (q.letters[idx] || '') + (v ? 'Đ' : 'S'); }).join(' ')
            : '✕ Sai · Đáp án đúng: ' + idxToLetter(q.correctIndex);
        }
        card.appendChild(badge);
      }

      if (q.explanation && !card.querySelector('.explain-box')) {
        const exp = document.createElement('div');
        exp.className = 'explain-box';
        exp.textContent = '💡 Giải thích: ' + q.explanation;
        card.appendChild(exp);
      }
    });

    // Show Review Filter Bar!
    if ($('reviewFilterBar')) {
      $('reviewFilterBar').classList.remove('hidden');
      applyReviewFilter('all');
    }

    renderNavigator();
    saveSession();

    const gradable = Math.max(0, quiz.questions.length - invalid);
    const pct = gradable ? (correct / gradable) * 100 : 0;

    if (!fromRestore) {
      BANK_MOD().saveAttempt({
        title: quiz.title,
        scoreText: correct + '/' + gradable,
        pct: pct,
        timeStr: fmtTime(quiz.elapsed),
        at: Date.now()
      });
      showScoreDialog(correct, wrong, skipped, invalid, gradable, pct);
    }
  }

  function applyReviewFilter(type) {
    document.querySelectorAll('#reviewFilterBar .rf-btn').forEach(function (b) {
      const active = b.dataset.rfilter === type;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', String(active));
    });

    quiz.questions.forEach(function (q, i) {
      const card = $('qcard-' + i);
      if (!card) return;
      const ok = isQuestionCorrect(q, quiz.answers[i]);
      const answered = isQuestionAnswered(q, quiz.answers[i]);
      let show = true;
      if (type === 'wrong') show = q.correctIndex !== -1 && answered && !ok;
      else if (type === 'correct') show = ok;
      else if (type === 'skipped') show = q.correctIndex !== -1 && !answered;
      else if (type === 'flagged') show = Boolean(quiz.flagged[i]);
      card.style.display = show ? '' : 'none';
    });
  }

  function showScoreDialog(correct, wrong, skipped, invalid, gradable, pct) {
    $('scoreNum').textContent = String(correct);
    $('scoreTotal').textContent = String(gradable);
    $('scorePct').textContent = pct.toFixed(1) + '%';
    $('statCorrect').textContent = String(correct);
    $('statWrong').textContent = String(wrong);
    $('statSkipped').textContent = String(skipped);

    let rank = '💪 Cần cố gắng thêm';
    if (pct >= 90) rank = '🏆 Xuất sắc';
    else if (pct >= 80) rank = '🌟 Giỏi';
    else if (pct >= 65) rank = '👍 Khá';
    else if (pct >= 50) rank = '📚 Trung bình';
    if (invalid > 0) rank += ' · ' + invalid + ' câu lỗi';
    $('scoreRank').textContent = rank;

    hooks.openDialog('scoreDialog');
    if (pct >= 80) shootConfetti();
  }

  function shootConfetti() {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const colors = ['#0ea5e9', '#6366f1', '#10b981', '#f59e0b', '#ef4444', '#ec4899'];
    for (let i = 0; i < 65; i++) {
      const p = document.createElement('div');
      p.className = 'confetti-piece';
      p.style.left = Math.random() * 100 + 'vw';
      p.style.background = colors[i % colors.length];
      p.style.animationDuration = (1.8 + Math.random() * 1.6) + 's';
      p.style.animationDelay = (Math.random() * 0.35) + 's';
      document.body.appendChild(p);
      setTimeout(function () { p.remove(); }, 3800);
    }
  }

  function exportResultTxt() {
    const lines = ['KẾT QUẢ LUYỆN TRẮC NGHIỆM — ' + quiz.title, 'Thời gian: ' + fmtTime(quiz.elapsed), ''];
    let correct = 0;
    let invalid = 0;

    quiz.questions.forEach(function (q, i) {
      const a = quiz.answers[i];
      if (q.correctIndex === -1) invalid++;
      const ok = isQuestionCorrect(q, a);
      if (ok) correct++;
      lines.push('Câu ' + (i + 1) + ': ' + q.questionText);
      if (q.type === 'tf4') {
        q.options.forEach(function (o, si) {
          const uv = Array.isArray(a) && a[si] !== null ? (a[si] ? 'Đ' : 'S') : '-';
          const tv = q.correctBool && q.correctBool[si] !== null ? (q.correctBool[si] ? 'Đ' : 'S') : '?';
          lines.push('  ' + (q.letters[si] || '') + ' ' + o + ' [Bạn: ' + uv + ' | Đáp án: ' + tv + ']');
        });
      } else {
        q.options.forEach(function (o, oi) {
          const marker = oi === q.correctIndex ? '✓' : ' ';
          const chosen = oi === a ? ' ← Bạn chọn' : '';
          lines.push('  ' + marker + ' ' + idxToLetter(oi) + '. ' + o + chosen);
        });
      }
      if (q.explanation) lines.push('  Giải thích: ' + q.explanation);
      lines.push('→ ' + (q.correctIndex === -1 ? 'Câu lỗi' : !isQuestionAnswered(q, a) ? 'Bỏ trống' : ok ? 'Đúng' : 'Sai'));
      lines.push('');
    });

    const gradable = Math.max(1, quiz.questions.length - invalid);
    lines.push('ĐIỂM: ' + correct + '/' + gradable + ' (' + ((correct / gradable) * 100).toFixed(1) + '%)');

    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const d = new Date();
    const dateStr = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    a.download = 'ket-qua-trac-nghiem-' + dateStr + '.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    hooks.toast('Đã xuất kết quả .txt', 'success');
  }

  /* ==================== SESSION PERSISTENCE ==================== */
  function saveSession() {
    try {
      if (!quiz.questions.length) return;
      localStorage.setItem(SESSION_KEY, JSON.stringify({
        title: quiz.title,
        questions: quiz.questions,
        originalQuestions: quiz.originalQuestions,
        fullExamQuestions: quiz.fullExamQuestions,
        answers: quiz.answers,
        flagged: quiz.flagged,
        practiceMode: quiz.practiceMode,
        focusMode: quiz.focusMode,
        timeLimitSec: quiz.timeLimitSec,
        elapsed: quiz.elapsed,
        submitted: quiz.submitted,
        savedAt: Date.now()
      }));
    } catch (e) {}
  }

  function clearSession() {
    localStorage.removeItem(SESSION_KEY);
    stopTimer();
    quiz.questions = [];
    quiz.answers = [];
    quiz.flagged = [];
    quiz.submitted = false;
  }

  function tryRestoreSession() {
    let raw;
    try { raw = localStorage.getItem(SESSION_KEY); } catch (e) { return; }
    if (!raw) return;
    try {
      const s = JSON.parse(raw);
      if (!s || !Array.isArray(s.questions) || !s.questions.length) return;
      if (Date.now() - (s.savedAt || 0) > 6 * 3600 * 1000) {
        localStorage.removeItem(SESSION_KEY);
        return;
      }
      hooks.confirmAction('Phát hiện bài làm dở (' + s.questions.length + ' câu). Khôi phục lại ngay?', function () {
        quiz.title = s.title || 'Bài thi đã lưu';
        quiz.questions = s.questions;
        quiz.originalQuestions = s.originalQuestions || s.questions;
        quiz.fullExamQuestions = s.fullExamQuestions || quiz.originalQuestions;
        quiz.answers = s.answers || s.questions.map(function () { return -1; });
        quiz.flagged = s.flagged || s.questions.map(function () { return false; });
        quiz.practiceMode = Boolean(s.practiceMode);
        quiz.focusMode = Boolean(s.focusMode);
        quiz.timeLimitSec = Number(s.timeLimitSec) || 0;
        quiz.elapsed = Number(s.elapsed) || 0;
        quiz.startTime = Date.now() - quiz.elapsed * 1000;
        quiz.submitted = Boolean(s.submitted);

        if ($('practiceMode')) $('practiceMode').checked = quiz.practiceMode;
        if ($('focusModeOpt')) $('focusModeOpt').checked = quiz.focusMode;
        if ($('focusToggleBtn')) {
          $('focusToggleBtn').setAttribute('aria-pressed', String(quiz.focusMode));
          $('focusToggleBtn').classList.toggle('active', quiz.focusMode);
        }

        $('uploadView').classList.add('hidden');
        $('quizView').classList.remove('hidden');
        $('navigator').classList.remove('hidden');
        if ($('submitBtn')) $('submitBtn').disabled = quiz.submitted;

        renderQuiz();
        renderNavigator();
        updateProgress();
        if (!quiz.submitted) startTimer();
        else submitQuiz(true);
      }, function () {
        localStorage.removeItem(SESSION_KEY);
      });
    } catch (e) {
      localStorage.removeItem(SESSION_KEY);
    }
  }

  /* ==================== INIT & BINDINGS ==================== */
  function init(appHooks) {
    hooks = appHooks;
    const container = $('questionsContainer');
    if (container && !container._bound) {
      container._bound = true;
      container.addEventListener('change', handleContainerChange);
      container.addEventListener('click', handleContainerClick);
    }

    $('navGrid').addEventListener('click', function (e) {
      const b = e.target.closest('[data-nav]');
      if (!b) return;
      goToQuestion(parseInt(b.dataset.nav, 10));
    });

    $('navCloseBtn').addEventListener('click', function () {
      $('navigator').classList.add('hidden');
      if ($('navReopenBtn')) $('navReopenBtn').classList.remove('hidden');
    });
    if ($('navReopenBtn')) {
      $('navReopenBtn').addEventListener('click', function () {
        $('navigator').classList.remove('hidden');
        $('navReopenBtn').classList.add('hidden');
      });
    }

    if ($('focusToggleBtn')) {
      $('focusToggleBtn').addEventListener('click', function () {
        quiz.focusMode = !quiz.focusMode;
        $('focusToggleBtn').setAttribute('aria-pressed', String(quiz.focusMode));
        $('focusToggleBtn').classList.toggle('active', quiz.focusMode);
        quiz.focusIdx = currentCardIdx;
        renderQuiz();
        if (quiz.submitted) submitQuiz(true);
      });
    }

    $('toggleTimerBtn').addEventListener('click', function () {
      quiz.showTimer = !quiz.showTimer;
      $('timerBox').classList.toggle('hidden', !quiz.showTimer);
      $('toggleTimerBtn').setAttribute('aria-pressed', String(quiz.showTimer));
    });

    $('submitBtn').addEventListener('click', function () {
      if (quiz.submitted) return;
      const unanswered = quiz.questions.filter(function (q, i) {
        return !isQuestionAnswered(q, quiz.answers[i]);
      }).length;
      if (unanswered > 0) {
        hooks.confirmAction('Còn ' + unanswered + ' câu chưa chọn đáp án. Bạn vẫn muốn nộp bài?', function () {
          submitQuiz(false);
        });
      } else {
        submitQuiz(false);
      }
    });

    $('reviewBtn').addEventListener('click', function () {
      $('scoreDialog').close();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      hooks.toast('Dùng thanh lọc bên trên để xem nhanh câu sai hoặc câu đã cắm cờ', 'info');
    });

    $('retryBtn').addEventListener('click', function () {
      $('scoreDialog').close();
      const base = quiz.fullExamQuestions.length ? quiz.fullExamQuestions : quiz.originalQuestions;
      startQuiz(base, { isRetryWrong: false, title: quiz.title });
      hooks.toast('Đã làm lại toàn bộ đề (đã xáo trộn)', 'success');
    });

    $('retryWrongBtn').addEventListener('click', function () {
      const wrongList = quiz.questions.filter(function (q, i) {
        if (q.correctIndex === -1) return false; // Exclude invalid questions!
        return !isQuestionCorrect(q, quiz.answers[i]);
      });
      if (!wrongList.length) {
        hooks.toast('Xuất sắc! Không có câu sai hay bỏ trống nào.', 'success');
        return;
      }
      $('scoreDialog').close();
      startQuiz(wrongList, { isRetryWrong: true, title: quiz.title + ' (Ôn câu sai)' });
      hooks.toast('Đang ôn lại ' + wrongList.length + ' câu chưa đúng!', 'info');
    });

    $('exportBtn').addEventListener('click', exportResultTxt);

    const exitToUpload = function () {
      $('scoreDialog').close();
      $('quizView').classList.add('hidden');
      $('uploadView').classList.remove('hidden');
      $('navigator').classList.add('hidden');
      if ($('navReopenBtn')) $('navReopenBtn').classList.add('hidden');
      if ($('reviewFilterBar')) $('reviewFilterBar').classList.add('hidden');
      clearSession();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    $('newQuizBtn').addEventListener('click', exitToUpload);
    $('backBtn').addEventListener('click', function () {
      if (quiz.questions.length && !quiz.submitted) {
        hooks.confirmAction('Quay lại màn hình nhập đề sẽ kết thúc phiên làm bài hiện tại?', exitToUpload);
      } else {
        exitToUpload();
      }
    });

    document.querySelectorAll('#reviewFilterBar .rf-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        applyReviewFilter(btn.dataset.rfilter);
      });
    });

    window.addEventListener('pagehide', function () {
      if (quiz.questions.length && !quiz.submitted) saveSession();
    });
    window.addEventListener('beforeunload', function () {
      if (quiz.questions.length && !quiz.submitted) saveSession();
    });
  }

  function handleShortcutKey(e) {
    if ($('quizView').classList.contains('hidden')) return;
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !quiz.submitted) {
      e.preventDefault();
      $('submitBtn').click();
      return;
    }
    if (quiz.submitted) return;

    if (e.key.toLowerCase() === 'f') {
      e.preventDefault();
      toggleFlag(quiz.focusMode ? quiz.focusIdx : currentCardIdx);
      return;
    }

    if (/^[1-9]$/.test(e.key)) {
      const targetIdx = quiz.focusMode ? quiz.focusIdx : currentCardIdx;
      const card = $('qcard-' + targetIdx);
      const q = quiz.questions[targetIdx];
      if (!card || !q || q.type === 'tf4') return;
      const oi = parseInt(e.key, 10) - 1;
      if (oi < q.options.length) {
        const input = card.querySelector('input[value="' + oi + '"]');
        if (input && !input.disabled) {
          input.checked = true;
          input.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }
      return;
    }

    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const base = quiz.focusMode ? quiz.focusIdx : currentCardIdx;
      const delta = e.key === 'ArrowRight' ? 1 : -1;
      goToQuestion(Math.max(0, Math.min(quiz.questions.length - 1, base + delta)));
    }
  }

  root.TracNghiem = root.TracNghiem || {};
  root.TracNghiem.Engine = {
    init: init,
    startQuiz: startQuiz,
    tryRestoreSession: tryRestoreSession,
    handleShortcutKey: handleShortcutKey
  };
})(window);
