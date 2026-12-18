(function () {
  "use strict";

  var PUZZLES = window.TYPE_AND_GRID_PUZZLES || [];
  var STORAGE_KEY = "type_and_grid_demo_v1";
  var STARTING_HINTS = 3;
  var BONUS_PER_HINT = 8;

  var state = {
    theme: "pressAndLoom",
    boardIdx: 0,
    progressById: {},
    wheelOrder: [],
    selectedNodeIndices: [],
    isDragging: false,
    didDragAcross: false,
    pointerPos: null,
    selectedWordKey: null,
    flashingCells: {},
    activeSheet: null,
    feedbackMsg: null,
    feedbackTimer: null,
    toastTimer: null,
    timerHandle: null,
    hasInteracted: false,
    invalidKeyTyped: false
  };

  var els = {
    puzzleSwitcher: document.getElementById("puzzleSwitcher"),
    themeToggleBtn: document.getElementById("themeToggleBtn"),
    themeToggleLabel: document.getElementById("themeToggleLabel"),
    racePreviewBtn: document.getElementById("racePreviewBtn"),
    menuStampBtn: document.getElementById("menuStampBtn"),
    menuHelpBtn: document.getElementById("menuHelpBtn"),
    wheelRuleCue: document.getElementById("wheelRuleCue"),
    stampTitle: document.getElementById("stampTitle"),
    stampNumber: document.getElementById("stampNumber"),
    timerClock: document.getElementById("timerClock"),
    timerPar: document.getElementById("timerPar"),
    streakNum: document.getElementById("streakNum"),
    metaLeft: document.getElementById("metaLeft"),
    metaRight: document.getElementById("metaRight"),
    gridViewport: document.getElementById("gridViewport"),
    crosswordGrid: document.getElementById("crosswordGrid"),
    stageToast: document.getElementById("stageToast"),
    bonusBtn: document.getElementById("bonusBtn"),
    bonusBtnCount: document.getElementById("bonusBtnCount"),
    bonusDots: document.getElementById("bonusDots"),
    previewPill: document.getElementById("previewPill"),
    previewText: document.getElementById("previewText"),
    hintBtn: document.getElementById("hintBtn"),
    hintBtnCount: document.getElementById("hintBtnCount"),
    letterWheel: document.getElementById("letterWheel"),
    wheelDialSvg: document.getElementById("wheelDialSvg"),
    wheelRibbonSvg: document.getElementById("wheelRibbonSvg"),
    ribbonLine: document.getElementById("ribbonLine"),
    shuffleHubBtn: document.getElementById("shuffleHubBtn"),
    wheelNodes: document.getElementById("wheelNodes"),
    sheetBackdrop: document.getElementById("sheetBackdrop"),
    menuSheet: document.getElementById("menuSheet"),
    bonusSheet: document.getElementById("bonusSheet"),
    resultSheet: document.getElementById("resultSheet"),
    menuBoardList: document.getElementById("menuBoardList"),
    restartBoardBtn: document.getElementById("restartBoardBtn"),
    bonusProgressBox: document.getElementById("bonusProgressBox"),
    bonusWordChips: document.getElementById("bonusWordChips"),
    posterKicker: document.getElementById("posterKicker"),
    posterDate: document.getElementById("posterDate"),
    posterNumber: document.getElementById("posterNumber"),
    posterSubtitle: document.getElementById("posterSubtitle"),
    posterSilhouette: document.getElementById("posterSilhouette"),
    posterTime: document.getElementById("posterTime"),
    posterParBadge: document.getElementById("posterParBadge"),
    posterPar: document.getElementById("posterPar"),
    posterWords: document.getElementById("posterWords"),
    posterHints: document.getElementById("posterHints"),
    posterBonus: document.getElementById("posterBonus"),
    posterStatusTag: document.getElementById("posterStatusTag"),
    copyShareBtn: document.getElementById("copyShareBtn"),
    nextBoardBtn: document.getElementById("nextBoardBtn"),
    copyFeedback: document.getElementById("copyFeedback")
  };

  function pad2(n) {
    return n < 10 ? "0" + n : String(n);
  }

  function formatClock(sec) {
    var s = Math.max(0, Math.floor(sec));
    return pad2(Math.floor(s / 60)) + ":" + pad2(s % 60);
  }

  function formatShort(sec) {
    var s = Math.max(0, Math.floor(sec));
    return Math.floor(s / 60) + ":" + pad2(s % 60);
  }

  function currentBoard() {
    return PUZZLES[state.boardIdx];
  }

  function getProgress(boardId) {
    if (!state.progressById[boardId]) {
      state.progressById[boardId] = {
        found: [],
        bonus: [],
        hintedCells: [],
        hintsRemaining: STARTING_HINTS,
        hintsUsed: 0,
        elapsed: 0,
        completed: false
      };
    }
    return state.progressById[boardId];
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        theme: state.theme,
        boardIdx: state.boardIdx,
        progressById: state.progressById
      }));
    } catch (e) {
      // Ignore storage quota / private mode errors
    }
  }

  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      var parsed = JSON.parse(raw);
      if (parsed.theme === "pressAndLoom" || parsed.theme === "cobaltTamed") {
        state.theme = parsed.theme;
      }
      // Always restore Daily #001 on page reload so visitors land on Today's Daily
      state.boardIdx = 0;
      if (parsed.progressById && typeof parsed.progressById === "object") {
        state.progressById = parsed.progressById;
      }
    } catch (e) {
      // Ignore parse errors
    }
  }

  function cellKey(r, c) {
    return r + "," + c;
  }

  function getBoardCells(board) {
    var map = {};
    for (var i = 0; i < board.words.length; i++) {
      var w = board.words[i];
      for (var k = 0; k < w.text.length; k++) {
        var r = w.dir === "V" ? w.row + k : w.row;
        var c = w.dir === "H" ? w.col + k : w.col;
        var key = cellKey(r, c);
        if (!map[key]) {
          map[key] = { row: r, col: c, letter: w.text[k], words: [] };
        }
        map[key].words.push(w);
      }
    }
    return map;
  }

  function isCellSolved(board, prog, key) {
    var cells = getBoardCells(board);
    var cell = cells[key];
    if (!cell) return false;
    for (var i = 0; i < cell.words.length; i++) {
      if (prog.found.indexOf(cell.words[i].text) !== -1) return true;
    }
    return false;
  }

  function applyTheme(themeName) {
    state.theme = themeName;
    document.documentElement.setAttribute("data-theme", themeName);
    els.themeToggleLabel.textContent = themeName === "pressAndLoom" ? "VERMILION PRESS" : "COBALT TAMED";
    var cards = document.querySelectorAll("[data-theme-choice]");
    for (var i = 0; i < cards.length; i++) {
      var c = cards[i];
      c.classList.toggle("is-selected", c.getAttribute("data-theme-choice") === themeName);
    }
    saveState();
  }

  function buildTickDial() {
    var svg = els.wheelDialSvg;
    var ns = "http://www.w3.org/2000/svg";
    svg.innerHTML = "";
    var cx = 120;
    var cy = 120;
    var r = 116;

    var outer = document.createElementNS(ns, "circle");
    outer.setAttribute("cx", String(cx));
    outer.setAttribute("cy", String(cy));
    outer.setAttribute("r", String(r));
    outer.setAttribute("fill", "#18181B");
    outer.setAttribute("stroke", "#3A3834");
    outer.setAttribute("stroke-width", "1.5");
    svg.appendChild(outer);

    for (var i = 0; i < 72; i++) {
      var angle = (i * 2 * Math.PI) / 72;
      var major = i % 6 === 0;
      var r1 = r - 4 - (major ? 6 : 3.5);
      var r2 = r - 3;
      var line = document.createElementNS(ns, "line");
      line.setAttribute("x1", (cx + r1 * Math.cos(angle)).toFixed(2));
      line.setAttribute("y1", (cy + r1 * Math.sin(angle)).toFixed(2));
      line.setAttribute("x2", (cx + r2 * Math.cos(angle)).toFixed(2));
      line.setAttribute("y2", (cy + r2 * Math.sin(angle)).toFixed(2));
      line.setAttribute("stroke", major ? "#A9A49A" : "#4E4B45");
      line.setAttribute("stroke-width", major ? "1.6" : "1");
      svg.appendChild(line);
    }
  }

  function computeNodePositions(count, wheelSize) {
    var cx = wheelSize / 2;
    var cy = wheelSize / 2;
    var radius = wheelSize * 0.345;
    var pts = [];
    for (var i = 0; i < count; i++) {
      var angle = -Math.PI / 2 + (i * 2 * Math.PI) / count;
      pts.push({
        x: cx + radius * Math.cos(angle),
        y: cy + radius * Math.sin(angle)
      });
    }
    return pts;
  }

  function renderTopSwitcher() {
    els.puzzleSwitcher.innerHTML = "";
    for (var i = 0; i < PUZZLES.length; i++) {
      (function (idx) {
        var b = PUZZLES[idx];
        var prog = getProgress(b.id);
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "puzzle-tab" + (idx === state.boardIdx ? " is-active" : "") + (prog.completed ? " is-solved" : "");
        btn.textContent = b.badge + " · " + b.title;
        btn.addEventListener("click", function () {
          selectBoard(idx);
        });
        els.puzzleSwitcher.appendChild(btn);
      })(i);
    }
  }

  function renderHeaderAndMeta() {
    var b = currentBoard();
    var prog = getProgress(b.id);
    els.stampTitle.textContent = b.stampTitle;
    els.stampNumber.textContent = b.stampNumber;
    els.timerClock.textContent = formatClock(prog.elapsed);
    els.timerPar.textContent = "/" + formatShort(b.parSeconds);

    var solvedCount = 0;
    for (var i = 0; i < PUZZLES.length; i++) {
      if (getProgress(PUZZLES[i].id).completed) solvedCount++;
    }
    els.streakNum.textContent = String(solvedCount);

    els.metaLeft.textContent = b.title + " · " + b.difficulty;
    els.metaRight.textContent = "FOUND " + prog.found.length + "/" + b.words.length + " · +" + prog.bonus.length + " BONUS";

    els.bonusBtnCount.textContent = String(prog.bonus.length);
    els.hintBtnCount.textContent = String(prog.hintsRemaining);

    var dots = els.bonusDots.querySelectorAll(".b-dot");
    var mod = prog.bonus.length % BONUS_PER_HINT;
    var filledDots = Math.floor((mod / BONUS_PER_HINT) * dots.length);
    for (var d = 0; d < dots.length; d++) {
      dots[d].classList.toggle("is-filled", d < filledDots);
    }
    if (els.wheelRuleCue) {
      var counts = {};
      var repeats = [];
      for (var wl = 0; wl < b.wheelLetters.length; wl++) {
        var ch = b.wheelLetters[wl];
        counts[ch] = (counts[ch] || 0) + 1;
        if (counts[ch] === 2) repeats.push(ch);
      }
      els.wheelRuleCue.textContent = repeats.length
        ? "Wheel letters can repeat (" + repeats.join(", ") + " appears twice — use each tile once per word)."
        : "Use each letter tile on the wheel once per word.";
    }
  }

  function renderGrid() {
    var b = currentBoard();
    var prog = getProgress(b.id);
    var cellMap = getBoardCells(b);
    var rect = els.gridViewport.getBoundingClientRect();
    var availW = Math.max(180, rect.width - 8);
    var availH = Math.max(160, rect.height - 26);
    var gapRatio = 0.13;
    var pad = 6;
    var cellSize = Math.floor(Math.max(
      18,
      Math.min(
        (availW - pad) / (b.gridCols + (b.gridCols - 1) * gapRatio),
        (availH - pad) / (b.gridRows + (b.gridRows - 1) * gapRatio),
        44
      )
    ));
    var gap = Math.max(2, Math.round(cellSize * gapRatio));
    var totalW = b.gridCols * cellSize + (b.gridCols - 1) * gap;
    var totalH = b.gridRows * cellSize + (b.gridRows - 1) * gap;

    els.crosswordGrid.style.width = totalW + "px";
    els.crosswordGrid.style.height = totalH + "px";
    els.crosswordGrid.innerHTML = "";

    var selectedWordObj = null;
    if (state.selectedWordKey) {
      for (var wIdx = 0; wIdx < b.words.length; wIdx++) {
        var ww = b.words[wIdx];
        if (ww.text + "_" + ww.dir === state.selectedWordKey) {
          selectedWordObj = ww;
          break;
        }
      }
    }

    var selectedCells = {};
    if (selectedWordObj) {
      for (var k = 0; k < selectedWordObj.text.length; k++) {
        var sr = selectedWordObj.dir === "V" ? selectedWordObj.row + k : selectedWordObj.row;
        var sc = selectedWordObj.dir === "H" ? selectedWordObj.col + k : selectedWordObj.col;
        selectedCells[cellKey(sr, sc)] = true;
      }
    }

    var keys = Object.keys(cellMap);
    for (var i = 0; i < keys.length; i++) {
      (function (key) {
        var cell = cellMap[key];
        var solved = isCellSolved(b, prog, key);
        var hinted = prog.hintedCells.indexOf(key) !== -1;
        var flashing = !!state.flashingCells[key];

        var tile = document.createElement("button");
        tile.type = "button";
        tile.className = "grid-tile";
        if (flashing) {
          tile.classList.add("is-flash");
          if (hinted && !solved) tile.classList.add("has-hint-dot");
        } else if (solved) {
          tile.classList.add("is-solved");
        } else if (hinted) {
          tile.classList.add("is-hinted");
        } else {
          tile.classList.add("is-unsolved");
        }

        if (selectedCells[key]) {
          tile.classList.add("is-selected");
        }

        tile.style.width = cellSize + "px";
        tile.style.height = cellSize + "px";
        tile.style.left = (cell.col * (cellSize + gap)) + "px";
        tile.style.top = (cell.row * (cellSize + gap)) + "px";
        tile.style.fontSize = Math.round(cellSize * 0.56) + "px";
        tile.textContent = (solved || hinted || flashing) ? cell.letter : "";
        tile.setAttribute("aria-label", (solved || hinted) ? cell.letter : "Empty letter cell");

        tile.addEventListener("click", function () {
          handleCellTap(cell);
        });

        els.crosswordGrid.appendChild(tile);
      })(keys[i]);
    }
  }

  function handleCellTap(cell) {
    if (!cell.words.length) return;
    var chosen = cell.words[0];
    if (cell.words.length > 1 && state.selectedWordKey === cell.words[0].text + "_" + cell.words[0].dir) {
      chosen = cell.words[1];
    }
    state.selectedWordKey = chosen.text + "_" + chosen.dir;
    var prog = getProgress(currentBoard().id);
    var isFound = prog.found.indexOf(chosen.text) !== -1;
    var dirLabel = chosen.dir === "H" ? "ACROSS" : "DOWN";
    showToast(isFound ? ("SOLVED · " + chosen.text + " (" + dirLabel + ")") : (chosen.text.length + " LETTERS · " + dirLabel), false);
    renderGrid();
  }

  function showToast(text, chartreuse) {
    clearTimeout(state.toastTimer);
    els.stageToast.textContent = text;
    els.stageToast.classList.toggle("is-chartreuse", !!chartreuse);
    els.stageToast.classList.add("is-visible");
    state.toastTimer = setTimeout(function () {
      els.stageToast.classList.remove("is-visible");
    }, 2200);
  }

  function renderPreview() {
    var word = currentSelectionWord();
    els.previewPill.classList.remove("is-spelling", "is-message");
    if (word.length > 0) {
      els.previewPill.classList.add("is-spelling");
      els.previewText.textContent = word.split("").join(" ");
    } else if (state.feedbackMsg) {
      els.previewPill.classList.add("is-message");
      els.previewText.textContent = state.feedbackMsg;
    } else {
      els.previewText.textContent = "SWIPE TO SPELL";
    }
  }

  function triggerPreviewFeedback(msg, animClass) {
    clearTimeout(state.feedbackTimer);
    state.feedbackMsg = msg;
    renderPreview();
    els.previewPill.classList.remove("is-shake", "is-pulse");
    void els.previewPill.offsetWidth;
    if (animClass) els.previewPill.classList.add(animClass);
    state.feedbackTimer = setTimeout(function () {
      state.feedbackMsg = null;
      els.previewPill.classList.remove("is-shake", "is-pulse");
      renderPreview();
    }, 1150);
  }

  function currentSelectionWord() {
    var out = "";
    for (var i = 0; i < state.selectedNodeIndices.length; i++) {
      out += state.wheelOrder[state.selectedNodeIndices[i]];
    }
    return out;
  }

  function renderWheel() {
    var size = els.letterWheel.clientWidth || 240;
    var pts = computeNodePositions(state.wheelOrder.length, size);
    els.wheelNodes.innerHTML = "";
    for (var i = 0; i < state.wheelOrder.length; i++) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "letter-node" + (state.selectedNodeIndices.indexOf(i) !== -1 ? " is-active" : "");
      btn.textContent = state.wheelOrder[i];
      btn.style.left = pts[i].x.toFixed(1) + "px";
      btn.style.top = pts[i].y.toFixed(1) + "px";
      btn.setAttribute("data-node-idx", String(i));
      btn.setAttribute("aria-label", "Letter " + state.wheelOrder[i]);
      els.wheelNodes.appendChild(btn);
    }
    renderRibbon();
  }

  function renderRibbon() {
    var size = els.letterWheel.clientWidth || 240;
    var scale = 240 / size;
    var pts = computeNodePositions(state.wheelOrder.length, size);
    var coords = [];
    for (var i = 0; i < state.selectedNodeIndices.length; i++) {
      var p = pts[state.selectedNodeIndices[i]];
      if (p) coords.push((p.x * scale).toFixed(1) + "," + (p.y * scale).toFixed(1));
    }
    if (state.isDragging && state.pointerPos && coords.length > 0) {
      coords.push((state.pointerPos.x * scale).toFixed(1) + "," + (state.pointerPos.y * scale).toFixed(1));
    }
    els.ribbonLine.setAttribute("points", coords.join(" "));
  }

  function updateWheelActiveClasses() {
    var nodes = els.wheelNodes.querySelectorAll(".letter-node");
    for (var i = 0; i < nodes.length; i++) {
      var idx = Number(nodes[i].getAttribute("data-node-idx"));
      nodes[i].classList.toggle("is-active", state.selectedNodeIndices.indexOf(idx) !== -1);
    }
    renderRibbon();
    renderPreview();
  }

  function findHitNode(localX, localY) {
    var size = els.letterWheel.clientWidth || 240;
    var pts = computeNodePositions(state.wheelOrder.length, size);
    var hitRadius = size * 0.135;
    for (var i = 0; i < pts.length; i++) {
      var dx = localX - pts[i].x;
      var dy = localY - pts[i].y;
      if (Math.sqrt(dx * dx + dy * dy) <= hitRadius) {
        return i;
      }
    }
    return -1;
  }

  function flashWordCells(wordObj) {
    var keys = [];
    for (var k = 0; k < wordObj.text.length; k++) {
      var r = wordObj.dir === "V" ? wordObj.row + k : wordObj.row;
      var c = wordObj.dir === "H" ? wordObj.col + k : wordObj.col;
      var key = cellKey(r, c);
      state.flashingCells[key] = true;
      keys.push(key);
    }
    renderGrid();
    setTimeout(function () {
      for (var i = 0; i < keys.length; i++) {
        delete state.flashingCells[keys[i]];
      }
      renderGrid();
    }, 650);
  }

  function flashSingleCell(key) {
    state.flashingCells[key] = true;
    renderGrid();
    setTimeout(function () {
      delete state.flashingCells[key];
      renderGrid();
    }, 650);
  }

  function submitSelection() {
    var word = currentSelectionWord();
    state.selectedNodeIndices = [];
    state.isDragging = false;
    state.pointerPos = null;
    updateWheelActiveClasses();

    if (!word) return;
    if (word.length < 3) {
      triggerPreviewFeedback("3+ LETTERS", "is-shake");
      return;
    }

    var b = currentBoard();
    var prog = getProgress(b.id);
    state.hasInteracted = true;

    var targetWord = null;
    for (var i = 0; i < b.words.length; i++) {
      if (b.words[i].text === word) {
        targetWord = b.words[i];
        break;
      }
    }

    if (targetWord) {
      if (prog.found.indexOf(word) !== -1) {
        triggerPreviewFeedback("ALREADY FOUND", "is-pulse");
        flashWordCells(targetWord);
        return;
      }
      prog.found.push(word);
      state.selectedWordKey = targetWord.text + "_" + targetWord.dir;
      flashWordCells(targetWord);

      if (prog.found.length === b.words.length && !prog.completed) {
        prog.completed = true;
        showToast("BOARD CLEARED · " + formatShort(prog.elapsed), true);
        setTimeout(function () {
          openSheet("result");
        }, 720);
      } else {
        showToast("FOUND · " + word, false);
      }
      renderHeaderAndMeta();
      renderTopSwitcher();
      saveState();
      return;
    }

    if (b.bonusWords.indexOf(word) !== -1) {
      if (prog.bonus.indexOf(word) !== -1) {
        triggerPreviewFeedback("ALREADY FOUND", "is-pulse");
        return;
      }
      prog.bonus.push(word);
      if (prog.bonus.length % BONUS_PER_HINT === 0) {
        prog.hintsRemaining += 1;
        showToast("+BONUS · " + word + "  ·  +1 HINT", true);
      } else {
        showToast("+BONUS · " + word, false);
      }
      renderHeaderAndMeta();
      saveState();
      return;
    }

    triggerPreviewFeedback("NOT A WORD", "is-shake");
  }

  function shuffleWheel() {
    state.selectedNodeIndices = [];
    var arr = state.wheelOrder.slice();
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    state.wheelOrder = arr;
    els.shuffleHubBtn.classList.add("is-spinning");
    setTimeout(function () {
      els.shuffleHubBtn.classList.remove("is-spinning");
    }, 220);
    renderWheel();
    renderPreview();
  }

  function useHint() {
    var b = currentBoard();
    var prog = getProgress(b.id);
    if (prog.completed) {
      openSheet("result");
      return;
    }
    if (prog.hintsRemaining <= 0) {
      triggerPreviewFeedback("NO HINTS · FIND " + BONUS_PER_HINT + " BONUS", "is-shake");
      return;
    }

    state.hasInteracted = true;
    var cellMap = getBoardCells(b);
    var candidateKey = null;

    // Prioritize selected word if it has an unrevealed cell
    if (state.selectedWordKey) {
      for (var wIdx = 0; wIdx < b.words.length; wIdx++) {
        var ww = b.words[wIdx];
        if (ww.text + "_" + ww.dir === state.selectedWordKey && prog.found.indexOf(ww.text) === -1) {
          for (var k = 0; k < ww.text.length; k++) {
            var sr = ww.dir === "V" ? ww.row + k : ww.row;
            var sc = ww.dir === "H" ? ww.col + k : ww.col;
            var sk = cellKey(sr, sc);
            if (!isCellSolved(b, prog, sk) && prog.hintedCells.indexOf(sk) === -1) {
              candidateKey = sk;
              break;
            }
          }
        }
      }
    }

    if (!candidateKey) {
      var keys = Object.keys(cellMap);
      var unrevealed = [];
      for (var i = 0; i < keys.length; i++) {
        var ky = keys[i];
        if (!isCellSolved(b, prog, ky) && prog.hintedCells.indexOf(ky) === -1) {
          unrevealed.push(ky);
        }
      }
      if (!unrevealed.length) {
        showToast("ALL LETTERS REVEALED", false);
        return;
      }
      candidateKey = unrevealed[Math.floor(Math.random() * unrevealed.length)];
    }

    prog.hintsRemaining -= 1;
    prog.hintsUsed += 1;
    prog.hintedCells.push(candidateKey);

    // Auto-complete any word whose cells are now all revealed
    for (var wi = 0; wi < b.words.length; wi++) {
      var wordObj = b.words[wi];
      if (prog.found.indexOf(wordObj.text) !== -1) continue;
      var allRevealed = true;
      for (var ci = 0; ci < wordObj.text.length; ci++) {
        var wr = wordObj.dir === "V" ? wordObj.row + ci : wordObj.row;
        var wc = wordObj.dir === "H" ? wordObj.col + ci : wordObj.col;
        var wk = cellKey(wr, wc);
        if (!isCellSolved(b, prog, wk) && prog.hintedCells.indexOf(wk) === -1) {
          allRevealed = false;
          break;
        }
      }
      if (allRevealed) {
        prog.found.push(wordObj.text);
      }
    }

    flashSingleCell(candidateKey);
    showToast("HINT REVEALED · " + cellMap[candidateKey].letter, true);

    if (prog.found.length === b.words.length && !prog.completed) {
      prog.completed = true;
      setTimeout(function () {
        openSheet("result");
      }, 720);
    }

    renderHeaderAndMeta();
    renderTopSwitcher();
    saveState();
  }

  function selectBoard(idx) {
    state.boardIdx = idx;
    var b = currentBoard();
    state.wheelOrder = b.wheelLetters.split("");
    state.selectedNodeIndices = [];
    state.selectedWordKey = null;
    state.flashingCells = {};
    state.feedbackMsg = null;
    closeSheet();
    renderAll();
    saveState();
  }

  function restartCurrentBoard() {
    if (!window.confirm("Restart this board? Your progress and timer for this board will reset.")) {
      return;
    }
    var b = currentBoard();
    state.progressById[b.id] = {
      found: [],
      bonus: [],
      hintedCells: [],
      hintsRemaining: STARTING_HINTS,
      hintsUsed: 0,
      elapsed: 0,
      completed: false
    };
    state.selectedNodeIndices = [];
    state.selectedWordKey = null;
    state.flashingCells = {};
    closeSheet();
    renderAll();
    showToast("BOARD RESTARTED", false);
    saveState();
  }

  function openSheet(name) {
    state.activeSheet = name;
    els.sheetBackdrop.hidden = false;
    els.menuSheet.hidden = name !== "menu";
    els.bonusSheet.hidden = name !== "bonus";
    els.resultSheet.hidden = name !== "result";

    if (name === "menu") renderMenuSheet();
    if (name === "bonus") renderBonusSheet();
    if (name === "result") renderResultSheet();
  }

  function closeSheet() {
    state.activeSheet = null;
    els.sheetBackdrop.hidden = true;
    els.menuSheet.hidden = true;
    els.bonusSheet.hidden = true;
    els.resultSheet.hidden = true;
  }

  function renderMenuSheet() {
    els.menuBoardList.innerHTML = "";
    for (var i = 0; i < PUZZLES.length; i++) {
      (function (idx) {
        var b = PUZZLES[idx];
        var prog = getProgress(b.id);
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "board-row" + (idx === state.boardIdx ? " is-current" : "");
        var statusText = prog.completed ? ("SOLVED · " + formatShort(prog.elapsed)) : (prog.found.length + "/" + b.words.length + " WORDS");
        btn.innerHTML =
          "<div>" +
            "<div class='board-row-title'>" + b.stampTitle + " " + b.stampNumber + " · " + b.title + "</div>" +
            "<div class='board-row-sub'>" + b.difficulty + " · PAR " + formatShort(b.parSeconds) + " · " + b.wheelLetters.length + " LETTERS</div>" +
          "</div>" +
          "<span class='board-row-status" + (prog.completed ? " is-done" : "") + "'>" + statusText + "</span>";
        btn.addEventListener("click", function () {
          selectBoard(idx);
        });
        els.menuBoardList.appendChild(btn);
      })(i);
    }
    applyTheme(state.theme);
  }

  function renderBonusSheet() {
    var prog = getProgress(currentBoard().id);
    var mod = prog.bonus.length % BONUS_PER_HINT;
    els.bonusProgressBox.textContent = mod + " / " + BONUS_PER_HINT + " TOWARD NEXT +1 HINT · " + prog.bonus.length + " TOTAL";
    els.bonusWordChips.innerHTML = "";
    if (!prog.bonus.length) {
      var empty = document.createElement("div");
      empty.className = "bonus-empty";
      empty.textContent = "No bonus words yet. Extra 3+ letter words show up here.";
      els.bonusWordChips.appendChild(empty);
      return;
    }
    var sorted = prog.bonus.slice().sort();
    for (var i = 0; i < sorted.length; i++) {
      var chip = document.createElement("span");
      chip.className = "bonus-chip";
      chip.textContent = sorted[i];
      els.bonusWordChips.appendChild(chip);
    }
  }

  function buildSilhouetteMatrix(board) {
    var grid = [];
    for (var r = 0; r < board.gridRows; r++) {
      var row = [];
      for (var c = 0; c < board.gridCols; c++) row.push(0);
      grid.push(row);
    }
    var cellMap = getBoardCells(board);
    var keys = Object.keys(cellMap).sort();
    for (var i = 0; i < keys.length; i++) {
      var cell = cellMap[keys[i]];
      var n = i + 1;
      grid[cell.row][cell.col] = (n % 7 === 3) ? 2 : ((n % 11 === 5) ? 3 : 1);
    }
    return grid;
  }

  function renderResultSheet() {
    var b = currentBoard();
    var prog = getProgress(b.id);
    els.posterKicker.textContent = "TYPE & GRID · " + (b.mode === "daily" ? "DAILY" : "PRACTICE");
    els.posterDate.textContent = b.dateText;
    els.posterNumber.textContent = b.stampNumber;
    els.posterSubtitle.innerHTML = (b.mode === "daily" ? "DAILY" : b.difficulty) + "<br>CROSS<br>WORD";
    els.posterTime.textContent = formatShort(prog.elapsed);
    els.posterPar.textContent = formatShort(b.parSeconds);
    els.posterWords.textContent = prog.found.length + "/" + b.words.length;
    els.posterHints.textContent = String(prog.hintsUsed);
    els.posterBonus.textContent = String(prog.bonus.length);
    els.posterStatusTag.textContent = prog.completed ? "SPOILER-FREE CARD" : "IN-PROGRESS PREVIEW";

    var underPar = prog.elapsed <= b.parSeconds;
    els.posterParBadge.textContent = prog.completed ? (underPar ? "UNDER PAR" : "OVER PAR") : "IN PROGRESS";
    els.posterParBadge.classList.toggle("is-over", prog.completed && !underPar);

    var matrix = buildSilhouetteMatrix(b);
    els.posterSilhouette.style.gridTemplateColumns = "repeat(" + b.gridCols + ", 10px)";
    els.posterSilhouette.innerHTML = "";
    for (var r = 0; r < matrix.length; r++) {
      for (var c = 0; c < matrix[r].length; c++) {
        var sq = document.createElement("div");
        sq.className = "sil-cell sil-" + matrix[r][c];
        els.posterSilhouette.appendChild(sq);
      }
    }
    if (els.copyShareBtn) {
      els.copyShareBtn.disabled = !prog.completed;
      els.copyShareBtn.textContent = prog.completed ? "SHARE / COPY RACE CARD" : "SOLVE BOARD TO SHARE";
    }
    els.copyFeedback.textContent = prog.completed ? "" : "Finish all words on this board to unlock your spoiler-free Race Card.";
  }

  function buildShareText() {
    var b = currentBoard();
    var prog = getProgress(b.id);
    var matrix = buildSilhouetteMatrix(b);
    var lines = [];
    for (var r = 0; r < matrix.length; r++) {
      var line = "";
      for (var c = 0; c < matrix[r].length; c++) {
        var v = matrix[r][c];
        line += v === 0 ? "⬜" : (v === 2 ? "🟥" : (v === 3 ? "🟦" : "⬛"));
      }
      lines.push(line);
    }
    var parTag = prog.elapsed <= b.parSeconds ? "UNDER PAR" : "OVER PAR";
    return [
      "TYPE & GRID · " + b.stampTitle + " " + b.stampNumber + " (" + b.title + ")",
      "⏱ " + formatShort(prog.elapsed) + " (Par " + formatShort(b.parSeconds) + " · " + parTag + ")",
      "Words " + prog.found.length + "/" + b.words.length + " · Hints " + prog.hintsUsed + " · Bonus +" + prog.bonus.length,
      "",
      lines.join("\n"),
      "",
      "Beat my time: https://josephpaguirigandesign.github.io/type-and-grid-demo/"
    ].join("\n");
  }

  function copyShareCard() {
    var b = currentBoard();
    var prog = getProgress(b.id);
    if (!prog.completed) {
      els.copyFeedback.textContent = "SOLVE THE BOARD FIRST TO SHARE YOUR RACE CARD";
      return;
    }
    var text = buildShareText();
    if (navigator.share) {
      navigator.share({ title: "Type & Grid Race Card", text: text }).then(function () {
        els.copyFeedback.textContent = "SHARED SPOILER-FREE RACE CARD ✓";
      }).catch(function (err) {
        if (err && err.name === "AbortError") return;
        copyToClipboard(text);
      });
    } else {
      copyToClipboard(text);
    }
  }

  function copyToClipboard(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        els.copyFeedback.textContent = "COPIED SPOILER-FREE RACE CARD ✓";
      }).catch(function () {
        fallbackCopy(text);
      });
    } else {
      fallbackCopy(text);
    }
  }

  function fallbackCopy(text) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      els.copyFeedback.textContent = "COPIED SPOILER-FREE RACE CARD ✓";
    } catch (e) {
      els.copyFeedback.textContent = "COPY READY — SELECT TO SHARE";
    }
    document.body.removeChild(ta);
  }

  function bindWheelEvents() {
    var wheel = els.letterWheel;

    wheel.addEventListener("pointerdown", function (ev) {
      if (ev.target && ev.target.closest && ev.target.closest("#shuffleHubBtn")) return;
      var rect = wheel.getBoundingClientRect();
      var x = ev.clientX - rect.left;
      var y = ev.clientY - rect.top;
      var hit = findHitNode(x, y);
      if (hit === -1) return;

      ev.preventDefault();
      state.hasInteracted = true;
      state.isDragging = true;
      state.didDragAcross = false;
      state.pointerPos = { x: x, y: y };

      if (wheel.setPointerCapture) {
        try { wheel.setPointerCapture(ev.pointerId); } catch (e) {}
      }

      var existingPos = state.selectedNodeIndices.indexOf(hit);
      if (existingPos === -1) {
        state.selectedNodeIndices.push(hit);
      } else if (existingPos === state.selectedNodeIndices.length - 1) {
        // Tapping last active letter undoes it on pointerup if no drag happened
        state.pendingUndoLast = true;
      }
      updateWheelActiveClasses();
    });

    wheel.addEventListener("pointermove", function (ev) {
      if (!state.isDragging) return;
      var rect = wheel.getBoundingClientRect();
      var x = ev.clientX - rect.left;
      var y = ev.clientY - rect.top;
      state.pointerPos = { x: x, y: y };

      var hit = findHitNode(x, y);
      if (hit !== -1) {
        var len = state.selectedNodeIndices.length;
        if (len >= 2 && state.selectedNodeIndices[len - 2] === hit) {
          // Drag back to previous node to undo
          state.selectedNodeIndices.pop();
          state.didDragAcross = true;
          state.pendingUndoLast = false;
          updateWheelActiveClasses();
          return;
        }
        if (state.selectedNodeIndices.indexOf(hit) === -1) {
          state.selectedNodeIndices.push(hit);
          state.didDragAcross = true;
          state.pendingUndoLast = false;
          updateWheelActiveClasses();
          return;
        }
      }
      renderRibbon();
    });

    function finishPointer() {
      if (!state.isDragging) return;
      state.isDragging = false;
      state.pointerPos = null;
      if (state.didDragAcross) {
        state.didDragAcross = false;
        state.pendingUndoLast = false;
        submitSelection();
      } else if (state.pendingUndoLast) {
        state.pendingUndoLast = false;
        state.selectedNodeIndices.pop();
        updateWheelActiveClasses();
      } else {
        // Tap-to-spell mode: keep letters selected until user taps preview pill or presses Enter
        renderRibbon();
      }
    }

    wheel.addEventListener("pointerup", finishPointer);
    wheel.addEventListener("pointercancel", finishPointer);
  }

  function bindKeyboard() {
    document.addEventListener("keydown", function (ev) {
      if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
      if (ev.key === "Escape") {
        if (state.activeSheet) {
          closeSheet();
        } else if (state.selectedNodeIndices.length || state.invalidKeyTyped) {
          state.selectedNodeIndices = [];
          state.invalidKeyTyped = false;
          updateWheelActiveClasses();
        }
        return;
      }
      if (state.activeSheet) return;

      if (ev.key === "Enter") {
        if (state.invalidKeyTyped) {
          ev.preventDefault();
          state.selectedNodeIndices = [];
          state.invalidKeyTyped = false;
          updateWheelActiveClasses();
          triggerPreviewFeedback("LETTER NOT ON WHEEL", "is-shake");
          return;
        }
        if (state.selectedNodeIndices.length) {
          ev.preventDefault();
          submitSelection();
        }
        return;
      }
      if (ev.key === "Backspace") {
        if (state.invalidKeyTyped) {
          ev.preventDefault();
          state.invalidKeyTyped = false;
          renderPreview();
          return;
        }
        if (state.selectedNodeIndices.length) {
          ev.preventDefault();
          state.selectedNodeIndices.pop();
          updateWheelActiveClasses();
        }
        return;
      }
      if (ev.key === " ") {
        ev.preventDefault();
        state.invalidKeyTyped = false;
        shuffleWheel();
        return;
      }
      if (ev.key.length === 1 && ((ev.key >= "a" && ev.key <= "z") || (ev.key >= "A" && ev.key <= "Z"))) {
        var ch = ev.key.toUpperCase();
        var matched = false;
        var existsOnWheel = state.wheelOrder.indexOf(ch) !== -1;
        for (var i = 0; i < state.wheelOrder.length; i++) {
          if (state.wheelOrder[i] === ch && state.selectedNodeIndices.indexOf(i) === -1) {
            state.hasInteracted = true;
            state.selectedNodeIndices.push(i);
            updateWheelActiveClasses();
            matched = true;
            break;
          }
        }
        if (!matched) {
          state.invalidKeyTyped = true;
          triggerPreviewFeedback(existsOnWheel ? ('NO MORE "' + ch + '" ON WHEEL') : ('"' + ch + '" NOT ON WHEEL'), "is-shake");
        }
      }
    });
  }

  function startTimerLoop() {
    if (state.timerHandle) clearInterval(state.timerHandle);
    state.timerHandle = setInterval(function () {
      var b = currentBoard();
      var prog = getProgress(b.id);
      if (!prog.completed && !state.activeSheet && state.hasInteracted) {
        prog.elapsed += 1;
        els.timerClock.textContent = formatClock(prog.elapsed);
      }
    }, 1000);
  }

  function renderAll() {
    renderTopSwitcher();
    renderHeaderAndMeta();
    renderGrid();
    renderWheel();
    renderPreview();
  }

  function init() {
    if (!PUZZLES.length) return;
    loadState();
    buildTickDial();
    applyTheme(state.theme);
    state.wheelOrder = currentBoard().wheelLetters.split("");

    function syncTopbarHeight() {
      var tb = document.querySelector(".demo-topbar");
      if (tb) {
        document.documentElement.style.setProperty("--topbar-h", tb.offsetHeight + "px");
      }
    }
    syncTopbarHeight();
    window.addEventListener("resize", syncTopbarHeight);
    els.menuStampBtn.addEventListener("click", function () { openSheet("menu"); });
    if (els.menuHelpBtn) {
      els.menuHelpBtn.addEventListener("click", function () { openSheet("menu"); });
    }
    els.crosswordGrid.addEventListener("click", function () {
      if (getProgress(currentBoard().id).completed) {
        openSheet("result");
      }
    });
    els.bonusBtn.addEventListener("click", function () { openSheet("bonus"); });
    els.racePreviewBtn.addEventListener("click", function () { openSheet("result"); });
    els.hintBtn.addEventListener("click", useHint);
    els.shuffleHubBtn.addEventListener("click", shuffleWheel);
    els.previewPill.addEventListener("click", function () {
      if (state.selectedNodeIndices.length > 0) submitSelection();
    });
    els.themeToggleBtn.addEventListener("click", function () {
      applyTheme(state.theme === "pressAndLoom" ? "cobaltTamed" : "pressAndLoom");
    });
    els.restartBoardBtn.addEventListener("click", restartCurrentBoard);
    els.copyShareBtn.addEventListener("click", copyShareCard);
    els.nextBoardBtn.addEventListener("click", function () {
      selectBoard((state.boardIdx + 1) % PUZZLES.length);
    });

    var closeBtns = document.querySelectorAll("[data-close-sheet]");
    for (var i = 0; i < closeBtns.length; i++) {
      closeBtns[i].addEventListener("click", closeSheet);
    }
    els.sheetBackdrop.addEventListener("click", function (ev) {
      if (ev.target === els.sheetBackdrop) closeSheet();
    });

    var themeChoices = document.querySelectorAll("[data-theme-choice]");
    for (var t = 0; t < themeChoices.length; t++) {
      (function (btn) {
        btn.addEventListener("click", function () {
          applyTheme(btn.getAttribute("data-theme-choice"));
        });
      })(themeChoices[t]);
    }

    bindWheelEvents();
    bindKeyboard();
    startTimerLoop();

    if (window.ResizeObserver) {
      var ro = new ResizeObserver(function () {
        renderGrid();
        renderWheel();
      });
      ro.observe(els.gridViewport);
      ro.observe(els.letterWheel);
    } else {
      window.addEventListener("resize", function () {
        renderGrid();
        renderWheel();
      });
    }

    renderAll();
  }

  init();
})();
