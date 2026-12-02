'use strict';
const test = require('node:test');
const assert = require('node:assert');
const L = require('../logic.js');

const rows = (...r) => r;
const EMPTY8 = '........';

test('initial board is a checker pattern with 32 stones each', () => {
  const st = L.newGame();
  assert.strictEqual(L.count(st, L.B), 32); assert.strictEqual(L.count(st, L.W), 32);
  assert.strictEqual(st.board[L.idx(0, 0)], L.B); assert.strictEqual(st.board[L.idx(0, 1)], L.W);
  assert.strictEqual(st.turn, L.B); assert.strictEqual(st.phase, 0);
});

test('opening: black removes one of 4 allowed stones, white removes one next to the hole', () => {
  let st = L.newGame();
  const o1 = L.moves(st);
  assert.deepStrictEqual(o1.map((m) => m.at).sort((a, b) => a - b), [...L.OPEN_BLACK].sort((a, b) => a - b));
  st = L.apply(st, { t: 'o', at: L.idx(0, 0) });
  assert.strictEqual(st.board[L.idx(0, 0)], 0); assert.strictEqual(st.turn, L.W); assert.strictEqual(st.phase, 1);
  const o2 = L.moves(st).map((m) => m.at).sort((a, b) => a - b);
  assert.deepStrictEqual(o2, [L.idx(0, 1), L.idx(1, 0)]);          // 모서리라 옆칸이 둘뿐
  st = L.apply(st, { t: 'o', at: L.idx(1, 0) });
  assert.strictEqual(st.phase, 2); assert.strictEqual(st.turn, L.B);
  assert.strictEqual(L.count(st, L.B), 31); assert.strictEqual(L.count(st, L.W), 31);
  // 가운데 시작이면 옆칸이 넷
  let s2 = L.apply(L.newGame(), { t: 'o', at: L.idx(3, 3) });
  assert.strictEqual(L.moves(s2).length, 4);
});

test('a single jump captures the stone and lands on the empty cell', () => {
  const st = L.fromRows(rows('......xo', EMPTY8, EMPTY8, EMPTY8, EMPTY8, EMPTY8, EMPTY8, EMPTY8), L.B);
  assert.deepStrictEqual(L.moves(st), []);            // 뒤가 판 밖이라 못 뛴다
  const st2 = L.fromRows(rows('xo......', EMPTY8, EMPTY8, EMPTY8, EMPTY8, EMPTY8, EMPTY8, EMPTY8), L.B);
  const ms = L.moves(st2);
  assert.strictEqual(ms.length, 1);
  assert.strictEqual(ms[0].to, L.idx(0, 2)); assert.deepStrictEqual(ms[0].caps, [L.idx(0, 1)]);
  const ns = L.apply(st2, ms[0]);
  assert.strictEqual(ns.board[L.idx(0, 0)], 0); assert.strictEqual(ns.board[L.idx(0, 1)], 0); assert.strictEqual(ns.board[L.idx(0, 2)], L.B);
  assert.strictEqual(ns.turn, L.W);
});

test('multi jump goes straight and may stop after any jump', () => {
  const st = L.fromRows(rows('xo.o.o..', EMPTY8, EMPTY8, EMPTY8, EMPTY8, EMPTY8, EMPTY8, EMPTY8), L.B);
  const ms = L.moves(st).sort((a, b) => a.to - b.to);
  assert.strictEqual(ms.length, 3);
  assert.deepStrictEqual(ms.map((m) => [m.to, m.caps.length]), [[L.idx(0, 2), 1], [L.idx(0, 4), 2], [L.idx(0, 6), 3]]);
});

test('cannot jump own stones, two stones in a row, or onto an occupied cell', () => {
  const st = L.fromRows(rows('xxo.....', 'x.......', EMPTY8, EMPTY8, EMPTY8, EMPTY8, EMPTY8, EMPTY8), L.B);
  // (0,0) 의 오른쪽은 자기 돌, 아래 (1,0) 도 자기 돌. (0,1) 은 흰 돌 (0,2) 뒤 (0,3)은 빈칸이라 뛸 수 있다
  const m = L.moves(st);
  assert.deepStrictEqual(m.map((x) => [x.from, x.to]), [[L.idx(0, 1), L.idx(0, 3)]]);
  const st2 = L.fromRows(rows('xoo.....', EMPTY8, EMPTY8, EMPTY8, EMPTY8, EMPTY8, EMPTY8, EMPTY8), L.B);
  assert.deepStrictEqual(L.moves(st2), []);          // 흰 돌 둘이 붙어 있으면 못 뛴다
  const st3 = L.fromRows(rows('xox.....', EMPTY8, EMPTY8, EMPTY8, EMPTY8, EMPTY8, EMPTY8, EMPTY8), L.B);
  assert.deepStrictEqual(L.moves(st3).filter((x) => x.from === L.idx(0, 0)), []);   // 내려앉을 칸이 차 있다
});

test('jumps work in all four directions', () => {
  const st = L.fromRows(rows(EMPTY8, EMPTY8, EMPTY8, '...o....', '..oxo...', '...o....', EMPTY8, EMPTY8), L.B);
  const to = L.moves(st).map((m) => m.to).sort((a, b) => a - b);
  assert.deepStrictEqual(to, [L.idx(2, 3), L.idx(4, 1), L.idx(4, 5), L.idx(6, 3)]);   // 위·왼·오른·아래
});

test('the player who cannot move loses (apply marks the winner)', () => {
  // 검은 돌이 마지막 흰 돌을 잡으면 흰 쪽에 수가 없다
  const st2 = L.fromRows(rows('xo......', EMPTY8, EMPTY8, EMPTY8, EMPTY8, EMPTY8, EMPTY8, EMPTY8), L.B);
  const ns = L.apply(st2, L.moves(st2)[0]);
  assert.strictEqual(ns.winner, L.B);                 // 흰 돌이 하나도 안 남았다
  assert.deepStrictEqual(L.moves(ns), []);
});

test('legal finds only real moves', () => {
  const st = L.fromRows(rows('xo.o....', EMPTY8, EMPTY8, EMPTY8, EMPTY8, EMPTY8, EMPTY8, EMPTY8), L.B);
  const m = L.moves(st)[0];
  assert.ok(L.legal(st, { t: 'j', from: m.from, to: m.to }));
  assert.strictEqual(L.legal(st, { t: 'j', from: m.from, to: m.to + 1 }), null);
});

test('computer always plays legal moves and every game ends (all levels)', () => {
  ['easy', 'normal', 'hard'].forEach((lv, k) => {
    const rnd = L.rng(40 + k); let st = L.newGame(), n = 0;
    while (!st.winner && n++ < 200) {
      const m = L.chooseMove(st, lv, rnd);
      assert.ok(L.legal(st, m), lv + ' played an illegal move');
      st = L.apply(st, m);
    }
    assert.ok(st.winner, lv + ' game did not finish');
  });
});

test('harder levels win more often (fixed seeds)', () => {
  const play = (A, B, games) => {
    let a = 0;
    for (let g = 0; g < games; g++) {
      const rnd = L.rng(900 + g), aBlack = g % 2 === 0; let st = L.newGame();
      while (!st.winner) { const lv = (st.turn === L.B) === aBlack ? A : B; st = L.apply(st, L.chooseMove(st, lv, rnd)); }
      if ((st.winner === L.B) === aBlack) a++;
    }
    return a;
  };
  assert.ok(play('normal', 'easy', 16) >= 12, 'normal should beat easy');
  assert.ok(play('hard', 'normal', 10) >= 7, 'hard should beat normal');
});
