'use strict';
// 코네트: 규칙과 컴퓨터 (화면 없음). 전역 LOGIC_KN + module.exports
// 8x8 판에 검은 돌(1)과 흰 돌(2)이 바둑판 무늬로 가득 차 있다. 검은 돌이 먼저.
// 시작: 검은 쪽이 자기 돌 하나(가운데 두 개·모서리 두 개 중)를 치우고, 흰 쪽이 그 빈칸 옆의 자기 돌 하나를 치운다.
// 그다음부터 자기 돌로 바로 옆의 상대 돌을 뛰어넘어 그 바로 뒤 빈칸에 내려앉는다(상대 돌은 잡힘).
// 같은 방향으로 이어서 또 뛰어넘을 수 있고(몇 번에서 멈춰도 됨), 방향을 바꾸지는 못한다. 더 못 움직이는 쪽이 진다.
const LOGIC_KN = (() => {
  const N = 8, CELLS = 64, B = 1, W = 2;
  const other = (p) => 3 - p;
  const idx = (r, c) => r * N + c;
  const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const OPEN_BLACK = [idx(3, 3), idx(4, 4), idx(0, 0), idx(7, 7)];

  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  function newGame() {
    const board = new Array(CELLS);
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) board[idx(r, c)] = (r + c) % 2 === 0 ? B : W;
    return { board, turn: B, phase: 0, removed: -1, last: null, winner: 0 };
  }
  // 시험용: 글자 8줄('x' 검정, 'o' 흰, '.' 빈칸)로 중반 판을 만든다
  function fromRows(rows, turn) {
    const board = rows.join('').split('').map((ch) => (ch === 'x' ? B : ch === 'o' ? W : 0));
    return { board, turn, phase: 2, removed: -1, last: null, winner: 0 };
  }

  function jumpsFor(board, p) {
    const out = [], q = other(p);
    for (let i = 0; i < CELLS; i++) {
      if (board[i] !== p) continue;
      const r = (i / N) | 0, c = i % N;
      for (let d = 0; d < 4; d++) {
        const dr = DIRS[d][0], dc = DIRS[d][1], caps = [];
        for (let k = 1; ; k++) {
          const er = r + dr * (2 * k - 1), ec = c + dc * (2 * k - 1), lr = r + dr * 2 * k, lc = c + dc * 2 * k;
          if (lr < 0 || lc < 0 || lr >= N || lc >= N) break;
          const e = idx(er, ec), l = idx(lr, lc);
          if (board[e] !== q || board[l] !== 0) break;
          caps.push(e);
          out.push({ t: 'j', from: i, to: l, caps: caps.slice() });
        }
      }
    }
    return out;
  }
  function countJumps(board, p) {          // 평가용: 움직일 수 있는 방법 수만 센다
    let n = 0; const q = other(p);
    for (let i = 0; i < CELLS; i++) {
      if (board[i] !== p) continue;
      const r = (i / N) | 0, c = i % N;
      for (let d = 0; d < 4; d++) {
        const dr = DIRS[d][0], dc = DIRS[d][1];
        for (let k = 1; ; k++) {
          const er = r + dr * (2 * k - 1), ec = c + dc * (2 * k - 1), lr = r + dr * 2 * k, lc = c + dc * 2 * k;
          if (lr < 0 || lc < 0 || lr >= N || lc >= N) break;
          if (board[idx(er, ec)] !== q || board[idx(lr, lc)] !== 0) break;
          n++;
        }
      }
    }
    return n;
  }

  // 지금 차례가 둘 수 있는 수 전부
  function moves(st) {
    if (st.winner) return [];
    if (st.phase === 0) return OPEN_BLACK.map((at) => ({ t: 'o', at }));
    if (st.phase === 1) {
      const r = (st.removed / N) | 0, c = st.removed % N, out = [];
      DIRS.forEach(([dr, dc]) => { const a = r + dr, b = c + dc; if (a >= 0 && b >= 0 && a < N && b < N && st.board[idx(a, b)] === W) out.push({ t: 'o', at: idx(a, b) }); });
      return out;
    }
    return jumpsFor(st.board, st.turn);
  }
  function sameMove(a, b) { return a.t === b.t && (a.t === 'o' ? a.at === b.at : a.from === b.from && a.to === b.to); }
  function legal(st, m) { return moves(st).find((x) => sameMove(x, m)) || null; }

  // 수를 둔 새 상태를 돌려준다 (원래 상태는 그대로)
  function apply(st, m) {
    const board = st.board.slice(), p = st.turn;
    let phase = st.phase, removed = st.removed, last;
    if (m.t === 'o') {
      board[m.at] = 0; last = { open: m.at };
      if (phase === 0) { phase = 1; removed = m.at; } else phase = 2;
    } else {
      board[m.from] = 0; m.caps.forEach((e) => { board[e] = 0; }); board[m.to] = p;
      last = { from: m.from, to: m.to, caps: m.caps.slice() };
    }
    const ns = { board, turn: other(p), phase, removed, last, winner: 0 };
    if (phase === 2 && jumpsFor(board, ns.turn).length === 0) ns.winner = p;   // 다음 차례가 못 움직이면 방금 둔 쪽이 이김
    return ns;
  }
  function count(st, p) { let n = 0; for (let i = 0; i < CELLS; i++) if (st.board[i] === p) n++; return n; }

  // ---------- 컴퓨터 ----------
  const WIN = 10000;
  function negamax(st, depth, a, b) {
    if (st.winner) return -WIN - depth;            // 차례인 쪽이 졌다
    if (st.phase < 2) {                            // 시작(돌 치우기)은 깊이를 안 쓰고 한 칸 더 본다
      let best = -Infinity;
      for (const m of moves(st)) { const v = -negamax(apply(st, m), depth, -b, -a); if (v > best) best = v; if (v > a) a = v; if (a >= b) break; }
      return best;
    }
    if (depth === 0) return countJumps(st.board, st.turn) - countJumps(st.board, other(st.turn));
    const ms = moves(st);
    if (!ms.length) return -WIN - depth;
    let best = -Infinity;
    for (const m of ms) {
      const v = -negamax(apply(st, m), depth - 1, -b, -a);
      if (v > best) best = v; if (v > a) a = v; if (a >= b) break;
    }
    return best;
  }
  const DEPTH = { easy: 0, normal: 2, hard: 4 };
  // level: easy(아무 수) normal(두 수 앞을 보고 가끔 실수) hard(네 수 앞)
  function chooseMove(st, level, rnd) {
    const ms = moves(st); if (!ms.length) return null;
    const pick = () => ms[Math.floor(rnd() * ms.length)];
    if (level === 'easy') return pick();
    if (level === 'normal' && rnd() < 0.15) return pick();
    const depth = DEPTH[level] || 2;
    let best = -Infinity, bests = [];
    for (const m of ms) {
      const v = -negamax(apply(st, m), depth - 1, -Infinity, Infinity);
      if (v > best) { best = v; bests = [m]; } else if (v === best) bests.push(m);
    }
    return bests[Math.floor(rnd() * bests.length)];
  }

  return { N, CELLS, B, W, other, idx, OPEN_BLACK, rng, newGame, fromRows, moves, legal, apply, count, countJumps, jumpsFor, chooseMove };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = LOGIC_KN;
