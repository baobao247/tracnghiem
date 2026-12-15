/* ========== LUYỆN TRẮC NGHIỆM PRO — SMART VIETNAMESE EXAM PARSER v4 ========== */
(function (root) {
  'use strict';

  let mammothPromise = null;
  let pdfjsPromise = null;

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      const s = document.createElement('script');
      s.src = src;
      s.crossOrigin = 'anonymous';
      s.onload = resolve;
      s.onerror = function () { reject(new Error('Không tải được thư viện (' + src.split('/').pop() + '). Hãy kiểm tra kết nối mạng.')); };
      document.head.appendChild(s);
    });
  }

  function ensureMammoth() {
    if (root.mammoth) return Promise.resolve(root.mammoth);
    if (!mammothPromise) {
      mammothPromise = loadScript('https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.4.2/mammoth.browser.min.js')
        .then(function () {
          if (!root.mammoth) throw new Error('Không thể khởi tạo Mammoth DOCX.');
          return root.mammoth;
        })
        .catch(function (err) { mammothPromise = null; throw err; });
    }
    return mammothPromise;
  }

  function ensurePdfJs() {
    if (root.pdfjsLib) return Promise.resolve(root.pdfjsLib);
    if (!pdfjsPromise) {
      pdfjsPromise = loadScript('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js')
        .then(function () {
          if (!root.pdfjsLib) throw new Error('Không thể khởi tạo PDF.js.');
          root.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
          return root.pdfjsLib;
        })
        .catch(function (err) { pdfjsPromise = null; throw err; });
    }
    return pdfjsPromise;
  }

  /** Extract structured text from DOCX HTML preserving bold/underline answer highlights safely via DOMParser */
  function docxHtmlToMarkedText(htmlString) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(htmlString || '', 'text/html');
    const lines = [];

    function nodeHasHighlight(node) {
      if (!node || node.nodeType !== 1) return false;
      const tag = node.tagName;
      if (tag === 'STRONG' || tag === 'B' || tag === 'U' || tag === 'MARK') return true;
      return Boolean(node.querySelector('strong, b, u, mark'));
    }

    const blocks = doc.body.querySelectorAll('p, li, h1, h2, h3, h4, tr');
    blocks.forEach(function (el) {
      const txt = (el.textContent || '').replace(/\u00A0/g, ' ').trim();
      if (!txt) return;

      // If entire option line (e.g. "A. Hanoi") is bold/underlined, prepend "*"
      const isOpt = /^(?:[A-Z]\s*[.):]|[a-d]\s*[)])\s+/.test(txt);
      if (isOpt && !txt.startsWith('*')) {
        // Check if option letter or whole option is styled
        const styled = el.querySelector('strong, b, u, mark');
        if (styled) {
          const styledTxt = (styled.textContent || '').trim();
          // Prefix * if >= 45% of line is highlighted OR the option prefix like "A." is specifically bolded
          if (styledTxt.length >= Math.min(txt.length * 0.45, 10) || /^[A-Z]\s*[.):]?$/.test(styledTxt)) {
            lines.push('*' + txt);
            return;
          }
        }
      }
      // Handle inline bolded options inside a paragraph: split children if multiple options in one <p>
      if (!isOpt && nodeHasHighlight(el) && /\b[B-Z]\s*[.):]\s+/.test(txt)) {
        let rebuilt = '';
        el.childNodes.forEach(function (ch) {
          const t = (ch.textContent || '').replace(/\u00A0/g, ' ');
          if (ch.nodeType === 1 && nodeHasHighlight(ch) && /^\s*[A-Z]\s*[.):]/.test(t.trim())) {
            rebuilt += ' *' + t.trim() + ' ';
          } else {
            rebuilt += t;
          }
        });
        lines.push(rebuilt.trim());
        return;
      }
      lines.push(txt);
    });
    return lines.join('\n');
  }

  async function readDocx(file) {
    const mammoth = await ensureMammoth();
    const ab = await file.arrayBuffer();
    if (typeof mammoth.convertToHtml === 'function') {
      const htmlRes = await mammoth.convertToHtml({ arrayBuffer: ab });
      const marked = docxHtmlToMarkedText(htmlRes.value);
      if (marked.trim()) return marked;
    }
    const rawRes = await mammoth.extractRawText({ arrayBuffer: ab });
    return rawRes.value || '';
  }

  async function readPdf(file, onProgress) {
    const pdfjs = await ensurePdfJs();
    const ab = await file.arrayBuffer();
    const pdf = await pdfjs.getDocument({ data: ab }).promise;
    const chunks = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      let pageText = '';
      let lastY = null;
      let lastXEnd = null;

      content.items.forEach(function (item) {
        const y = item.transform ? item.transform[5] : null;
        const x = item.transform ? item.transform[4] : null;
        const w = item.width || 0;
        const str = item.str || '';
        if (lastY !== null && y !== null && Math.abs(y - lastY) > 4.2) {
          pageText += '\n';
          lastXEnd = null;
        } else if (lastXEnd !== null && x !== null && x - lastXEnd > 2.5 && pageText && !pageText.endsWith(' ') && !str.startsWith(' ')) {
          pageText += ' ';
        }
        pageText += str;
        if (item.hasEOL) {
          pageText += '\n';
          lastXEnd = null;
        } else if (x !== null) {
          lastXEnd = x + w;
        }
        lastY = y;
      });

      chunks.push(pageText);
      if (onProgress) onProgress(i, pdf.numPages);
    }
    return chunks.join('\n\n');
  }

  /* ==================== PARSER v4 CORE ==================== */
  const RE_Q_CAU = /^(?:Câu|Question)\s*(\d+)\s*[:.)\]]?\s*(.*)$/i;
  const RE_Q_NUM = /^(\d{1,4})\s*[.):\]]\s+(\S.*)$/;
  const RE_ANSWER_SINGLE = /^(?:[Đđ]áp\s*án(?:\s+đúng)?|Answer(?:\s+key)?)\s*[:.=\-]?\s*([A-Z])\b/i;
  const RE_EXPLAIN = /^(?:Giải\s*thích|Hướng\s*dẫn(?:\s+giải)?|Explanation|Note)\s*[:.\-]\s*(.+)$/i;
  const RE_OPTION_START = /^(\*)?\s*(?:\(([A-Za-z])\)|([A-Za-z])\s*[.):])\s+([\s\S]+)$/;
  const RE_TF_LINE = /^(\*(?:[ĐđSsTtFf])?)?\s*([a-d])\s*([).])\s*(?:(?:\[(Đúng|đúng|Sai|sai|Đ|đ|S|s|True|true|False|false|T|t|F|f)\]|(\*(?:Đúng|đúng|Sai|sai|Đ|đ|S|s|True|true|False|false|T|t|F|f))(?=\s))\s*)?([\s\S]+)$/;
  const RE_KEY_HEADER = /^(?:(?:BẢNG\s+)?ĐÁP\s+ÁN(?:\s+THAM\s+KHẢO|\s+CHI\s+TIẾT)?|ANSWER\s+KEY)\s*:?$/i;

  function splitInlineOptions(line) {
    // Splits lines like "A. Hanoi   B. Da Nang   *C. HCM   D. Hue"
    // or "Question text? A. Opt1 B. Opt2"
    const s = String(line || '').trim();
    if (!s) return [];

    // First separate leading question stem from "*A." / "A." if on same line
    let working = s;
    const out = [];
    const stemMatch = working.match(/^([\s\S]{3,}?)\s+((?:\*)?\s*(?:\(A\)|A\s*[.):])\s+[\s\S]+)$/i);
    if (stemMatch && !/^(\*)?\s*(?:\([A-Z]\)|[A-Z]\s*[.):])\s+/i.test(stemMatch[1])) {
      out.push(stemMatch[1].trim());
      working = stemMatch[2].trim();
    }

    // Split multiple options packed on one line (requires >= 2 spaces OR sentence/word boundary before B-Z option marker)
    const parts = working.split(/(?:\s{2,}|(?<=[^\s])\s+)(?=(?:\*)?\s*(?:\([B-Z]\)|[B-Z]\s*[.):])\s+)/);
    if (parts.length > 1) {
      parts.forEach(function (p) {
        if (p.trim()) out.push(p.trim());
      });
      return out;
    }

    out.push(working);
    return out;
  }

  /** Extract end-of-file answer key table e.g. "1A 2B 3.C 4-D" */
  function extractAnswerKeyMap(lines) {
    const map = {};
    let keyStartIdx = -1;

    for (let i = lines.length - 1; i >= 0; i--) {
      const ln = lines[i].trim();
      if (RE_KEY_HEADER.test(ln)) {
        keyStartIdx = i;
        break;
      }
      // Also detect dense answer pairs near bottom without header
      const pairs = ln.match(/\b\d{1,4}\s*[.:\-]?\s*[A-Z]\b/g);
      if (pairs && pairs.length >= 3 && pairs.join(' ').length >= ln.length * 0.55) {
        keyStartIdx = i;
      } else if (keyStartIdx !== -1) {
        break;
      }
    }

    if (keyStartIdx === -1) return { map: map, bodyLines: lines };

    for (let j = keyStartIdx; j < lines.length; j++) {
      const re = /\b(\d{1,4})\s*[.:\-]?\s*([A-Z])\b/g;
      let m;
      while ((m = re.exec(lines[j])) !== null) {
        map[parseInt(m[1], 10)] = m[2].toUpperCase();
      }
    }
    if (!Object.keys(map).length) return { map: map, bodyLines: lines };
    return {
      map: map,
      bodyLines: lines.slice(0, keyStartIdx)
    };
  }

  function parseBlock(block, keyMap) {
    const lines = block.lines;
    if (!lines.length) return null;

    // Expand inline options across all lines
    const expanded = [];
    lines.forEach(function (ln) {
      splitInlineOptions(ln).forEach(function (sub) { expanded.push(sub); });
    });

    const questionParts = [];
    const options = [];
    const tfItems = [];
    const explainParts = [];
    let correctLetter = null;
    let mode = 'stem'; // 'stem' | 'option' | 'tf' | 'explain'

    for (let i = 0; i < expanded.length; i++) {
      const line = expanded[i];

      const expM = line.match(RE_EXPLAIN);
      if (expM) {
        explainParts.push(expM[1].trim());
        mode = 'explain';
        continue;
      }

      const tfAnsLine = line.match(/^(?:[Đđ]áp\s*án(?:\s+đúng)?|Answer(?:\s+key)?)\s*[:.=\-]\s*(.+)$/i);
      if (tfAnsLine && tfItems.length >= 2) {
        const body = tfAnsLine[1];
        const pairRe = /\b([a-d])\s*[).:\-]?\s*(Đúng|Sai|Đ|S|True|False|T|F)(?![A-Za-zÀ-ỹ])/gi;
        let pm;
        let matchedPairs = 0;
        while ((pm = pairRe.exec(body)) !== null) {
          const lKey = pm[1].toLowerCase();
          const val = pm[2].toUpperCase();
          const isTrue = val === 'Đ' || val === 'ĐÚNG' || val === 'T' || val === 'TRUE';
          const item = tfItems.find(function (it) { return it.letter === lKey; });
          if (item) { item.answer = isTrue; matchedPairs++; }
        }
        if (matchedPairs > 0) {
          mode = 'answer';
          continue;
        }
      }

      const ansM = line.match(RE_ANSWER_SINGLE);
      if (ansM) {
        correctLetter = ansM[1].toUpperCase();
        mode = 'answer';
        continue;
      }

      // Check True/False 4-statement item (lowercase a-d only so *A. MCQ options are never mis-parsed as TF)
      const tfM = line.match(RE_TF_LINE);
      const hasExplicitTfMarker = tfM && Boolean((tfM[1] && tfM[1].length > 1) || tfM[4] || tfM[5]);
      if (tfM && options.length === 0 && (hasExplicitTfMarker || tfM[3] === ')')) {
        const cleanMarker = (tfM[4] || tfM[5] || tfM[1] || '').replace(/^\*/, '').toUpperCase();
        let tfAns = null;
        if (cleanMarker === 'Đ' || cleanMarker === 'ĐÚNG' || cleanMarker === 'T' || cleanMarker === 'TRUE') tfAns = true;
        else if (cleanMarker === 'S' || cleanMarker === 'SAI' || cleanMarker === 'F' || cleanMarker === 'FALSE') tfAns = false;
        tfItems.push({
          letter: tfM[2].toLowerCase(),
          text: tfM[6].trim(),
          answer: tfAns
        });
        mode = 'tf';
        continue;
      }

      const optM = line.match(RE_OPTION_START);
      if (optM) {
        const letter = (optM[2] || optM[3]).toUpperCase();
        // Avoid mis-parsing lowercase continuation sentence unless valid option sequence
        const isUppercaseMarker = /[A-Z]/.test(optM[2] || optM[3]);
        if (isUppercaseMarker || options.length > 0 || letter === 'A') {
          const postStar = /^\*\s*/.test(optM[4]);
          const isCorrect = Boolean(optM[1]) || postStar;
          const content = optM[4].replace(/^\*\s*/, '').trim();
          const exIdx = options.findIndex(function (o) { return o.letter === letter; });
          if (exIdx >= 0) {
            if (isCorrect) options[exIdx].isCorrect = true;
            if (content.length > options[exIdx].content.length) options[exIdx].content = content;
          } else {
            options.push({ letter: letter, content: content, isCorrect: isCorrect });
          }
          mode = 'option';
          continue;
        }
      }

      // Multi-line continuation! Append to previous option, TF item, or explanation instead of corrupting question stem
      if (mode === 'option' && options.length) {
        options[options.length - 1].content += ' ' + line;
      } else if (mode === 'tf' && tfItems.length) {
        tfItems[tfItems.length - 1].text += ' ' + line;
      } else if (mode === 'explain') {
        explainParts.push(line);
      } else {
        questionParts.push(line);
      }
    }

    // Handle 2025 THPT True/False 4-statement question
    if (tfItems.length >= 2 && options.length < 2) {
      const validTf = tfItems.every(function (it) { return it.answer !== null; });
      return {
        type: 'tf4',
        questionText: questionParts.join(' ').replace(/\s+/g, ' ').trim() || '(Câu hỏi Đúng/Sai)',
        statements: tfItems,
        options: tfItems.map(function (it) { return it.text; }),
        letters: tfItems.map(function (it) { return it.letter + ')'; }),
        correctBool: tfItems.map(function (it) { return it.answer; }),
        correctIndex: validTf ? 0 : -1,
        explanation: explainParts.join(' ').trim()
      };
    }

    if (options.length < 2) return null;

    options.sort(function (a, b) { return a.letter.charCodeAt(0) - b.letter.charCodeAt(0); });
    let correctIndex = options.findIndex(function (o) { return o.isCorrect; });
    if (correctIndex === -1 && correctLetter) {
      correctIndex = options.findIndex(function (o) { return o.letter === correctLetter; });
    }
    if (correctIndex === -1 && block.num && keyMap[block.num]) {
      const mapped = keyMap[block.num];
      correctIndex = options.findIndex(function (o) { return o.letter === mapped; });
    }

    return {
      type: 'mcq',
      questionText: questionParts.join(' ').replace(/\s+/g, ' ').trim() || '(Không có nội dung)',
      options: options.map(function (o) { return o.content; }),
      letters: options.map(function (o) { return o.letter; }),
      correctIndex: correctIndex,
      explanation: explainParts.join(' ').trim()
    };
  }

  function parseQuestions(rawText) {
    if (!rawText || !String(rawText).trim()) return [];
    let text = String(rawText).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').replace(/\u00A0/g, ' ');

    // Split inline "Câu 2:" / "Question 2:"
    text = text.replace(/([^\n])\s+(?=(?:Câu|Question)\s*\d+\s*[:.)\]]?(?=\s|\S))/gi, '$1\n');

    const rawLines = text.split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
    const extracted = extractAnswerKeyMap(rawLines);
    const lines = extracted.bodyLines;
    const keyMap = extracted.map;

    const blocks = [];
    let cur = null;
    let lastHadOptions = false;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const cauM = line.match(RE_Q_CAU);
      if (cauM) {
        if (cur) blocks.push(cur);
        cur = { num: parseInt(cauM[1], 10), lines: cauM[2] ? [cauM[2].trim()] : [] };
        lastHadOptions = false;
        continue;
      }

      const numM = line.match(RE_Q_NUM);
      // Guard against splitting numbered lists inside question stems (only start new block if !cur, or previous block already has options, or sequential number)
      if (numM) {
        const n = parseInt(numM[1], 10);
        const isSequential = cur && cur.num && n === cur.num + 1 && lastHadOptions;
        const looksLikeQuestion = !cur || lastHadOptions || isSequential || (n === 1 && blocks.length === 0);
        if (looksLikeQuestion) {
          if (cur) blocks.push(cur);
          cur = { num: n, lines: [numM[2].trim()] };
          lastHadOptions = false;
          continue;
        }
      }

      if (cur) {
        cur.lines.push(line);
        if (RE_OPTION_START.test(line) || RE_TF_LINE.test(line) || /\b[A-D]\s*[.):]\s+/.test(line)) {
          lastHadOptions = true;
        }
      }
    }
    if (cur) blocks.push(cur);

    const questions = [];
    for (let b = 0; b < blocks.length; b++) {
      const q = parseBlock(blocks[b], keyMap);
      if (q) questions.push(q);
    }
    return questions;
  }

  async function extractTextFromFile(file, onProgress) {
    if (!file) throw new Error('Vui lòng chọn file đề thi trước.');
    if (file.size > 20 * 1024 * 1024) throw new Error('Tệp vượt quá giới hạn 20 MB.');
    const name = file.name.toLowerCase();
    if (name.endsWith('.docx')) return readDocx(file);
    if (name.endsWith('.pdf')) return readPdf(file, onProgress);
    if (name.endsWith('.json')) {
      const txt = await file.text();
      return txt;
    }
    return file.text();
  }

  function parseInput(rawText) {
    const trimmed = String(rawText || '').trim();
    if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
      try {
        const data = JSON.parse(trimmed);
        const arr = Array.isArray(data) ? data : (Array.isArray(data.questions) ? data.questions : []);
        if (arr.length) {
          return arr.map(function (q) {
            return {
              type: q.type === 'tf4' ? 'tf4' : 'mcq',
              questionText: String(q.questionText || q.question || '').trim(),
              options: Array.isArray(q.options) ? q.options.map(String) : [],
              letters: Array.isArray(q.letters) ? q.letters : [],
              correctBool: Array.isArray(q.correctBool) ? q.correctBool : undefined,
              correctIndex: typeof q.correctIndex === 'number' ? q.correctIndex : -1,
              explanation: q.explanation ? String(q.explanation) : ''
            };
          }).filter(function (q) { return q.questionText && q.options.length >= 2; });
        }
      } catch (e) {}
    }
    return parseQuestions(rawText);
  }

  root.TracNghiem = root.TracNghiem || {};
  root.TracNghiem.Parser = {
    parseQuestions: parseInput,
    parseTextQuestions: parseQuestions,
    extractTextFromFile: extractTextFromFile,
    splitInlineOptions: splitInlineOptions,
    docxHtmlToMarkedText: docxHtmlToMarkedText
  };
})(window);
