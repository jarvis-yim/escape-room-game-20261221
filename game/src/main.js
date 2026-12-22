// The Clockmaker's Vault — a one-room escape game.
// One frame, three locks, clues in plain sight:
//   1. the desk drawer's keypad (the frozen clock + the circled calendar day)
//   2. the cabinet's symbol dials (the sequence painted above it)
//   3. the door: a brass padlock and a keypad that needs power first.
// Everything is drawn procedurally on canvas; sound is synthesized (audio.js).
// Seeded runs via ?seed=, screenshot scenes via ?shot=cover|play|keypad|end.

import { VaultAudio } from './audio.js';

const W = 1280, H = 720;
const cv = document.getElementById('cv');
const ctx = cv.getContext('2d');
const params = new URLSearchParams(location.search);
const seedParam = parseInt(params.get('seed') || '7', 10);
const shot = params.get('shot') || '';

function mulberry(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SYMBOL_POOL = ['☀', '☾', '★', '♜', '⚓', '✿', '♠', '♦'];
const DIFFS = [
  { name: 'EASY', time: 12 * 60, hintCost: 25, mult: 1, blurb: '12 minutes · gentle hints' },
  { name: 'NORMAL', time: 9 * 60, hintCost: 75, mult: 1.5, blurb: '9 minutes · hints cost score' },
  { name: 'HARD', time: 6 * 60, hintCost: 150, mult: 2, blurb: '6 minutes · double score' },
];

const audio = new VaultAudio();

const game = {
  screen: 'title', // title | playing | paused | won | lost
  diff: 1,
  seed: seedParam,
  timeLeft: DIFFS[1].time,
  elapsed: 0,
  clicks: 0,
  mistakes: 0,
  hintsUsed: 0,
  score: 0,
  finalScore: 0,
  message: '',
  messageT: 0,
  panel: null, // {type:'text'|'keypad'|'dials'|'door'|'fuse', ...}
  selected: null, // inventory item id
  focusIdx: -1, // keyboard-focused hotspot
  hoverId: null,
  hintTarget: null,
  hintT: 0,
  shake: 0,
  doorT: 0,
  muted: false,
  // puzzle solution, filled by newRun()
  clockHour: 7, clockMin: 42, calDay: 19,
  drawerCode: '0719', doorCode: '9170',
  dialSymbols: [], dialAnswer: [], dialState: [0, 0, 0],
  // progress flags
  drawerOpen: false, ventOpen: false, cabinetOpen: false,
  fuseIn: false, padlockOpen: false, doorKeypadOpen: false,
  inventory: [], // {id, name, icon}
  particles: [],
  dust: [],
  tickAcc: 0,
};

for (let i = 0; i < 70; i++) {
  game.dust.push({ x: Math.random() * W, y: Math.random() * H, r: 0.6 + Math.random() * 1.8, s: 2 + Math.random() * 7, p: Math.random() * 6.28 });
}

function newRun(diffIdx, seed) {
  const rng = mulberry(seed * 2654435761 % 4294967296);
  game.diff = diffIdx;
  game.seed = seed;
  game.timeLeft = DIFFS[diffIdx].time;
  game.elapsed = 0; game.clicks = 0; game.mistakes = 0; game.hintsUsed = 0;
  game.finalScore = 0;
  game.panel = null; game.selected = null; game.focusIdx = -1;
  game.hintTarget = null; game.doorT = 0; game.particles = [];
  game.drawerOpen = false; game.ventOpen = false; game.cabinetOpen = false;
  game.fuseIn = false; game.padlockOpen = false; game.doorKeypadOpen = false;
  game.inventory = [];
  // The frozen clock and the circled calendar day spell the drawer code HHDD.
  game.clockHour = 1 + Math.floor(rng() * 12);
  game.clockMin = Math.floor(rng() * 12) * 5;
  game.calDay = 10 + Math.floor(rng() * 21); // 10..30, always two digits
  const hh = String(game.clockHour).padStart(2, '0');
  const dd = String(game.calDay).padStart(2, '0');
  game.drawerCode = hh + dd;
  game.doorCode = game.drawerCode.split('').reverse().join('');
  // Three distinct symbols for the painting / dials, drawn from a six-symbol dial.
  const pool = [...SYMBOL_POOL];
  const dial = [];
  while (dial.length < 6) dial.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  game.dialSymbols = dial;
  const idx = [0, 1, 2, 3, 4, 5];
  game.dialAnswer = [];
  while (game.dialAnswer.length < 3) {
    game.dialAnswer.push(idx.splice(Math.floor(rng() * idx.length), 1)[0]);
  }
  game.dialState = game.dialAnswer.map((a) => (a + 2 + Math.floor(rng() * 3)) % 6);
  say('The door clicks shut behind you. Three locks. One room. Find a way out.');
  updateScore();
}

function locksOpen() {
  return (game.drawerOpen ? 1 : 0) + (game.cabinetOpen ? 1 : 0) +
    ((game.padlockOpen && game.doorKeypadOpen) ? 1 : 0);
}

function updateScore() {
  const d = DIFFS[game.diff];
  let s = 600 + locksOpen() * 250 + game.inventory.length * 40;
  s -= game.mistakes * 25 + game.hintsUsed * d.hintCost;
  game.score = Math.max(0, Math.round(s * d.mult));
}

function say(text) {
  game.message = text;
  game.messageT = 6;
}

function has(id) { return game.inventory.some((it) => it.id === id); }

function give(id, name, icon) {
  if (!has(id)) game.inventory.push({ id, name, icon });
  audio.pickup();
  burst(640, 640, '#ffd76a', 18);
  updateScore();
}

function burst(x, y, color, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = 40 + Math.random() * 160;
    game.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: 0.9, color, r: 2 + Math.random() * 3 });
  }
}

function mistake(text) {
  game.mistakes++;
  game.shake = 0.35;
  audio.error();
  say(text);
  updateScore();
}

// ---------- hotspots (room coordinates) ----------
const HOTSPOTS = [
  { id: 'window', label: 'Window', x: 118, y: 118, w: 176, h: 216 },
  { id: 'clock', label: 'Wall clock', x: 326, y: 100, w: 126, h: 212 },
  { id: 'calendar', label: 'Calendar', x: 482, y: 138, w: 88, h: 116 },
  { id: 'painting', label: 'Painting', x: 600, y: 112, w: 214, h: 164 },
  { id: 'books', label: 'Bookshelf', x: 844, y: 126, w: 132, h: 306 },
  { id: 'desk', label: 'Desk drawer', x: 128, y: 414, w: 330, h: 140 },
  { id: 'vent', label: 'Vent', x: 492, y: 344, w: 124, h: 94 },
  { id: 'cabinet', label: 'Cabinet', x: 648, y: 326, w: 194, h: 218 },
  { id: 'fusebox', label: 'Fuse box', x: 952, y: 296, w: 54, h: 84 },
  { id: 'door', label: 'Door', x: 1022, y: 116, w: 156, h: 428 },
];

function hotspotAt(x, y) {
  for (let i = HOTSPOTS.length - 1; i >= 0; i--) {
    const h = HOTSPOTS[i];
    if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return h;
  }
  return null;
}

function openText(title, lines) {
  game.panel = { type: 'text', title, lines };
  audio.click();
}

function activate(id) {
  if (game.screen !== 'playing' || game.panel) return;
  game.clicks++;
  const sel = game.selected;
  if (id === 'window') {
    openText('The window', [
      'Moonlight, rooftops, and a four-storey drop.',
      'The bars are new. The clockmaker planned for guests.',
      'Somewhere below, a night tram sighs past.',
    ]);
  } else if (id === 'clock') {
    const hh = String(game.clockHour).padStart(2, '0');
    const mm = String(game.clockMin).padStart(2, '0');
    openText('The wall clock', [
      `Its hands froze at ${hh}:${mm} and never moved again.`,
      'The pendulum still swings, counting nothing.',
      'Someone scratched under the rim: "the hour keeps',
      'what the day began."',
    ]);
  } else if (id === 'calendar') {
    openText('The calendar', [
      `Every day is crossed out except the ${game.calDay}th,`,
      'circled twice in red pencil.',
      'Under it, in careful script: "vault day."',
    ]);
  } else if (id === 'painting') {
    const seq = game.dialAnswer.map((a) => game.dialSymbols[a]).join('   ');
    openText('The painting', [
      'A harbour at dawn, painted by someone patient.',
      'Three symbols are worked into the sky, left to right:',
      '',
      seq,
      '',
      'They look less like decoration than instructions.',
    ]);
  } else if (id === 'books') {
    openText('The bookshelf', [
      '"Escapements & Other Small Machines", "A History of',
      'Locks", "Gears I Have Known". One spine is hollow —',
      'but empty. You are not the first guest to search here.',
    ]);
  } else if (id === 'desk') {
    if (game.drawerOpen) {
      say(has('screwdriver') ? 'The drawer is empty now, smelling of cedar and machine oil.'
        : 'The open drawer holds a screwdriver.');
      if (!has('screwdriver')) { give('screwdriver', 'Screwdriver', '🪛'); say('You take the screwdriver from the drawer.'); }
    } else {
      game.panel = { type: 'keypad', target: 'drawer', entry: '', title: 'Desk drawer — keypad lock' };
      audio.click();
    }
  } else if (id === 'vent') {
    if (game.ventOpen) {
      say(has('key') ? 'The vent is empty; cool air breathes through the grate.'
        : 'Inside the vent glints a brass key.');
      if (!has('key')) { give('key', 'Brass key', '🗝'); say('You fish out a heavy brass key.'); }
    } else if (sel === 'screwdriver') {
      game.ventOpen = true; game.selected = null;
      audio.screws();
      burst(554, 390, '#cfd8ff', 14);
      say('Four screws later the grate swings open. Something glints inside — click the vent again.');
      updateScore();
    } else if (has('screwdriver')) {
      say('The grate is screwed shut. Select the screwdriver in your inventory, then click the vent.');
    } else {
      say('A vent grate, screwed tight. You need a tool for those screws.');
    }
  } else if (id === 'cabinet') {
    if (game.cabinetOpen) {
      say('The cabinet holds empty felt-lined slots, sized for gears.');
    } else {
      game.panel = { type: 'dials', title: 'Cabinet — three symbol dials' };
      audio.click();
    }
  } else if (id === 'fusebox') {
    game.panel = { type: 'fuse', title: 'Fuse box' };
    audio.click();
  } else if (id === 'door') {
    if (game.padlockOpen && game.doorKeypadOpen) {
      escapeRoom();
    } else {
      game.panel = { type: 'door', title: 'The door — two locks remain' };
      audio.click();
    }
  }
  updateScore();
}

function escapeRoom() {
  game.screen = 'won';
  game.panel = null;
  const d = DIFFS[game.diff];
  game.finalScore = game.score + Math.round(game.timeLeft * 2 * d.mult);
  audio.doorCreak();
  setTimeout(() => audio.win(), 450);
  burst(1100, 320, '#ffe9a3', 60);
}

function useHint() {
  if (game.screen !== 'playing') return;
  game.hintsUsed++;
  let target = null, text = '';
  if (!game.drawerOpen) {
    target = 'desk';
    text = 'Hint: the drawer wants four digits — the frozen hour, then the circled day.';
  } else if (!has('screwdriver')) {
    target = 'desk'; text = 'Hint: take the screwdriver from the open drawer.';
  } else if (!game.ventOpen) {
    target = 'vent'; text = 'Hint: select the screwdriver, then click the vent grate.';
  } else if (!has('key')) {
    target = 'vent'; text = 'Hint: something brass glints inside the open vent.';
  } else if (!game.cabinetOpen) {
    target = 'cabinet'; text = 'Hint: the painting\'s three symbols, left to right, open the cabinet dials.';
  } else if (!game.fuseIn) {
    target = 'fusebox'; text = 'Hint: the fuse from the cabinet belongs in the fuse box beside the door.';
  } else if (!game.padlockOpen) {
    target = 'door'; text = 'Hint: the brass key fits the door\'s padlock.';
  } else if (!game.doorKeypadOpen) {
    target = 'door'; text = 'Hint: the note said the door remembers the drawer backwards.';
  } else {
    target = 'door'; text = 'Hint: both door locks are open. Walk out.';
  }
  game.hintTarget = target;
  game.hintT = 4;
  say(text);
  audio.click();
  updateScore();
}

function submitKeypad() {
  const p = game.panel;
  if (!p || p.type !== 'keypad') return;
  const want = p.target === 'drawer' ? game.drawerCode : game.doorCode;
  if (p.entry === want) {
    if (p.target === 'drawer') {
      game.drawerOpen = true;
      audio.unlock(); setTimeout(() => audio.drawer(), 180);
      burst(293, 480, '#ffd76a', 22);
      game.panel = null;
      say('The keypad chirps green. The drawer slides open — a screwdriver lies inside. Click the drawer to take it.');
    } else {
      game.doorKeypadOpen = true;
      audio.unlock();
      burst(1100, 300, '#9dffb0', 22);
      game.panel = null;
      say(game.padlockOpen
        ? 'The keypad accepts. Both door locks are open — click the door and walk out!'
        : 'The keypad accepts and the bolt retracts. Only the brass padlock remains.');
    }
    updateScore();
  } else {
    p.entry = '';
    mistake('A flat buzz. Wrong code — the keypad clears itself.');
  }
}

function tryDials() {
  const ok = game.dialState.every((v, i) => v === game.dialAnswer[i]);
  if (ok) {
    game.cabinetOpen = true;
    audio.unlock(); setTimeout(() => audio.drawer(), 160);
    burst(745, 430, '#ffd76a', 24);
    game.panel = null;
    give('fuse', 'Fuse', '🧨');
    give('note', 'Torn note', '📜');
    say('The dials align with a deep clunk. Inside: a fuse and a torn note. (Click the note in your inventory to read it.)');
    updateScore();
  } else {
    mistake('The dials grind and refuse. That is not the painted sequence.');
  }
}

// ---------- input ----------
let clickables = []; // rebuilt every frame by the draw code: {x,y,w,h,fn,id}
let mouse = { x: -99, y: -99 };

function toGame(e) {
  const r = cv.getBoundingClientRect();
  const cx = (e.touches ? e.touches[0].clientX : e.clientX);
  const cy = (e.touches ? e.touches[0].clientY : e.clientY);
  return { x: (cx - r.left) * W / r.width, y: (cy - r.top) * H / r.height };
}

function press(x, y) {
  audio.wake();
  for (let i = clickables.length - 1; i >= 0; i--) {
    const c = clickables[i];
    if (x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h) { c.fn(); return; }
  }
  if (game.screen === 'playing' && !game.panel) {
    const h = hotspotAt(x, y);
    if (h) activate(h.id);
  }
}

cv.addEventListener('mousedown', (e) => { const p = toGame(e); press(p.x, p.y); });
cv.addEventListener('touchstart', (e) => { e.preventDefault(); const p = toGame(e); press(p.x, p.y); }, { passive: false });
cv.addEventListener('mousemove', (e) => { mouse = toGame(e); });

function startGame(diffIdx) {
  audio.wake();
  newRun(diffIdx, seedParam);
  game.screen = 'playing';
  audio.click();
}

window.addEventListener('keydown', (e) => {
  const k = e.key;
  if (k === 'm' || k === 'M') {
    game.muted = !game.muted; audio.setMuted(game.muted); return;
  }
  if (game.screen === 'title') {
    if (k >= '1' && k <= '3') startGame(Number(k) - 1);
    if (k === 'Enter' || k === ' ') startGame(game.diff);
    return;
  }
  if (game.screen === 'won' || game.screen === 'lost') {
    if (k === 'r' || k === 'R' || k === 'Enter') startGame(game.diff);
    return;
  }
  if (k === 'p' || k === 'P' || k === 'Escape') {
    if (game.panel && k === 'Escape') { game.panel = null; audio.click(); return; }
    game.screen = game.screen === 'paused' ? 'playing' : 'paused';
    audio.click(); return;
  }
  if (game.screen !== 'playing') return;
  if (k === 'r' || k === 'R') { startGame(game.diff); return; }
  if (k === 'h' || k === 'H') { useHint(); return; }
  const p = game.panel;
  if (p && p.type === 'keypad') {
    if (/^[0-9]$/.test(k) && p.entry.length < 4) { p.entry += k; audio.keyBeep(Number(k)); }
    else if (k === 'Backspace') p.entry = p.entry.slice(0, -1);
    else if (k === 'Enter') submitKeypad();
    return;
  }
  if (p) { if (k === 'Enter' || k === ' ') { game.panel = null; audio.click(); } return; }
  if (k === 'Tab' || k === 'ArrowRight' || k === 'ArrowDown') {
    e.preventDefault();
    game.focusIdx = (game.focusIdx + 1) % HOTSPOTS.length;
    audio.hover();
  } else if (k === 'ArrowLeft' || k === 'ArrowUp') {
    e.preventDefault();
    game.focusIdx = (game.focusIdx - 1 + HOTSPOTS.length) % HOTSPOTS.length;
    audio.hover();
  } else if ((k === 'Enter' || k === ' ') && game.focusIdx >= 0) {
    audio.wake();
    activate(HOTSPOTS[game.focusIdx].id);
  } else if (/^[1-9]$/.test(k)) {
    const it = game.inventory[Number(k) - 1];
    if (it) selectItem(it.id);
  }
});

function selectItem(id) {
  audio.wake();
  if (id === 'note') {
    openText('The torn note', [
      '"…if you are reading this, the dials worked.',
      'The door remembers the drawer backwards —',
      'four digits, reversed. Power first, then pride.',
      '— E. Vane, clockmaker"',
    ]);
    return;
  }
  game.selected = game.selected === id ? null : id;
  audio.click();
  if (game.selected) {
    const it = game.inventory.find((i) => i.id === id);
    say(`${it.name} in hand. Click where it belongs.`);
  }
}

// ---------- simulation ----------
let lastT = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  update(dt);
  draw(now / 1000);
  requestAnimationFrame(frame);
}

function update(dt) {
  if (game.messageT > 0) game.messageT -= dt;
  if (game.hintT > 0) game.hintT -= dt; else game.hintTarget = null;
  if (game.shake > 0) game.shake -= dt;
  for (const d of game.dust) {
    d.y += d.s * dt; d.x += Math.sin(d.p + performance.now() / 2400) * 4 * dt;
    if (d.y > H + 4) { d.y = -4; d.x = Math.random() * W; }
  }
  game.particles = game.particles.filter((pt) => {
    pt.life -= dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 260 * dt;
    return pt.life > 0;
  });
  if (game.screen === 'won' && game.doorT < 1) game.doorT = Math.min(1, game.doorT + dt * 0.7);
  if (game.screen !== 'playing') return;
  game.elapsed += dt;
  game.timeLeft -= dt;
  game.tickAcc += dt;
  if (game.tickAcc >= 1) {
    game.tickAcc -= 1;
    if (game.timeLeft <= 30 && game.timeLeft > 0) audio.alarmTick();
    else audio.clockTick();
  }
  if (game.timeLeft <= 0) {
    game.timeLeft = 0;
    game.screen = 'lost';
    game.panel = null;
    game.finalScore = Math.round(game.score / 2);
    audio.lose();
  }
}

function fmtTime(s) {
  s = Math.max(0, Math.ceil(s));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function fitCanvas() {
  const scale = Math.min(innerWidth / W, innerHeight / H);
  cv.style.width = `${Math.floor(W * scale)}px`;
  cv.style.height = `${Math.floor(H * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

// ---------- drawing helpers ----------
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function fillRR(x, y, w, h, r, style) { rr(x, y, w, h, r); ctx.fillStyle = style; ctx.fill(); }
function text(str, x, y, size, color, align = 'center', font = 'Georgia, serif', weight = '') {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${font}`.trim();
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}
function wrapLines(str, maxW, size) {
  ctx.font = `${size}px Georgia, serif`;
  const words = str.split(' ');
  const lines = [];
  let cur = '';
  for (const w of words) {
    if (ctx.measureText(cur ? cur + ' ' + w : w).width > maxW && cur) { lines.push(cur); cur = w; }
    else cur = cur ? cur + ' ' + w : w;
  }
  if (cur) lines.push(cur);
  return lines;
}
function woodPanel(x, y, w, h, base, dark) {
  fillRR(x, y, w, h, 6, base);
  ctx.strokeStyle = dark; ctx.lineWidth = 3; rr(x, y, w, h, 6); ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = 1;
  for (let i = 1; i < 5; i++) {
    ctx.beginPath();
    ctx.moveTo(x + 6, y + (h / 5) * i + Math.sin(i * 7 + x) * 2);
    ctx.lineTo(x + w - 6, y + (h / 5) * i + Math.cos(i * 5 + y) * 2);
    ctx.stroke();
  }
}

// ---------- the room ----------
function drawRoom(t) {
  // back wall with faded damask dots
  const wall = ctx.createLinearGradient(0, 64, 0, 540);
  wall.addColorStop(0, '#3d3550'); wall.addColorStop(0.6, '#322b45'); wall.addColorStop(1, '#282138');
  ctx.fillStyle = wall; ctx.fillRect(0, 64, W, 476);
  ctx.fillStyle = 'rgba(255,230,180,0.05)';
  for (let x = 30; x < W; x += 56) for (let y = 92; y < 530; y += 56) {
    ctx.save(); ctx.translate(x + ((y / 56) % 2) * 28, y); ctx.rotate(Math.PI / 4);
    ctx.fillRect(-4, -4, 8, 8); ctx.restore();
  }
  // wainscot + skirting
  ctx.fillStyle = '#241c33'; ctx.fillRect(0, 470, W, 70);
  ctx.fillStyle = '#191327'; ctx.fillRect(0, 532, W, 8);
  // floorboards in perspective
  const floor = ctx.createLinearGradient(0, 540, 0, 626);
  floor.addColorStop(0, '#4a3421'); floor.addColorStop(1, '#2e1f13');
  ctx.fillStyle = floor; ctx.fillRect(0, 540, W, 86);
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2;
  for (let i = 0; i <= 10; i++) {
    ctx.beginPath(); ctx.moveTo(i * 128, 540); ctx.lineTo(i * 150 - 90, 626); ctx.stroke();
  }
  ctx.beginPath(); ctx.moveTo(0, 572); ctx.lineTo(W, 572); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, 602); ctx.lineTo(W, 602); ctx.stroke();
  // rug
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(360, 556); ctx.lineTo(920, 556); ctx.lineTo(990, 620); ctx.lineTo(290, 620); ctx.closePath();
  ctx.fillStyle = '#5d2438'; ctx.fill();
  ctx.strokeStyle = '#c9a24d'; ctx.lineWidth = 3; ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(400, 566); ctx.lineTo(880, 566); ctx.lineTo(930, 612); ctx.lineTo(350, 612); ctx.closePath();
  ctx.strokeStyle = 'rgba(201,162,77,0.55)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.restore();

  drawWindow(t);
  drawClock(t);
  drawCalendar();
  drawPainting();
  drawBooks(t);
  drawDesk();
  drawVent();
  drawCabinet();
  drawFuseBox(t);
  drawDoor(t);

  // warm lamp glow from upper centre, moonbeam from the window
  const glow = ctx.createRadialGradient(640, 150, 40, 640, 150, 720);
  glow.addColorStop(0, 'rgba(255,205,120,0.20)'); glow.addColorStop(1, 'rgba(255,205,120,0)');
  ctx.fillStyle = glow; ctx.fillRect(0, 64, W, 562);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const beam = ctx.createLinearGradient(200, 130, 560, 600);
  beam.addColorStop(0, 'rgba(160,190,255,0.13)'); beam.addColorStop(1, 'rgba(160,190,255,0)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(140, 140); ctx.lineTo(280, 140); ctx.lineTo(620, 620); ctx.lineTo(300, 620);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  // dust motes
  ctx.fillStyle = 'rgba(255,240,200,0.35)';
  for (const d of game.dust) { ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, 6.29); ctx.fill(); }
  // vignette
  const vg = ctx.createRadialGradient(640, 360, 380, 640, 360, 860);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.5)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
}

function drawWindow(t) {
  const x = 118, y = 118, w = 176, h = 216;
  fillRR(x - 8, y - 8, w + 16, h + 16, 8, '#241a30');
  const sky = ctx.createLinearGradient(0, y, 0, y + h);
  sky.addColorStop(0, '#101c3d'); sky.addColorStop(1, '#2a3a63');
  ctx.fillStyle = sky; ctx.fillRect(x, y, w, h);
  // stars + moon
  const rng = mulberry(99);
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  for (let i = 0; i < 40; i++) ctx.fillRect(x + rng() * w, y + rng() * h * 0.7, 2, 2);
  ctx.beginPath(); ctx.arc(x + 128, y + 52, 26, 0, 6.29); ctx.fillStyle = '#f4ecd2'; ctx.fill();
  ctx.beginPath(); ctx.arc(x + 116, y + 44, 22, 0, 6.29); ctx.fillStyle = '#16244a'; ctx.fill();
  // rooftops
  ctx.fillStyle = '#0a1122';
  ctx.beginPath();
  ctx.moveTo(x, y + h); ctx.lineTo(x, y + 168); ctx.lineTo(x + 44, y + 140); ctx.lineTo(x + 88, y + 168);
  ctx.lineTo(x + 120, y + 150); ctx.lineTo(x + w, y + 176); ctx.lineTo(x + w, y + h); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffca7a';
  [[30, 190], [66, 200], [140, 196], [104, 206]].forEach(([dx, dy], i) => {
    if (Math.sin(t * 0.7 + i * 2.4) > -0.85) ctx.fillRect(x + dx, y + dy, 7, 9);
  });
  // bars + frame cross
  ctx.strokeStyle = '#0d0a14'; ctx.lineWidth = 7;
  for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(x + (w / 4) * i, y); ctx.lineTo(x + (w / 4) * i, y + h); ctx.stroke(); }
  ctx.strokeStyle = '#3a2c1c'; ctx.lineWidth = 6;
  ctx.strokeRect(x, y, w, h);
  ctx.beginPath(); ctx.moveTo(x + w / 2, y); ctx.lineTo(x + w / 2, y + h); ctx.stroke();
}

function drawClock(t) {
  const cx = 389, cy = 168, r = 56;
  // pendulum case
  woodPanel(cx - 34, cy + 40, 68, 104, '#4c3420', '#2c1d10');
  const swing = Math.sin(t * 2.2) * 0.32;
  ctx.save(); ctx.translate(cx, cy + 44); ctx.rotate(swing);
  ctx.strokeStyle = '#c9a24d'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 74); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 82, 13, 0, 6.29); ctx.fillStyle = '#d9b45c'; ctx.fill();
  ctx.strokeStyle = '#8a6d2a'; ctx.lineWidth = 2; ctx.stroke();
  ctx.restore();
  // face
  ctx.beginPath(); ctx.arc(cx, cy, r + 9, 0, 6.29); ctx.fillStyle = '#5a3d22'; ctx.fill();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.29); ctx.fillStyle = '#efe3c2'; ctx.fill();
  ctx.strokeStyle = '#8a6d2a'; ctx.lineWidth = 3; ctx.stroke();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const big = i % 3 === 0;
    ctx.strokeStyle = '#3a2c18'; ctx.lineWidth = big ? 4 : 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.sin(a) * (r - (big ? 13 : 8)), cy - Math.cos(a) * (r - (big ? 13 : 8)));
    ctx.lineTo(cx + Math.sin(a) * (r - 4), cy - Math.cos(a) * (r - 4));
    ctx.stroke();
  }
  text('XII', cx, cy - r + 22, 15, '#3a2c18');
  text('VI', cx, cy + r - 20, 15, '#3a2c18');
  // frozen hands at the clue time
  const ha = ((game.clockHour % 12) + game.clockMin / 60) / 12 * Math.PI * 2;
  const ma = game.clockMin / 60 * Math.PI * 2;
  ctx.strokeStyle = '#241a0c'; ctx.lineCap = 'round';
  ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.sin(ha) * 30, cy - Math.cos(ha) * 30); ctx.stroke();
  ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.sin(ma) * 44, cy - Math.cos(ma) * 44); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, 6, 0, 6.29); ctx.fillStyle = '#8a6d2a'; ctx.fill();
}

function drawCalendar() {
  const x = 482, y = 138, w = 88, h = 116;
  ctx.save(); ctx.rotate(-0.015);
  fillRR(x, y, w, h, 3, '#e8dfc8');
  ctx.fillStyle = '#8e2f3c'; ctx.fillRect(x, y, w, 24);
  text('OCTOBER', x + w / 2, y + 13, 14, '#f6ead2', 'center', 'Georgia, serif', 'bold');
  ctx.font = '11px Georgia, serif';
  for (let d = 1; d <= 31; d++) {
    const col = (d - 1) % 7, row = Math.floor((d - 1) / 7);
    const dx = x + 10 + col * 11.5, dy = y + 40 + row * 15;
    if (d === game.calDay) {
      ctx.strokeStyle = '#c22f42'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(dx, dy, 8.5, 7, -0.2, 0, 6.29); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(dx, dy, 10, 8, 0.15, 0, 6.29); ctx.stroke();
      text(String(d), dx, dy, 12, '#8e1f30', 'center', 'Georgia, serif', 'bold');
    } else {
      text(String(d), dx, dy, 10, '#6b5f45');
      ctx.strokeStyle = 'rgba(90,70,40,0.5)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(dx - 5, dy + 3); ctx.lineTo(dx + 5, dy - 3); ctx.stroke();
    }
  }
  ctx.restore();
}

function drawPainting() {
  const x = 600, y = 112, w = 214, h = 164;
  fillRR(x - 9, y - 9, w + 18, h + 18, 4, '#7a5c26');
  fillRR(x - 4, y - 4, w + 8, h + 8, 3, '#a37f36');
  const sky = ctx.createLinearGradient(0, y, 0, y + h);
  sky.addColorStop(0, '#e8a56b'); sky.addColorStop(0.55, '#c96f5a'); sky.addColorStop(1, '#5a4a72');
  ctx.fillStyle = sky; ctx.fillRect(x, y, w, h);
  ctx.beginPath(); ctx.arc(x + w / 2, y + 96, 30, 0, 6.29); ctx.fillStyle = '#ffe3ae'; ctx.fill();
  ctx.fillStyle = '#3d3a5e';
  ctx.beginPath();
  ctx.moveTo(x, y + h); ctx.lineTo(x, y + 118); ctx.lineTo(x + 70, y + 96);
  ctx.lineTo(x + 130, y + 122); ctx.lineTo(x + w, y + 104); ctx.lineTo(x + w, y + h);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,227,174,0.5)';
  for (let i = 0; i < 7; i++) ctx.fillRect(x + 82 + (i % 3) * 14, y + 128 + i * 5, 26 - i * 2, 2.5);
  // the three clue symbols, worked into the sky
  game.dialAnswer.forEach((a, i) => {
    const sx = x + 42 + i * 65, sy = y + 40;
    ctx.beginPath(); ctx.arc(sx, sy, 24, 0, 6.29);
    ctx.fillStyle = 'rgba(38,28,58,0.72)'; ctx.fill();
    ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = 2; ctx.stroke();
    text(game.dialSymbols[a], sx, sy + 1, 30, '#ffe9a3');
    text(['I', 'II', 'III'][i], sx, sy + 36, 13, '#ffe9a3', 'center', 'Georgia, serif', 'bold');
  });
}

function drawBooks(t) {
  const x = 844, y = 126, w = 132, h = 306;
  woodPanel(x, y, w, h, '#3e2a18', '#241708');
  const rng = mulberry(4242);
  const palette = ['#7a3040', '#2f5d50', '#31456e', '#8a6d2a', '#5d3a6e', '#94502e', '#3c5a3a'];
  for (let shelf = 0; shelf < 4; shelf++) {
    const sy = y + 18 + shelf * 74;
    let bx = x + 10;
    while (bx < x + w - 22) {
      const bw = 11 + rng() * 9, bh = 44 + rng() * 12;
      ctx.fillStyle = palette[Math.floor(rng() * palette.length)];
      ctx.fillRect(bx, sy + 56 - bh, bw, bh);
      ctx.fillStyle = 'rgba(255,220,150,0.55)';
      ctx.fillRect(bx + 2, sy + 56 - bh + 6, bw - 4, 2);
      ctx.fillRect(bx + 2, sy + 56 - bh + 12, bw - 4, 1.5);
      bx += bw + 2.5;
    }
    ctx.fillStyle = '#2c1d10'; ctx.fillRect(x + 6, sy + 56, w - 12, 7);
  }
  // a candle on top shelf edge
  const flick = Math.sin(t * 9) * 1.6 + Math.sin(t * 23) * 0.8;
  ctx.fillStyle = '#e8dfc8'; ctx.fillRect(x + w - 26, y + 34, 9, 22);
  ctx.beginPath();
  ctx.ellipse(x + w - 21.5, y + 28 + flick * 0.4, 4.5, 8 + flick, 0, 0, 6.29);
  ctx.fillStyle = '#ffb84d'; ctx.fill();
  const cg = ctx.createRadialGradient(x + w - 21, y + 30, 4, x + w - 21, y + 30, 90);
  cg.addColorStop(0, 'rgba(255,170,70,0.35)'); cg.addColorStop(1, 'rgba(255,170,70,0)');
  ctx.fillStyle = cg; ctx.fillRect(x - 60, y - 40, w + 120, 160);
}

function drawDesk() {
  const x = 128, y = 414, w = 330, h = 140;
  // legs + body
  ctx.fillStyle = '#33220f';
  ctx.fillRect(x + 14, y + h - 26, 16, 30); ctx.fillRect(x + w - 30, y + h - 26, 16, 30);
  woodPanel(x, y + 26, w, h - 44, '#54381e', '#33220f');
  // desktop with papers, inkwell, a stopped pocket watch
  fillRR(x - 8, y + 12, w + 16, 20, 4, '#6b4826');
  ctx.save(); ctx.rotate(-0.04);
  ctx.fillStyle = '#e8dfc8'; ctx.fillRect(x + 36, y - 6, 74, 34);
  ctx.strokeStyle = 'rgba(90,70,40,0.6)';
  for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(x + 44, y + 2 + i * 7); ctx.lineTo(x + 100, y + 2 + i * 7); ctx.stroke(); }
  ctx.restore();
  ctx.beginPath(); ctx.arc(x + 268, y + 12, 17, 0, 6.29); ctx.fillStyle = '#d9b45c'; ctx.fill();
  ctx.beginPath(); ctx.arc(x + 268, y + 12, 13, 0, 6.29); ctx.fillStyle = '#efe3c2'; ctx.fill();
  ctx.strokeStyle = '#3a2c18'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x + 268, y + 12); ctx.lineTo(x + 268, y + 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 268, y + 12); ctx.lineTo(x + 276, y + 16); ctx.stroke();
  fillRR(x + 150, y - 2, 20, 16, 3, '#1d2438');
  // the keypad drawer
  const dx = x + 46, dy = y + 52, dw = w - 92, dh = 62;
  if (game.drawerOpen) {
    fillRR(dx, dy, dw, dh, 5, '#20140a');
    fillRR(dx - 6, dy + 16, dw + 12, dh - 8, 5, '#6b4826');
    ctx.fillStyle = '#54381e'; ctx.fillRect(dx + 4, dy + 22, dw - 8, dh - 22);
    if (!has('screwdriver')) text('🪛', dx + dw / 2, dy + dh / 2 + 12, 34, '#fff');
    text('OPEN', dx + dw / 2, dy + 8, 15, '#9dffb0', 'center', 'Georgia, serif', 'bold');
  } else {
    woodPanel(dx, dy, dw, dh, '#664325', '#3a2612');
    // keypad plate
    fillRR(dx + dw / 2 - 34, dy + 8, 68, 46, 5, '#232838');
    ctx.fillStyle = '#0e1420'; ctx.fillRect(dx + dw / 2 - 26, dy + 13, 52, 13);
    text('• • • •', dx + dw / 2, dy + 20, 13, '#7dd7ff');
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
      ctx.beginPath();
      ctx.arc(dx + dw / 2 - 18 + c * 18, dy + 34 + r * 8, 3.2, 0, 6.29);
      ctx.fillStyle = '#aeb9d4'; ctx.fill();
    }
    text('🔒', dx + 26, dy + dh / 2, 26, '#fff');
    text('LOCK 1 · KEYPAD', dx + dw - 78, dy + dh / 2, 15, '#e8cf96', 'center', 'Georgia, serif', 'bold');
  }
}

function drawVent() {
  const x = 492, y = 344, w = 124, h = 94;
  fillRR(x - 5, y - 5, w + 10, h + 10, 6, '#171226');
  if (game.ventOpen) {
    ctx.fillStyle = '#05070d'; ctx.fillRect(x, y, w, h);
    if (!has('key')) {
      text('🗝', x + w / 2, y + h / 2, 40, '#fff');
      const g = ctx.createRadialGradient(x + w / 2, y + h / 2, 4, x + w / 2, y + h / 2, 56);
      g.addColorStop(0, 'rgba(255,215,106,0.4)'); g.addColorStop(1, 'rgba(255,215,106,0)');
      ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    }
    // grate swung aside
    ctx.save(); ctx.translate(x + w, y); ctx.rotate(0.5);
    ctx.fillStyle = 'rgba(90,100,125,0.85)'; ctx.fillRect(0, 0, 14, h);
    ctx.restore();
  } else {
    const grad = ctx.createLinearGradient(0, y, 0, y + h);
    grad.addColorStop(0, '#5b657d'); grad.addColorStop(1, '#39415a');
    ctx.fillStyle = grad; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#141a2a';
    for (let i = 0; i < 5; i++) fillRR(x + 12, y + 12 + i * 16, w - 24, 8, 4, '#141a2a');
    ctx.fillStyle = '#c7d0e8';
    [[10, 10], [w - 10, 10], [10, h - 10], [w - 10, h - 10]].forEach(([dx, dy]) => {
      ctx.beginPath(); ctx.arc(x + dx, y + dy, 5, 0, 6.29); ctx.fill();
      ctx.strokeStyle = '#39415a'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x + dx - 3.5, y + dy); ctx.lineTo(x + dx + 3.5, y + dy); ctx.stroke();
    });
  }
}

function drawCabinet() {
  const x = 648, y = 326, w = 194, h = 218;
  ctx.fillStyle = '#2c1d10';
  ctx.fillRect(x + 12, y + h - 8, 14, 14); ctx.fillRect(x + w - 26, y + h - 8, 14, 14);
  woodPanel(x, y, w, h, '#4c3420', '#2c1d10');
  if (game.cabinetOpen) {
    fillRR(x + 14, y + 14, w - 28, h - 28, 5, '#1c1108');
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = '#33220f'; ctx.fillRect(x + 22, y + 66 + i * 58, w - 44, 8);
      ctx.strokeStyle = 'rgba(217,180,92,0.5)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x + 52 + i * 46, y + 44 + (i % 2) * 58, 15, 0, 6.29); ctx.stroke();
    }
    text('OPEN', x + w / 2, y + h - 26, 16, '#9dffb0', 'center', 'Georgia, serif', 'bold');
    // door swung open
    ctx.save(); ctx.translate(x + w, y + 8); ctx.transform(0.32, 0.06, 0, 1, 0, 0);
    woodPanel(0, 0, w - 20, h - 16, '#5d3f24', '#2c1d10');
    ctx.restore();
  } else {
    // double doors with a dial plate across the seam
    ctx.strokeStyle = '#2c1d10'; ctx.lineWidth = 3;
    ctx.strokeRect(x + 14, y + 14, w / 2 - 18, h - 28);
    ctx.strokeRect(x + w / 2 + 4, y + 14, w / 2 - 18, h - 28);
    fillRR(x + w / 2 - 76, y + 66, 152, 74, 9, '#232838');
    ctx.strokeStyle = '#c9a24d'; ctx.lineWidth = 2; rr(x + w / 2 - 76, y + 66, 152, 74, 9); ctx.stroke();
    game.dialState.forEach((v, i) => {
      const cx = x + w / 2 - 48 + i * 48, cy = y + 103;
      ctx.beginPath(); ctx.arc(cx, cy, 21, 0, 6.29); ctx.fillStyle = '#39415a'; ctx.fill();
      ctx.strokeStyle = '#aeb9d4'; ctx.lineWidth = 2; ctx.stroke();
      text(game.dialSymbols[v], cx, cy + 1, 26, '#ffe9a3');
    });
    text('LOCK 2 · DIALS', x + w / 2, y + 162, 15, '#e8cf96', 'center', 'Georgia, serif', 'bold');
    text('🔒', x + w / 2, y + 40, 24, '#fff');
  }
}

function drawFuseBox(t) {
  const x = 952, y = 296, w = 54, h = 84;
  fillRR(x, y, w, h, 5, '#2b3247');
  ctx.strokeStyle = '#59637f'; ctx.lineWidth = 2; rr(x, y, w, h, 5); ctx.stroke();
  text('⚡', x + w / 2, y + 20, 20, game.fuseIn ? '#ffd76a' : '#6b7694');
  // fuse slot
  fillRR(x + 12, y + 36, w - 24, 30, 4, '#12172a');
  if (game.fuseIn) {
    fillRR(x + 20, y + 42, w - 40, 18, 3, '#c96f3a');
    const pulse = 0.5 + Math.sin(t * 4) * 0.5;
    ctx.beginPath(); ctx.arc(x + w / 2, y + 51, 5, 0, 6.29);
    ctx.fillStyle = `rgba(255,215,106,${0.55 + pulse * 0.45})`; ctx.fill();
  } else {
    text('—', x + w / 2, y + 51, 18, '#59637f');
  }
  text(game.fuseIn ? 'LIVE' : 'DEAD', x + w / 2, y + h - 9, 11, game.fuseIn ? '#9dffb0' : '#8a93ad',
    'center', 'Georgia, serif', 'bold');
}

function drawDoor(t) {
  const x = 1022, y = 116, w = 156, h = 428;
  // frame + light spilling from beyond when open
  fillRR(x - 10, y - 10, w + 20, h + 12, 6, '#241708');
  if (game.doorT > 0) {
    const g = ctx.createLinearGradient(x, y, x + w, y);
    g.addColorStop(0, '#ffe9b8'); g.addColorStop(1, '#c98d4d');
    ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    text('☀', x + w / 2, y + 120, 54, '#fff6da');
  }
  const slide = game.doorT * (w - 26);
  ctx.save();
  ctx.translate(-slide, 0);
  woodPanel(x, y, w, h, '#5d3f24', '#33220f');
  // recessed panels
  ctx.strokeStyle = '#33220f'; ctx.lineWidth = 3;
  ctx.strokeRect(x + 18, y + 22, w - 36, 128);
  ctx.strokeRect(x + 18, y + 286, w - 36, 118);
  ctx.strokeStyle = 'rgba(255,220,160,0.16)'; ctx.lineWidth = 1.5;
  ctx.strokeRect(x + 24, y + 28, w - 48, 116);
  ctx.strokeRect(x + 24, y + 292, w - 48, 106);
  // hinges
  ctx.fillStyle = '#8a6d2a';
  [y + 60, y + 210, y + 360].forEach((hy) => ctx.fillRect(x + w - 8, hy, 10, 34));
  // handle
  ctx.beginPath(); ctx.arc(x + 30, y + 238, 11, 0, 6.29); ctx.fillStyle = '#d9b45c'; ctx.fill();
  ctx.strokeStyle = '#8a6d2a'; ctx.lineWidth = 2; ctx.stroke();
  // padlock
  const px = x + 58, py = y + 196;
  ctx.strokeStyle = game.padlockOpen ? '#9dffb0' : '#aeb9d4'; ctx.lineWidth = 6;
  ctx.beginPath();
  if (game.padlockOpen) ctx.arc(px + 8, py - 6, 15, Math.PI * 0.9, Math.PI * 2.05);
  else ctx.arc(px, py - 4, 15, Math.PI, 0);
  ctx.stroke();
  fillRR(px - 21, py - 4, 42, 36, 6, game.padlockOpen ? '#7a8a5a' : '#c9a24d');
  ctx.beginPath(); ctx.arc(px, py + 10, 6, 0, 6.29); ctx.fillStyle = '#241708'; ctx.fill();
  ctx.fillRect(px - 2.5, py + 12, 5, 11);
  // door keypad
  const kx = x + w - 62, ky = y + 176;
  fillRR(kx, ky, 46, 74, 6, '#232838');
  ctx.fillStyle = game.fuseIn ? '#0e2a16' : '#0e1420';
  ctx.fillRect(kx + 6, ky + 7, 34, 15);
  text(game.doorKeypadOpen ? 'OPEN' : game.fuseIn ? 'CODE?' : '···',
    kx + 23, ky + 15, 11, game.doorKeypadOpen ? '#9dffb0' : game.fuseIn ? '#7dd7ff' : '#59637f',
    'center', 'Georgia, serif', 'bold');
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
    ctx.beginPath(); ctx.arc(kx + 12 + c * 11, ky + 34 + r * 12, 3.4, 0, 6.29);
    ctx.fillStyle = game.fuseIn ? '#aeb9d4' : '#4a5268'; ctx.fill();
  }
  text('LOCK 3 · DOOR', x + w / 2, y + h - 16, 14, '#e8cf96', 'center', 'Georgia, serif', 'bold');
  ctx.restore();
}

// ---------- HUD / inventory / panels ----------
function button(x, y, w, h, label, fn, opts = {}) {
  const hover = mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
  fillRR(x, y, w, h, 9, opts.fill || (hover ? '#4a3a63' : '#332a4d'));
  ctx.strokeStyle = opts.stroke || '#c9a24d'; ctx.lineWidth = hover ? 3 : 2;
  rr(x, y, w, h, 9); ctx.stroke();
  text(label, x + w / 2, y + h / 2 + 1, opts.size || 20, opts.color || '#f2e6c8',
    'center', 'Georgia, serif', 'bold');
  clickables.push({ x, y, w, h, fn });
  return hover;
}

function drawHUD(t) {
  ctx.fillStyle = 'rgba(13,10,24,0.92)'; ctx.fillRect(0, 0, W, 64);
  ctx.fillStyle = '#c9a24d'; ctx.fillRect(0, 64, W, 2);
  text("THE CLOCKMAKER'S VAULT", 22, 33, 24, '#e8cf96', 'left', 'Georgia, serif', 'bold');
  const urgent = game.screen === 'playing' && game.timeLeft <= 60;
  const blink = urgent && Math.sin(t * 6) > 0;
  text('⏱ ' + fmtTime(game.timeLeft), 560, 33, 34, blink ? '#ff6b6b' : urgent ? '#ffb84d' : '#f2e6c8',
    'center', 'Georgia, serif', 'bold');
  text('SCORE ' + game.score, 760, 33, 26, '#ffd76a', 'center', 'Georgia, serif', 'bold');
  // three lock pips
  const states = [game.drawerOpen, game.cabinetOpen, game.padlockOpen && game.doorKeypadOpen];
  states.forEach((open, i) => {
    const cx = 876 + i * 42;
    ctx.beginPath(); ctx.arc(cx, 32, 17, 0, 6.29);
    ctx.fillStyle = open ? '#2e5d3a' : '#3a2c4d'; ctx.fill();
    ctx.strokeStyle = open ? '#9dffb0' : '#c9a24d'; ctx.lineWidth = 2; ctx.stroke();
    text(open ? '🔓' : '🔒', cx, 33, 17, '#fff');
  });
  text(`LOCKS ${locksOpen()}/3`, 1014, 33, 20, '#e8cf96', 'left', 'Georgia, serif', 'bold');
  if (game.screen === 'playing' || game.screen === 'paused') {
    button(1136, 12, 62, 40, '💡', useHint, { size: 20 });
    button(1206, 12, 62, 40, game.muted ? '🔇' : '🔊', () => {
      game.muted = !game.muted; audio.setMuted(game.muted);
    }, { size: 20 });
  }
}

function drawBottom(t) {
  ctx.fillStyle = 'rgba(13,10,24,0.94)'; ctx.fillRect(0, 626, W, 94);
  ctx.fillStyle = '#c9a24d'; ctx.fillRect(0, 626, W, 2);
  text('INVENTORY', 22, 646, 15, '#a8935e', 'left', 'Georgia, serif', 'bold');
  if (game.inventory.length === 0) {
    text('— empty pockets —', 22, 684, 19, '#6b7694', 'left');
  }
  game.inventory.forEach((it, i) => {
    const x = 22 + i * 138, y = 660;
    const sel = game.selected === it.id;
    fillRR(x, y, 128, 50, 9, sel ? '#5d4a1e' : '#241d3a');
    ctx.strokeStyle = sel ? '#ffd76a' : '#59637f'; ctx.lineWidth = sel ? 3 : 2;
    rr(x, y, 128, 50, 9); ctx.stroke();
    text(it.icon, x + 24, y + 26, 24, '#fff');
    text(it.name, x + 84, y + 26, 14, '#f2e6c8', 'center', 'Georgia, serif', 'bold');
    if (game.screen === 'playing') {
      clickables.push({ x, y, w: 128, h: 50, fn: () => selectItem(it.id) });
    }
  });
  // message line
  const mx = 592;
  if (game.message && game.messageT > 0) {
    const lines = wrapLines(game.message, 664, 20).slice(0, 3);
    lines.forEach((ln, i) => text(ln, mx, 652 + i * 26, 20, '#f2e6c8', 'left'));
  } else if (game.screen === 'playing') {
    text('Click to examine · H hint · Tab + Enter keyboard · P pause · M mute',
      mx, 672, 17, '#6b7694', 'left');
  }
}

function panelShell(title, w = 580, h = 440) {
  ctx.fillStyle = 'rgba(5,4,12,0.66)'; ctx.fillRect(0, 0, W, H);
  const x = (W - w) / 2, y = (H - h) / 2 - 14;
  fillRR(x, y, w, h, 16, '#1e1832');
  ctx.strokeStyle = '#c9a24d'; ctx.lineWidth = 3; rr(x, y, w, h, 16); ctx.stroke();
  ctx.fillStyle = '#2b2145'; ctx.fillRect(x + 3, y + 3, w - 6, 56);
  text(title, x + w / 2, y + 32, 26, '#e8cf96', 'center', 'Georgia, serif', 'bold');
  button(x + w - 58, y + 10, 44, 40, '✕', () => { game.panel = null; audio.click(); }, { size: 20 });
  return { x, y, w, h };
}

function drawPanel(t) {
  const p = game.panel;
  if (!p) return;
  if (p.type === 'text') {
    const { x, y, w } = panelShell(p.title, 620, 380);
    let ly = y + 116;
    for (const raw of p.lines) {
      if (raw === '') { ly += 18; continue; }
      const size = raw.length <= 12 && /[☀☾★♜⚓✿♠♦]/.test(raw) ? 44 : 22;
      text(raw, x + w / 2, ly, size, size > 30 ? '#ffe9a3' : '#f2e6c8');
      ly += size > 30 ? 58 : 36;
    }
    button(x + w / 2 - 90, y + 380 - 74, 180, 50, 'Close', () => { game.panel = null; audio.click(); });
  } else if (p.type === 'keypad') {
    const { x, y, w } = panelShell(p.title, 480, 520);
    text(p.target === 'drawer'
      ? 'Four digits. The room remembers a time and a date.'
      : 'Four digits, powered at last. The note knew the way.',
      x + w / 2, y + 88, 18, '#a8935e');
    // entry display
    fillRR(x + w / 2 - 130, y + 112, 260, 58, 10, '#0e1420');
    ctx.strokeStyle = '#59637f'; ctx.lineWidth = 2; rr(x + w / 2 - 130, y + 112, 260, 58, 10); ctx.stroke();
    const shown = (p.entry + '····').slice(0, 4).split('').join('  ');
    text(shown, x + w / 2, y + 142, 38, '#7dd7ff', 'center', 'Georgia, serif', 'bold');
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', '⏎'];
    keys.forEach((k, i) => {
      const kx = x + w / 2 - 150 + (i % 3) * 104, ky = y + 190 + Math.floor(i / 3) * 76;
      button(kx, ky, 92, 64, k, () => {
        if (k === '⌫') { p.entry = p.entry.slice(0, -1); audio.click(); }
        else if (k === '⏎') submitKeypad();
        else if (p.entry.length < 4) { p.entry += k; audio.keyBeep(Number(k)); }
      }, { size: 28, fill: k === '⏎' ? '#2e5d3a' : undefined });
    });
  } else if (p.type === 'dials') {
    const { x, y, w } = panelShell(p.title, 620, 460);
    text('Turn each dial to the painted sequence, left to right.', x + w / 2, y + 92, 19, '#a8935e');
    game.dialState.forEach((v, i) => {
      const cx = x + w / 2 - 170 + i * 170, cy = y + 216;
      ctx.beginPath(); ctx.arc(cx, cy, 66, 0, 6.29); ctx.fillStyle = '#39415a'; ctx.fill();
      ctx.strokeStyle = '#c9a24d'; ctx.lineWidth = 4; ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, 50, 0, 6.29); ctx.fillStyle = '#232838'; ctx.fill();
      text(game.dialSymbols[v], cx, cy + 2, 58, '#ffe9a3');
      text(['I', 'II', 'III'][i], cx, cy - 92, 20, '#e8cf96', 'center', 'Georgia, serif', 'bold');
      button(cx - 66, cy + 84, 60, 48, '◀', () => {
        game.dialState[i] = (game.dialState[i] + 5) % 6; audio.dialTurn(); game.clicks++;
      }, { size: 22 });
      button(cx + 6, cy + 84, 60, 48, '▶', () => {
        game.dialState[i] = (game.dialState[i] + 1) % 6; audio.dialTurn(); game.clicks++;
      }, { size: 22 });
    });
    button(x + w / 2 - 130, y + 460 - 72, 260, 54, 'Try the dials', tryDials,
      { size: 23, fill: '#2e5d3a' });
  } else if (p.type === 'fuse') {
    const { x, y, w } = panelShell(p.title, 520, 400);
    if (game.fuseIn) {
      text('⚡', x + w / 2, y + 150, 64, '#ffd76a');
      text('The fuse hums. The door keypad has power.', x + w / 2, y + 216, 22, '#f2e6c8');
    } else if (has('fuse')) {
      text('An empty slot, exactly fuse-shaped.', x + w / 2, y + 140, 22, '#f2e6c8');
      text('🧨', x + w / 2, y + 196, 52, '#fff');
      button(x + w / 2 - 140, y + 400 - 86, 280, 56, 'Insert the fuse', () => {
        game.fuseIn = true; game.panel = null; audio.powerOn();
        burst(979, 338, '#ffd76a', 20);
        say('Power surges through the wall. The door keypad wakes up, blinking CODE?');
        updateScore();
      }, { size: 23, fill: '#2e5d3a' });
    } else {
      text('An empty fuse slot. Without power, the', x + w / 2, y + 150, 22, '#f2e6c8');
      text('door keypad is just a dark little window.', x + w / 2, y + 186, 22, '#f2e6c8');
      text('A fuse must be locked away somewhere…', x + w / 2, y + 240, 20, '#a8935e');
    }
  } else if (p.type === 'door') {
    const { x, y, w } = panelShell(p.title, 580, 440);
    // padlock row
    text(game.padlockOpen ? '🔓' : '🔒', x + 90, y + 140, 52, '#fff');
    text('Brass padlock', x + 150, y + 124, 24, '#f2e6c8', 'left', 'Georgia, serif', 'bold');
    text(game.padlockOpen ? 'Open. The shackle hangs loose.'
      : has('key') ? 'Your brass key looks made for this.'
      : 'It wants a heavy brass key.', x + 150, y + 158, 19, '#a8935e', 'left');
    if (!game.padlockOpen && has('key')) {
      button(x + w - 226, y + 116, 190, 52, '🗝 Turn the key', () => {
        game.padlockOpen = true; audio.unlock();
        burst(1080, 330, '#ffd76a', 20);
        if (game.doorKeypadOpen) { game.panel = null; say('Both locks open! Click the door and walk out.'); }
        else say('The padlock snaps open. The keypad bolt still holds.');
        updateScore();
      }, { size: 20, fill: '#2e5d3a' });
    }
    ctx.strokeStyle = 'rgba(201,162,77,0.4)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x + 40, y + 204); ctx.lineTo(x + w - 40, y + 204); ctx.stroke();
    // keypad row
    text(game.doorKeypadOpen ? '🔓' : '⌨', x + 90, y + 272, 48, '#fff');
    text('Door keypad', x + 150, y + 256, 24, '#f2e6c8', 'left', 'Georgia, serif', 'bold');
    text(game.doorKeypadOpen ? 'Open. The bolt has retracted.'
      : game.fuseIn ? 'Powered and waiting for four digits.'
      : 'Dark — no power. Check the fuse box.', x + 150, y + 290, 19, '#a8935e', 'left');
    if (!game.doorKeypadOpen && game.fuseIn) {
      button(x + w - 226, y + 248, 190, 52, 'Enter code', () => {
        game.panel = { type: 'keypad', target: 'door', entry: '', title: 'Door keypad' };
        audio.click();
      }, { size: 20, fill: '#2e5d3a' });
    }
    text(game.padlockOpen && game.doorKeypadOpen
      ? 'Both locks are open — close this and walk out!'
      : 'Two locks, two different kinds of answer.',
      x + w / 2, y + 440 - 52, 19, '#a8935e');
  }
}

// ---------- screens ----------
function drawTitle(t) {
  ctx.fillStyle = 'rgba(8,6,18,0.62)'; ctx.fillRect(0, 0, W, H);
  text('🔐', 640, 118, 54, '#fff');
  text("THE CLOCKMAKER'S", 640, 182, 58, '#e8cf96', 'center', 'Georgia, serif', 'bold');
  text('V A U L T', 640, 244, 72, '#ffd76a', 'center', 'Georgia, serif', 'bold');
  text('One room. Three locks. Every clue in plain sight.', 640, 300, 24, '#d8cdb2');
  text('Search the room, pocket what you find, and think like the clockmaker.',
    640, 334, 20, '#a8935e');
  DIFFS.forEach((d, i) => {
    const x = 640 - 330 + i * 228, y = 380;
    const hover = mouse.x >= x && mouse.x <= x + 204 && mouse.y >= y && mouse.y <= y + 118;
    fillRR(x, y, 204, 118, 14, hover ? '#4a3a63' : '#241d3a');
    ctx.strokeStyle = '#c9a24d'; ctx.lineWidth = hover ? 4 : 2;
    rr(x, y, 204, 118, 14); ctx.stroke();
    text(`${i + 1} · ${d.name}`, x + 102, y + 34, 26, '#ffd76a', 'center', 'Georgia, serif', 'bold');
    wrapLines(d.blurb, 180, 17).forEach((ln, j) =>
      text(ln, x + 102, y + 68 + j * 24, 17, '#d8cdb2'));
    clickables.push({ x, y, w: 204, h: 118, fn: () => startGame(i) });
  });
  text('Mouse / touch to examine · keyboard: Tab + Enter, digits on keypads, H hint, P pause, M mute',
    640, 552, 18, '#8a93ad');
  text('Pick a difficulty to be locked in. The clock is already ticking…',
    640, 588, 19, '#a8935e');
}

function statRows(rows, cx, y) {
  rows.forEach(([label, value], i) => {
    text(label, cx - 190, y + i * 40, 22, '#a8935e', 'left');
    text(value, cx + 190, y + i * 40, 24, '#f2e6c8', 'right', 'Georgia, serif', 'bold');
  });
}

function drawEnd(t) {
  const won = game.screen === 'won';
  ctx.fillStyle = won ? 'rgba(20,16,6,0.55)' : 'rgba(6,6,16,0.72)';
  ctx.fillRect(0, 0, W, H);
  const x = 340, y = 108, w = 600, h = 470;
  fillRR(x, y, w, h, 18, '#1e1832');
  ctx.strokeStyle = won ? '#ffd76a' : '#59637f'; ctx.lineWidth = 3;
  rr(x, y, w, h, 18); ctx.stroke();
  text(won ? '☀ YOU ESCAPED!' : '🌙 STILL LOCKED IN', 640, y + 62, 46,
    won ? '#ffd76a' : '#aeb9d4', 'center', 'Georgia, serif', 'bold');
  text(won
    ? 'Dawn over the rooftops. The clockmaker would be proud — or furious.'
    : 'The candle gutters out. The vault keeps its guest another night.',
    640, y + 112, 19, '#d8cdb2');
  statRows([
    ['Difficulty', DIFFS[game.diff].name],
    ['Locks opened', `${locksOpen()} / 3`],
    ['Time ' + (won ? 'to spare' : 'survived'), won ? fmtTime(game.timeLeft) : fmtTime(game.elapsed)],
    ['Clicks · mistakes · hints', `${game.clicks} · ${game.mistakes} · ${game.hintsUsed}`],
    ['FINAL SCORE', String(game.finalScore)],
  ], 640, y + 176);
  button(640 - 230, y + h - 84, 210, 56, '↻ Play again (R)', () => startGame(game.diff), { size: 21 });
  button(640 + 20, y + h - 84, 210, 56, 'Change difficulty', () => {
    game.screen = 'title'; audio.click();
  }, { size: 21 });
}

function drawHotspotHints(t) {
  if (game.screen !== 'playing' || game.panel) return;
  const hover = hotspotAt(mouse.x, mouse.y);
  game.hoverId = hover ? hover.id : null;
  const focus = game.focusIdx >= 0 ? HOTSPOTS[game.focusIdx] : null;
  const show = hover || focus;
  if (show) {
    ctx.strokeStyle = 'rgba(255,215,106,0.85)'; ctx.lineWidth = 3;
    ctx.setLineDash([10, 7]); ctx.lineDashOffset = -t * 30;
    rr(show.x - 4, show.y - 4, show.w + 8, show.h + 8, 12); ctx.stroke();
    ctx.setLineDash([]);
    const label = show.label + (game.selected ? `  ← use ${game.selected}` : '');
    ctx.font = 'bold 19px Georgia, serif';
    const tw = ctx.measureText(label).width + 28;
    const lx = Math.min(W - tw - 8, Math.max(8, show.x + show.w / 2 - tw / 2));
    const ly = Math.max(72, show.y - 44);
    fillRR(lx, ly, tw, 34, 9, 'rgba(13,10,24,0.92)');
    ctx.strokeStyle = '#c9a24d'; ctx.lineWidth = 2; rr(lx, ly, tw, 34, 9); ctx.stroke();
    text(label, lx + tw / 2, ly + 18, 19, '#ffe9a3', 'center', 'Georgia, serif', 'bold');
  }
  if (game.hintTarget && game.hintT > 0) {
    const h = HOTSPOTS.find((s) => s.id === game.hintTarget);
    if (h) {
      const pulse = 0.5 + Math.sin(t * 7) * 0.5;
      ctx.strokeStyle = `rgba(125,215,255,${0.45 + pulse * 0.55})`;
      ctx.lineWidth = 4;
      rr(h.x - 9 - pulse * 4, h.y - 9 - pulse * 4, h.w + 18 + pulse * 8, h.h + 18 + pulse * 8, 14);
      ctx.stroke();
      text('💡', h.x + h.w / 2, h.y - 26, 30, '#fff');
    }
  }
}

function draw(t) {
  clickables = [];
  ctx.save();
  if (game.shake > 0) {
    ctx.translate((Math.random() - 0.5) * game.shake * 22, (Math.random() - 0.5) * game.shake * 14);
  }
  drawRoom(t);
  drawHotspotHints(t);
  // particles above the room, below the HUD
  for (const pt of game.particles) {
    ctx.globalAlpha = Math.max(0, pt.life);
    ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r, 0, 6.29);
    ctx.fillStyle = pt.color; ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  drawHUD(t);
  drawBottom(t);
  if (game.screen === 'title') drawTitle(t);
  else if (game.screen === 'paused') {
    ctx.fillStyle = 'rgba(5,4,12,0.66)'; ctx.fillRect(0, 0, W, H);
    text('⏸ PAUSED', 640, 320, 54, '#e8cf96', 'center', 'Georgia, serif', 'bold');
    text('The pendulum waits with you. Press P to resume.', 640, 376, 22, '#d8cdb2');
    button(640 - 110, 420, 220, 56, 'Resume', () => { game.screen = 'playing'; audio.click(); }, { size: 23 });
  } else if (game.screen === 'won' || game.screen === 'lost') drawEnd(t);
  else drawPanel(t);
}

// ---------- screenshot scenes / boot ----------
newRun(1, seedParam);
if (shot === 'cover') {
  game.screen = 'title';
} else if (shot === 'play') {
  game.screen = 'playing';
  game.drawerOpen = true; game.ventOpen = true;
  give('screwdriver', 'Screwdriver', '🪛');
  give('key', 'Brass key', '🗝');
  game.timeLeft = 7 * 60 + 24; game.elapsed = 96; game.clicks = 14;
  say('A brass key from the vent. The painting\'s symbols must mean something…');
  game.messageT = 999;
  updateScore();
} else if (shot === 'keypad') {
  game.screen = 'playing';
  game.panel = { type: 'keypad', target: 'drawer', entry: game.drawerCode.slice(0, 2), title: 'Desk drawer — keypad lock' };
  game.timeLeft = 8 * 60 + 41;
  updateScore();
} else if (shot === 'dials') {
  game.screen = 'playing';
  game.drawerOpen = true; game.ventOpen = true;
  give('screwdriver', 'Screwdriver', '🪛');
  give('key', 'Brass key', '🗝');
  game.dialState = [game.dialAnswer[0], game.dialState[1], game.dialState[2]];
  game.panel = { type: 'dials', title: 'Cabinet — three symbol dials' };
  game.timeLeft = 6 * 60 + 12;
  say('The painting showed ♜ ♠ ☾ — now turn the dials to match.');
  game.messageT = 999;
  updateScore();
} else if (shot === 'end') {
  game.screen = 'playing';
  game.drawerOpen = true; game.ventOpen = true; game.cabinetOpen = true;
  game.fuseIn = true; game.padlockOpen = true; game.doorKeypadOpen = true;
  give('screwdriver', 'Screwdriver', '🪛');
  give('key', 'Brass key', '🗝');
  give('fuse', 'Fuse', '🧨');
  give('note', 'Torn note', '📜');
  game.timeLeft = 3 * 60 + 37; game.elapsed = 323; game.clicks = 41; game.hintsUsed = 1;
  updateScore();
  escapeRoom();
  game.doorT = 1;
  say('Both locks open, the door swings wide — dawn at last.');
  game.messageT = 999;
} else {
  game.screen = 'title';
}

window.__game = game;
window.__activate = activate;
requestAnimationFrame(frame);
