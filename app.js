/* Kakuro Solver: the page. The rules and the solver live in solver.js. */
(() => {
  "use strict";
  const S = window.KakuroSolver;
  const STORAGE_KEY = "kakuro";
  const HISTORY_LIMIT = 200;
  const MAX_MS = 4000; // past this, the solver gives up rather than freeze the page

  const $ = (id) => document.getElementById(id);
  const boardEl = $("board");
  const bar = $("bar");
  const said = $("said");
  const note = $("note");
  const sizesEl = $("sizes");
  const modesEl = $("modes");
  const acrossIn = $("across");
  const downIn = $("down");

  /** A fresh board: the top row and left column black, the rest white. */
  function fresh(n) {
    const white = new Array(n * n).fill(0);
    for (let r = 1; r < n; r++) for (let c = 1; c < n; c++) white[r * n + c] = 1;
    return { size: n, white, across: new Array(n * n).fill(0), down: new Array(n * n).fill(0) };
  }

  // `shown` holds the digits of the answer shown a step at a time so far (0 for the rest), or null when it's not being shown that way.
  /** A saved puzzle, or a fresh 8 × 8: whatever comes in, a good state comes out. */
  function normalize(s) {
    const n = s && S.SIZES.includes(s.size) ? s.size : 8;
    const N = n * n;
    const list = (x, ok) => Array.isArray(x) && x.length === N && x.every(ok);
    if (!s || !list(s.white, (v) => v === 0 || v === 1)) return { ...fresh(n), solved: false, shown: null };
    const sum = (v) => Number.isInteger(v) && v >= 0 && v <= 45;
    const across = list(s.across, sum) ? s.across.slice() : new Array(N).fill(0);
    const down = list(s.down, sum) ? s.down.slice() : new Array(N).fill(0);
    // A white square has no sums.
    s.white.forEach((w, i) => { if (w) { across[i] = 0; down[i] = 0; } });
    return { size: n, white: s.white.slice(), across, down, solved: !!s.solved, shown: list(s.shown, (v) => Number.isInteger(v) && v >= 0 && v <= 9) ? s.shown.slice() : null };
  }

  let state = normalize(null);
  let history = Playset.store.history(HISTORY_LIMIT);
  let again = false;   // Auto goes on to another puzzle
  let noteHeight = 0;   // the most the words have needed while Auto works
  let mode = "paint";
  let selected = 0;
  let answer = null;
  let pending = 0;

  function load() {
    const saved = Playset.store.read(STORAGE_KEY);
    if (!saved || typeof saved !== "object") return;
    state = normalize(saved.state);
    again = saved.again === true;
    history = Playset.store.history(HISTORY_LIMIT, saved.history, normalize);
    if (saved.mode === "sums") mode = "sums";
  }

  function save() {
    Playset.store.write(STORAGE_KEY, { state, again, mode, history: history.list }, { shrink: () => history.halve() });
  }

  /** The runs that start at black square i: { across, down }, each a run or null. */
  function headsAt(i) {
    const out = { across: null, down: null };
    for (const r of S.runs(state.size, state.white, state.across, state.down)) if (r.head === i) out[r.dir] = r;
    return out;
  }

  /** Replace the puzzle, keeping the old one for Undo. Any answer goes. */
  function change(next) {
    auto.stop();
    replace(next);
  }

  /** The same, for Auto's own new puzzles. */
  function replace(next) {
    history.push(state);
    state = normalize({ ...next, solved: false, shown: null });
    if (selected >= state.white.length) selected = 0;
    forget();
    update();
  }

  function forget() {
    answer = null;
    latest = null;
    pending++;
    show("");
  }

  /* ---------- the board ---------- */

  let squares = [];
  let builtFor = 0;

  function build() {
    if (builtFor === state.size) return;
    builtFor = state.size;
    const n = state.size;
    boardEl.dataset.size = n;
    boardEl.style.setProperty("--n", n);
    boardEl.textContent = "";
    squares = [];
    for (let i = 0; i < n * n; i++) {
      const el = document.createElement("button");
      el.type = "button";
      el.className = "ps-plain sq";
      el.dataset.i = i;
      el.innerHTML = '<span class="dn"></span><span class="ac"></span><span class="digit"></span>';
      boardEl.appendChild(el);
      squares.push(el);
    }
    sizesEl.querySelectorAll("[data-size]").forEach((b) => b.setAttribute("aria-checked", String(+b.dataset.size === n)));
  }

  function draw() {
    build();
    const { size: n, white, across, down } = state;
    const bad = new Set(S.clashes(n, white, across, down));
    const runs = S.runs(n, white, across, down);
    const heads = new Map();
    for (const r of runs) if (r.head >= 0) heads.set(r.head, { ...(heads.get(r.head) || {}), [r.dir]: r });
    const digits = answer && (state.shown || answer);
    squares.forEach((el, i) => {
      const w = !!white[i], h = heads.get(i) || {};
      const r = Math.floor(i / n) + 1, c = (i % n) + 1;
      el.classList.toggle("white", w);
      el.classList.toggle("black", !w);
      el.classList.toggle("head", !w && !!(h.across || h.down));
      el.classList.toggle("is-selected", mode === "sums" && i === selected);
      el.classList.toggle("is-new", i === latest);
      el.classList.toggle("is-error", bad.has(i));
      el.querySelector(".digit").textContent = (w && digits && digits[i]) || "";
      el.querySelector(".ac").textContent = !w && h.across && across[i] ? across[i] : "";
      el.querySelector(".dn").textContent = !w && h.down && down[i] ? down[i] : "";
      el.tabIndex = i === selected ? 0 : -1;
      let what;
      if (w) what = digits && digits[i] ? `white, ${digits[i]}` : "white";
      else {
        const parts = [];
        if (h.across) parts.push(`across ${across[i] || "no sum yet"}`);
        if (h.down) parts.push(`down ${down[i] || "no sum yet"}`);
        what = parts.length ? `black, ${parts.join(", ")}` : "black";
      }
      el.setAttribute("aria-label", `Row ${r}, column ${c}: ${what}`);
    });
    modesEl.querySelectorAll("[data-mode]").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.mode === mode)));
    drawSums();
    const any = white.some(Boolean);
    $("solve").disabled = !any;
    $("step").disabled = $("solve").disabled || (!!answer && !state.shown); // all of it is up already
    $("undo").disabled = !history.canUndo();
    const f = fresh(n);
    $("clear").disabled = f.white.every((v, i) => v === white[i]) && !across.some(Boolean) && !down.some(Boolean);
  }

  /** The sum fields: for the selected black square, the runs it heads. */
  function drawSums() {
    const box = $("sums"), hint = $("sums-hint");
    box.hidden = mode !== "sums";
    if (mode !== "sums") return;
    const i = selected, n = state.size;
    const h = state.white[i] ? {} : headsAt(i);
    const tooLong = (run) => !!run && run.cells.length > 9; // more squares than there are digits: no sum works
    const fields = [[acrossIn, "across"], [downIn, "down"]];
    for (const [input, dir] of fields) {
      const run = h[dir];
      input.disabled = !run;
      const v = run ? state[dir][i] : 0;
      if (document.activeElement !== input) input.value = v ? v : "";
      const [lo, hi] = run ? S.range(run.cells.length) : [0, 0];
      input.placeholder = !run ? "" : tooLong(run) ? "Too long" : `${lo} to ${hi}`;
      input.classList.toggle("is-invalid", !!(run && v && (v < lo || v > hi)));
    }
    const where = `row ${Math.floor(i / n) + 1}, column ${(i % n) + 1}`;
    hint.textContent = tooLong(h.across) || tooLong(h.down)
      ? "A run can't be longer than 9 squares. Paint one of them black."
      : h.across || h.down ? `Sums for the black square at ${where}.`
      : "Tap a black square that starts a run.";
  }

  function update() {
    draw();
    save();
  }

  function show(how, words) {
    bar.className = "ps-status-bar" + (how ? " " + how : "");
    note.hidden = !words && !auto.on; // (it keeps its place while Auto works, so the buttons below stay put)
    note.textContent = words || "";
    note.style.minHeight = "";
    if (auto.on) note.style.minHeight = `${(noteHeight = Math.max(noteHeight, note.offsetHeight))}px`;
    else noteHeight = 0;
    said.textContent = auto.on && !how ? "" : how === "is-done" ? `Solved. ${words || ""}`.trim() : how === "is-error" ? words || "No answer fits these sums." : words || "";
  }

  let several = false; // whether the answer found is one of several
  let latest = null;   // what the last step showed, to point it out

  /** Show the next step of the answer and how it's known, or after a reload, just the steps shown before. */
  function takeStep(resume) {
    const n = state.size;
    state.shown = state.shown || new Array(state.size * state.size).fill(0);
    latest = null;
    let words = "";
    const s = resume ? null : S.next(n, state.white, state.across, state.down, state.shown, answer);
    if (s) {
      state.shown[s.i] = s.v;
      latest = s.i;
      words = `Row ${Math.floor(s.i / n) + 1}, column ${(s.i % n) + 1} is ${s.v}. ${s.why || "This one is harder to see."}`;
      if (several) words += " (This puzzle has more than one answer. These steps lead to one of them.)";
    }
    if (state.shown.every((v, i) => v || !state.white[i])) {
      state.shown = null;
      state.solved = true;
      show("is-done", words);
    } else show("", words);
    update();
  }

  /**
   * Find the answer and show it all, or with `step`, only its next step ("resume" shows the steps
   * shown before). Undo goes back to what was shown, unless this only brings back what was up (`again`).
   */
  function solve(step = false, again = false) {
    if (!state.white.some(Boolean)) return;
    if (step && answer && state.shown) {
      history.push(normalize(state));
      takeStep();
      return;
    }
    const mine = ++pending;
    show("is-busy");
    setTimeout(() => {
      if (mine !== pending) return;
      const before = answer && !state.shown ? null : normalize(state); // null: all of the answer is up already
      if (!step) state.shown = null;
      latest = null;
      const { size, white, across, down } = state;
      const missing = S.runs(size, white, across, down).filter((r) => !r.sum).length;
      const found = S.solveAll(size, white, across, down, 2, MAX_MS);
      answer = found[0] || null;
      state.solved = !!answer && !found.gaveUp;
      if (found.gaveUp && !answer) show("is-error", "This one was taking too long, so it stopped. Check the sums, or add any that are missing.");
      else if (!answer) show("is-error", "No answer fits these sums.");
      else if (found.length > 1) {
        show("is-done", missing ? `${missing === 1 ? "A run has" : `${missing} runs have`} no sum, so there's more than one answer. Here's one.`
          : "This puzzle has more than one answer. Here's one.");
      } else if (found.gaveUp) show("is-done", "Here's one answer. It ran out of time to check for a second.");
      else show("is-done");
      if (answer && before && !again) history.push(before);
      if (step && answer) {
        several = found.length > 1;
        state.solved = false;
        takeStep(step === "resume");
        return;
      }
      update();
    }, 30);
  }

  /* ---------- playing by itself ---------- */

  const auto = Playset.autoplay($("auto"), {
    rate: () => window.AnimationSpeed?.rate() ?? 1,
    step() {
      if (bar.classList.contains("is-busy")) return 60;
      if (bar.classList.contains("is-error")) return undefined; // the words say what's wrong
      if (answer && !state.shown) return undefined;
      solve(true);
      if (bar.classList.contains("is-busy")) return 60;
      return state.solved ? undefined : 420;
    },
    again: () => again && state.solved,
    restart: random,
    pause: 3000,
    onChange(on) {
      // With nothing to solve, or with it solved already, start on a new one.
      if (on && (![...state.across, ...state.down].some(Boolean) || (answer && !state.shown))) random();
      if (!on) update();
    },
  });

  /** Change to another puzzle; Auto, if it's on, carries on with it. */
  function renew(change) {
    const on = auto.on;
    auto.stop();
    change();
    if (on) auto.start();
  }

  /* ---------- events ---------- */

  boardEl.addEventListener("click", (e) => {
    const sq = e.target.closest(".sq");
    if (!sq) return;
    const i = +sq.dataset.i;
    selected = i;
    if (mode === "paint") {
      const white = state.white.slice(), across = state.across.slice(), down = state.down.slice();
      white[i] = white[i] ? 0 : 1;
      across[i] = 0; down[i] = 0;
      change({ ...state, white, across, down });
    } else {
      draw();
      // Straight to the first sum this square needs.
      if (!state.white[i]) {
        const first = !acrossIn.disabled ? acrossIn : !downIn.disabled ? downIn : null;
        if (first && e.detail !== 0) first.focus({ preventScroll: true });
      }
    }
  });

  for (const [input, dir] of [[acrossIn, "across"], [downIn, "down"]]) {
    input.addEventListener("input", () => {
      const v = Math.max(0, Math.min(45, Math.floor(Number(input.value)) || 0));
      if (state[dir][selected] === v) return;
      const list = state[dir].slice();
      list[selected] = v;
      change({ ...state, [dir]: list });
    });
  }

  modesEl.addEventListener("click", (e) => {
    const b = e.target.closest("[data-mode]");
    if (!b || b.dataset.mode === mode) return;
    mode = b.dataset.mode;
    update();
  });

  $("solve").addEventListener("click", () => { auto.stop(); solve(); });
  $("step").addEventListener("click", () => { auto.stop(); solve(true); });

  sizesEl.addEventListener("click", (e) => {
    const b = e.target.closest("[data-size]");
    const n = b && +b.dataset.size;
    if (!n || n === state.size) return;
    const on = auto.on;
    // What fits on the new board stays; new rows and columns start white.
    const old = state.size, next = fresh(n);
    for (let r = 0; r < Math.min(n, old); r++) for (let c = 0; c < Math.min(n, old); c++) {
      const a = r * old + c, z = r * n + c;
      next.white[z] = state.white[a];
      next.across[z] = state.across[a];
      next.down[z] = state.down[a];
    }
    change(next);
    if (on) { random(); auto.start(); }
  });

  /** Is this the same puzzle, whatever is shown of its answer? */
  const samePuzzle = (a, b) => JSON.stringify({ ...a, solved: 0, shown: 0 }) === JSON.stringify({ ...b, solved: 0, shown: 0 });

  /** After a reload or an Undo: show as much of the answer as was up then. */
  function showAgain() {
    if (state.solved) solve(false, true);
    else if (state.shown) solve("resume", true);
  }

  $("undo").addEventListener("click", () => {
    if (!history.canUndo()) return;
    auto.stop();
    const was = state;
    state = normalize(history.undo());
    if (selected >= state.white.length) selected = 0;
    if (answer && state.shown && samePuzzle(state, was)) { // a step or two back, or the steps from before Solve
      pending++;
      takeStep("resume");
      return;
    }
    forget();
    update();
    showAgain();
  });

  $("clear").addEventListener("click", () => change(fresh(state.size)));

  let lastPuzzle = null;
  function random() {
    const text = Playset.random.another(KakuroPuzzles[state.size], lastPuzzle);
    lastPuzzle = text;
    mode = "sums";
    replace(S.parse(text));
  }
  $("random").addEventListener("click", () => renew(random));
  $("again").addEventListener("change", (e) => { again = e.target.checked; save(); });

  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.matches("input")) return;
    const to = Playset.grid.arrow(selected, e.key, state.size);
    if (to >= 0) {
      e.preventDefault();
      selected = to;
      draw();
      if (boardEl.contains(document.activeElement)) squares[selected].focus();
    }
  });

  load();
  $("again").checked = again;
  draw();
  showAgain();
})();
