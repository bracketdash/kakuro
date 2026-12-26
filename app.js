/* Kakuro: the page. The rules and the solver live in solver.js; play.js has the moves, hints, Auto and saving. */
(() => {
  "use strict";
  const S = window.KakuroSolver;
  const MAX_MS = 4000; // past this, the solver gives up rather than freeze the page

  const $ = (id) => document.getElementById(id);
  const boardEl = $("board"), padEl = $("pad"), toolsEl = $("tools");
  const acrossIn = $("across"), downIn = $("down");

  let tool = "paint"; // what a tap does in Set up: "paint" squares, or pick one for its "sums"

  /** A fresh board: the top row and left column black, the rest white. */
  function empty(n) {
    const white = new Array(n * n).fill(0);
    for (let r = 1; r < n; r++) for (let c = 1; c < n; c++) white[r * n + c] = 1;
    return { size: n, white, across: new Array(n * n).fill(0), down: new Array(n * n).fill(0) };
  }

  const runs = (p) => S.runs(p.size, p.white, p.across, p.down);

  /** The runs that start at black square i: { across, down }, each a run or null. */
  function headsAt(p, i) {
    const out = { across: null, down: null };
    for (const r of runs(p)) if (r.head === i) out[r.dir] = r;
    return out;
  }

  /** Squares whose digits break a rule on sight: twice in a run, or a full run that adds up wrong. */
  function wrongDigits(p, marks) {
    const bad = new Set();
    for (const r of runs(p)) {
      const got = r.cells.map((i) => marks[i]);
      r.cells.forEach((i, k) => { if (got[k] && got.indexOf(got[k]) !== got.lastIndexOf(got[k])) bad.add(i); });
      if (r.sum && got.every(Boolean) && got.reduce((a, b) => a + b, 0) !== r.sum) r.cells.forEach((i) => bad.add(i));
    }
    return bad;
  }

  /* ---------- the board ---------- */

  let squares = [];
  let builtFor = 0;

  function build(n) {
    if (builtFor === n) return;
    builtFor = n;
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
  }

  function draw(page) {
    const { size: n, white, across, down } = page.puzzle, { setup } = page;
    build(n);
    const bad = new Set(S.clashes(n, white, across, down));
    const wrong = setup ? new Set() : wrongDigits(page.puzzle, page.marks);
    const heads = new Map();
    for (const r of runs(page.puzzle)) if (r.head >= 0) heads.set(r.head, { ...(heads.get(r.head) || {}), [r.dir]: r });
    squares.forEach((el, i) => {
      const w = !!white[i], h = heads.get(i) || {}, v = w && !setup ? page.marks[i] : 0;
      const notes = w && !v && !setup ? page.notes[i] : 0;
      const r = Math.floor(i / n) + 1, c = (i % n) + 1;
      el.classList.toggle("white", w);
      el.classList.toggle("black", !w);
      el.classList.toggle("head", !w && !!(h.across || h.down));
      el.classList.toggle("is-selected", (setup ? tool === "sums" : w) && i === page.selected);
      el.classList.toggle("is-new", page.latest.has(i));
      el.classList.toggle("is-mine", !!v && !page.by[i]);
      el.classList.toggle("is-error", bad.has(i));
      el.classList.toggle("is-wrong", wrong.has(i));
      const digit = el.querySelector(".digit");
      if (notes) digit.innerHTML = `<span class="notes">${[1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => notes & (1 << d)).map((d) => `<i>${d}</i>`).join("")}</span>`;
      else digit.textContent = v || "";
      el.querySelector(".ac").textContent = !w && h.across && across[i] ? across[i] : "";
      el.querySelector(".dn").textContent = !w && h.down && down[i] ? down[i] : "";
      el.tabIndex = i === page.selected ? 0 : -1;
      let what;
      if (w) what = v ? `${v}${page.by[i] ? ", from the answer" : ""}` : setup ? "white" : notes ? "empty, with notes" : "empty";
      else {
        const parts = [];
        if (h.across) parts.push(`across ${across[i] || "no sum yet"}`);
        if (h.down) parts.push(`down ${down[i] || "no sum yet"}`);
        what = parts.length ? `black, ${parts.join(", ")}` : "black";
      }
      el.setAttribute("aria-label", `Row ${r}, column ${c}: ${what}`);
    });
    toolsEl.querySelectorAll("[data-tool]").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.tool === tool)));
    drawSums(page);
  }

  /** The sum fields: for the selected black square, the runs it heads. */
  function drawSums(page) {
    $("sums").hidden = tool !== "sums";
    if (tool !== "sums" || !page.setup) return;
    const p = page.puzzle, i = page.selected, n = p.size;
    const h = p.white[i] ? {} : headsAt(p, i);
    const tooLong = (run) => !!run && run.cells.length > 9; // more squares than there are digits: no sum works
    for (const [input, dir] of [[acrossIn, "across"], [downIn, "down"]]) {
      const run = h[dir];
      input.disabled = !run;
      const v = run ? p[dir][i] : 0;
      if (document.activeElement !== input) input.value = v ? v : "";
      const [lo, hi] = run ? S.range(run.cells.length) : [0, 0];
      input.placeholder = !run ? "" : tooLong(run) ? "Too long" : `${lo} to ${hi}`;
      input.classList.toggle("is-invalid", !!(run && v && (v < lo || v > hi)));
    }
    $("sums-hint").textContent = tooLong(h.across) || tooLong(h.down)
      ? "A run can't be longer than 9 squares. Paint one of them black."
      : h.across || h.down ? `Sums for the black square at row ${Math.floor(i / n) + 1}, column ${(i % n) + 1}.`
      : "Tap a black square that starts a run.";
  }

  /** Put a digit in square i (0 to empty it), or a note. */
  function put(page, i, v) {
    if (page.setup || !page.puzzle.white[i]) return;
    if (page.noting && v) page.note(i, v);
    else page.mark([[i, v]]);
  }

  const page = window.PuzzlePage({
    key: "kakuro",
    most: 9,
    things: "numbers",
    none: "No answer fits these sums.",
    how: {
      play: "Tap a white square, then a number.",
      setup: "Paint the black squares, then fill in their sums.",
    },
    read(s) {
      if (!S.SIZES.includes(s.size)) return null;
      const N = s.size * s.size;
      const list = (x, ok) => Array.isArray(x) && x.length === N && x.every(ok);
      if (!list(s.white, (v) => v === 0 || v === 1)) return empty(s.size);
      const sum = (v) => Number.isInteger(v) && v >= 0 && v <= 45;
      const across = list(s.across, sum) ? s.across.slice() : new Array(N).fill(0);
      const down = list(s.down, sum) ? s.down.slice() : new Array(N).fill(0);
      s.white.forEach((w, i) => { if (w) { across[i] = 0; down[i] = 0; } }); // a white square has no sums
      return { size: s.size, white: s.white.slice(), across, down };
    },
    random: (size = 8, last) => S.parse(Playset.random.another(KakuroPuzzles[size], last && last.size === size ? S.write(last) : null)),
    clear: (p) => empty(p.size),
    blank: (p) => ![...p.across, ...p.down].some(Boolean),
    resize(p, n) {
      const out = empty(n), old = p.size; // new rows and columns start white
      for (let r = 0; r < Math.min(n, old); r++) for (let c = 0; c < Math.min(n, old); c++) {
        for (const name of ["white", "across", "down"]) out[name][r * n + c] = p[name][r * old + c];
      }
      return out;
    },
    count: (p) => p.white.length,
    solve: (p) => S.solveAll(p.size, p.white, p.across, p.down, 2, MAX_MS),
    next(p, marks, answer) {
      const s = S.next(p.size, p.white, p.across, p.down, marks, answer);
      return s && { got: [[s.i, s.v]], words: `Row ${Math.floor(s.i / p.size) + 1}, column ${(s.i % p.size) + 1} is ${s.v}. ${s.why || "This one is harder to see."}` };
    },
    full: (p, marks) => p.white.every((w, i) => !w || marks[i]),
    finished: (p, marks) => p.white.every((w, i) => !w || marks[i]) && S.check(p.size, p.white, p.across, p.down, marks),
    name: (i, v, p) => `The ${v} at row ${Math.floor(i / p.size) + 1}, column ${(i % p.size) + 1}`,
    focus: (i) => { if (boardEl.contains(document.activeElement)) squares[i].focus(); },
    draw,
    key(e, page) {
      if (/^[1-9]$/.test(e.key)) put(page, page.selected, +e.key);
      else if (e.key === "Backspace" || e.key === "Delete" || e.key === "0") put(page, page.selected, 0);
    },
  });

  /* ---------- events ---------- */

  boardEl.addEventListener("click", (e) => {
    const sq = e.target.closest(".sq");
    if (!sq) return;
    const i = +sq.dataset.i, p = page.puzzle;
    page.selected = i;
    if (page.setup && tool === "paint") {
      const white = p.white.slice(), across = p.across.slice(), down = p.down.slice();
      white[i] = white[i] ? 0 : 1;
      across[i] = 0; down[i] = 0;
      page.change({ ...p, white, across, down });
      return;
    }
    draw(page);
    // Straight to the first sum this square needs.
    if (page.setup && !p.white[i]) {
      const first = !acrossIn.disabled ? acrossIn : !downIn.disabled ? downIn : null;
      if (first && e.detail !== 0) first.focus({ preventScroll: true });
    }
  });

  for (const [input, dir] of [[acrossIn, "across"], [downIn, "down"]]) {
    input.addEventListener("input", () => {
      const v = Math.max(0, Math.min(45, Math.floor(Number(input.value)) || 0));
      const list = page.puzzle[dir].slice();
      list[page.selected] = v;
      page.change({ ...page.puzzle, [dir]: list });
    });
  }

  toolsEl.addEventListener("click", (e) => {
    const b = e.target.closest("[data-tool]");
    if (!b) return;
    tool = b.dataset.tool;
    draw(page);
  });

  for (let n = 1; n <= 9; n++) padEl.insertAdjacentHTML("beforeend", `<button type="button" class="ps-key" data-n="${n}">${n}</button>`);
  padEl.insertAdjacentHTML("beforeend", '<button type="button" class="ps-key" data-n="0" aria-label="Erase"><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg></button>');
  padEl.addEventListener("click", (e) => {
    const k = e.target.closest(".ps-key");
    if (k) put(page, page.selected, +k.dataset.n);
  });
  window.KakuroApp = page;
})();
