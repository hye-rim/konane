'use strict';
// 오락실 튜토리얼이 '진짜로 일어난 일'을 알아채는 신호 (arcade/public/tutorial.js 가 듣는다. 튜토리얼이 아니면 아무도 안 듣는다)
const tutorialSignal = (type) => window.dispatchEvent(new CustomEvent('arcade:tutorial', { detail: { type } }));

// 코네트: 화면·입력·소리. 규칙과 컴퓨터는 logic.js (LOGIC_KN)
(() => {
const L = LOGIC_KN;
const $ = (id) => document.getElementById(id);
const TUT = /[?&]tutorial=1/.test(location.search);
const REC_KEY = 'konaneRec', WINS_KEY = 'konaneWins', MUTE_KEY = 'konaneMuted';
const LEVELS = [{ id: 'easy', name: '쉬움', desc: '아무 돌이나 뛰어요' }, { id: 'normal', name: '보통', desc: '두 수 앞을 봐요' }, { id: 'hard', name: '어려움', desc: '네 수 앞을 읽어요' }];
const store = { get(k) { try { return localStorage.getItem(k); } catch (_) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (_) {} } };
let rec = (() => { try { const o = JSON.parse(store.get(REC_KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (_) { return {}; } })();
let muted = store.get(MUTE_KEY) === '1';
const saveRec = () => { store.set(REC_KEY, JSON.stringify(rec)); store.set(WINS_KEY, String(Object.values(rec).reduce((a, r) => a + (r.w || 0), 0))); };

// ---------- 소리 ----------
let audio = null;
function tone(freq, dur, type = 'sine', vol = 0.08, slide = 0) {
  if (muted) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const t = audio.currentTime, o = audio.createOscillator(), g = audio.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + dur);
  } catch (_) {}
}
const seq = (notes, step, type = 'triangle', vol = 0.09) => notes.forEach((f, i) => setTimeout(() => tone(f, step * 0.0009, type, vol), i * step));
const sfx = { pick: () => tone(620, 0.04, 'triangle', 0.05), jump: (n) => seq(Array.from({ length: n }, (_, i) => 380 + i * 90), 70, 'triangle', 0.1), cpu: (n) => seq(Array.from({ length: n }, (_, i) => 300 + i * 70), 70, 'triangle', 0.08), take: () => tone(260, 0.1, 'square', 0.05), bad: () => tone(160, 0.14, 'square', 0.06), win: () => seq([523, 659, 784, 1046, 1318], 120), lose: () => seq([392, 330, 262], 150, 'sawtooth', 0.07) };

// ---------- 상태 ----------
let st = null, level = 'normal', phase = 'title', you = L.B, sel = -1, timers = [], gameNo = 0, rnd = Math.random, moveNo = 0;
const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.push(t); return t; };
const clearTimers = () => { timers.forEach(clearTimeout); timers = []; };
const setMsg = (t) => { $('msg').innerHTML = t; };
const setBanner = (t) => { $('banner').innerHTML = t; };
const colorName = (p) => (p === L.B ? '검은' : '흰');

function startGame(lv) {
  clearTimers(); level = TUT ? 'easy' : lv; sel = -1; moveNo = 0;
  you = TUT ? L.B : (gameNo++ % 2 ? L.W : L.B);
  rnd = L.rng(TUT ? 7 : (Date.now() % 99991) + 1);
  st = L.newGame(); phase = 'play'; $('overlay').classList.add('hidden');
  render(); tutorialSignal('start');
  step();
}
// 지금 차례가 누군지에 따라 안내하거나 컴퓨터를 움직인다
function step() {
  if (st.winner) return finish();
  const mine = st.turn === you;
  if (st.phase === 0) setBanner(mine ? '먼저 치울 <b>내 검은 돌</b>을 골라요 (표시된 4곳)' : '컴퓨터가 먼저 돌 하나를 치워요');
  else if (st.phase === 1) setBanner(mine ? '빈칸 <b>옆의 내 흰 돌</b> 하나를 골라 치워요' : '컴퓨터가 돌 하나를 치워요');
  else setBanner(mine ? '내 차례예요. <b>내 돌</b>을 골라 상대 돌을 뛰어넘어요' : '컴퓨터 차례예요');
  if (!mine) later(cpuTurn, 750);
  render();
}

// ---------- 그리기 ----------
const landings = () => (sel >= 0 && st.turn === you && st.phase === 2 ? L.moves(st).filter((m) => m.from === sel) : []);
function render() {
  const mv = st.turn === you && !st.winner ? L.moves(st) : [], last = st.last || {};
  const movable = new Set(st.phase === 2 ? mv.map((m) => m.from) : []);
  const cand = new Set(st.phase < 2 ? mv.map((m) => m.at) : []);
  const land = new Map(landings().map((m) => [m.to, m.caps.length]));
  const caps = new Set(last.caps || []);
  let h = '';
  for (let i = 0; i < L.CELLS; i++) {
    const r = (i / 8) | 0, c = i % 8, p = st.board[i], cls = ['sq', (r + c) % 2 ? 'd' : 'l'];
    if (cand.has(i)) cls.push('cand');
    if (movable.has(i) && sel < 0) cls.push('movable');
    if (i === sel) cls.push('sel');
    if (land.has(i)) cls.push('land');
    if (i === last.from || i === last.open) cls.push('from');
    if (i === last.to) cls.push('to');
    if (caps.has(i)) cls.push('cap');
    h += `<div class="${cls.join(' ')}" data-i="${i}"${land.has(i) ? ` data-n="${land.get(i) > 1 ? land.get(i) : ''}"` : ''}>${p ? `<div class="st ${p === L.B ? 'b' : 'w'}"></div>` : ''}</div>`;
  }
  $('board').innerHTML = h;
  $('bCnt').textContent = L.count(st, L.B); $('wCnt').textContent = L.count(st, L.W);
  $('bWho').textContent = you === L.B ? '나' : '컴퓨터'; $('wWho').textContent = you === L.W ? '나' : '컴퓨터';
}

// ---------- 입력 ----------
function tapCell(i) {
  if (phase !== 'play' || !st || st.winner || st.turn !== you) return;
  if (st.phase < 2) {
    const m = L.moves(st).find((x) => x.at === i);
    if (!m) { sfx.bad(); setMsg(st.phase === 0 ? '표시된 <b>4곳</b> 중 하나를 골라요.' : '빈칸 <b>바로 옆</b>의 흰 돌을 골라요.'); return; }
    setMsg(''); st = L.apply(st, m); sfx.take(); tutorialSignal('open'); step(); return;
  }
  const mv = L.moves(st);
  const m = sel >= 0 && mv.find((x) => x.from === sel && x.to === i);
  if (m) { doMove(m); return; }
  if (mv.some((x) => x.from === i)) { sel = i; sfx.pick(); tutorialSignal('select'); setMsg(''); render(); return; }
  if (sel >= 0) { sel = -1; render(); }
  if (st.board[i] === you) setMsg('이 돌은 지금 <b>뛸 수 없어요</b>. 노랗게 빛나는 돌을 골라요.');
}
function doMove(m) {
  sel = -1; moveNo++; setMsg('');
  st = L.apply(st, m); sfx.jump(m.caps.length);
  tutorialSignal('jump'); if (m.caps.length > 1) tutorialSignal('multi');
  step();
}
function cpuTurn() {
  if (phase !== 'play' || st.winner || st.turn === you) return;
  const m = L.chooseMove(st, level, rnd); if (!m) return;
  st = L.apply(st, m);
  if (m.t === 'j') { sfx.cpu(m.caps.length); setMsg(m.caps.length > 1 ? `컴퓨터가 <b>${m.caps.length}번</b> 뛰었어요` : ''); } else sfx.take();
  step();
}
$('board').addEventListener('click', (e) => { const sq = e.target.closest('.sq'); if (sq) tapCell(Number(sq.dataset.i)); });

// ---------- 창 ----------
const RULES = `<div class="card2">⚫⚪ 돌이 바둑판처럼 가득 차 있어요. 검은 돌이 먼저예요<br>🧹 시작할 때 각자 돌 <b>하나씩</b>을 치워 빈칸을 만들어요<br>🦘 내 돌로 <b>바로 옆의 상대 돌</b>을 뛰어넘어 그 뒤 <b>빈칸</b>에 내려앉아요 (뛰어넘은 돌은 잡혀요)<br>➡️ 같은 방향으로 이어서 또 뛸 수 있어요 (방향을 바꿀 수는 없어요)<br>🏁 <b>더 뛸 수 없는 쪽이 져요</b></div>`;
function showTitle() {
  phase = 'title'; clearTimers();
  showOverlay(`
    <h1>코네트</h1>
    <p>상대 돌을 뛰어넘어 잡는 <b>하와이 전통 보드게임</b></p>
    ${RULES}
    <div class="col">${LEVELS.map((l) => { const r = rec[l.id] || {}; return `<button data-lv="${l.id}">${l.name}<small>${l.desc} · ${r.w || 0}승 ${r.l || 0}패</small></button>`; }).join('')}</div>`);
  document.querySelectorAll('#overlay [data-lv]').forEach((b) => { b.onclick = () => startGame(b.dataset.lv); });
}
function showOverlay(html) { $('overlay').innerHTML = html; $('overlay').classList.remove('hidden'); }
function finish() {
  if (phase === 'over') return; phase = 'over'; clearTimers();
  const won = st.winner === you, r = rec[level] || (rec[level] = { w: 0, l: 0 });
  if (!TUT) { if (won) r.w++; else r.l++; saveRec(); }
  won ? sfx.win() : sfx.lose(); tutorialSignal('over'); render();
  setBanner(won ? '🎉 <b>이겼어요!</b> 컴퓨터가 더 뛸 수 없어요' : '😵 <b>졌어요</b>… 더 뛸 수 없어요');
  later(() => {
    showOverlay(`
      <h2>${won ? '이겼어요! 🎉' : '졌어요 😵'}</h2>
      <p>${won ? '컴퓨터가 더 뛸 수 없어요' : '내가 더 뛸 수 없어요'}<br>남은 돌 나 <b>${L.count(st, you)}</b> · 컴퓨터 <b>${L.count(st, L.other(you))}</b></p>
      <p style="font-size:12px">${LEVELS.find((l) => l.id === level).name} 전적 ${r.w}승 ${r.l}패</p>
      <div class="col"><button id="againBtn">한 판 더<small>이번엔 ${gameNo % 2 ? '컴퓨터가 먼저' : '내가 먼저'}</small></button><button id="homeBtn2" class="sub">난이도 바꾸기</button></div>`);
    $('againBtn').onclick = () => startGame(level);
    $('homeBtn2').onclick = showTitle;
  }, 1500);
}
$('homeBtn').onclick = (e) => { e.currentTarget.blur(); if (phase !== 'title') showTitle(); };
$('helpBtn').onclick = (e) => {
  e.currentTarget.blur(); if (!$('overlay').classList.contains('hidden')) return;
  const was = phase; phase = 'help';
  showOverlay(`<h2>규칙</h2>${RULES}<button id="backBtn">닫기</button>`);
  $('backBtn').onclick = () => { phase = was; $('overlay').classList.add('hidden'); if (was === 'play') step(); };
};
function toggleMute() { muted = !muted; store.set(MUTE_KEY, muted ? '1' : '0'); $('muteBtn').textContent = muted ? '🔇' : '🔊'; }
$('muteBtn').onclick = (e) => { e.currentTarget.blur(); toggleMute(); };
$('muteBtn').textContent = muted ? '🔇' : '🔊';
addEventListener('keydown', (e) => { if (e.key === 'm' || e.key === 'M') toggleMute(); });

/* @test-hooks:start */
window.__kn = { get st() { return st; }, get phase() { return phase; }, get you() { return you; }, get sel() { return sel; }, startGame, tapCell, cpuTurn, render, showTitle };
/* @test-hooks:end */

st = L.newGame(); render(); setBanner('난이도를 골라 시작해요'); showTitle();
})();
