/* Whisker Diner: Pip's Change Counter (G09)
   A kitchen math game for kids aged 6 to 9 by Kamal Ahmed. Vanilla JS + Canvas 2D, no libraries, works offline.
   All art is drawn in code and all sound is synthesized with WebAudio. Nothing leaves the device:
   progress is kept in this browser's local storage only (key wd_g09_v1), and a grown-up can delete it. */
'use strict';
(() => {

// ---------- config ----------
const CFG = { SERIES: 'Whisker Diner', TITLE: "Pip's Change Counter", VERSION: '0.9.0', SAVE_KEY: 'wd_g09_v1' };
const PR = window.WDProblems;
const Q = new URLSearchParams(location.search);
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = k => k * k * (3 - 2 * k);
const backOut = k => { k = clamp(k, 0, 1) - 1; return k * k * (2.70158 * k + 1.70158) + 1; };
const TS = clamp(parseFloat(Q.get('ts')) || 1, 0.25, 10);        // time scale, used by the QA bots
const COVER = Q.get('cover') === '1';
const FRESH = Q.get('fresh') === '1';                             // ignore saved data (QA)
const NODEMO = Q.get('demo') === '0';                             // skip Pip's "Watch me!" orders (QA screenshots)
const ORDERS = 5;
const IDLE_WAVE = 15, IDLE_BREAK = 60;

const seed0 = (parseInt(Q.get('seed'), 10) >>> 0) || ((Math.random() * 4294967296) >>> 0);
const rnd = PR.rngFrom(seed0);
const ri = n => Math.floor(rnd() * n);
const pick = a => a[ri(a.length)];

// ---------- palette ----------
const C = {
  ink: '#2a2433', mint: '#a8e6cf', mintD: '#7fd1b3', mintL: '#c9f1e1', cherry: '#e2384d', cherryD: '#b5263b',
  cream: '#fff4dc', butter: '#ffd23f', chrome: '#d9e1e8', chromeD: '#8d99a6', white: '#ffffff',
  good: '#3fbf7f', warn: '#ffc233', bad: '#ff4d5e', sky: '#bfe9ff', cloth: '#3f8fe8', glow: '#ffd23f', felt: '#5fb88f', feltD: '#3f9a72',
};
const FONT = '"Trebuchet MS", "Segoe UI", system-ui, -apple-system, Roboto, Arial, sans-serif';
const PATRONS = [
  { fur: '#f3dfbf', face: '#fff8ea', eye: '#7ac74f', shirt: '#7cc6e8' },
  { fur: '#8c6b52', face: '#f1dcc4', eye: '#f2b01e', shirt: '#f28c8c', stripes: '#5e4535' },
  { fur: '#8796a8', face: '#e9eef3', eye: '#ffcf3d', shirt: '#ffd166' },
  { fur: '#f6f2ea', face: '#ffffff', eye: '#58b6e8', shirt: '#9be3c4' },
  { fur: '#5b4a46', face: '#cdb9ad', eye: '#9ad94f', shirt: '#c8b6ff' },
  { fur: '#d9c2a7', face: '#fff4e6', eye: '#4fb3a9', shirt: '#ffb3c6' },
  { fur: '#b9a3c9', face: '#f4eef8', eye: '#f2b01e', shirt: '#a8e6cf' },
];

// ---------- the shifts ----------
const SHIFTS = [
  { n: 1, name: 'Morning Coins', rounds: [
    { name: 'Meet the Coins', skills: ['coins'], cust: 'patron', line: 'Learn the coins with Pip.' },
    { name: 'The Tip Jar', skills: ['count'], cust: 'patron', line: 'Count the tips.' },
    { name: 'Pay Exactly', skills: ['pay'], cust: 'patron', line: 'Pay the exact price.' },
    { name: 'Busy Morning', skills: ['count', 'pay'], cust: 'patron', line: 'Count and pay.' },
    { name: 'Velour Orders Tea', skills: ['coins', 'count', 'pay'], cust: 'velour', line: 'Madame Velour wants tea.' },
    { name: 'Grumbles Checks the Till', skills: ['coins', 'count', 'pay'], cust: 'grumbles', line: 'The inspector is here!' },
  ] },
  { n: 2, name: 'Lunch Shift', locked: true, rounds: [
    { name: 'Two Things, One Ticket', skills: ['add'], cust: 'patron', line: 'Add up the lunch tickets.' },
    { name: 'Counting Up', skills: ['change'], cust: 'patron', line: 'Count up to give change.' },
    { name: "Tank's Table", skills: ['add', 'change'], cust: 'tank', line: 'Add it up. Then give change.', chain: true },
    { name: 'Dollar Bills', skills: ['change'], cust: 'patron', line: 'Now the till has bills.', bills: true },
    { name: "Velour's Big Bill", skills: ['add', 'change'], cust: 'velour', line: 'Madame Velour pays big.', bills: true },
    { name: 'Grumbles Checks the Till', skills: ['add', 'change'], cust: 'grumbles', line: 'The inspector is back!', bills: true },
  ] },
  { n: 3, name: 'Pie Night', locked: true },
];
// Shifts open in this build. Shift 1 is free; the others wait for unlock(code). QA (and only QA) may open more with ?open=2.
const BUILD_OPEN = [1];
const OPEN = new Set(BUILD_OPEN.concat(window.__qa ? (Q.get('open') || '').split(',').map(v => parseInt(v, 10)).filter(Boolean) : []));
const shiftOpen = s => !!(s && s.rounds && (!s.locked || OPEN.has(s.n) || SAVE.unlocked));
const SKILL_IDS = ['coins', 'count', 'pay', 'add', 'change'];
const TYPED = k => k === 'count-type' || k === 'add-type';          // answered on the keypad
const COINWORK = k => k === 'pay' || k === 'change';                 // answered by tapping coins onto the counter
const LINES = {
  patron: { hi: ['Hi, Pip!', 'Morning, Pip!', 'Hello there!'], yes: ['Thank you!', 'Yum!', 'Purr-fect!'] },
  velour: { hi: ['Tea, darling.', 'My usual.'], yes: ['...Acceptable.'] },
  grumbles: { hi: ['Let us count.', 'Inspection time.'], yes: ['Hmm. Correct.', 'Noted.'] },
  tank: { hi: ['Lunch.', 'Yes. Food.'], yes: ['Ate it.', 'Yes.'] },
};

// ---------- saving (this device only) ----------
function newSkill() { return { level: 1, up: 0, miss: 0, tried: 0, right: 0, missed: 0, helped: 0, hints: 0 }; }
function freshSave() {
  const sh = () => ({ round: 0, order: 0, done: [0, 0, 0, 0, 0, 0], clears: 0, secs: 0 });
  return { v: 1, skills: { coins: newSkill(), count: newSkill(), pay: newSkill(), add: newSkill(), change: newSkill() }, seen: {},
    shifts: { 1: sh(), 2: sh() },
    secs: 0, last: '', set: { sound: 1, music: 1, voice: 1 }, unlocked: false };
}
function merge(def, d) {
  if (Array.isArray(def)) return Array.isArray(d) && d.length === def.length ? d.map((v, i) => typeof v === typeof def[i] ? v : def[i]) : def;
  if (def && typeof def === 'object') {
    const out = {};
    for (const k of Object.keys(def)) out[k] = d && typeof d === 'object' && k in d ? merge(def[k], d[k]) : def[k];
    return out;
  }
  return typeof d === typeof def ? d : def;
}
function loadSave() {
  if (FRESH) return freshSave();
  try {
    const raw = window.localStorage.getItem(CFG.SAVE_KEY);
    if (!raw) return freshSave();
    const d = JSON.parse(raw), s = merge(freshSave(), d);
    s.seen = {}; if (d && d.seen && typeof d.seen === 'object') for (const k of SKILL_IDS) if (d.seen[k]) s.seen[k] = 1;
    for (const k of SKILL_IDS) s.skills[k].level = clamp(s.skills[k].level | 0, 1, 5);
    for (const n of [1, 2]) { s.shifts[n].round = clamp(s.shifts[n].round | 0, 0, 5); s.shifts[n].order = clamp(s.shifts[n].order | 0, 0, ORDERS - 1); }
    return s;
  } catch (e) { return freshSave(); }
}
function today() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function writeSave() { try { window.localStorage.setItem(CFG.SAVE_KEY, JSON.stringify(SAVE)); } catch (e) { /* storage blocked: play on */ } }
function deleteSave() { try { window.localStorage.removeItem(CFG.SAVE_KEY); } catch (e) { /* nothing to delete */ } SAVE = freshSave(); }
let SAVE = loadSave();
(Q.get('lvl') || '').split(',').forEach(s => {                    // ?lvl=count:4,pay:2 (QA)
  const [k, v] = s.split(':'); if (SAVE.skills[k]) SAVE.skills[k].level = clamp(parseInt(v, 10) || 1, 1, 5);
});
(Q.get('set') || '').split(',').forEach(s => {                    // ?set=music:0,voice:0 (QA)
  const [k, v] = s.split(':'); if (k in SAVE.set) SAVE.set[k] = v === '0' ? 0 : 1;
});

// Unlock for shifts 2 and 3. Version 1 accepts no codes: it must work offline, so it can never call a checkout.
// A later version checks an offline code from the checkout Kamal picks (Polar or Gumroad).
function unlock(code) {
  void code;
  return { ok: false, shifts: SAVE.unlocked ? [1, 2, 3] : [1] };
}

// ---------- canvas and layout ----------
const cv = document.getElementById('game');
let ctx = cv.getContext('2d');
let W = 360, H = 640, scale = 1, dpr = 1;
const L = {};
function layout() {
  L.hudH = 56;
  L.wide = W >= 700;
  if (!L.wide) {
    L.scene = { x: 0, y: L.hudH, w: W, h: 192 };
    L.prompt = { x: 8, y: 252, w: W - 16, h: 52 };
    L.work = { x: Math.round((W - 360) / 2), y: 310, k: 1 };
  } else {
    const sw = Math.round(W * 0.46);
    L.scene = { x: 0, y: L.hudH, w: sw, h: H - L.hudH };
    const cx = sw + (W - sw) / 2, k = clamp((W - sw - 40) / 360, 1, 1.22);   // the work area grows on wide screens
    const pw = Math.max(460, Math.round(360 * k));
    L.prompt = { x: Math.round(cx - pw / 2), y: 84, w: pw, h: 64 };
    L.work = { x: Math.round(cx - 180 * k), y: 170, k };
  }
}
function resize() {
  const vw = Math.max(1, window.innerWidth), vh = Math.max(1, window.innerHeight);
  dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  H = 640;
  W = Math.round(clamp(vw / vh * H, 360, 1200));
  scale = Math.min(vw / W, vh / H);
  const cw = Math.round(W * scale), ch = Math.round(H * scale);
  cv.style.width = cw + 'px'; cv.style.height = ch + 'px';
  cv.width = Math.max(1, Math.round(cw * dpr)); cv.height = Math.max(1, Math.round(ch * dpr));
  layout();
}

// ---------- drawing helpers and the cast (shared Whisker Diner code, copied from G02) ----------
function rrect(x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath(); ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function ell(x, y, rx, ry, rot) { ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot || 0, 0, TAU); }
function fs(fill, stroke, lw) {
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke !== null) { ctx.strokeStyle = stroke || C.ink; ctx.lineWidth = lw || 2; ctx.lineJoin = 'round'; ctx.stroke(); }
}
function text(str, x, y, o) {
  o = o || {};
  const size = o.size || 16;
  ctx.font = `${o.weight || '800'} ${size}px ${FONT}`;
  ctx.textAlign = o.align || 'center'; ctx.textBaseline = o.base || 'middle';
  if (o.stroke) { ctx.lineJoin = 'round'; ctx.strokeStyle = o.stroke; ctx.lineWidth = o.sw || 4; ctx.strokeText(str, x, y); }
  ctx.fillStyle = o.color || C.ink; ctx.fillText(str, x, y);
}
function wrapText(str, maxW, size, weight) {
  ctx.font = `${weight || '700'} ${size}px ${FONT}`;
  const words = str.split(' '), lines = []; let cur = '';
  for (const w of words) {
    const t = cur ? cur + ' ' + w : w;
    if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t;
  }
  if (cur) lines.push(cur);
  return lines;
}
function para(str, x, y, maxW, size, o) {
  o = o || {};
  const lines = wrapText(str, maxW, size, o.weight);
  const lh = size * 1.3;
  lines.forEach((ln, i) => text(ln, x, y + i * lh, Object.assign({ size }, o)));
  return lines.length * lh;
}
function pawPrint(x, y, sz, rot, fill) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot || 0); ctx.fillStyle = fill;
  ell(0, sz * 0.18, sz * 0.42, sz * 0.34); ctx.fill();
  for (const [px, py] of [[-0.42, -0.3], [-0.15, -0.52], [0.15, -0.52], [0.42, -0.3]]) { ell(px * sz, py * sz, sz * 0.15, sz * 0.18); ctx.fill(); }
  ctx.restore();
}
function star(x, y, r, pts, inner) {
  pts = pts || 5; inner = inner || 0.45;
  ctx.beginPath();
  for (let k = 0; k < pts * 2; k++) { const a = -Math.PI / 2 + k * Math.PI / pts, rad = k % 2 ? r * inner : r; ctx.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad); }
  ctx.closePath();
}

// ---------- characters (shared Whisker Diner cast, drawn in code) ----------
function catHead(x, y, r, o) {
  const lw = Math.max(1.4, r * 0.085), line = o.line || C.ink;
  ctx.save(); ctx.translate(x, y); if (o.tilt) ctx.rotate(o.tilt);
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(s * r * 0.95, -r * 0.18); ctx.lineTo(s * r * 0.74, -r * 1.1); ctx.lineTo(s * r * 0.16, -r * 0.72); ctx.closePath();
    fs(o.fur, line, lw);
    ctx.beginPath(); ctx.moveTo(s * r * 0.76, -r * 0.36); ctx.lineTo(s * r * 0.7, -r * 0.88); ctx.lineTo(s * r * 0.36, -r * 0.66); ctx.closePath();
    ctx.fillStyle = o.ear || '#ffb3c1'; ctx.fill();
  }
  if (o.fluffy) {
    for (const s of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(s * r * 0.8, -r * 0.2); ctx.lineTo(s * r * 1.22, r * 0.02); ctx.lineTo(s * r * 0.92, r * 0.18);
      ctx.lineTo(s * r * 1.16, r * 0.38); ctx.lineTo(s * r * 0.7, r * 0.62); ctx.closePath(); fs(o.fur, line, lw);
    }
  }
  ell(0, 0, r, r * 0.86); fs(o.fur, line, lw);
  ctx.save(); ell(0, 0, r, r * 0.86); ctx.clip();
  if (o.stripes) {
    ctx.strokeStyle = o.stripes; ctx.lineWidth = r * 0.11; ctx.lineCap = 'round';
    for (const dx of [-0.28, 0, 0.28]) { ctx.beginPath(); ctx.moveTo(dx * r, -r * 0.9); ctx.lineTo(dx * r * 0.75, -r * 0.5); ctx.stroke(); }
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * r * 1.02, -r * 0.05); ctx.lineTo(s * r * 0.72, r * 0.02); ctx.stroke(); }
  }
  if (o.spots) {                                    // Velour's rosettes
    for (const [px, py, k] of [[-0.52, -0.5, 1], [0.48, -0.55, 1], [-0.05, -0.68, 0.9], [-0.78, 0.0, 0.8], [0.8, 0.02, 0.8], [0.22, -0.32, 0.7], [-0.3, -0.28, 0.7]]) {
      ell(px * r, py * r, r * 0.13 * k, r * 0.11 * k); ctx.strokeStyle = '#5a3414'; ctx.lineWidth = r * 0.07; ctx.stroke();
      ctx.fillStyle = '#9a5f28'; ctx.fill();
    }
  }
  if (o.whiteFace) { ctx.fillStyle = o.face; ell(0, r * 0.5, r * 0.82, r * 0.58); ctx.fill(); }
  ctx.restore();
  ctx.fillStyle = o.face || C.cream;
  ell(-r * 0.2, r * 0.33, r * 0.25, r * 0.19); ctx.fill(); ell(r * 0.2, r * 0.33, r * 0.25, r * 0.19); ctx.fill();
  ctx.fillStyle = 'rgba(255,110,140,0.3)';
  ell(-r * 0.62, r * 0.3, r * 0.15, r * 0.09); ctx.fill(); ell(r * 0.62, r * 0.3, r * 0.15, r * 0.09); ctx.fill();
  eyes(r, o, line, lw);
  ctx.beginPath(); ctx.moveTo(-r * 0.11, r * 0.15); ctx.lineTo(r * 0.11, r * 0.15); ctx.lineTo(0, r * 0.27); ctx.closePath();
  fs(o.nose || '#ff8fa3', line, lw * 0.55);
  mouth(r, o, line, lw);
  ctx.strokeStyle = o.whisk || 'rgba(42,36,51,0.7)'; ctx.lineWidth = Math.max(1, r * 0.045); ctx.lineCap = 'round';
  for (const s of [-1, 1]) for (const k of [-1, 0, 1]) {
    ctx.beginPath(); ctx.moveTo(s * r * 0.44, r * (0.32 + k * 0.07)); ctx.lineTo(s * r * (o.longWhisk ? 1.45 : 1.22), r * (0.24 + k * 0.17)); ctx.stroke();
  }
  ctx.restore();
}
function eyes(r, o, line, lw) {
  const big = o.big || 1, ex = r * 0.4, ey = -r * 0.04, ew = r * 0.19 * big, eh = r * 0.23 * big;
  for (const s of [-1, 1]) {
    const cx = s * ex, cy = ey, ex2 = o.expr || 'normal';
    if (ex2 === 'happy') {
      ctx.beginPath(); ctx.arc(cx, cy + eh * 0.35, ew * 0.85, Math.PI * 1.12, Math.PI * 1.88);
      ctx.strokeStyle = line === '#0a0a0f' ? '#a6e22e' : line; ctx.lineWidth = lw * 1.3; ctx.lineCap = 'round'; ctx.stroke(); continue;
    }
    if (ex2 === 'dizzy') {
      ctx.strokeStyle = line; ctx.lineWidth = lw; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(cx - ew * 0.8, cy - eh * 0.6); ctx.lineTo(cx + ew * 0.8, cy + eh * 0.6);
      ctx.moveTo(cx + ew * 0.8, cy - eh * 0.6); ctx.lineTo(cx - ew * 0.8, cy + eh * 0.6); ctx.stroke(); continue;
    }
    if (ex2 === 'closed') {
      ctx.beginPath(); ctx.moveTo(cx - ew, cy); ctx.lineTo(cx + ew, cy); ctx.strokeStyle = line; ctx.lineWidth = lw * 1.2; ctx.lineCap = 'round'; ctx.stroke(); continue;
    }
    if (ex2 === 'shock') {
      ell(cx, cy, ew * 1.1, eh * 1.1); fs('#ffffff', line, lw);
      ell(cx, cy, ew * 0.28, eh * 0.28); ctx.fillStyle = C.ink; ctx.fill(); continue;
    }
    ell(cx, cy, ew, eh); fs(o.eye, line, lw);
    ell(cx + (o.look || 0) * ew * 0.3, cy + eh * 0.06, ew * 0.48, eh * 0.7); ctx.fillStyle = '#1b1622'; ctx.fill();
    ctx.fillStyle = '#ffffff'; ell(cx - ew * 0.3, cy - eh * 0.36, ew * 0.32, ew * 0.32); ctx.fill();
    ell(cx + ew * 0.3, cy + eh * 0.34, ew * 0.13, ew * 0.13); ctx.fill();
    if (ex2 === 'sleepy') {
      ctx.save(); ell(cx, cy, ew * 1.12, eh * 1.12); ctx.clip(); ctx.fillStyle = o.fur;
      ctx.fillRect(cx - ew * 1.3, cy - eh * 1.3, ew * 2.6, eh * 1.25); ctx.restore();
      ctx.beginPath(); ctx.moveTo(cx - ew * 1.05, cy - eh * 0.05); ctx.lineTo(cx + ew * 1.05, cy - eh * 0.05);
      ctx.strokeStyle = o.lidLine || line; ctx.lineWidth = lw; ctx.stroke();
    }
    if (ex2 === 'angry') {
      ctx.beginPath(); ctx.moveTo(cx + s * ew * 1.2, cy - eh * 1.45); ctx.lineTo(cx - s * ew * 0.9, cy - eh * 0.85);
      ctx.strokeStyle = line; ctx.lineWidth = lw * 1.4; ctx.lineCap = 'round'; ctx.stroke();
    }
    if (o.lashes) {
      ctx.strokeStyle = line; ctx.lineWidth = lw * 0.8; ctx.lineCap = 'round';
      for (let k = 0; k < 3; k++) {
        const a = -Math.PI / 2 + s * (0.35 + k * 0.32);
        ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * ew, cy + Math.sin(a) * eh);
        ctx.lineTo(cx + Math.cos(a) * ew * 1.5, cy + Math.sin(a) * eh * 1.45); ctx.stroke();
      }
    }
  }
}
function mouth(r, o, line, lw) {
  const m = o.mouth || (o.expr === 'shock' ? 'open' : o.expr === 'happy' ? 'smile' : o.expr === 'angry' ? 'frown' : 'w');
  ctx.lineCap = 'round';
  if (m === 'open') { ell(0, r * 0.47, r * 0.12, r * 0.16); fs('#7a2235', line, lw * 0.6); }
  else if (m === 'chomp') { ell(0, r * 0.45, r * 0.2, r * 0.13); fs('#7a2235', line, lw * 0.6); }
  else if (m === 'smile') {
    ctx.beginPath(); ctx.moveTo(-r * 0.19, r * 0.35); ctx.quadraticCurveTo(0, r * 0.66, r * 0.19, r * 0.35); ctx.closePath(); fs('#c2405a', line, lw * 0.6);
  } else if (m === 'frown') {
    ctx.beginPath(); ctx.moveTo(-r * 0.16, r * 0.47); ctx.quadraticCurveTo(0, r * 0.33, r * 0.16, r * 0.47); ctx.strokeStyle = line; ctx.lineWidth = lw * 0.7; ctx.stroke();
  } else if (m === 'flat') {
    ctx.beginPath(); ctx.moveTo(-r * 0.12, r * 0.38); ctx.lineTo(r * 0.12, r * 0.38); ctx.strokeStyle = o.whisk || line; ctx.lineWidth = lw * 0.6; ctx.stroke();
  } else {
    ctx.beginPath(); ctx.moveTo(-r * 0.17, r * 0.33); ctx.quadraticCurveTo(-r * 0.085, r * 0.44, 0, r * 0.29);
    ctx.quadraticCurveTo(r * 0.085, r * 0.44, r * 0.17, r * 0.33); ctx.strokeStyle = line; ctx.lineWidth = lw * 0.6; ctx.stroke();
  }
}

// Pip: grey kitten, curly tuft, big blue eyes, yellow apron, blue cloth
function drawPip(x, y, s, o) {
  o = o || {};
  const ph = o.phase || 0, sq = o.squash || 0;
  ctx.save(); ctx.translate(x, y); ctx.scale(s * (1 + sq * 0.14), s * (1 - sq * 0.14));
  if (o.flip) ctx.scale(-1, 1);
  const fur = '#a9b1bc', bob = o.run ? -Math.abs(Math.sin(ph * 18)) * 3 : Math.sin(ph * 3) * 0.8;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-9, -12); ctx.quadraticCurveTo(-25, -16, -21, -33 + Math.sin(ph * 4) * 3);
  ctx.strokeStyle = C.ink; ctx.lineWidth = 7.5; ctx.stroke(); ctx.strokeStyle = fur; ctx.lineWidth = 4.5; ctx.stroke();
  const st = o.run ? Math.sin(ph * 18) * 3 : 0;
  ell(-6 + st, -2, 5.5, 3.6); fs('#ffffff', C.ink, 1.6); ell(6 - st, -2, 5.5, 3.6); fs('#ffffff', C.ink, 1.6);
  ell(0, -17 + bob, 12, 14); fs(fur, C.ink, 2);
  ctx.beginPath(); ctx.moveTo(-9, -28 + bob); ctx.lineTo(9, -28 + bob); ctx.lineTo(15, 1.5); ctx.quadraticCurveTo(0, 6, -15, 1.5); ctx.closePath();
  fs(C.butter, C.ink, 2);
  rrect(-6, -15 + bob, 12, 7, 2); fs(null, '#d9a400', 1.4);
  // left arm hangs; right arm holds the cloth and scrubs when wiping
  ctx.beginPath(); ctx.moveTo(-10, -27 + bob); ctx.lineTo(-15, -12 + bob); ctx.strokeStyle = C.ink; ctx.lineWidth = 7; ctx.stroke();
  ctx.strokeStyle = fur; ctx.lineWidth = 4.2; ctx.stroke(); ell(-15, -11 + bob, 3.4, 3.4); fs('#ffffff', C.ink, 1.3);
  const scrub = o.wipe ? Math.sin(ph * 30) : 0;
  const hx = o.wipe ? 17 + scrub * 6 : 16, hy = o.wipe ? -3 : -13 + bob;
  ctx.beginPath(); ctx.moveTo(10, -27 + bob); ctx.lineTo(hx, hy); ctx.strokeStyle = C.ink; ctx.lineWidth = 7; ctx.stroke();
  ctx.strokeStyle = fur; ctx.lineWidth = 4.2; ctx.stroke();
  ctx.save(); ctx.translate(hx + 1, hy + 3); ctx.rotate(o.wipe ? scrub * 0.4 : 0.3);
  rrect(-8, -5, 16, 10, 3); fs(C.cloth, C.ink, 1.6);
  ctx.strokeStyle = '#8fc4ff'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(-5, -1); ctx.lineTo(5, -1); ctx.moveTo(-5, 2.5); ctx.lineTo(5, 2.5); ctx.stroke();
  ctx.restore();
  ell(hx, hy, 3.4, 3.4); fs('#ffffff', C.ink, 1.3);
  catHead(0, -41 + bob, 15, { fur, face: '#ffffff', eye: '#5ec4ff', big: 1.38, whiteFace: true, expr: o.expr, ear: '#ffb3c1' });
  const hat = o.hat !== undefined && o.hat !== null;
  if (hat) napkinHat(-3, -52 + bob, o.hat, o);
  const tf = (o.tuft || 0) * 5, tx = hat ? 12 : 0, ty = hat ? 4 : 0;   // with the hat on, the curl pokes out at the side
  ctx.beginPath(); ctx.moveTo(-2 + tx, -53 + bob + ty); ctx.quadraticCurveTo(-6 + tx, -62 + bob - tf + ty, 1 + tx, -64 + bob - tf + ty);
  ctx.quadraticCurveTo(7 + tx, -64 + bob - tf + ty, 5 + tx, -59 + bob - tf * 0.6 + ty); ctx.quadraticCurveTo(2 + tx, -57 + bob + ty, 3 + tx, -60 + bob - tf * 0.5 + ty);
  ctx.strokeStyle = C.ink; ctx.lineWidth = 4.2; ctx.stroke(); ctx.strokeStyle = fur; ctx.lineWidth = 2.2; ctx.stroke();
  ctx.restore();
  if (o.stars) {                                    // dizzy stars after a bump
    for (let k = 0; k < 3; k++) {
      const a = ph * 6 + k * TAU / 3;
      star(x + Math.cos(a) * 14 * s, y - 70 * s + Math.sin(a) * 5 * s, 7 * s, 5); fs(C.butter, C.ink, 1.2);
    }
  }
}

// Inspector Grumbles: stout fawn pug, black mask, round wire glasses, brown bowler hat, blank clipboard
function drawGrumbles(x, y, s, o) {
  o = o || {};
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  if (o.flip) ctx.scale(-1, 1);
  const fawn = '#d9b88a', dark = '#3a2b26', st = o.state || 'idle', ph = o.phase || 0;
  const tilt = st === 'choo' ? 0.25 : st === 'ahh' ? -0.12 - Math.sin(ph * 10) * 0.03 : 0;
  const step = o.walk ? Math.sin(o.walk * Math.PI) : 0;
  ell(-11, -5 - step * 3, 9, 6); fs(fawn, C.ink, 2); ell(11, -5, 9, 6); fs(fawn, C.ink, 2);
  ctx.translate(0, -step * 4);
  ell(0, -32, 23, 28); fs(fawn, C.ink, 2.2);
  ctx.beginPath(); ctx.moveTo(14, -48); ctx.quadraticCurveTo(26, -52, 22, -40); ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.stroke();   // curly tail peeks out
  ctx.save(); ctx.translate(-4, -34); ctx.rotate(-0.12 + (o.stamp ? -0.3 : 0)); rrect(-15, -16, 26, 32, 3); fs('#8b5a2b', C.ink, 2); rrect(-12, -11, 20, 25, 2); fs('#ffffff', null);
  ctx.strokeStyle = '#b9c2cc'; ctx.lineWidth = 1.5; for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.moveTo(-9, -6 + k * 6); ctx.lineTo(5, -6 + k * 6); ctx.stroke(); }
  rrect(-6, -18, 8, 5, 1.5); fs('#c0c7cf', C.ink, 1.2); ctx.restore();
  ctx.save(); ctx.translate(0, -76); ctx.rotate(tilt);
  for (const k of [-1, 1]) { ctx.beginPath(); ctx.moveTo(k * 17, -14); ctx.lineTo(k * 30, -4); ctx.lineTo(k * 20, 4); ctx.closePath(); fs(dark, C.ink, 2); }
  rrect(-24, -20, 48, 40, 18); fs(fawn, C.ink, 2.2);
  ctx.strokeStyle = '#a7865a'; ctx.lineWidth = 1.8;
  for (const k of [0, 1]) { ctx.beginPath(); ctx.moveTo(-10, -12 + k * 5); ctx.quadraticCurveTo(0, -16 + k * 5, 10, -12 + k * 5); ctx.stroke(); }
  ell(0, 7, 15, 12); ctx.fillStyle = dark; ctx.fill();
  if (st === 'ahh' || st === 'choo') { for (const k of [-1, 1]) { ctx.beginPath(); ctx.moveTo(k * 14, -3); ctx.lineTo(k * 6, -1); ctx.strokeStyle = C.ink; ctx.lineWidth = 2.4; ctx.stroke(); } }
  else {
    for (const k of [-1, 1]) { ell(k * 10, -3, 5.5, 5.5); fs('#1b1622', null); ell(k * 10 - 1.6, -4.6, 1.7, 1.7); ctx.fillStyle = '#fff'; ctx.fill(); }
    if (o.frown) for (const k of [-1, 1]) { ctx.beginPath(); ctx.moveTo(k * 16, -12); ctx.lineTo(k * 5, -9); ctx.strokeStyle = C.ink; ctx.lineWidth = 2.6; ctx.stroke(); }
  }
  ctx.strokeStyle = '#8b8f99'; ctx.lineWidth = 1.8;
  for (const k of [-1, 1]) { ell(k * 10, -3, 8.5, 8.5); ctx.stroke(); }
  ctx.beginPath(); ctx.moveTo(-1.5, -3); ctx.lineTo(1.5, -3); ctx.stroke();
  ell(0, 4, 5, 3.5); ctx.fillStyle = '#120c0c'; ctx.fill();
  if (st === 'choo') { ell(0, 14, 6, 5); fs('#7a2235', C.ink, 1.4); }
  else { ctx.beginPath(); ctx.moveTo(-6, 14); ctx.quadraticCurveTo(0, 10, 6, 14); ctx.strokeStyle = '#d9b88a'; ctx.lineWidth = 1.6; ctx.stroke(); }
  const lift = (o.hatLift || 0) * 16;
  ctx.translate(0, -lift); ctx.rotate(-(o.hatLift || 0) * 0.3);
  ell(0, -20, 23, 4.5); fs('#6b4226', C.ink, 2);
  ctx.beginPath(); ctx.arc(0, -21, 14, Math.PI, 0); ctx.closePath(); fs('#6b4226', C.ink, 2);
  rrect(-14, -26, 28, 4, 1); fs('#3c2414', null);
  ctx.restore();
  ctx.restore();
}

// Pip's paper napkin folded into a hat (series bible: he wears it until he earns a real chef's hat).
// One star slot per shift; a finished shift stamps its star. o.hatNew / o.hatK animate the newest stamp.
const HAT_SLOTS = [[0, -11], [-6, -6], [6, -6]];
function napkinHat(x, y, stars, o) {
  o = o || {};
  ctx.save(); ctx.translate(x, y); ctx.rotate(-0.2);
  ctx.beginPath(); ctx.moveTo(-15, 0); ctx.lineTo(-1, -23); ctx.lineTo(15, 0); ctx.closePath(); fs('#ffffff', C.ink, 1.8);
  ctx.beginPath(); ctx.moveTo(-1, -23); ctx.lineTo(1, -3); ctx.strokeStyle = '#d5dde6'; ctx.lineWidth = 1.3; ctx.stroke();   // the fold
  rrect(-17, -4, 34, 8, 2); fs('#f3f8ff', C.ink, 1.6);
  ctx.strokeStyle = '#7fb6f0'; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(-15, -0.5); ctx.lineTo(15, -0.5); ctx.stroke();
  for (let i = 0; i < Math.min(3, stars); i++) {
    let sc = 1;
    if (o.hatNew === i) { sc = o.hatK === undefined ? 1 : o.hatK; if (sc <= 0) continue; }
    const [sx, sy] = HAT_SLOTS[i];
    ctx.save(); ctx.translate(sx, sy); ctx.scale(sc, sc); star(0, 0, 4.2); fs(C.butter, C.ink, 1); ctx.restore();
  }
  ctx.restore();
}
function chefHat(x, y, s) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  for (const [px, py, pr] of [[-12, -18, 12], [12, -18, 12], [0, -27, 14]]) { ell(px, py, pr, pr); fs('#ffffff', C.ink, 2); }
  ell(0, -20, 14, 8); ctx.fillStyle = '#ffffff'; ctx.fill();
  rrect(-18, -8, 36, 13, 3); fs('#ffffff', C.ink, 2);
  ctx.restore();
}
function drawButter(x, y, s, o) {
  o = o || {};
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  const fur = '#f39a3c', shake = o.panic ? Math.sin((o.phase || 0) * 60) * 2 : 0;
  ctx.translate(shake, 0);
  ell(0, 6, 42, 36); fs('#ffffff', C.ink, 2.2);
  ctx.fillStyle = C.ink; for (const bx of [-9, 9]) for (const by of [-10, 2, 14]) { ell(bx, by, 2.2, 2.2); ctx.fill(); }
  for (const k of [-1, 1]) {
    ctx.save(); ctx.translate(k * 30, -12); ctx.rotate(o.panic ? k * 2.5 : k * -0.35); ell(0, -12, 9, 17); fs('#ffffff', C.ink, 2); ell(0, -28, 7.5, 7); fs(fur, C.ink, 2); ctx.restore();
  }
  ctx.beginPath(); ctx.moveTo(-16, -27); ctx.lineTo(16, -27); ctx.lineTo(0, -9); ctx.closePath(); fs(C.cherry, C.ink, 2);
  ell(0, -27, 5, 4); fs(C.cherryD, C.ink, 1.6);
  catHead(0, -54, 28, { fur, face: '#fff3dc', eye: '#f2b01e', expr: o.expr, fluffy: true, stripes: '#d9772a', whisk: '#ffffff', longWhisk: true, mouth: o.mouth, look: o.look });
  chefHat(0, -76, 1);
  ctx.restore();
}
// Madame Velour: golden spotted coat, purple beret, gold cat-eye glasses, lavender scarf, green eyes (the regular critic)
function drawVelour(x, y, r, o) {
  o = o || {};
  ell(x, y + r * 1.3, r * 1.15, r * 0.72); fs('#e3a83b', C.ink, 2);
  ctx.beginPath(); ctx.moveTo(x - r * 0.95, y + r * 0.75); ctx.quadraticCurveTo(x, y + r * 1.25, x + r * 0.95, y + r * 0.75);
  ctx.lineTo(x + r * 0.7, y + r * 1.2); ctx.quadraticCurveTo(x, y + r * 1.55, x - r * 0.7, y + r * 1.2); ctx.closePath(); fs('#c9a8ef', C.ink, 2);
  ctx.beginPath(); ctx.moveTo(x + r * 0.45, y + r * 1.2); ctx.lineTo(x + r * 0.85, y + r * 2.1); ctx.lineTo(x + r * 0.35, y + r * 2.0); ctx.closePath(); fs('#c9a8ef', C.ink, 2);
  catHead(x, y, r, { fur: '#e3a83b', face: '#fff1d8', eye: '#1fbf75', spots: true, lashes: true, expr: o.expr, ear: '#f7c6a0', mouth: o.mouth, look: o.look, tilt: o.tilt });
  ctx.save(); ctx.translate(x, y); if (o.tilt) ctx.rotate(o.tilt);
  const ew = r * 0.19, eh = r * 0.23, gy = -r * 0.04;
  ctx.strokeStyle = '#d4a017'; ctx.lineWidth = Math.max(1.6, r * 0.08); ctx.fillStyle = '#d4a017';
  for (const s of [-1, 1]) {
    const cx = s * r * 0.4;
    ell(cx, gy, ew * 1.6, eh * 1.25); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + s * ew * 1.2, gy - eh * 0.7); ctx.lineTo(cx + s * ew * 2.15, gy - eh * 1.65); ctx.lineTo(cx + s * ew * 1.55, gy - eh * 0.1); ctx.closePath(); ctx.fill();
  }
  ctx.beginPath(); ctx.moveTo(-r * 0.4 + ew * 1.6, gy); ctx.quadraticCurveTo(0, gy - r * 0.1, r * 0.4 - ew * 1.6, gy); ctx.stroke();
  ctx.translate(r * 0.2, -r * 0.78); ctx.rotate(0.28);
  ell(0, 0, r * 0.78, r * 0.3); fs('#6c2aa6', C.ink, 2); ell(0, -r * 0.3, r * 0.08, r * 0.08); fs('#6c2aa6', C.ink, 1.5);
  ctx.restore();
}
function drawTank(x, y, s, o) {
  o = o || {};
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  if (o.flip) ctx.scale(-1, 1);
  const fur = '#23232d', line = '#0a0a0f', w = o.walk ? Math.sin(o.walk) : 0;
  ell(-17 + w * 5, -6, 13, 8); fs(fur, line, 2); ell(17 - w * 5, -6, 13, 8); fs(fur, line, 2);
  ctx.translate(0, -Math.abs(w) * 3);
  ell(0, -58, 47, 56); fs(fur, line, 2.4);
  ell(0, -50, 33, 38); ctx.fillStyle = '#30303d'; ctx.fill();
  ctx.save(); ctx.translate(-42, -72); ctx.rotate(0.35); ell(0, 0, 11, 27); fs(fur, line, 2); ctx.restore();
  ctx.save(); ctx.translate(42, -68); ctx.rotate(-0.3); ell(0, 0, 11, 26); fs(fur, line, 2); ctx.restore();
  if (o.fish) { ctx.save(); ctx.translate(48, -92); ctx.rotate(-0.5); drawMess('bones', 0, 0, { s: 1.1, seed: 3 }); ctx.restore(); }
  ctx.beginPath(); ctx.moveTo(0, -106); ctx.lineTo(-17, -114); ctx.lineTo(-17, -98); ctx.closePath(); fs('#5ec8f2', line, 2);
  ctx.beginPath(); ctx.moveTo(0, -106); ctx.lineTo(17, -114); ctx.lineTo(17, -98); ctx.closePath(); fs('#5ec8f2', line, 2);
  ell(0, -106, 4.5, 4.5); fs('#3aa9d6', line, 1.6);
  catHead(0, -136, 33, { fur, line, eye: '#a6e22e', expr: o.happy ? 'happy' : 'sleepy', ear: '#6b4656', face: '#34343f',
    mouth: o.happy ? 'chomp' : 'flat', whisk: 'rgba(235,235,245,0.85)', lidLine: '#55556a', nose: '#9a6a7a' });
  ctx.restore();
}
function drawMess() { /* G02's floor messes are not used in this game */ }
function drawPatron(x, y, r, look, o) {
  o = o || {};
  ell(x, y + r * 1.3, r * 1.12, r * 0.72); fs(look.shirt, C.ink, 2);
  ctx.beginPath(); ctx.moveTo(x - r * 0.35, y + r * 0.72); ctx.lineTo(x, y + r * 1.05); ctx.lineTo(x + r * 0.35, y + r * 0.72); ctx.strokeStyle = C.ink; ctx.lineWidth = 1.6; ctx.stroke();
  catHead(x, y, r, { fur: look.fur, face: look.face, eye: look.eye, stripes: look.stripes, expr: o.expr, look: o.lookDir, mouth: o.mouth, tilt: o.tilt });
}

// ---------- coins and bills (coins to scale: 2.8 px per mm at phone size; value printed on every coin) ----------
const METAL = {
  copper: { face: '#e0995c', rim: '#a8622e', text: '#4a230a', hi: 'rgba(255,226,190,0.8)', tick: '#7a4219' },
  silver: { face: '#e3e8ee', rim: '#9aa5b2', text: '#2a2433', hi: 'rgba(255,255,255,0.95)', tick: '#5f6b78' },
};
function drawCoin(id, x, y, o) {
  o = o || {};
  const c = PR.COINS[id], k = o.k || 1;
  if (c.bill) { drawBill(id, x, y, k, o); return; }
  const r = PR.coinRadius(id) * k, m = METAL[c.metal];
  ctx.save();
  if (o.alpha !== undefined) ctx.globalAlpha *= o.alpha;
  if (o.glow) { const g = r + 7 + Math.sin(S.t * 6) * 2; ell(x, y, g, g); ctx.fillStyle = 'rgba(255,210,63,0.6)'; ctx.fill(); }
  ell(x + 1.5, y + 3, r, r); ctx.fillStyle = 'rgba(42,36,51,0.22)'; ctx.fill();
  ell(x, y, r, r); fs(m.rim, C.ink, 2);
  if (c.ridged) {                                   // ridged edge (dime, quarter), drawn as ticks
    ctx.strokeStyle = m.tick; ctx.lineWidth = 1.3; ctx.beginPath();
    const n = Math.round(r * 1.7);
    for (let i = 0; i < n; i++) { const a = i / n * TAU; ctx.moveTo(x + Math.cos(a) * (r - 1.2), y + Math.sin(a) * (r - 1.2)); ctx.lineTo(x + Math.cos(a) * r * 0.86, y + Math.sin(a) * r * 0.86); }
    ctx.stroke();
  }
  ell(x, y, r * 0.84, r * 0.84); fs(m.face, null);
  ctx.beginPath(); ctx.arc(x, y, r * 0.72, Math.PI * 1.08, Math.PI * 1.45); ctx.strokeStyle = m.hi; ctx.lineWidth = Math.max(1.5, r * 0.08); ctx.lineCap = 'round'; ctx.stroke();
  const label = PR.fmt(c.cents);
  if (!o.blank) text(label, x, y + 1, { size: Math.round(r * (label.length > 2 ? 0.66 : 0.8)), color: m.text, weight: '900' });
  ctx.restore();
  if (o.name) text(c.name, x, y + r + 12, { size: 13, color: C.ink, weight: '800' });
}
function drawBill(id, x, y, k, o) {
  const w = PR.BILL_W * k, h = PR.BILL_H * k, v = '$' + PR.COINS[id].cents / 100;
  ctx.save();
  if (o.alpha !== undefined) ctx.globalAlpha *= o.alpha;
  if (o.glow) { rrect(x - w / 2 - 7, y - h / 2 - 7, w + 14, h + 14, 10); ctx.fillStyle = 'rgba(255,210,63,0.6)'; ctx.fill(); }
  rrect(x - w / 2 + 1.5, y - h / 2 + 3, w, h, 5 * k); ctx.fillStyle = 'rgba(42,36,51,0.22)'; ctx.fill();
  rrect(x - w / 2, y - h / 2, w, h, 5 * k); fs('#d3e6c8', '#3f5e3c', 2);
  rrect(x - w / 2 + 4 * k, y - h / 2 + 4 * k, w - 8 * k, h - 8 * k, 3 * k); fs(null, '#7a9b74', 1.2);
  ell(x, y, 15 * k, 13 * k); fs('#eef6e8', '#5c7a58', 1.4);
  pawPrint(x, y + 1 * k, 15 * k, 0, '#6f8f69');
  text(v, x - w / 2 + 21 * k, y + 1, { size: Math.round(17 * k), color: '#24402a', weight: '900' });
  text(v, x + w / 2 - 21 * k, y + 1, { size: Math.round(17 * k), color: '#24402a', weight: '900' });
  ctx.restore();
}

// ---------- sound (WebAudio only) ----------
const AU = { ctx: null, out: null, mus: null, noise: null, log: [] };   // log: the last sounds played, read by QA
const muted = () => !SAVE.set.sound;
function audioUnlock() {
  try {
    if (!AU.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      AU.ctx = new AC();
      AU.out = AU.ctx.createGain(); AU.out.gain.value = muted() ? 0 : 0.7; AU.out.connect(AU.ctx.destination);
      AU.mus = AU.ctx.createGain(); AU.mus.gain.value = 0; AU.mus.connect(AU.out);   // the music bus, faded in by musicTick
      const len = AU.ctx.sampleRate | 0, b = AU.ctx.createBuffer(1, len, AU.ctx.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      AU.noise = b;
    }
    if (AU.ctx.state === 'suspended' && !document.hidden) AU.ctx.resume();
  } catch (e) { AU.ctx = null; }
}
function setSound(on) {                              // M or the sound button: every sound, music included
  SAVE.set.sound = on ? 1 : 0; writeSave();
  if (AU.ctx) AU.out.gain.setTargetAtTime(on ? 0.7 : 0, AU.ctx.currentTime, 0.02);
  if (!on) hush();
}
function setMusic(on) { SAVE.set.music = on ? 1 : 0; writeSave(); sfx('click'); }   // grown-ups area only
function setVoice(on) { SAVE.set.voice = on ? 1 : 0; writeSave(); if (!on) hush(); sfx('click'); }
function osc(f, t0, dur, o) {
  o = o || {};
  const c = AU.ctx, n = c.createOscillator(), g = c.createGain();
  n.type = o.type || 'sine'; n.frequency.setValueAtTime(f, t0);
  if (o.f2) n.frequency.exponentialRampToValueAtTime(o.f2, t0 + dur);
  const v = o.vol || 0.2, a = o.a || 0.005;
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(v, t0 + a); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  n.connect(g); g.connect(o.dest || AU.out); n.start(t0); n.stop(t0 + dur + 0.05);
}
function noise(t0, dur, o) {
  o = o || {};
  const c = AU.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = AU.noise; f.type = o.type || 'bandpass'; f.frequency.setValueAtTime(o.f || 1000, t0);
  if (o.f2) f.frequency.exponentialRampToValueAtTime(o.f2, t0 + dur);
  f.Q.value = o.q || 1;
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(o.vol || 0.2, t0 + (o.a || 0.01)); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  s.connect(f); f.connect(g); g.connect(o.dest || AU.out); s.start(t0, Math.random() * 0.8); s.stop(t0 + dur + 0.05);
}
const SFX = {
  clink(t) { osc(2400 + Math.random() * 300, t, 0.09, { type: 'triangle', vol: 0.09 }); osc(3900, t + 0.01, 0.06, { vol: 0.04 }); },
  unclink(t) { osc(1700, t, 0.07, { type: 'triangle', vol: 0.06, f2: 1300 }); },
  kaching(t) {
    noise(t, 0.08, { type: 'highpass', f: 3000, vol: 0.12 });
    for (const [f, d] of [[1568, 0.5], [2093, 0.6], [2637, 0.7]]) osc(f, t + 0.06, d, { type: 'triangle', vol: 0.08 });
  },
  hmm(t) { osc(330, t, 0.18, { type: 'triangle', vol: 0.08, f2: 300 }); osc(294, t + 0.16, 0.24, { type: 'triangle', vol: 0.07, f2: 262 }); },
  chime(t) { [1175, 1568].forEach((f, i) => osc(f, t + i * 0.08, 0.35, { type: 'sine', vol: 0.08 })); },
  boop(t) { osc(420, t, 0.06, { type: 'sine', vol: 0.05 }); },
  flip(t) { noise(t, 0.12, { f: 2200, f2: 4200, q: 0.8, vol: 0.07 }); },
  click(t) { osc(820, t, 0.05, { type: 'square', vol: 0.04 }); },
  key(t) { osc(1046, t, 0.05, { type: 'triangle', vol: 0.06 }); },
  levelup(t) { [523, 659, 784, 1046, 1318].forEach((f, i) => osc(f, t + i * 0.07, 0.22, { type: 'triangle', vol: 0.09 })); },
  fanfare(t) { [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => osc(f, t + i * 0.11, 0.3, { type: 'triangle', vol: 0.1 })); },
  plink(t) { osc(3136, t, 0.12, { type: 'triangle', vol: 0.06 }); osc(4186, t + 0.05, 0.16, { vol: 0.04 }); },
  sparkle(t) { [1568, 2093, 2637, 3136].forEach((f, i) => osc(f, t + i * 0.045, 0.22, { type: 'triangle', vol: 0.05 })); },
  pop(t) { osc(600, t, 0.08, { type: 'sine', vol: 0.07, f2: 900 }); },
  rustle(t) {                                       // a paper bill: two soft swishes, not a coin clink
    noise(t, 0.09, { f: 1800, f2: 3600, q: 0.7, vol: 0.09, a: 0.02 });
    noise(t + 0.08, 0.12, { f: 3200, f2: 1600, q: 0.7, vol: 0.07, a: 0.02 });
  },
  unrustle(t) { noise(t, 0.1, { f: 2800, f2: 1400, q: 0.7, vol: 0.06, a: 0.02 }); },
  handover(t) {                                     // step 2 of Tank's order: he hands his money over the counter
    noise(t, 0.1, { f: 1800, f2: 3400, q: 0.7, vol: 0.08, a: 0.02 });
    osc(523, t + 0.1, 0.16, { type: 'triangle', vol: 0.06 }); osc(784, t + 0.2, 0.22, { type: 'triangle', vol: 0.06 });
  },
  coins2(t) { osc(2500, t, 0.08, { type: 'triangle', vol: 0.08 }); osc(2900, t + 0.09, 0.09, { type: 'triangle', vol: 0.07 }); osc(523, t + 0.18, 0.16, { type: 'triangle', vol: 0.05 }); osc(784, t + 0.26, 0.2, { type: 'triangle', vol: 0.05 }); },
};
function sfx(name) {
  if (!AU.ctx || muted() || !SFX[name]) return;
  AU.log.push(name); if (AU.log.length > 24) AU.log.shift();
  try { SFX[name](AU.ctx.currentTime + 0.005); } catch (e) { /* audio is optional */ }
}
function pourSfx(n) {                                // coins tumble onto the tray: one soft clink each
  if (!AU.ctx || muted()) return;
  try { const t = AU.ctx.currentTime + 0.12; for (let i = 0; i < Math.min(n, 7); i++) osc(2200 + Math.random() * 600, t + i * 0.05, 0.07, { type: 'triangle', vol: 0.05 }); } catch (e) { /* optional */ }
}

// ---------- the diner music: a quiet walking bass, brushed hats and soft chords (I-vi-ii-V in C, swung) ----------
const BEAT = 60 / 92, MUSIC_VOL = 0.42;
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
const PROG = [                                       // 8 bars: bass walk (one note a beat) and the chord on the off-beats
  { bass: [48, 52, 55, 56], comp: [64, 67, 69, 72] },   // C6
  { bass: [45, 48, 52, 51], comp: [60, 64, 67, 69] },   // Am7
  { bass: [50, 53, 57, 56], comp: [62, 65, 69, 72] },   // Dm7
  { bass: [55, 53, 50, 47], comp: [62, 65, 67, 71] },   // G7
  { bass: [48, 52, 55, 52], comp: [64, 67, 69, 72] },   // C6
  { bass: [45, 49, 52, 51], comp: [61, 64, 67, 69] },   // A7
  { bass: [50, 53, 57, 56], comp: [62, 65, 69, 72] },   // Dm7
  { bass: [55, 50, 53, 47], comp: [62, 65, 67, 71], lick: [67, 69, 72] },   // G7, with a little vibes pick-up
];
const MUSIC_SCREENS = ['title', 'map', 'roundcard', 'play', 'rounddone', 'shiftdone', 'parent'];
// Lunch Shift plays its own version: up a fourth (F), a little faster, with a pick-up in bars 4 and 8
const LUNCH_PROG = PROG.map((bar, i) => Object.assign({}, bar, { lick: i === 3 ? [72, 71, 69] : i === 7 ? [67, 69, 71, 72] : undefined }));
const TUNES = { morning: { beat: BEAT, key: 0, prog: PROG }, lunch: { beat: 60 / 100, key: 5, prog: LUNCH_PROG } };
const LUNCH_SCREENS = ['roundcard', 'play', 'rounddone', 'shiftdone'];
function tuneNow() { return G && G.shift === 2 && LUNCH_SCREENS.includes(S.screen) ? 'lunch' : 'morning'; }
const MUS = { on: false, next: 0, step: 0, notes: 0, duckUntil: 0, level: 0, tune: 'morning' };
function musicWanted() {
  return !!AU.ctx && AU.ctx.state === 'running' && !COVER && !muted() && !!SAVE.set.music && !document.hidden &&
    MUSIC_SCREENS.includes(S.screen) && !S.paused && !S.brk && !S.howto;
}
function talking() { try { return 'speechSynthesis' in window && window.speechSynthesis.speaking; } catch (e) { return false; } }
function musicBeat(step, t) {
  const T = TUNES[MUS.tune], BEAT = T.beat, mtof = m => 440 * Math.pow(2, (m + T.key - 69) / 12);
  const bar = T.prog[Math.floor(step / 4) % T.prog.length], b = step % 4, sw = BEAT * 2 / 3, d = AU.mus;
  osc(mtof(bar.bass[b]), t, BEAT * 0.92, { type: 'triangle', vol: 0.15, a: 0.012, dest: d });
  osc(mtof(bar.bass[b] + 12), t, BEAT * 0.45, { type: 'sine', vol: 0.035, a: 0.012, dest: d });   // so small speakers hear the walk
  noise(t, 0.035, { type: 'highpass', f: 7500, vol: b % 2 ? 0.03 : 0.018, dest: d });              // swung ride-style hats
  noise(t + sw, 0.03, { type: 'highpass', f: 8200, vol: 0.013, dest: d });
  if (b % 2) noise(t, 0.16, { f: 4200, q: 0.6, vol: 0.02, a: 0.03, dest: d });                       // brush on 2 and 4
  if (b === 1) bar.comp.forEach(m => osc(mtof(m), t + sw, 0.55, { type: 'sine', vol: 0.028, a: 0.01, dest: d }));
  if (b === 3 && !bar.lick) bar.comp.forEach(m => osc(mtof(m), t, 0.3, { type: 'sine', vol: 0.018, a: 0.01, dest: d }));
  if (b === 2 && bar.lick) bar.lick.forEach((m, i) => osc(mtof(m + 12), t + i * BEAT * 0.5, 0.4, { type: 'sine', vol: 0.03, a: 0.006, dest: d }));
  MUS.notes++;
}
function musicTick() {                               // called every frame; schedules the loop 0.3 s ahead
  if (!AU.ctx || !AU.mus) return;
  try {
    const now = AU.ctx.currentTime;
    if (!musicWanted()) {
      if (MUS.on) { MUS.on = false; MUS.level = 0; AU.mus.gain.cancelScheduledValues(now); AU.mus.gain.setTargetAtTime(0, now, 0.06); }
      return;
    }
    if (!MUS.on) { MUS.on = true; MUS.next = now + 0.08; MUS.level = -1; }
    const want = tuneNow();
    if (want !== MUS.tune && MUS.step % 4 === 0) { MUS.tune = want; MUS.step = 0; }   // switch tunes on a bar line, from the top
    const lvl = talking() || now < MUS.duckUntil ? MUSIC_VOL * 0.3 : MUSIC_VOL;    // duck under read-aloud and fanfares
    if (lvl !== MUS.level) { MUS.level = lvl; AU.mus.gain.cancelScheduledValues(now); AU.mus.gain.setTargetAtTime(lvl, now, 0.12); }
    if (MUS.next < now) MUS.next = now + 0.05;        // after a stall, pick up the beat instead of rushing to catch up
    while (MUS.next < now + 0.3) { musicBeat(MUS.step++, MUS.next); MUS.next += TUNES[MUS.tune].beat; }
  } catch (e) { /* music is optional */ }
}
function duckMusic(secs) { if (AU.ctx) MUS.duckUntil = AU.ctx.currentTime + secs; }
function hush() { try { if ('speechSynthesis' in window) window.speechSynthesis.cancel(); } catch (e) { /* nothing to stop */ } }

// ---------- read aloud (the device's own local voices only; hidden if there are none) ----------
const VOICE = { ok: false, v: null, last: '' };
function findVoice() {
  try {
    if (!('speechSynthesis' in window)) return;
    const vs = window.speechSynthesis.getVoices().filter(v => v.localService && /^en(-|_|$)/i.test(v.lang));
    VOICE.v = vs.find(v => /en[-_]US/i.test(v.lang)) || vs[0] || null; VOICE.ok = !!VOICE.v;
  } catch (e) { VOICE.ok = false; }
}
findVoice();
try { if ('speechSynthesis' in window) window.speechSynthesis.addEventListener('voiceschanged', findVoice); } catch (e) { /* no voices */ }
const voiceOn = () => VOICE.ok && !!SAVE.set.voice;
// Money said in words, so every voice reads it the same way: "$1.05" -> "1 dollar and 5 cents", "1¢" -> "1 cent"
function sayable(str) {
  const cents = c => c + (c === 1 ? ' cent' : ' cents'), dollars = d => d + (d === 1 ? ' dollar' : ' dollars');
  return String(str)
    .replace(/\$(\d+)\.(\d\d)\b/g, (m, d, c) => (+c ? dollars(+d) + ' and ' + cents(+c) : dollars(+d)))
    .replace(/\$(\d+)\b/g, (m, d) => dollars(+d))
    .replace(/(\d+)¢ coin/g, (m, c) => c + '-cent coin')
    .replace(/(\d+)¢/g, (m, c) => cents(+c));
}
function speak(str) {
  VOICE.last = sayable(str);
  if (!voiceOn()) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(VOICE.last); u.voice = VOICE.v; u.lang = VOICE.v.lang; u.rate = 0.9;
    window.speechSynthesis.speak(u);
  } catch (e) { /* read-aloud is optional */ }
}
function speakOrder() {                              // the speaker button: the question, plus Pip's hint if he is giving one
  const o = G && G.o; if (!o) return;
  speak((o.p.say || o.p.prompt) + (line && line.who === 'pip' && o.tier > 0 ? ' ' + line.str : ''));
}

// ---------- state ----------
const S = { screen: COVER ? 'cover' : 'title', t: 0, paused: false, brk: false, frozen: false, idle: 0, focusId: null, kb: false,
  gate: null, doneT: 0, lockWiggle: { 2: 0, 3: 0 }, howto: false, bump: 0 };
let G = null;                                       // the shift being played
let line = null;                                    // the one speech bubble on screen: { who, str }
let ui = [];
const parts = [], pops = [];
const recent = { coins: [], count: [], pay: [], add: [], change: [] };
const FX = { hearts: 0, pops: 0, sparkles: 0, tipLand: 0, presses: 0 };   // juice counters, read by QA

function say(who, str) { line = { who, str, t: 0 }; }
// Juice uses its own random numbers, so the seeded order stream never depends on how many sparkles were drawn.
const fr = Math.random;
function burst(x, y, n, colors, o) {
  o = o || {};
  for (let i = 0; i < n; i++) {
    const a = (o.dir === undefined ? fr() * TAU : o.dir + (fr() - 0.5) * (o.spread || 1.6)), sp = (o.speed || 160) * (0.5 + fr());
    parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: o.g === undefined ? 380 : o.g, life: (o.life || 0.7) + fr() * 0.5, max: (o.life || 0.7) + 0.5,
      c: colors[Math.floor(fr() * colors.length)], sz: (o.sz || 3) + fr() * 3, shape: o.shape || (fr() < 0.5 ? 'rect' : 'star'), rot: fr() * TAU });
  }
}
function popText(str, x, y, o) { pops.push(Object.assign({ str, x, y, t: 0, life: 1.25, size: 26, color: C.butter }, o || {})); FX.pops++; }
// Every tap or key press squashes the button it hit
const PRESS = { id: null, t: 9 };
function pressFx(id) { PRESS.id = id; PRESS.t = 0; FX.presses++; }
function pressK(id) { return PRESS.id === id && PRESS.t < 0.2 ? 1 - Math.sin(PRESS.t / 0.2 * Math.PI) * 0.09 : 1; }
function scaleAt(cx, cy, k) { ctx.translate(cx, cy); ctx.scale(k, k); ctx.translate(-cx, -cy); }
function stageToScreen(x, y) { const s = stageOf(); return { x: s.x + x * s.k, y: s.y + y * s.k }; }
// the amount an order was about, popped up from the till when it is served (it says the answer once more)
function orderValue(p) {
  if (p.kind === 'count' || p.kind === 'count-type' || p.kind === 'add' || p.kind === 'add-type') return p.total;
  if (p.kind === 'pay') return p.price;
  if (p.kind === 'change') return p.change;
  if (p.kind === 'pick-coin') return PR.COINS[p.target].cents;
  if (p.kind === 'pick-value') return PR.COINS[p.coin].cents;
  if (p.kind === 'pick-group') return PR.sumIds(p.groups[p.answer]);
  return null;
}

const curShift = () => SAVE.shifts[G ? G.shift : 1];
const roundDef = () => SHIFTS[G.shift - 1].rounds[G.round];
// the coins that answer a coin order: pay = biggest first; change = smallest first, counting up from the price
function wayFor(p, purse) {
  if (p.kind === 'change') return PR.countUpWay(purse || p.purse, p.price, p.paid) || [];
  return PR.solvePay(purse || p.purse, p.price) || [];
}
const coinTarget = p => (p.kind === 'change' ? p.change : p.price);

function makeProblem(skill, level) {
  let p = null;
  for (let i = 0; i < 40; i++) {
    p = PR.gen(skill, level, rnd);
    if (!recent[skill].includes(p.sig)) break;
  }
  recent[skill].push(p.sig); if (recent[skill].length > 10) recent[skill].shift();
  return p;
}
function custFor(R) {
  if (R.cust === 'velour') return { kind: 'velour' };
  if (R.cust === 'grumbles') return { kind: 'grumbles' };
  if (R.cust === 'tank') return { kind: 'tank' };
  return { kind: 'patron', look: PATRONS[ri(PATRONS.length)] };
}

function openShift(n) {
  n = n || 1;
  const sh = SAVE.shifts[n];
  G = { shift: n, round: sh.round, orderIdx: sh.order, o: null, cust: null, keepCust: false, custIn: 0, served: 0, tips: 0, log: [], levelUps: 0,
    stepDowns: 0, rot: ri(3), pipTilt: 0, pipHappy: 0, wave: false, butterT: 0, drawer: 0, tipFly: -1, jarK: 0 };
  S.screen = 'roundcard'; S.paused = false; S.brk = false; line = null; sfx('flip');
}
function beginRound() {
  S.screen = 'play'; S.idle = 0; G.wave = false;
  nextOrder(); sfx('click');
}
function nextOrder() {
  const R = roundDef();
  if (G.orderIdx >= ORDERS) { roundDone(); return; }
  const skill = R.skills.length === 1 ? R.skills[0] : R.skills[(G.orderIdx + G.rot) % R.skills.length];
  const demo = !NODEMO && !SAVE.seen[skill];
  let p = makeProblem(skill, SAVE.skills[skill].level);
  // Tank's Table: an add order goes on to a change order from its total (two steps, one order). Totals stay under $5.
  let chain = !!R.chain && skill === 'add' && !demo;
  if (chain) { for (let i = 0; i < 40 && p.total >= 500; i++) p = makeProblem(skill, SAVE.skills[skill].level); if (p.total >= 500) chain = false; }
  if (p.kind === 'change' && R.bills && !p.purse.b1) p.purse = Object.assign({}, p.purse, { b1: 9 });   // bills in the till from round 4
  G.o = newOrder(p, skill, demo); G.o.chain = chain;
  if (!G.keepCust || !G.cust) { G.cust = custFor(R); G.custIn = 0; } else G.custIn = 1;
  G.keepCust = false;
  if (demo) say('pip', 'Watch me!'); else say('cust', pick(G.shift === 2 && G.cust.kind === 'patron' ? ['Hi, Pip!', 'Lunch time!', 'Hello there!'] : LINES[G.cust.kind].hi));
  if (p.kind === 'count' || p.kind === 'count-type') pourSfx(p.coins.length); else sfx('pop');
  S.idle = 0; G.wave = false; hush();
}
function newOrder(p, skill, demo) {
  return { p, skill, demo, tries: 0, tier: 0, hintBefore: false, firstWrong: false, sel: [], typed: '', wrong: {}, t: 0, age: 0, phase: 'enter', wob: 0, res: null,
    taps: 0, since: 0, flailAt: COINWORK(p.kind) ? Math.max(10, wayFor(p).length + 4) : TYPED(p.kind) ? 8 : 4 };
}
// step 2 of a Tank's Table order: he pays for the ticket, and Pip makes change from its total
function startChange(prev) {
  const p = PR.changeFrom(prev.p.total, SAVE.skills.change.level);
  if (!p) { prev.step1 = false; return; }                       // never happens: totals are kept under $5
  G.o = newOrder(p, 'change', false); G.custIn = 1;
  say('cust', `Here is ${PR.fmt(p.paid)}.`); sfx(p.paidMoney.some(id => PR.COINS[id].bill) ? 'handover' : 'coins2');
  S.idle = 0; G.wave = false;
}
function canAnswer() { return S.screen === 'play' && !S.paused && !S.brk && G && G.o && G.o.phase === 'ask' && !G.o.demo; }
// A child tapping around without getting closer gets the next hint by itself, so nobody gets stuck.
function flail() {
  const o = G && G.o;
  if (!o || o.phase !== 'ask') return;
  o.taps++; o.since++;
  if (o.tier < 3 && o.since >= o.flailAt) {
    if (o.tries === 0) o.hintBefore = true;
    o.tier++; o.since = 0; sfx('chime'); say('pip', PR.hint(o.p, o.tier));
    if (o.tier >= 3) showAnswer();
  }
}

function choose(i) {
  const o = G && G.o;
  if (!canAnswer()) return;
  const n = o.p.kind === 'pick-group' ? 2 : (o.p.choices || []).length;
  if (i < 0 || i >= n) return;
  pressFx('choice' + i);
  if (o.wrong[i] || (o.tier >= 3 && i !== o.p.answer)) { sfx('boop'); return; }
  o.picked = i; o.pickT = 0;
  if (i === o.p.answer) correct(); else wrongTry(i);
  flail();
}
function typeDigit(d) {
  const o = G && G.o;
  if (!canAnswer() || !TYPED(o.p.kind) || o.tier >= 3) { sfx('boop'); return; }
  if (o.typed.length >= o.p.maxDigits || (o.typed === '' && d === 0)) { sfx('boop'); return; }
  o.typed += String(d); pressFx('key' + d); sfx('key'); flail();
}
function typeBack() {
  const o = G && G.o;
  if (!canAnswer()) return;
  if (TYPED(o.p.kind) && o.tier < 3) { o.typed = o.typed.slice(0, -1); pressFx('keyBack'); sfx('key'); }
  else if (COINWORK(o.p.kind) && o.tier < 3 && o.sel.length) { const bill = PR.COINS[o.sel[o.sel.length - 1]].bill; takeBack(o, o.sel.length - 1); o.sel.pop(); sfx(bill ? 'unrustle' : 'unclink'); }
  flail();
}
function addCoin(id) {
  const o = G && G.o;
  if (!canAnswer() || !COINWORK(o.p.kind)) return;
  if (o.tier >= 3 || !(o.p.purse[id] > 0)) { sfx('boop'); return; }
  if (o.sel.filter(s => s === id).length >= o.p.purse[id]) { sfx('boop'); return; }
  o.sel.push(id); o.addT = 0; o.addFrom = id; pressFx('purse-' + id); sfx(PR.COINS[id].bill ? 'rustle' : 'clink');
  if (o.p.kind === 'change') tickSfx(PR.sumIds(o.sel) / o.p.change);
  flail();
}
function removeCoin(i) {
  const o = G && G.o;
  if (!canAnswer() || !COINWORK(o.p.kind) || o.tier >= 3 || i < 0 || i >= o.sel.length) { sfx('boop'); return; }
  const bill = PR.COINS[o.sel[i]].bill; takeBack(o, i); o.sel.splice(i, 1); sfx(bill ? 'unrustle' : 'unclink'); flail();
}
// a coin taken back flies home to its tile in the purse or till (drawn in drawPay)
function takeBack(o, i) {
  const id = o.sel[i], from = o.p.kind === 'change' ? o.spot && o.spot[id] : o.spotIdx && o.spotIdx[i];
  if (from) o.back = { id, t: 0, x: from.x, y: from.y };
}
function tickSfx(f) {                                // count-up: each coin given plays a step a little higher
  if (!AU.ctx || muted()) return;
  try { osc(660 * Math.pow(2, clamp(f, 0, 1.2)), AU.ctx.currentTime + 0.05, 0.12, { type: 'sine', vol: 0.05 }); } catch (e) { /* audio is optional */ }
}
function submit() {
  const o = G && G.o;
  if (!canAnswer()) return;
  pressFx('done');
  if (TYPED(o.p.kind)) {
    if (!o.typed) { sfx('boop'); return; }
    if (parseInt(o.typed, 10) === o.p.total) correct(); else wrongTry();
  } else if (COINWORK(o.p.kind)) {
    if (!o.sel.length) { sfx('boop'); return; }
    if (PR.sumIds(o.sel) === coinTarget(o.p)) correct(); else wrongTry();
  }
  flail();
}
function takeHint() {
  const o = G && G.o;
  if (!canAnswer()) return;
  S.idle = 0; G.wave = false;
  if (o.tier >= 3) { sfx('boop'); return; }
  if (o.tries === 0) o.hintBefore = true;
  o.tier++; o.since = 0; SAVE.skills[o.skill].hints++;
  pressFx('hint'); sfx('chime'); say('pip', PR.hint(o.p, o.tier));
  if (L.hintPos) { burst(L.hintPos.x, L.hintPos.y, 9, [C.butter, '#ffffff'], { speed: 120, g: 60, shape: 'star', life: 0.4 }); FX.sparkles++; }
  if (o.tier >= 3) showAnswer();
}
function showAnswer() {                             // Pip shows the way; the child taps the glowing answer or Done
  const o = G.o;
  if (COINWORK(o.p.kind)) o.sel = wayFor(o.p);
  if (TYPED(o.p.kind)) o.typed = String(o.p.total);
}
function wrongTry(i) {
  const o = G.o;
  o.tries++;
  if (o.tries === 1) o.firstWrong = true;
  if (i !== undefined) o.wrong[i] = 1;
  const before = o.tier;
  o.tier = Math.max(o.tier, Math.min(3, o.tries));
  if (o.tier !== before) o.since = 0;
  o.wob = 0.5; G.pipTilt = 1.2;
  if (TYPED(o.p.kind) && o.tier < 3) o.typed = '';
  sfx('hmm');
  say('pip', PR.hint(o.p, o.tier));
  if (o.tier >= 3) showAnswer();
}
function score(o) {                                 // one answer for its skill: counts, the adaptive level, the log
  const sk = SAVE.skills[o.skill];
  const res = o.tries === 0 && !o.hintBefore ? 'right' : o.firstWrong ? 'missed' : 'helped';
  o.res = res; sk.tried++; sk[res]++;
  let lvl = 0;
  if (res === 'right') { sk.miss = 0; sk.up++; if (sk.up >= 4) { sk.up = 0; if (sk.level < 5) { sk.level++; lvl = 1; } } }
  else if (res === 'missed') { sk.up = 0; sk.miss++; if (sk.miss >= 2) { sk.miss = 0; if (sk.level > 1) { sk.level--; lvl = -1; } } }
  else sk.up = 0;
  G.log.push({ skill: o.skill, level: o.p.level, kind: o.p.kind, res, tries: o.tries, tier: o.tier, lvl, step: o.chain ? 1 : o.p.chained ? 2 : 0 });
  if (lvl > 0) G.levelUps++;
  if (lvl < 0) G.stepDowns++;                       // quiet: no message, no sound
  return lvl;
}
function correct() {
  const o = G.o, lvl = score(o);
  if (o.chain) {                                     // Tank's Table step 1: the ticket is added; now he pays and needs change
    SAVE.last = today(); writeSave();
    o.phase = 'right'; o.t = 0; o.step1 = true; G.pipHappy = 1; G.drawer = 1;
    sfx('chime'); hush();
    const tl = tillPos(); popText(PR.fmt(o.p.total), tl.x, tl.y - 40 * stageOf().k, { size: L.wide ? 34 : 26 });
    burst(tl.x, tl.y, 12, [C.butter, C.mint, '#ffffff'], { dir: -Math.PI / 2, spread: 1.8, speed: 160 });
    if (lvl > 0) { say('butter', 'Bigger orders, Pip!'); G.butterT = 2.2; setTimeout(() => sfx('levelup'), 250 / TS); }
    else say('pip', 'Now the change!');
    return;
  }
  G.served++; G.tips++; G.orderIdx++;
  const sh = curShift(); sh.order = G.orderIdx < ORDERS ? G.orderIdx : 0; SAVE.last = today();
  writeSave();
  o.phase = 'right'; o.t = 0; G.pipHappy = 1.4; G.drawer = 1;
  sfx('kaching'); hush();
  const tl = tillPos(); burst(tl.x, tl.y, 26, [C.cherry, C.butter, C.mint, '#3fa9f5', '#ffffff'], { dir: -Math.PI / 2, spread: 2.2, speed: 220 });
  celebrate(o.p, lvl > 0);
  if (lvl > 0) { say('butter', 'Bigger orders, Pip!'); G.butterT = 2.2; setTimeout(() => sfx('levelup'), 250 / TS); }
  else say('cust', pick(LINES[G.cust.kind].yes));
}
// Right answer: the amount pops up from the till, the customer sends hearts, a tip coin flies to the jar, the counter thumps
function celebrate(p, levelUp) {
  const v = orderValue(p), tl = tillPos(), s = stageOf();
  if (v !== null) popText(PR.fmt(v), tl.x, tl.y - 40 * s.k, { size: L.wide ? 34 : 26 });
  const ch = stageToScreen(124, G.cust && G.cust.kind === 'grumbles' ? 104 : 98);   // beside the customer, clear of the speech bubble
  burst(ch.x, ch.y, 4, ['#ff6b81', C.cherry, '#ff9db0'], { dir: -Math.PI / 2 + 0.6, spread: 0.7, speed: 60, g: -40, shape: 'heart', sz: 5 * s.k, life: 0.6 });
  FX.hearts++;
  G.tipFly = 0; G.tipLanded = false; S.bump = 1;
  if (levelUp) { const bp = stageToScreen(180, 96); burst(bp.x, bp.y, 16, [C.butter, '#ffffff', C.mint], { speed: 150, g: 90, shape: 'star', life: 0.6 }); FX.sparkles++; }
}
function finishDemo() {
  const o = G.o;
  SAVE.seen[o.skill] = 1; writeSave();
  o.phase = 'leave'; o.t = 0;
  say('pip', 'Your turn!');
}
function roundDone() {
  const sh = curShift();
  sh.done[G.round] = 1;
  if (G.round >= SHIFTS[G.shift - 1].rounds.length - 1) {
    sh.clears++; sh.round = 0; sh.order = 0; sh.done = [0, 0, 0, 0, 0, 0];
    S.screen = 'shiftdone'; S.newStar = sh.clears === 1; S.stampFx = false;   // the first clear stamps a new star on Pip's hat
  } else {
    sh.round = G.round + 1; sh.order = 0;
    S.screen = 'rounddone';
  }
  sfx('fanfare'); writeSave(); duckMusic(1.8); hush();
  line = null; S.doneT = 0;
  for (const fx of [0.2, 0.8]) burst(W * fx, 150, 22, [C.cherry, C.butter, C.mint, '#3fa9f5', '#ffffff'], { dir: -Math.PI / 2, spread: 1.4, speed: 260, life: 1 });
}
function keepGoing() { const sh = curShift(); G.round = sh.round; G.orderIdx = 0; G.cust = null; S.screen = 'roundcard'; sfx('flip'); }
function toMap() { S.screen = 'map'; S.paused = false; S.brk = false; S.howto = false; line = null; hush(); sfx('click'); }
function toTitle() { S.screen = 'title'; S.paused = false; S.brk = false; S.howto = false; G = null; line = null; S.gate = null; hush(); sfx('click'); }
function togglePause(v) {
  if (S.screen !== 'play') return;
  S.paused = v === undefined ? !S.paused : v; S.idle = 0; S.howto = false; sfx('click');
  if (S.paused) hush();
}
function openHowto() { if (S.paused) { S.howto = 1; sfx('flip'); } }
function closeHowto() { S.howto = false; sfx('click'); }
const howtoPages = () => (G && G.shift === 2 ? 2 : 1);   // Lunch Shift adds a page on giving change
function howtoNext() { if (S.howto && S.howto < howtoPages()) { S.howto++; sfx('flip'); } else closeHowto(); }
function openGate() {
  const r = PR.rngFrom((Date.now() ^ seed0 ^ Math.round(S.t * 1000)) >>> 0);
  S.gate = { n: PR.gateNumber(r), typed: '' }; S.screen = 'gate'; sfx('click');
}
function gateKey(d) { pressFx('g' + d); if (S.gate.typed.length < 4) { S.gate.typed += d; sfx('key'); } else sfx('boop'); }
function gateOK() {
  if (!S.gate.typed.length) { sfx('boop'); return; }
  const ok = S.gate.typed === String(S.gate.n);
  S.gate = null;
  if (ok) { S.screen = 'parent'; sfx('chime'); } else { S.screen = 'title'; sfx('hmm'); }
}

// ---------- update ----------
function update(dt) {
  S.t += dt;
  for (const p of parts) { p.life -= dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += dt * 6; }
  for (let i = parts.length - 1; i >= 0; i--) if (parts[i].life <= 0) parts.splice(i, 1);
  for (const p of pops) p.t += dt;
  for (let i = pops.length - 1; i >= 0; i--) if (pops[i].t >= pops[i].life) pops.splice(i, 1);
  PRESS.t += dt; S.bump = Math.max(0, S.bump - dt * 4);
  for (const k of [2, 3]) S.lockWiggle[k] = Math.max(0, S.lockWiggle[k] - dt);
  if (line) line.t += dt;
  if (S.screen === 'rounddone' || S.screen === 'shiftdone') S.doneT += dt;
  if (S.screen === 'shiftdone' && !S.stampFx && S.doneT > 1.05) {             // the stamp lands: sparkle and a chime
    S.stampFx = true; const hp = shiftDoneHat(); burst(hp.x, hp.y, 22, [C.butter, '#ffffff', C.cherry], { speed: 170, g: 120 }); sfx('levelup');
  }
  if (!G || S.paused || S.brk) return;
  if (['play', 'roundcard', 'rounddone'].includes(S.screen)) { const real = dt / TS; curShift().secs += real; SAVE.secs += real; }
  if (S.screen !== 'play') return;
  G.pipTilt = Math.max(0, G.pipTilt - dt); G.pipHappy = Math.max(0, G.pipHappy - dt); G.butterT = Math.max(0, G.butterT - dt);
  G.drawer = Math.max(0, G.drawer - dt * 1.4);
  G.jarK = Math.max(0, G.jarK - dt * 3.2);
  if (G.tipFly >= 0) {                               // the tip coin flies from the till to the jar, then the jar sparkles
    G.tipFly += dt;
    if (G.tipFly >= TIP_FLY && !G.tipLanded) {
      G.tipLanded = true; G.jarK = 1; FX.tipLand++; sfx('plink');
      const jp = stageToScreen(36, 112); burst(jp.x, jp.y, 12, [C.butter, '#ffffff', '#fff3a0'], { speed: 110, g: 40, shape: 'star', life: 0.45 }); FX.sparkles++;
    }
    if (G.tipFly > TIP_FLY + 0.05) G.tipFly = -1;
  }
  G.custIn = Math.min(1, G.custIn + dt * 2.6);
  const o = G.o;
  if (!o) return;
  o.t += dt; o.age += dt; o.wob = Math.max(0, o.wob - dt);
  if (o.pickT !== undefined) o.pickT += dt;
  if (o.addT !== undefined) o.addT += dt;
  if (o.back) { o.back.t += dt; if (o.back.t > 0.4) o.back = null; }
  if (o.phase === 'enter' && o.t > 0.45) { o.phase = o.demo ? 'demo' : 'ask'; o.t = 0; }
  else if (o.phase === 'demo') updateDemo(o);
  else if (o.phase === 'ask') {
    S.idle += dt;
    if (S.idle >= IDLE_WAVE && !G.wave) { G.wave = true; say('pip', 'Need a hint?'); }
    if (S.idle >= IDLE_BREAK) { S.brk = true; S.idle = 0; sfx('flip'); }
  } else if (o.phase === 'right' && o.step1 && o.t > 1.0) startChange(o);
  else if (o.phase === 'right' && o.t > 1.15) { o.phase = 'leave'; o.t = 0; }
  else if (o.phase === 'leave' && o.t > 0.4) { G.keepCust = o.demo || G.cust.kind !== 'patron'; nextOrder(); }
}
const DEMO_STEP = 0.55, TIP_FLY = 0.55;
function demoSteps(o) {                             // how many steps Pip's worked example has
  const p = o.p;
  if (COINWORK(p.kind)) return wayFor(p).length;
  if (p.kind === 'count' || p.kind === 'count-type') return p.coins.length;
  if (p.kind === 'add' || p.kind === 'add-type') return PR.addJumps(p).jumps.length;
  return 1;
}
function updateDemo(o) {
  const n = demoSteps(o), t = o.t;
  if (!o.demoSol && COINWORK(o.p.kind)) o.demoSol = wayFor(o.p);
  o.demoStep = clamp(Math.floor((t - 0.8) / DEMO_STEP) + 1, 0, n);
  if (COINWORK(o.p.kind)) { const want = o.demoSol.slice(0, o.demoStep); if (want.length > o.sel.length) { sfx('clink'); o.addT = 0; o.addFrom = want[want.length - 1]; } o.sel = want; }
  if (TYPED(o.p.kind) && o.demoStep >= n) o.typed = String(o.p.total).slice(0, Math.max(0, Math.floor((t - 0.8 - n * DEMO_STEP) / 0.3) + 1));
  const end = 0.8 + n * DEMO_STEP + (TYPED(o.p.kind) ? 1.2 : 0.6);
  if (t > end && !o.demoDone) {
    o.demoDone = true; sfx('kaching'); G.drawer = 1; G.pipHappy = 1.2;
    const tl = tillPos(); burst(tl.x, tl.y, 18, [C.butter, C.mint, '#ffffff'], { dir: -Math.PI / 2, spread: 2, speed: 200 });
    const v = orderValue(o.p); if (v !== null) popText(PR.fmt(v), tl.x, tl.y - 40 * stageOf().k, { size: L.wide ? 34 : 26 });
  }
  if (t > end + 1.0) finishDemo();
}

// ---------- input ----------
const DIGIT = c => { const m = /^(?:Digit|Numpad)(\d)$/.exec(c); return m ? +m[1] : null; };
const LETTER = { KeyA: 0, KeyB: 1, KeyC: 2, KeyD: 3 };
function moveFocus(dir) {
  const ids = ui.filter(b => !b.noFocus).map(b => b.id);
  if (!ids.length) return;
  let i = ids.indexOf(S.focusId);
  i = i < 0 ? (dir > 0 ? 0 : ids.length - 1) : (i + dir + ids.length) % ids.length;
  S.focusId = ids[i]; S.kb = true; sfx('key');
}
window.addEventListener('keydown', e => {
  audioUnlock(); S.idle = 0; if (G) G.wave = false;
  const c = e.code || e.key;
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'Tab', 'Backspace'].includes(c)) e.preventDefault();
  if (e.repeat) return;
  if (c === 'Tab') { moveFocus(e.shiftKey ? -1 : 1); return; }
  if (c === 'ArrowRight' || c === 'ArrowDown') { moveFocus(1); return; }
  if (c === 'ArrowLeft' || c === 'ArrowUp') { moveFocus(-1); return; }
  if ((c === 'Enter' || c === 'Space') && S.kb && S.focusId) {
    const b = ui.find(u => u.id === S.focusId);
    if (b) { pressFx(b.id); b.act(); return; }
  }
  if (c === 'KeyM' && S.screen !== 'gate') { setSound(muted()); return; }
  const d = DIGIT(c);
  switch (S.screen) {
    case 'title': if (c === 'Enter' || c === 'Space') { S.screen = 'map'; sfx('click'); } return;
    case 'map': if (c === 'Enter' || c === 'Space' || d === 1) openShift(1); else if (d === 2 && shiftOpen(SHIFTS[1])) openShift(2); else if (c === 'Escape') toTitle(); return;
    case 'roundcard': if (c === 'Enter' || c === 'Space') beginRound(); else if (c === 'Escape') toMap(); return;
    case 'rounddone': if ((c === 'Enter' || c === 'Space') && S.doneT > 0.5) keepGoing(); else if (c === 'Escape') toMap(); return;
    case 'shiftdone': if ((c === 'Enter' || c === 'Space' || c === 'Escape') && S.doneT > 0.5) toMap(); return;
    case 'gate':
      if (d !== null) gateKey(d); else if (c === 'Backspace') { S.gate.typed = S.gate.typed.slice(0, -1); sfx('key'); }
      else if (c === 'Enter') gateOK(); else if (c === 'Escape') toTitle();
      return;
    case 'parent': if (c === 'Escape') toTitle(); return;
    case 'confirm': if (c === 'Escape') { S.screen = 'parent'; sfx('click'); } return;
  }
  if (S.screen !== 'play') return;
  if (S.brk) { if (c === 'Enter' || c === 'Space' || c === 'Escape') { S.brk = false; sfx('click'); } return; }
  if ((c === 'KeyP' || c === 'Escape') && !S.howto) { togglePause(); return; }
  if (S.paused && S.howto) { if (c === 'Enter' || c === 'Space') howtoNext(); else if (c === 'Escape' || c === 'KeyP') closeHowto(); return; }
  if (S.paused) { if (c === 'Enter' || c === 'Space') togglePause(false); else if (c === 'KeyQ') toMap(); else if (c === 'KeyH') openHowto(); return; }
  if (c === 'KeyH') { takeHint(); return; }
  const o = G && G.o; if (!o) return;
  const k = o.p.kind;
  if (TYPED(k)) {
    if (d !== null) typeDigit(d); else if (c === 'Backspace') typeBack(); else if (c === 'Enter') submit();
  } else if (COINWORK(k)) {
    if (d !== null && d >= 1 && d <= 6) addCoin(PR.ORDER[d - 1]); else if (c === 'Backspace') typeBack(); else if (c === 'Enter') submit();
  } else if (d !== null && d >= 1 && d <= 4) choose(d - 1);
  else if (c in LETTER) choose(LETTER[c]);
});
function toLogical(e) {
  const r = cv.getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
}
cv.addEventListener('pointerdown', e => {
  e.preventDefault(); audioUnlock(); S.idle = 0; S.kb = false; if (G) G.wave = false;
  try { cv.focus({ preventScroll: true }); } catch (err) { /* old browsers */ }
  const p = toLogical(e);
  for (let i = ui.length - 1; i >= 0; i--) {
    const b = ui[i];
    if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) { S.focusId = b.id; pressFx(b.id); b.act(); return; }
  }
});
cv.addEventListener('contextmenu', e => e.preventDefault());
window.addEventListener('resize', resize);
document.addEventListener('visibilitychange', () => {   // a hidden tab pauses the game, stops the voice and sleeps the audio
  try {
    if (document.hidden) { togglePause(true); hush(); if (AU.ctx && AU.ctx.state === 'running') AU.ctx.suspend(); }
    else if (AU.ctx && AU.ctx.state === 'suspended') AU.ctx.resume();
  } catch (e) { /* audio is optional */ }
});

// ---------- rendering: buttons ----------
// Tap boxes are kept in screen (logical) units. HT maps the scaled work area back to them on wide screens.
let HT = { x: 0, y: 0, k: 1 };
function hit(id, x, y, w, h, act, o) { ui.push(Object.assign({ id, x: HT.x + x * HT.k, y: HT.y + y * HT.k, w: w * HT.k, h: h * HT.k, act }, o || {})); }
function button(id, label, cx, cy, w, h, style, act) {
  hit(id, cx - w / 2, cy - h / 2, w, h, act);
  ctx.save(); scaleAt(cx, cy, pressK(id));
  const col = style === 'primary' ? C.cherry : style === 'mint' ? C.mint : style === 'grey' ? '#cfd3da' : C.cream;
  rrect(cx - w / 2, cy - h / 2 + 4, w, h, Math.min(18, h / 2.4)); fs('rgba(42,36,51,0.35)', null);
  rrect(cx - w / 2, cy - h / 2, w, h, Math.min(18, h / 2.4)); fs(col, C.ink, 2.5);
  rrect(cx - w / 2 + 6, cy - h / 2 + 4, w - 12, h * 0.3, h / 5); ctx.fillStyle = 'rgba(255,255,255,0.28)'; ctx.fill();
  text(label, cx, cy + 1, { size: Math.min(22, h * 0.42), color: style === 'primary' ? '#ffffff' : C.ink, stroke: style === 'primary' ? C.cherryD : null, sw: 3 });
  ctx.restore();
}
function iconButton(id, x, y, kind, act, o) {
  o = o || {};
  const sz = 48;
  if (!o.dead) hit(id, x, y, sz, sz, act);
  const pulse = (o.pulse ? 1 + Math.sin(S.t * 7) * 0.08 : 1) * pressK(id);
  ctx.save(); ctx.translate(x + sz / 2, y + sz / 2); ctx.scale(pulse, pulse); ctx.translate(-sz / 2, -sz / 2);
  if (o.pulse) { rrect(-5, -5, sz + 10, sz + 10, 16); ctx.fillStyle = 'rgba(255,210,63,0.55)'; ctx.fill(); }
  rrect(0, 0, sz, sz, 12); fs(o.fill || 'rgba(255,244,220,0.97)', C.ink, 2);
  ctx.fillStyle = C.ink; ctx.strokeStyle = C.ink; ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (kind === 'pause') { rrect(15, 13, 6, 22, 2); ctx.fill(); rrect(27, 13, 6, 22, 2); ctx.fill(); }
  else if (kind === 'sound' || kind === 'speak') {
    ctx.beginPath(); ctx.moveTo(11, 20); ctx.lineTo(17, 20); ctx.lineTo(25, 13); ctx.lineTo(25, 35); ctx.lineTo(17, 28); ctx.lineTo(11, 28); ctx.closePath(); ctx.fill();
    if (kind === 'sound' && muted()) { ctx.beginPath(); ctx.moveTo(29, 19); ctx.lineTo(37, 29); ctx.moveTo(37, 19); ctx.lineTo(29, 29); ctx.stroke(); }
    else { ctx.beginPath(); ctx.arc(26, 24, 6, -0.9, 0.9); ctx.stroke(); ctx.beginPath(); ctx.arc(26, 24, 11, -0.9, 0.9); ctx.stroke(); }
  } else if (kind === 'hint') {                     // light bulb
    ell(24, 20, 10, 10); fs(C.butter, C.ink, 2.2);
    rrect(19, 29, 10, 8, 2); fs(C.chrome, C.ink, 2);
    ctx.beginPath(); ctx.moveTo(20, 33); ctx.lineTo(28, 33); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(21, 21); ctx.quadraticCurveTo(24, 16, 27, 21); ctx.strokeStyle = '#d99a00'; ctx.lineWidth = 1.8; ctx.stroke();
  } else if (kind === 'back') {
    ctx.beginPath(); ctx.moveTo(29, 13); ctx.lineTo(17, 24); ctx.lineTo(29, 35); ctx.lineWidth = 4; ctx.stroke();
  }
  ctx.restore();
}
function drawFocus() {
  if (!S.kb || !S.focusId) return;
  const b = ui.find(u => u.id === S.focusId); if (!b) return;
  rrect(b.x - 5, b.y - 5, b.w + 10, b.h + 10, 14); ctx.strokeStyle = '#1f6fe0'; ctx.lineWidth = 4; ctx.setLineDash([8, 5]); ctx.stroke(); ctx.setLineDash([]);
}
function panel(x, y, w, h, fill) {
  rrect(x, y + 5, w, h, 22); fs('rgba(42,36,51,0.35)', null);
  rrect(x, y, w, h, 22); fs(fill || C.cream, C.ink, 3);
}
function dim(a) { ctx.fillStyle = `rgba(30,24,40,${a})`; ctx.fillRect(0, 0, W, H); }

// ---------- rendering: the diner scene (a 360x190 stage, scaled to fit) ----------
function stageOf() {
  const R = L.scene, k = L.wide ? Math.min(R.w / 360, (R.h - 40) / 190) : 1;
  return { k, x: R.x + (R.w - 360 * k) / 2, y: L.wide ? R.y + R.h - 190 * k - 40 : R.y };
}
function tillPos() { const s = stageOf(); return { x: s.x + 218 * s.k, y: s.y + 120 * s.k }; }
function drawWall() {
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#c9f1e1'); g.addColorStop(1, '#a8e6cf');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  for (let x = -40; x < W + 40; x += 46) ctx.fillRect(x, 0, 18, H);
}
function hatStars() { let n = 0; for (const k in SAVE.shifts) if (SAVE.shifts[k] && SAVE.shifts[k].clears > 0) n++; return Math.min(3, n); }
function pipHat() { const n = hatStars(); return n > 0 ? n : null; }   // Pip wears the napkin hat once he has a star
function drawScene(t) {
  const R = L.scene;
  ctx.save(); ctx.beginPath(); ctx.rect(R.x, R.y, R.w, R.h); ctx.clip();
  drawWall();
  const s = stageOf();
  if (L.wide) drawWideWall(R, s);
  ctx.translate(s.x, s.y + Math.sin(S.bump * Math.PI) * 2.5 * s.k); ctx.scale(s.k, s.k);   // the counter thumps on ka-ching
  const left = (R.x - s.x) / s.k - 2, right = (R.x + R.w - s.x) / s.k + 2, bottom = (R.y + R.h - s.y) / s.k + 2;
  drawWallClock(36, 34, 17, G && G.shift === 2 ? 12 : 8);
  drawOpenSign(334, 6);
  drawPass();
  // the customer
  if (G && G.cust && S.screen === 'play') {
    const o = G.o, leaving = o && o.phase === 'leave' && !o.demo && G.cust.kind === 'patron';
    const inK = leaving ? 1 - ease(Math.min(1, o.t / 0.4)) : ease(G.custIn);
    const cx = lerp(-60, 86, inK), happy = o && (o.phase === 'right' || o.phase === 'leave');
    const bob = Math.sin(t * 3) * 1.2;
    if (G.cust.kind === 'velour') drawVelour(cx, 98 + bob, 30, { expr: happy ? 'happy' : 'normal', look: 1 });
    else if (G.cust.kind === 'grumbles') drawGrumbles(cx, 184, 1.08, { state: 'idle', stamp: happy });
    else if (G.cust.kind === 'tank') drawTank(cx + 16, 206 + bob, 0.88, { happy });
    else drawPatron(cx, 98 + bob, 30, G.cust.look, { expr: happy ? 'happy' : undefined, mouth: happy ? 'smile' : undefined, lookDir: 1 });
  }
  // Pip behind the counter
  const tilt = G ? G.pipTilt : 0, happy = G ? G.pipHappy : 0;
  ctx.save(); ctx.translate(290, 178); ctx.rotate(tilt > 0 ? Math.sin(Math.min(1, tilt) * Math.PI) * -0.16 : 0);
  drawPip(0, 0, 1.6, { phase: t, expr: happy > 0 ? 'happy' : undefined, tuft: happy > 0 ? Math.sin(happy * 9) * 0.5 + 0.5 : 0, hat: pipHat() });
  ctx.restore();
  if (G && G.wave) {                                 // Pip waves a paw
    ctx.save(); ctx.translate(320, 112); ctx.rotate(Math.sin(t * 9) * 0.5); ell(0, -16, 7.5, 7.5); fs('#ffffff', C.ink, 1.6); ctx.restore();
  }
  // the counter runs the full width of the scene, down to its bottom edge
  rrect(left, 148, right - left, 12, 4); fs(C.cream, C.ink, 2.5);
  ctx.fillStyle = C.cherry; ctx.fillRect(left, 160, right - left, bottom - 160);
  ctx.fillStyle = C.chrome; ctx.fillRect(left, 160, right - left, 5);
  if (bottom > 210) {                               // wide screens show more of the counter front: panels and a chrome kick plate
    ctx.strokeStyle = C.cherryD; ctx.lineWidth = 2;
    for (let x = 30; x < right; x += 80) { ctx.beginPath(); ctx.moveTo(x, 176); ctx.lineTo(x, bottom - 22); ctx.stroke(); }
    for (let x = -50; x > left; x -= 80) { ctx.beginPath(); ctx.moveTo(x, 176); ctx.lineTo(x, bottom - 22); ctx.stroke(); }
    ctx.fillStyle = C.chrome; ctx.fillRect(left, bottom - 18, right - left, 18);
    ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(left, bottom - 18); ctx.lineTo(right, bottom - 18); ctx.stroke();
  }
  ctx.strokeStyle = C.ink; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(left, 160); ctx.lineTo(right, 160); ctx.stroke();
  drawTill(218, 148);
  drawTipJar(36, 148);
  ctx.restore();
}
function drawTipCoin() {                             // the tip coin arcs from the till into the jar, spinning, over everything
  if (!G || S.screen !== 'play' || !(G.tipFly >= 0 && G.tipFly < TIP_FLY)) return;
  const s = stageOf(), f = G.tipFly / TIP_FLY, x = lerp(212, 36, ease(f)), y = lerp(104, 112, f) - Math.sin(f * Math.PI) * 62;
  ctx.save(); ctx.translate(s.x + x * s.k, s.y + y * s.k); const sq = Math.max(0.15, Math.abs(Math.cos(f * 9)));
  ctx.scale(s.k * sq, s.k); drawCoin('q', 0, 0, { k: 0.42, blank: sq < 0.8 });   // no squeezed label mid-spin (it could read as 15¢) ctx.restore();
}
// The kitchen pass behind the counter: Chef Butter pops up here
function drawPass() {
  rrect(118, 12, 124, 74, 10); fs('#ffe2b3', C.ink, 2.5);
  ctx.save(); rrect(118, 12, 124, 74, 10); ctx.clip();
  ctx.strokeStyle = 'rgba(205,150,80,0.35)'; ctx.lineWidth = 1;
  for (let y = 36; y < 86; y += 12) { ctx.beginPath(); ctx.moveTo(118, y); ctx.lineTo(242, y); ctx.stroke(); }
  for (let i = 0; i < 9; i++) { const x = 124 + i * 15 + ((i % 2) ? 0 : 0); ctx.beginPath(); ctx.moveTo(x, 36); ctx.lineTo(x, 86); ctx.stroke(); }
  ctx.strokeStyle = C.chromeD; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(124, 29); ctx.lineTo(236, 29); ctx.stroke();   // the ticket rail
  [[134, -0.06], [164, 0.05], [208, -0.04]].forEach(([x, r]) => {
    ctx.save(); ctx.translate(x, 29); ctx.rotate(r); rrect(-9, 0, 18, 24, 2); fs('#ffffff', C.ink, 1.2);
    ctx.strokeStyle = '#b9c2cc'; ctx.lineWidth = 1.2; for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(-5, 7 + k * 5); ctx.lineTo(5 - (k === 2 ? 4 : 0), 7 + k * 5); ctx.stroke(); }
    ctx.restore();
  });
  if (G && G.butterT > 0) {
    const k = backOut(Math.min(1, (2.2 - G.butterT) * 4)), out = G.butterT < 0.25 ? 1 - G.butterT / 0.25 : 0;
    drawButter(180, 150 - k * 38 + out * 38, 0.8, { expr: 'happy', mouth: 'smile' });
  }
  ctx.restore();
  rrect(122, 15, 116, 8, 3); fs(C.chromeD, C.ink, 1.6);                     // heat lamp bar
  ctx.fillStyle = 'rgba(255,170,90,0.85)'; for (let i = 0; i < 4; i++) { ell(138 + i * 28, 23, 6, 2.4); ctx.fill(); }
  rrect(110, 80, 140, 9, 3); fs(C.chrome, C.ink, 2);                         // the pass shelf
  ctx.beginPath(); ctx.arc(230, 80, 7.5, Math.PI, 0); ctx.closePath(); fs('#ffd86b', C.ink, 1.6);   // the order bell
  ell(230, 71, 2, 2); fs('#ffd86b', C.ink, 1.2);
}
function drawWallClock(x, y, r, hr) {                // morning: the clock says 8:00; lunch: 12:00
  ell(x + 1, y + 2, r, r); ctx.fillStyle = 'rgba(42,36,51,0.18)'; ctx.fill();
  ell(x, y, r, r); fs('#ffffff', C.ink, 2.4);
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.4;
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, r0 = i % 3 ? r * 0.8 : r * 0.68; ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0); ctx.lineTo(x + Math.cos(a) * r * 0.88, y + Math.sin(a) * r * 0.88); ctx.stroke(); }
  ctx.lineCap = 'round'; ctx.lineWidth = 2.4;
  const ha = -Math.PI / 2 + (hr || 8) / 12 * TAU;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(ha) * r * 0.45, y + Math.sin(ha) * r * 0.45); ctx.stroke();
  ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - r * 0.7); ctx.stroke();
  ell(x, y, 2, 2); ctx.fillStyle = C.cherry; ctx.fill();
}
function drawOpenSign(x, y) {                        // hangs from a nail at (x, y)
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(x - 14, y + 16); ctx.lineTo(x, y); ctx.lineTo(x + 14, y + 16); ctx.stroke();
  ell(x, y, 2, 2); ctx.fillStyle = C.ink; ctx.fill();
  ctx.save(); ctx.translate(x, y + 26); ctx.rotate(0.06);
  rrect(-22, -10, 44, 21, 5); fs(C.cream, C.ink, 2);
  text('OPEN', 0, 1, { size: 11, color: C.cherryD, weight: '900' });
  ctx.restore();
}
// Wide screens: pendant lamps, the sign and a shelf of diner things fill the wall above the counter
function drawWideWall(R, s) {
  const cx = R.x + R.w / 2, top = R.y, passTop = s.y + 12 * s.k;
  if (R.w >= 440) {
    for (const side of [-1, 1]) {
      const lx = cx + side * (R.w / 2 - 46), ly = top + 64;
      const g = ctx.createRadialGradient(lx, ly + 8, 4, lx, ly + 8, 90); g.addColorStop(0, 'rgba(255,236,160,0.6)'); g.addColorStop(1, 'rgba(255,236,160,0)');
      ctx.fillStyle = g; ctx.fillRect(lx - 90, ly - 82, 180, 180);
      ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(lx, top); ctx.lineTo(lx, ly - 24); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(lx - 26, ly); ctx.quadraticCurveTo(lx - 24, ly - 26, lx, ly - 26); ctx.quadraticCurveTo(lx + 24, ly - 26, lx + 26, ly); ctx.closePath(); fs(C.cherry, C.ink, 2.5);
      ell(lx, ly + 4, 9, 6); fs('#fff6c9', C.ink, 1.6);
      rrect(lx - 28, ly - 3, 56, 6, 3); fs(C.chrome, C.ink, 2);
    }
  }
  rrect(cx - 150, top + 26, 300, 70, 16); fs(C.cherry, C.ink, 3);
  text('Whisker Diner', cx, top + 61, { size: 34, color: '#ffffff', stroke: C.cherryD, sw: 5, weight: '900' });
  const gap = passTop - (top + 96);
  if (gap < 120) return;
  const sy = Math.round(top + 96 + gap * 0.66), x0 = R.x + 36, x1 = R.x + R.w - 36;
  ctx.save(); ctx.translate(0, 0);
  const at = f => x0 + (x1 - x0) * f, k = clamp((x1 - x0) / 420, 0.9, 1.3);
  drawMugs(at(0.13), sy, k); drawPieStand(at(0.4), sy, k); drawCookieJar(at(0.66), sy, k); drawPlant(at(0.9), sy, k);
  rrect(x0, sy, x1 - x0, 10, 3); fs('#c98b4f', C.ink, 2.2);
  for (const f of [0.08, 0.92]) { ctx.beginPath(); ctx.moveTo(at(f) - 6, sy + 10); ctx.lineTo(at(f) + 6, sy + 10); ctx.lineTo(at(f), sy + 26); ctx.closePath(); fs('#a8703c', C.ink, 1.8); }
  ctx.restore();
}
function drawMugs(x, y, k) {
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
  for (const [mx, my] of [[-13, 0], [13, 0], [0, -22]]) {
    ctx.beginPath(); ctx.arc(mx + 11, my - 11, 6, -1.2, 1.2); ctx.strokeStyle = C.ink; ctx.lineWidth = 5; ctx.stroke(); ctx.strokeStyle = C.cream; ctx.lineWidth = 2.4; ctx.stroke();
    rrect(mx - 11, my - 21, 22, 21, 4); fs(C.cream, C.ink, 2);
    ctx.fillStyle = C.cherry; ctx.fillRect(mx - 10, my - 15, 20, 4);
  }
  ctx.restore();
}
function drawPieStand(x, y, k) {
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
  ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(10, 0); ctx.lineTo(4, -12); ctx.lineTo(-4, -12); ctx.closePath(); fs(C.chrome, C.ink, 2);
  ell(0, -13, 34, 5); fs(C.chrome, C.ink, 2);
  drawPie(0, -16, 0.9);
  ctx.restore();
}
function drawPie(x, y, k) {                           // a cherry lattice pie seen from the side; y is the bottom of the dish
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
  ctx.beginPath(); ctx.moveTo(-30, -12); ctx.lineTo(30, -12); ctx.lineTo(25, 0); ctx.lineTo(-25, 0); ctx.closePath(); fs('#e3a85f', C.ink, 2);
  ell(0, -13, 31, 9); fs('#c2273b', C.ink, 2);
  ctx.save(); ell(0, -13, 31, 9); ctx.clip();
  ctx.strokeStyle = '#f2c27e'; ctx.lineWidth = 4;
  for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(i * 9 - 6, -24); ctx.lineTo(i * 9 + 6, -2); ctx.stroke(); ctx.beginPath(); ctx.moveTo(i * 9 + 6, -24); ctx.lineTo(i * 9 - 6, -2); ctx.stroke(); }
  ctx.restore();
  ell(0, -13, 31, 9); fs(null, C.ink, 2);
  ctx.restore();
}
function drawCookieJar(x, y, k) {
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
  rrect(-18, -38, 36, 38, 9); fs('rgba(255,255,255,0.55)', C.ink, 2);
  for (const [cx, cy] of [[-7, -9], [7, -10], [0, -21], [-8, -27], [8, -26]]) { ell(cx, cy, 7, 6); fs('#d9a066', '#8a5a2b', 1.4); ctx.fillStyle = '#5a3414'; ell(cx - 2, cy - 1, 1.3, 1.3); ctx.fill(); ell(cx + 2, cy + 1.5, 1.3, 1.3); ctx.fill(); }
  rrect(-20, -44, 40, 8, 3); fs(C.mintD, C.ink, 2); ell(0, -46, 5, 3); fs(C.mintD, C.ink, 1.6);
  ctx.restore();
}
function drawPlant(x, y, k) {
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
  for (const [a, l] of [[-0.9, 26], [-0.45, 32], [0, 36], [0.45, 32], [0.9, 26]]) {
    ctx.save(); ctx.translate(0, -18); ctx.rotate(a); ell(0, -l / 2, 6, l / 2); fs('#5fb36b', C.ink, 1.6); ctx.restore();
  }
  ctx.beginPath(); ctx.moveTo(-13, -20); ctx.lineTo(13, -20); ctx.lineTo(10, 0); ctx.lineTo(-10, 0); ctx.closePath(); fs('#e07a5f', C.ink, 2);
  rrect(-15, -23, 30, 6, 2); fs('#e98c71', C.ink, 1.8);
  ctx.restore();
}
function drawTill(x, y) {
  const dr = G ? G.drawer : 0;
  rrect(x - 30, y - 4 + dr * 6, 60, 10, 2); fs(C.chromeD, C.ink, 2);               // drawer pops out on ka-ching
  ctx.beginPath(); ctx.moveTo(x - 26, y - 4); ctx.lineTo(x - 20, y - 34); ctx.lineTo(x + 20, y - 34); ctx.lineTo(x + 26, y - 4); ctx.closePath(); fs(C.chrome, C.ink, 2);
  rrect(x - 16, y - 50, 32, 16, 3); fs('#2f3a33', C.ink, 2);
  let shown = '';
  const o = G && S.screen === 'play' && G.o;
  if (o && COINWORK(o.p.kind)) shown = !o.p.hideTotal || o.tier >= 2 || o.demo || o.phase !== 'ask' ? PR.fmt(PR.sumIds(o.sel)) : '?';
  else if (o && o.p.total !== undefined && (o.phase === 'right' || o.phase === 'leave')) shown = PR.fmt(o.p.total);
  text(shown || '--', x, y - 42, { size: 11, color: '#7dff9e', weight: '900' });
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { rrect(x - 15 + i * 11, y - 28 + j * 9, 8, 6, 1.5); fs('#ffffff', C.ink, 1); }
}
function drawTipJar(x, y) {
  const flying = G && G.tipFly >= 0 && !G.tipLanded ? 1 : 0;
  const fill = G ? clamp((G.tips - flying) / (ORDERS * 6), 0, 1) : 0.15;
  const jk = G ? Math.sin(G.jarK * Math.PI) : 0;    // the jar squashes when a coin lands
  ctx.save(); ctx.translate(x, y); ctx.scale(1 + jk * 0.12, 1 - jk * 0.1); ctx.translate(-x, -y);
  rrect(x - 17, y - 40, 34, 40, 8); fs('rgba(255,255,255,0.45)', C.ink, 2);
  if (fill > 0) {
    ctx.save(); rrect(x - 15, y - 38, 30, 36, 6); ctx.clip(); ctx.fillStyle = '#d9a441'; ctx.fillRect(x - 15, y - 2 - 34 * fill, 30, 34 * fill);
    ctx.fillStyle = '#e3e8ee'; for (let i = 0; i < 6; i++) { ell(x - 9 + (i % 3) * 9, y - 6 - Math.floor(i / 3) * 6, 4, 2); ctx.fill(); }
    ctx.restore();
  }
  rrect(x - 19, y - 46, 38, 8, 3); fs(C.chrome, C.ink, 2);
  text('TIPS', x, y - 20, { size: 9, color: C.ink, weight: '900' });
  ctx.restore();
}
function drawBubble() {
  if (!line || !G || S.screen !== 'play') return;
  const s = stageOf(), k = s.k;
  let ax, ay, fr = 0.5;                              // fr: where the tail sits along the bubble
  if (line.who === 'pip') { ax = s.x + 266 * k; ay = s.y + 58 * k; fr = 0.72; }   // leans left, over the kitchen pass
  else if (line.who === 'butter') { ax = s.x + 152 * k; ay = s.y + 50 * k; fr = 0.84; }   // beside Butter, not over his face
  else if (G.cust.kind === 'tank') { ax = s.x + 132 * k; ay = s.y + 50 * k; fr = 0.16; }   // Tank is tall: beside his ears
  else { ax = s.x + 92 * k; ay = s.y + (G.cust.kind === 'grumbles' ? 76 : 62) * k; }
  const size = L.wide ? 19 : 15, maxW = L.wide ? 280 : 196;
  const lines = wrapText(line.str, maxW, size, '800');
  ctx.font = `800 ${size}px ${FONT}`;
  const tw = Math.max(...lines.map(l => ctx.measureText(l).width)), bw = tw + 22, bh = lines.length * size * 1.25 + 14;
  const bx = clamp(ax - bw * fr, 6, W - bw - (L.wide || line.who !== 'pip' ? 6 : 52)), by = Math.max(L.hudH + 4, ay - bh - 12);
  const sc = backOut(clamp(line.t * 5, 0, 1));
  ctx.save(); ctx.globalAlpha = clamp(line.t * 6, 0, 1); ctx.translate(ax, by + bh); ctx.scale(sc, sc); ctx.translate(-ax, -(by + bh));
  rrect(bx, by, bw, bh, 12); fs('#ffffff', C.ink, 2.2);
  const t0 = clamp(ax - 8, bx + 10, bx + bw - 24), t1 = clamp(ax, bx + 14, bx + bw - 14), t2 = clamp(ax + 8, bx + 22, bx + bw - 8);
  ctx.beginPath(); ctx.moveTo(t0, by + bh - 1); ctx.lineTo(t1, by + bh + 10); ctx.lineTo(t2, by + bh - 1); ctx.closePath(); fs('#ffffff', null);
  ctx.beginPath(); ctx.moveTo(t0, by + bh); ctx.lineTo(t1, by + bh + 10); ctx.lineTo(t2, by + bh); ctx.strokeStyle = C.ink; ctx.lineWidth = 2.2; ctx.stroke();
  lines.forEach((l, i) => text(l, bx + bw / 2, by + 7 + size * 0.62 + i * size * 1.25, { size, color: C.ink, weight: '800' }));
  ctx.restore();
}

// ---------- rendering: HUD and the prompt ----------
function drawHUD() {
  ctx.fillStyle = C.ink; ctx.fillRect(0, 0, W, L.hudH);
  ctx.fillStyle = C.cherry; ctx.fillRect(0, L.hudH - 3, W, 3);
  text(`Round ${G.round + 1}`, 14, 18, { size: 16, color: C.butter, align: 'left', weight: '900' });
  if (L.wide) text(roundDef().name, 104, 18, { size: 16, color: C.cream, align: 'left', weight: '800' });
  for (let i = 0; i < ORDERS; i++) {                // one dot per order in the round
    const x = 22 + i * 22, y = 39, on = i < G.orderIdx;
    ell(x, y, 8, 8); fs(on ? C.butter : '#3d3549', on ? '#fff3c4' : '#5d556b', 2);
    if (on) pawPrint(x, y + 0.5, 9, 0, C.ink);
  }
  iconButton('sound', W - 112, 4, 'sound', () => setSound(muted()));
  iconButton('pause', W - 58, 4, 'pause', () => togglePause());
}
function drawPrompt() {
  const P = L.prompt, o = G.o;
  rrect(P.x, P.y + 3, P.w, P.h, 14); fs('rgba(42,36,51,0.3)', null);
  rrect(P.x, P.y, P.w, P.h, 14); fs('#ffffff', C.ink, 2.5);
  const vo = voiceOn(), side = 56, tx0 = P.x + (vo ? side : 12), tw = P.w - (vo ? side : 12) - side;
  const size = L.wide ? 26 : 20;
  let sz = size, lines = wrapText(o.p.prompt, tw, sz, '900');
  while (lines.length > 1 && sz > size - 4) { sz--; lines = wrapText(o.p.prompt, tw, sz, '900'); }   // one line if it fits
  if (lines.length > 2) { sz = size - 5; lines = wrapText(o.p.prompt, tw, sz, '900'); }
  if (lines.length === 2) {   // two sentences: one per line when both fit ("Pie is 65¢." / "Give change from $1.00."), not an amount left alone
    const cut = o.p.prompt.indexOf('. ');
    if (cut > 0) {
      const a = o.p.prompt.slice(0, cut + 1), b = o.p.prompt.slice(cut + 2);
      ctx.font = `900 ${sz}px ${FONT}`;
      if (ctx.measureText(a).width <= tw && ctx.measureText(b).width <= tw) lines = [a, b];
    }
  }
  G.promptLines = lines.slice();
  const lh = sz * 1.15, y0 = P.y + P.h / 2 - (lines.length - 1) * lh / 2;
  lines.forEach((l, i) => text(l, tx0 + tw / 2, y0 + i * lh + 1, { size: sz, color: C.ink, weight: '900' }));
  if (vo) iconButton('speak', P.x + 4, P.y + (P.h - 48) / 2, 'speak', speakOrder);
  L.hintPos = { x: P.x + P.w - 28, y: P.y + P.h / 2 };
  iconButton('hint', P.x + P.w - 52, P.y + (P.h - 48) / 2, 'hint', takeHint, { pulse: G.wave && o.tier < 3, fill: o.tier >= 3 ? '#e8e8e8' : undefined, dead: o.tier >= 3 });
}

// ---------- rendering: the work area for each kind of order ----------
function drawWork() {
  const k = L.work.k || 1;
  if (k === 1) { drawWorkAt(L.work.x, L.work.y); return; }
  ctx.save(); ctx.translate(L.work.x, L.work.y); ctx.scale(k, k);
  HT = { x: L.work.x, y: L.work.y, k };
  try { drawWorkAt(0, 0); } finally { HT = { x: 0, y: 0, k: 1 }; ctx.restore(); }
}
function drawWorkAt(wx, wy) {
  const o = G.o, p = o.p;
  const show = o.tier >= 3 || (o.demo && o.t > 0.8 && o.phase === 'demo');   // Pip shows the answer
  const wob = o.wob > 0 ? Math.sin(o.wob * 40) * o.wob * 6 : 0;
  if (p.kind === 'pick-coin') {
    const n = p.choices.length, cw = 340 / n;
    p.choices.forEach((id, i) => {
      const cx = wx + 10 + cw * (i + 0.5), cy = wy + 78;
      const pk = (o.picked === i && o.pickT < 0.3 ? 1 + Math.sin(o.pickT / 0.3 * Math.PI) * 0.12 : 1) * popK(o, i);
      if (live(o, i)) hit('choice' + i, wx + 10 + cw * i, wy + 4, cw, 150, () => choose(i));
      ctx.save(); ctx.translate(cx + (o.wrong[i] ? wob : 0), cy); ctx.scale(pk, pk); if (o.wrong[i]) ctx.rotate(wob * 0.03);
      drawCoin(id, 0, 0, { alpha: o.wrong[i] ? 0.35 : 1, glow: show && i === p.answer, name: p.showNames || (o.tier >= 2 && p.byName) });
      ctx.restore();
    });
    if (o.tier === 2) {                             // picture hint: Pip holds up the coin to find
      rrect(wx + 90, wy + 182, 180, 104, 16); fs('rgba(255,255,255,0.85)', C.ink, 2);
      drawCoin(p.target, wx + 180, wy + 226, { name: true });
    }
  } else if (p.kind === 'pick-value') {
    rrect(wx + 110, wy + 2, 140, 108, 16); fs('rgba(255,255,255,0.8)', C.ink, 2);
    if (o.tier >= 2 || show) drawCoin(p.coin, wx + 180, wy + 48, { name: true });
    else {
      ell(wx + 180, wy + 48, 30, 30); fs('#eef1f4', C.chromeD, 2); text('?', wx + 180, wy + 49, { size: 30, color: C.chromeD });
      text(PR.COINS[p.coin].name, wx + 180, wy + 92, { size: 15, color: C.ink });
    }
    p.labels.forEach((lab, i) => choiceBox('choice' + i, lab, wx + 18 + (i % 2) * 168, wy + 124 + Math.floor(i / 2) * 84, 156, 72, i, o, show && i === p.answer, wob));
  } else if (p.kind === 'pick-group') {
    p.groups.forEach((g, gi) => {
      const bx = wx + 8 + gi * 176, by = wy + 4, bw = 168, bh = 232;
      if (live(o, gi)) hit('choice' + gi, bx, by, bw, bh, () => choose(gi));
      ctx.save(); scaleAt(bx + bw / 2, by + bh / 2, popK(o, gi) * (o.picked === gi && o.pickT < 0.3 ? 1 + Math.sin(o.pickT / 0.3 * Math.PI) * 0.05 : 1));
      if (o.wrong[gi]) { ctx.globalAlpha = 0.4; ctx.translate(wob, 0); }
      if (show && gi === p.answer) { rrect(bx - 6, by - 6, bw + 12, bh + 12, 22); ctx.fillStyle = 'rgba(255,210,63,0.6)'; ctx.fill(); }
      rrect(bx, by, bw, bh, 18); fs('#ffffff', C.ink, 2.5);
      text(gi ? 'B' : 'A', bx + 22, by + 22, { size: 20, color: C.cherry });
      g.forEach((id, i) => drawCoin(id, bx + bw / 2 + (g.length > 1 ? (i % 2 ? 36 : -36) : 0), by + 70 + Math.floor(i / 2) * 70, { k: 0.85 }));
      if (o.tier >= 2 || show) text('= ' + PR.fmt(PR.sumIds(g)), bx + bw / 2, by + bh - 22, { size: 22, color: '#1f7a45' });
      ctx.restore();
    });
  } else if (p.kind === 'count' || p.kind === 'count-type') {
    drawTray(o, wx + 10, wy);
    if (p.kind === 'count') p.labels.forEach((lab, i) => choiceBox('choice' + i, lab, wx + 8 + i * 116, wy + 168, 108, 68, i, o, show && i === p.answer, wob));
    else drawKeypad(o, wx, wy + 158, show, wob);
  } else if (p.kind === 'add' || p.kind === 'add-type') {
    drawTicket(o, wx + 10, wy, show);
    if (p.kind === 'add') p.labels.forEach((lab, i) => choiceBox('choice' + i, lab, wx + 8 + i * 116, wy + 168, 108, 68, i, o, show && i === p.answer, wob));
    else drawKeypad(o, wx, wy + 158, show, wob);
  } else if (COINWORK(p.kind)) drawPay(o, wx, wy, show, wob);
}
// Shift 2: the lunch ticket with two prices. Pip's picture hint draws the "count on" jumps from the bigger price.
function drawTicket(o, x, y, show) {
  const p = o.p, w = PR.TRAY.w, h = 150;
  rrect(x + 2, y + 3, w, h, 6); fs('rgba(42,36,51,0.25)', null);
  rrect(x, y, w, h, 6); fs('#fffdf4', C.ink, 2.5);
  ctx.strokeStyle = '#e5d9bd'; ctx.lineWidth = 1;
  for (let ly = y + 30; ly < y + h - 6; ly += 24) { ctx.beginPath(); ctx.moveTo(x + 8, ly); ctx.lineTo(x + w - 8, ly); ctx.stroke(); }
  ctx.fillStyle = C.cherry; ctx.fillRect(x, y, w, 8);
  const jumpsOn = o.tier >= 2 || (o.demo && o.phase === 'demo' && o.t > 0.8) || show;
  const rows = jumpsOn ? [y + 34, y + 62] : [y + 40, y + 80];
  p.items.forEach((it, i) => {
    const f = clamp((o.age - i * 0.12) / 0.25, 0, 1);
    ctx.save(); ctx.globalAlpha = f; ctx.translate((1 - f) * 18, 0);
    text(cap(it.name), x + 24, rows[i], { size: jumpsOn ? 20 : 24, color: C.ink, align: 'left', weight: '800' });
    text(PR.fmt(it.cents), x + w - 24, rows[i], { size: jumpsOn ? 22 : 28, color: C.ink, align: 'right', weight: '900' });
    ctx.restore();
  });
  if (!jumpsOn) {
    ctx.strokeStyle = C.ink; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(x + w - 150, y + 104); ctx.lineTo(x + w - 18, y + 104); ctx.stroke();
    text('= ?', x + w - 24, y + 126, { size: 26, color: C.cherry, align: 'right', weight: '900' });
    return;
  }
  // the count-on line: start at the bigger price, jump by dollars, dimes, then the rest
  const J = PR.addJumps(p), upto = o.demo && o.phase === 'demo' ? (o.demoStep || 0) : J.jumps.length;
  const chips = [PR.fmt(J.start)].concat(J.jumps.map(j => PR.fmt(j.to))), n = chips.length;
  const cw = 66, gap = (w - 24 - n * cw) / Math.max(1, n - 1), cy = y + 120;
  chips.forEach((lab, i) => {
    if (i > upto) return;
    const cx = x + 12 + cw / 2 + i * (cw + gap), last = i === n - 1;
    if (i > 0) {
      const px = cx - cw - gap + cw / 2;
      ctx.strokeStyle = C.cherry; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(px + cw / 2 - 4, cy - 14);
      ctx.quadraticCurveTo((px + cx) / 2, cy - 38, cx - cw / 2 + 4, cy - 14); ctx.stroke();
      text('+' + PR.fmt(J.jumps[i - 1].add), (px + cx) / 2, cy - 36, { size: 13, color: C.cherryD, weight: '900' });
    }
    rrect(cx - cw / 2, cy - 14, cw, 28, 9); fs(last && (show || o.tier >= 3) ? C.butter : '#ffffff', C.ink, 2);
    text(lab, cx, cy, { size: 16, color: C.ink, weight: '900' });
  });
}
const cap = w => w.charAt(0).toUpperCase() + w.slice(1);
// Shift 2: the count-up line for change, from the price to what the customer paid
function drawCountUp(o, x, y, w) {
  const p = o.p, given = PR.sumIds(o.sel), cur = p.price + given, over = cur > p.paid;
  const f = clamp(given / p.change, 0, 1);
  rrect(x, y, w, 16, 8); fs('#ffffff', C.ink, 2);
  if (f > 0) { rrect(x, y, Math.max(16, w * f), 16, 8); fs(over ? '#ff9d9d' : C.butter, C.ink, 2); }
  let run = 0; ctx.strokeStyle = C.ink; ctx.lineWidth = 2;          // a tick at each coin given, in the order given
  for (let i = 0; i < o.sel.length - 1; i++) {
    run += PR.COINS[o.sel[i]].cents; if (run >= p.change) break;
    const tx = x + w * run / p.change; ctx.beginPath(); ctx.moveTo(tx, y + 3); ctx.lineTo(tx, y + 13); ctx.stroke();
  }
  text(PR.fmt(p.price), x, y + 30, { size: 13, color: '#ffffff', align: 'left', weight: '900' });
  text(PR.fmt(p.paid), x + w, y + 30, { size: 13, color: '#ffffff', align: 'right', weight: '900' });
  const pk = o.addT !== undefined && o.addT < 0.3 ? 1 + Math.sin(o.addT / 0.3 * Math.PI) * 0.22 : 1;   // the chip pops as it moves
  if (given > 0 && given < p.change) {
    const bx = x + w * f, lab = PR.fmt(cur);
    ctx.font = `900 14px ${FONT}`; const tw = ctx.measureText(lab).width + 10, cx = clamp(bx, x + tw / 2, x + w - tw / 2);
    ctx.save(); scaleAt(cx, y + 30, pk);
    rrect(cx - tw / 2, y + 20, tw, 20, 7); fs(C.butter, C.ink, 1.6);
    text(lab, cx, y + 30, { size: 14, color: C.ink, weight: '900' });
    ctx.restore();
  } else if (given === p.change) {                   // counted all the way up: a check at the end of the line
    ctx.save(); scaleAt(x + w, y + 8, pk);
    ell(x + w, y + 8, 12, 12); fs(C.good, C.ink, 2);
    ctx.beginPath(); ctx.moveTo(x + w - 6, y + 8); ctx.lineTo(x + w - 1.5, y + 12.5); ctx.lineTo(x + w + 6, y + 3); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.stroke();
    ctx.restore();
  } else if (over) text('Too much!', x + w / 2, y + 30, { size: 14, color: '#ffe0e0', weight: '900' });
}
// answers pop in one after another when an order starts (the tap boxes don't move, only the drawing)
function popK(o, i) { return Math.max(0.001, backOut(clamp((o.age - 0.06 - i * 0.06) / 0.26, 0, 1))); }
function live(o, i) { return !o.wrong[i] && !(o.tier >= 3 && i !== o.p.answer); }
function choiceBox(id, label, x, y, w, h, i, o, glow, wob) {
  if (live(o, i)) hit(id, x, y, w, h, () => choose(i));
  const bad = o.wrong[i];
  const pk = (o.picked === i && o.pickT < 0.3 ? 1 + Math.sin(o.pickT / 0.3 * Math.PI) * 0.08 : 1) * popK(o, i + 1);
  ctx.save(); ctx.translate(x + w / 2 + (bad ? wob : 0), y + h / 2); ctx.scale(pk, pk); if (bad) ctx.rotate(wob * 0.02); ctx.translate(-w / 2, -h / 2);
  if (bad) ctx.globalAlpha = 0.35;
  if (glow) { rrect(-6, -6, w + 12, h + 12, 20); ctx.fillStyle = 'rgba(255,210,63,0.65)'; ctx.fill(); }
  rrect(0, 4, w, h, 16); fs('rgba(42,36,51,0.3)', null);
  rrect(0, 0, w, h, 16); fs('#ffffff', C.ink, 2.5);
  text(label, w / 2, h / 2 + 1, { size: 28, color: C.ink, weight: '900' });
  ctx.restore();
}
function drawTray(o, x, y) {
  const p = o.p;
  rrect(x - 2, y - 2, PR.TRAY.w + 4, PR.TRAY.h + 4, 14); fs(C.felt, C.ink, 2.5);
  ctx.strokeStyle = C.feltD; ctx.lineWidth = 2; ctx.setLineDash([6, 5]); rrect(x + 5, y + 5, PR.TRAY.w - 10, PR.TRAY.h - 10, 10); ctx.stroke(); ctx.setLineDash([]);
  const order = p.coins.map((c, i) => i).sort((a, b) => PR.COINS[p.coins[b].id].cents - PR.COINS[p.coins[a].id].cents);
  const upto = o.demo ? (o.demoStep || 0) : (o.tier >= 2 ? order.length : 0);
  p.coins.forEach((c, i) => {                       // coins hop onto the tray one by one and squash as they land
    const f = clamp((o.age - i * 0.05) / 0.22, 0, 1), sq = f >= 1 ? clamp((o.age - i * 0.05 - 0.22) / 0.14, 0, 1) : 0;
    if (f <= 0) return;
    const yy = y + c.y - (1 - f * f) * 34, w = Math.sin(sq * Math.PI);
    ctx.save(); ctx.translate(x + c.x, yy); ctx.scale(1 + w * 0.12, 1 - w * 0.16); drawCoin(c.id, 0, 0, {}); ctx.restore();
  });
  let run = 0;
  order.slice(0, upto).forEach(i => {               // running totals, biggest coin first
    const c = p.coins[i]; run += PR.COINS[c.id].cents;
    const bx = x + c.x, by = y + c.y - (c.r || PR.BILL_H / 2) + 2, lab = PR.fmt(run);
    ctx.font = `900 14px ${FONT}`; const tw = ctx.measureText(lab).width + 10;
    rrect(bx - tw / 2, by - 11, tw, 20, 8); fs(C.butter, C.ink, 1.6);
    text(lab, bx, by - 0.5, { size: 14, color: C.ink, weight: '900' });
  });
}
function drawKeypad(o, wx, y, show, wob) {
  const p = o.p, locked = o.tier >= 3 || o.demo;
  iconButton('keyBack', wx + 10, y, 'back', typeBack, { fill: locked ? '#e8e8e8' : undefined, dead: locked });
  ctx.save(); scaleAt(wx + 150, y + 24, PRESS.id && PRESS.id.startsWith('key') && PRESS.t < 0.12 ? 1.03 : 1);   // the display blips on each key
  rrect(wx + 66 + wob, y, 168, 48, 10); fs('#2f3a33', C.ink, 2.5);      // the display: 35¢, or $1.35 when there are bills
  let shown;
  if (!o.typed) shown = '?';
  else if (p.maxDigits === 3) { const v = parseInt(o.typed, 10); shown = v < 100 ? v + '¢' : PR.fmt(v); }
  else shown = o.typed + '¢';
  text(shown, wx + 150 + wob, y + 25, { size: 28, color: '#7dff9e', weight: '900' });
  ctx.restore();
  doneButton(wx + 242, y, 108, 48, show && !o.demo);
  for (let i = 0; i < 10; i++) {
    const d = (i + 1) % 10, bx = wx + 10 + (i % 5) * 68, by = y + 56 + Math.floor(i / 5) * 56;
    if (!locked) hit('key' + d, bx, by, 64, 50, () => typeDigit(d));
    ctx.save(); scaleAt(bx + 32, by + 25, pressK('key' + d));
    rrect(bx, by + 3, 64, 50, 12); fs('rgba(42,36,51,0.3)', null);
    rrect(bx, by, 64, 50, 12); fs(locked ? '#eceff2' : '#ffffff', C.ink, 2);
    text(String(d), bx + 32, by + 26, { size: 26, color: locked ? C.chromeD : C.ink, weight: '900' });
    ctx.restore();
  }
}
function doneButton(x, y, w, h, glow) {
  hit('done', x, y, w, h, submit);
  ctx.save(); scaleAt(x + w / 2, y + h / 2, pressK('done'));
  if (glow) { rrect(x - 6, y - 6, w + 12, h + 12, 18); ctx.fillStyle = `rgba(255,210,63,${0.5 + Math.sin(S.t * 6) * 0.2})`; ctx.fill(); }
  rrect(x, y + 3, w, h, 14); fs('rgba(42,36,51,0.35)', null);
  rrect(x, y, w, h, 14); fs(C.good, C.ink, 2.5);
  text('Done', x + w / 2, y + h / 2 + 1, { size: 22, color: '#ffffff', stroke: '#1f7a45', sw: 3, weight: '900' });
  ctx.restore();
}
function drawPay(o, wx, wy, show, wob) {
  const p = o.p, chg = p.kind === 'change', target = coinTarget(p);
  const cH = chg ? 130 : 118, pY = chg ? 140 : 128, dY = chg ? 256 : 244;     // counter height, purse/till row, Done row
  rrect(wx + 8, wy, 344, cH, 14); fs(C.felt, C.ink, 2.5);                    // the counter: tap a coin to take it back
  const showTotal = !p.hideTotal || o.tier >= 2 || o.demo;
  const total = PR.sumIds(o.sel);
  const lineOn = chg && showTotal;                     // change: the count-up line sits along the top of the counter
  if (lineOn) drawCountUp(o, wx + 24, wy + 10, 312);
  const ids = Object.keys(p.purse), n = ids.length, tw = 64, gap = 6, x0 = wx + 180 - (n * tw + (n - 1) * gap) / 2;
  const tileK = id => (PR.COINS[id].bill ? 0.56 : Math.min(0.86, 26 / PR.coinRadius(id)));
  const hop = (id, cx, cy, k) => {                     // the newest coin hops from its tile to the counter, then squashes
    const ti = ids.indexOf(o.addFrom);
    if (o.addT === undefined || o.addT >= 0.34 || o.addFrom !== id || ti < 0) return false;
    const f = clamp(o.addT / 0.2, 0, 1), sq = clamp((o.addT - 0.2) / 0.14, 0, 1), w = Math.sin(sq * Math.PI);
    const fx = x0 + ti * (tw + gap) + tw / 2, fy = wy + pY + 40;
    const x = lerp(fx, cx, ease(f)), y = lerp(fy, cy, ease(f)) - Math.sin(f * Math.PI) * 40;
    ctx.save(); ctx.translate(x + wob, y); ctx.scale(1 + w * 0.16, 1 - w * 0.2); drawCoin(id, 0, 0, { k: lerp(tileK(id), k, f) }); ctx.restore();
    return true;
  };
  if (!chg) {
    o.sel.forEach((id, j) => {
      const col = j % 6, row = Math.floor(j / 6), cx = wx + 40 + col * 56 + (row ? 28 : 0), cy = wy + 32 + row * 54;
      (o.spotIdx = o.spotIdx || [])[j] = { x: cx, y: cy };
      if (o.tier < 3) hit('placed' + j, cx - 27, cy - 26, 54, 52, () => removeCoin(j));
      const k = PR.COINS[id].bill ? 0.5 : 0.74;
      if (!(j === o.sel.length - 1 && hop(id, cx, cy, k))) drawCoin(id, cx + wob, cy, { k });
    });
  } else {
    // change: one small stack per kind of coin, smallest first (the count-up order), with how many are in it
    // the change tray: a dashed mat on the counter where the change goes, so a short order doesn't float in empty felt
    const tr = lineOn ? { x: wx + 24, y: wy + 50, w: 312, h: 74 } : { x: wx + 20, y: wy + 14, w: 252, h: 108 };
    ctx.strokeStyle = C.feltD; ctx.lineWidth = 2; ctx.setLineDash([6, 5]); rrect(tr.x, tr.y, tr.w, tr.h, 12); ctx.stroke(); ctx.setLineDash([]);
    const kinds = PR.ORDER.filter(id => o.sel.includes(id)), few = kinds.length <= 3, sw = few ? 84 : 64;
    const sx0 = tr.x + tr.w / 2 - (kinds.length * sw) / 2, cy = lineOn ? wy + 92 : wy + 72;
    kinds.forEach((id, j) => {
      const cnt = o.sel.filter(s => s === id).length, cx = sx0 + j * sw + sw / 2, k = PR.COINS[id].bill ? (few ? 0.58 : 0.5) : (few ? 0.86 : 0.74);
      (o.spot = o.spot || {})[id] = { x: cx, y: cy - Math.min(2, cnt - 1) * 5 };
      if (o.tier < 3) hit('placed' + j, cx - sw / 2 + 2, cy - 30, sw - 4, 60, () => removeCoin(o.sel.lastIndexOf(id)));
      const newest = o.sel[o.sel.length - 1] === id && o.addT !== undefined && o.addT < 0.34;
      for (let m = 0; m < Math.min(3, newest ? cnt - 1 : cnt); m++) drawCoin(id, cx + wob, cy - m * 5, { k });
      if (newest) hop(id, cx, cy - Math.min(2, cnt - 1) * 5, k);
      if (cnt > 1) { rrect(cx + 10, cy - 34, 28, 20, 8); fs(C.butter, C.ink, 1.6); text('x' + cnt, cx + 24, cy - 24, { size: 13, color: C.ink, weight: '900' }); }
    });
    if (!lineOn) {                                     // what the customer handed over, in the corner
      text('Paid', wx + 306, wy + 22, { size: 13, color: '#ffffff', weight: '900' });
      p.paidMoney.forEach((id, i) => { if (PR.COINS[id].bill) drawBill(id, wx + 306 - i * 8, wy + 56 + i * 8, 0.6, {}); else drawCoin(id, wx + 292 + i * 28, wy + 60, { k: 0.5 }); });
    }
  }
  if (!o.sel.length) text(chg ? 'Tap coins to give change' : 'Tap coins to pay', wx + (chg && !lineOn ? 150 : 180), lineOn ? wy + 88 : wy + 62, { size: 16, color: 'rgba(255,255,255,0.95)', weight: '800' });
  if (showTotal && !chg) {
    rrect(wx + 262, wy + 86, 84, 26, 8); fs('#2f3a33', C.ink, 1.8);
    text(PR.fmt(total), wx + 304, wy + 99, { size: 17, color: total > target ? '#ffb3b3' : '#7dff9e', weight: '900' });
  }
  let next = null;
  if (o.tier === 2) {                               // picture hint: glow the next coin that fits
    const left = {}; for (const id of ids) left[id] = p.purse[id] - o.sel.filter(s => s === id).length;
    const sol = total <= target ? (chg ? PR.countUpWay(left, p.price + total, p.paid) : PR.solvePay(left, target - total)) : null;
    next = sol && sol.length ? sol[0] : null;
  }
  ids.forEach((id, i) => {                          // the purse (with how many are left) or the till (always enough)
    const bx = x0 + i * (tw + gap), by = wy + pY, left = p.purse[id] - o.sel.filter(s => s === id).length;
    if (o.tier < 3) hit('purse-' + id, bx, by, tw, 90, () => addCoin(id));
    ctx.save(); scaleAt(bx + tw / 2, by + 45, pressK('purse-' + id) * popK(o, i));
    if (next === id) { rrect(bx - 5, by - 5, tw + 10, 100, 16); ctx.fillStyle = `rgba(255,210,63,${0.55 + Math.sin(S.t * 6) * 0.2})`; ctx.fill(); }
    rrect(bx, by, tw, 90, 12); fs(left > 0 ? (chg ? '#eef3f6' : '#fff8e8') : '#e9e6df', C.ink, 2);
    drawCoin(id, bx + tw / 2, by + (chg ? 45 : 40), { k: tileK(id), alpha: left > 0 ? 1 : 0.3 });
    if (!chg) text('x' + left, bx + tw / 2, by + 78, { size: 15, color: left > 0 ? C.ink : C.chromeD, weight: '900' });
    ctx.restore();
  });
  if (o.back && ids.includes(o.back.id)) {         // the coin taken back flies home to its tile
    const b = o.back, f = ease(clamp(b.t / 0.28, 0, 1)), ti = ids.indexOf(b.id), k0 = PR.COINS[b.id].bill ? 0.5 : 0.74;
    const tx = x0 + ti * (tw + gap) + tw / 2, ty = wy + pY + (chg ? 45 : 40);
    if (b.t < 0.28) drawCoin(b.id, lerp(b.x, tx, f), lerp(b.y, ty, f) - Math.sin(f * Math.PI) * 30, { k: lerp(k0, tileK(b.id), f), alpha: 1 - f * 0.3 });
  }
  if (o.tier === 2 && next === null && total !== target) text('Too much? Tap a coin to take it back.', wx + 180, wy + pY + 104, { size: 13, color: C.ink, weight: '800' });
  doneButton(wx + 100, wy + dY, 160, 58, show && !o.demo);
}

// ---------- rendering: screens ----------
function drawTitle(t) {
  drawWall();
  const cx = W / 2;
  rrect(cx - 160, 46, 320, 78, 18); fs(C.cherry, C.ink, 3);
  text('Whisker Diner', cx, 85, { size: 38, color: '#ffffff', stroke: C.cherryD, sw: 6, weight: '900' });
  text("Pip's Change Counter", cx, 156, { size: W < 420 ? 28 : 34, color: C.ink, stroke: '#ffffff', sw: 6, weight: '900' });
  drawPip(cx, 360 + Math.sin(t * 2) * 3, 2.6, { phase: t, expr: 'happy', tuft: Math.sin(t * 3) * 0.3 + 0.3, hat: pipHat() });
  ['p', 'n', 'd', 'q'].forEach((id, i) => drawCoin(id, cx - 120 + i * 80, 420 + Math.sin(t * 2 + i) * 3, {}));
  if (COVER) return;
  button('play', 'Play', cx, 500, 220, 64, 'primary', () => { S.screen = 'map'; sfx('click'); });
  button('grownups', 'Grown-ups', cx, 586, 170, 48, 'cream', openGate);
  iconButton('sound', W - 58, 8, 'sound', () => setSound(muted()));
}
function drawMap() {
  drawWall();
  iconButton('back', 8, 8, 'back', toTitle);
  iconButton('sound', W - 58, 8, 'sound', () => setSound(muted()));
  text('Pick a shift', W / 2, 34, { size: 26, color: C.ink, stroke: '#ffffff', sw: 5, weight: '900' });
  SHIFTS.forEach((s, i) => {
    const sh = SAVE.shifts[s.n];
    let c;
    if (L.wide) { const cw = 300, gap = 30, x0 = W / 2 - (3 * cw + 2 * gap) / 2; c = { x: x0 + i * (cw + gap), y: 130, w: cw, h: 340 }; }
    else c = { x: 20, y: 76 + i * 150, w: W - 40, h: 136 };
    const locked = !shiftOpen(s);
    const wig = locked ? Math.sin(S.lockWiggle[s.n] * 40) * S.lockWiggle[s.n] * 8 : 0;
    hit('shift' + s.n, c.x, c.y, c.w, c.h, () => { if (locked) { S.lockWiggle[s.n] = 0.5; sfx('boop'); } else openShift(s.n); });
    ctx.save(); ctx.translate(wig, 0);
    panel(c.x, c.y, c.w, c.h, locked ? '#e4e1da' : C.cream);
    text(`Shift ${s.n}`, c.x + 20, c.y + 28, { size: 16, color: locked ? C.chromeD : C.cherry, align: 'left', weight: '900' });
    text(s.name, c.x + 20, c.y + 58, { size: 24, color: locked ? '#8a8494' : C.ink, align: 'left', weight: '900' });
    const art = L.wide ? { x: c.x + c.w / 2, y: c.y + 238, k: 1.5 } : { x: c.x + c.w - 56, y: c.y + 84, k: 0.82 };
    ctx.save(); if (locked) ctx.globalAlpha = 0.32; drawShiftArt(s.n, art.x, art.y, art.k, S.t); ctx.restore();
    if (locked) {
      const lx = L.wide ? c.x + c.w - 52 : art.x, ly = L.wide ? c.y + 58 : art.y - 4;
      ctx.beginPath(); ctx.arc(lx, ly - 10, 12, Math.PI, 0); ctx.strokeStyle = '#8a8494'; ctx.lineWidth = 5; ctx.stroke();
      rrect(lx - 17, ly - 10, 34, 28, 6); fs('#8a8494', C.ink, 2); ell(lx, ly + 3, 4, 4); ctx.fillStyle = '#e4e1da'; ctx.fill();
      text('Coming soon', c.x + 20, c.y + (L.wide ? 110 : 98), { size: 16, color: '#8a8494', align: 'left', weight: '800' });
    } else {
      for (let r = 0; r < 6; r++) {
        const x = c.x + 30 + r * 30, y = c.y + (L.wide ? 120 : 100), on = sh.done[r] === 1, cur = r === sh.round;
        ell(x, y, 11, 11); fs(on ? C.butter : '#ffffff', C.ink, 2);
        if (on) pawPrint(x, y + 0.5, 12, 0, C.ink);
        else if (cur) { ell(x, y, 5, 5); ctx.fillStyle = C.cherry; ctx.fill(); }
      }
      if (sh.clears > 0) {                          // the shift's star, and how many times it was done
        star(c.x + c.w - 50, c.y + 27, 13); fs(C.butter, C.ink, 2);
        text('x' + sh.clears, c.x + c.w - 33, c.y + 28, { size: 15, color: C.ink, align: 'left', weight: '900' });
      }
    }
    ctx.restore();
  });
}
// Small pictures for the shift cards: morning coins, lunch soup, pie night
function drawShiftArt(n, x, y, k, t) {
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
  if (n === 1) { drawSun(20, -24, 15, t); drawCoin('q', -18, 8, { k: 0.62 }); drawCoin('n', 30, 18, { k: 0.62 }); }
  else if (n === 2) drawSoup(0, 30, 1, t);
  else { drawMoon(24, -26, 14); drawPie(-4, 34, 1); }
  ctx.restore();
}
function drawSun(x, y, r, t) {
  ctx.save(); ctx.translate(x, y); ctx.rotate((t || 0) * 0.3);
  ctx.strokeStyle = '#f2a900'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 1.25, Math.sin(a) * r * 1.25); ctx.lineTo(Math.cos(a) * r * 1.6, Math.sin(a) * r * 1.6); ctx.stroke(); }
  ctx.restore();
  ell(x, y, r, r); fs(C.butter, C.ink, 2);
}
function drawMoon(x, y, r) {                          // a crescent: the circle minus an offset circle
  ctx.save(); ctx.beginPath(); ctx.rect(x - r * 3, y - r * 3, r * 6, r * 6); ctx.arc(x + r * 0.55, y - r * 0.25, r * 0.88, 0, TAU, true); ctx.clip('evenodd');
  ell(x, y, r, r); fs('#fff1a8', C.ink, 2); ctx.restore();
  ctx.save(); ell(x, y, r, r); ctx.clip(); ctx.beginPath(); ctx.arc(x + r * 0.55, y - r * 0.25, r * 0.88, 0, TAU); ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
}
function drawSoup(x, y, k, t) {                       // y is the bottom of the bowl
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
  ctx.strokeStyle = 'rgba(120,120,140,0.55)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  for (const sx of [-12, 0, 12]) { const w = Math.sin((t || 0) * 2 + sx) * 3; ctx.beginPath(); ctx.moveTo(sx, -40); ctx.bezierCurveTo(sx - 6, -48, sx + 6 + w, -56, sx, -66); ctx.stroke(); }
  ctx.save(); ctx.translate(20, -34); ctx.rotate(0.6); rrect(-3, -26, 6, 30, 3); fs(C.chrome, C.ink, 1.8); ctx.restore();   // spoon
  ctx.beginPath(); ctx.moveTo(-36, -34); ctx.lineTo(36, -34); ctx.quadraticCurveTo(34, 0, 0, 0); ctx.quadraticCurveTo(-34, 0, -36, -34); ctx.closePath(); fs('#ffffff', C.ink, 2.2);
  ctx.fillStyle = C.cherry; ctx.fillRect(-33, -26, 66, 5);
  ell(0, -34, 36, 7); fs('#f2b84b', C.ink, 2);
  ctx.restore();
}
function drawMuffin(x, y, k) {                         // y is the bottom of the plate
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
  ell(0, 0, 32, 6); fs('#ffffff', C.ink, 2);
  ctx.beginPath(); ctx.moveTo(-15, 0); ctx.lineTo(15, 0); ctx.lineTo(19, -20); ctx.lineTo(-19, -20); ctx.closePath(); fs('#7cc6e8', C.ink, 2);
  ctx.strokeStyle = '#4f9fc4'; ctx.lineWidth = 1.4; for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(i * 6, -2); ctx.lineTo(i * 7.4, -18); ctx.stroke(); }
  ctx.beginPath(); ctx.moveTo(-23, -19); ctx.quadraticCurveTo(-25, -45, 0, -45); ctx.quadraticCurveTo(25, -45, 23, -19); ctx.closePath(); fs('#e8b06a', C.ink, 2);
  ctx.fillStyle = '#5b4a9e'; for (const [bx, by] of [[-11, -28], [2, -37], [11, -27], [-3, -24], [14, -36], [-13, -38]]) { ell(bx, by, 2.6, 2.6); ctx.fill(); }
  ctx.restore();
}
function drawPriceTag(x, y, label, k) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(-0.1); ctx.scale(k, k);
  ctx.beginPath(); ctx.moveTo(-28, -15); ctx.lineTo(18, -15); ctx.lineTo(31, 0); ctx.lineTo(18, 15); ctx.lineTo(-28, 15); ctx.closePath(); fs(C.butter, C.ink, 2);
  ell(21, 0, 3, 3); fs('#ffffff', C.ink, 1.2);
  text(label, -5, 1, { size: 18, color: C.ink, weight: '900' });
  ctx.restore();
}
function drawPurse(x, y, k) {                          // an open coin purse; y is its bottom
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
  drawCoin('q', -9, -44, { k: 0.5 }); drawCoin('d', 13, -42, { k: 0.5 });
  ctx.beginPath(); ctx.moveTo(-31, -36); ctx.lineTo(31, -36); ctx.quadraticCurveTo(37, 0, 0, 0); ctx.quadraticCurveTo(-37, 0, -31, -36); ctx.closePath(); fs(C.cherry, C.ink, 2.2);
  rrect(-33, -40, 66, 7, 3); fs(C.chrome, C.ink, 1.8);
  pawPrint(0, -16, 15, 0, 'rgba(255,255,255,0.55)');
  ctx.restore();
}
function drawTeacup(x, y, k, t) {                      // y is the bottom of the saucer
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
  ctx.strokeStyle = 'rgba(120,120,140,0.55)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  for (const sx of [-7, 7]) { const w = Math.sin((t || 0) * 2 + sx) * 3; ctx.beginPath(); ctx.moveTo(sx, -34); ctx.bezierCurveTo(sx - 6, -42, sx + 6 + w, -50, sx, -60); ctx.stroke(); }
  ell(0, -1, 31, 6); fs('#ffffff', C.ink, 2);
  ctx.beginPath(); ctx.arc(22, -18, 7, -1.3, 1.3); ctx.strokeStyle = C.ink; ctx.lineWidth = 5.5; ctx.stroke(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.6; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-22, -28); ctx.lineTo(22, -28); ctx.quadraticCurveTo(22, -4, 0, -4); ctx.quadraticCurveTo(-22, -4, -22, -28); ctx.closePath(); fs('#ffffff', C.ink, 2);
  ctx.fillStyle = '#c9a8ef'; ctx.fillRect(-20, -21, 40, 4);
  ell(0, -28, 22, 4); fs('#b9773d', C.ink, 1.6);
  ctx.restore();
}
// One picture per round card: what the round is about
function drawRoundArt(r, cx, cy, t) {
  const b = i => Math.sin(t * 2.4 + i * 1.3) * 3;
  if (G && G.shift === 2) { drawLunchArt(r, cx, cy, t, b); return; }
  if (r === 0) {                                     // Meet the Coins: Pip and the four coins
    drawPip(cx - 86, cy + 68, 1.5, { phase: t, expr: 'happy', hat: pipHat() });
    [['p', -16, 34], ['n', 30, -2], ['d', 76, 32], ['q', 118, -6]].forEach(([id, dx, dy], i) => drawCoin(id, cx + dx, cy + dy + b(i), { k: 0.72 }));
  } else if (r === 1) {                              // The Tip Jar: coins drop into the jar
    for (let i = 0; i < 3; i++) {
      const f = (t * 0.6 + i / 3) % 1, a = f > 0.8 ? (1 - f) / 0.2 : 1;
      drawCoin(['q', 'd', 'n'][i], cx - 48 + (i - 1) * 10, cy - 78 + f * 86, { k: 0.42, alpha: a });
    }
    ctx.save(); ctx.translate(cx - 48, cy + 66); ctx.scale(2.1, 2.1); drawTipJar(0, 0); ctx.restore();
    drawPatron(cx + 76, cy + 4 + b(0) * 0.5, 30, PATRONS[1], { expr: 'happy', mouth: 'smile', lookDir: -1 });
  } else if (r === 2) {                              // Pay Exactly: the muffin's price and the coin purse
    drawMuffin(cx - 74, cy + 58, 1.5);
    drawPriceTag(cx - 12, cy - 34, '35¢', 1.1);
    drawPurse(cx + 82, cy + 58 + b(1) * 0.5, 1.35);
  } else if (r === 3) {                              // Busy Morning: a line of customers
    drawPatron(cx - 96, cy + 16 + b(0), 24, PATRONS[2], { lookDir: 1 });
    drawPatron(cx - 8, cy + 8 + b(1), 27, PATRONS[5], { lookDir: 1 });
    drawPatron(cx + 88, cy + 0 + b(2), 30, PATRONS[0], { expr: 'happy', mouth: 'smile', lookDir: 1 });
  } else if (r === 4) {                              // Velour Orders Tea
    drawVelour(cx - 56, cy - 8 + b(0) * 0.5, 34, { expr: 'normal', look: 1 });
    drawTeacup(cx + 74, cy + 60, 1.45, t);
  } else {                                           // Grumbles Checks the Till
    drawGrumbles(cx - 62, cy + 72, 0.95, { state: 'idle' });
    ctx.save(); ctx.translate(cx + 72, cy + 60); ctx.scale(1.5, 1.5); drawTill(0, 0); ctx.restore();
  }
}
// Shift 2 round cards: tickets, counting up, Tank, bills, Velour's big bill, Grumbles
function drawLunchArt(r, cx, cy, t, b) {
  const ticket = (x, y, a, bb) => {
    rrect(x - 50, y - 44, 100, 88, 6); fs('#fffdf4', C.ink, 2.2); ctx.fillStyle = C.cherry; ctx.fillRect(x - 50, y - 44, 100, 7);
    text(a, x, y - 14, { size: 18, color: C.ink, weight: '900' }); text(bb, x, y + 10, { size: 18, color: C.ink, weight: '900' });
    ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x - 30, y + 24); ctx.lineTo(x + 30, y + 24); ctx.stroke();
    text('= ?', x, y + 36, { size: 14, color: C.cherry, weight: '900' });
  };
  if (r === 0) { drawSoup(cx - 70, cy + 54, 1.2, t); ticket(cx + 62, cy + b(0) * 0.5, '35¢', '15¢'); }
  else if (r === 1) {                                // Counting Up: 65¢ -> 75¢ -> $1.00
    const xs = [cx - 110, cx, cx + 110], labs = ['65¢', '75¢', '$1.00'];
    xs.forEach((x, i) => {
      if (i) { ctx.strokeStyle = C.cherry; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(xs[i - 1] + 24, cy - 6); ctx.quadraticCurveTo((xs[i - 1] + x) / 2, cy - 44, x - 24, cy - 6); ctx.stroke(); }
      rrect(x - 36, cy - 6, 72, 32, 10); fs(i === 2 ? C.butter : '#ffffff', C.ink, 2); text(labs[i], x, cy + 10, { size: 18, color: C.ink, weight: '900' });
    });
    drawCoin('d', cx - 55, cy - 44 + b(1), { k: 0.55 }); drawCoin('q', cx + 55, cy - 44 + b(2), { k: 0.55 });
  } else if (r === 2) { drawTank(cx - 64, cy + 74, 0.62, { happy: true }); drawSoup(cx + 40, cy + 56, 1, t); drawSoup(cx + 96, cy + 56, 1, t + 1); }
  else if (r === 3) drawDrawer(cx, cy + 6, t);       // Dollar Bills: the open till drawer, with a slot of $1 bills
  else if (r === 4) {                                // Velour's Big Bill: her ticket, and the $5 bill she pays with
    drawVelour(cx - 78, cy - 6 + b(0) * 0.5, 32, { expr: 'normal', look: 1 });
    rrect(cx - 26, cy - 62, 104, 56, 6); fs('#fffdf4', C.ink, 2); ctx.fillStyle = C.cherry; ctx.fillRect(cx - 26, cy - 62, 104, 6);
    text('Tea', cx - 16, cy - 40, { size: 14, color: C.ink, weight: '800', align: 'left' }); text('$3.75', cx + 68, cy - 40, { size: 14, color: C.ink, weight: '900', align: 'right' });
    ctx.strokeStyle = C.ink; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(cx - 16, cy - 28); ctx.lineTo(cx + 68, cy - 28); ctx.stroke();
    text('Paid $5', cx + 26, cy - 17, { size: 12, color: C.cherry, weight: '900' });
    ctx.save(); ctx.translate(cx + 52, cy + 40 + b(1)); ctx.rotate(-0.12); drawBill('b5', 0, 0, 1.15, {}); ctx.restore();
    for (let i = 0; i < 3; i++) {                    // the bill glints
      const a = (t * 1.6 + i / 3) % 1; ctx.save(); ctx.globalAlpha = Math.sin(a * Math.PI);
      ctx.fillStyle = '#ffffff'; star(cx + 6 + i * 44, cy + 10 + (i % 2) * 52, 5 + a * 3, 4, 0.35); ctx.fill(); ctx.restore();
    }
  } else {                                           // Grumbles Checks the Till: his clipboard of checks, a magnifier over the change
    drawGrumbles(cx - 84, cy + 70, 0.92, { state: 'idle' });
    ctx.save(); ctx.translate(cx + 6, cy - 4); ctx.rotate(-0.06);
    rrect(-38, -56, 76, 104, 6); fs('#b07a45', C.ink, 2); rrect(-31, -46, 62, 88, 3); fs('#ffffff', null);
    rrect(-12, -62, 24, 12, 3); fs('#c0c7cf', C.ink, 1.6);
    for (let i = 0; i < 3; i++) {
      const yy = -30 + i * 26; ctx.strokeStyle = '#b9c2cc'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-8, yy); ctx.lineTo(24, yy); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-24, yy - 1); ctx.lineTo(-19, yy + 5); ctx.lineTo(-11, yy - 7); ctx.strokeStyle = C.good; ctx.lineWidth = 3.2; ctx.lineCap = 'round'; ctx.stroke();
    }
    ctx.restore();
    drawCoin('q', cx + 98, cy + 50, { k: 0.58 }); drawCoin('d', cx + 128, cy + 54, { k: 0.58 });
    const mx = cx + 104 + Math.sin(t * 1.4) * 4, my = cy - 4 + Math.cos(t * 1.4) * 3;
    ctx.save(); ctx.translate(mx, my); ctx.rotate(0.6); rrect(-4, 22, 8, 30, 3); fs('#6b4226', C.ink, 2); ctx.restore();
    ell(mx, my, 24, 24); ctx.fillStyle = 'rgba(191,233,255,0.35)'; ctx.fill(); ctx.strokeStyle = C.ink; ctx.lineWidth = 2.4; ctx.stroke();
    ell(mx, my, 20, 20); ctx.strokeStyle = C.chromeD; ctx.lineWidth = 2; ctx.stroke();
  }
}
// The open till drawer seen from above (round card): a slot of $1 bills and four coin cups, the cups labeled by value
function drawDrawer(cx, cy, t) {
  rrect(cx - 132, cy - 58, 264, 116, 12); fs('#6e7782', C.ink, 2.5);
  rrect(cx - 124, cy - 50, 248, 100, 8); fs('#454d57', null);
  rrect(cx - 118, cy - 44, 104, 88, 6); fs('#353b43', C.ink, 1.6);
  for (let i = 0; i < 3; i++) drawBill('b1', cx - 66, cy + 10 - i * 7 + (i === 2 ? Math.sin(t * 2.4) * 2 : 0), 0.8, {});
  [['q', 0], ['d', 1], ['n', 2], ['p', 3]].forEach(([id, i]) => {
    const x = cx + 4 + (i % 2) * 58, y = cy - 42 + Math.floor(i / 2) * 44;
    rrect(x, y, 54, 40, 6); fs('#353b43', C.ink, 1.6);
    for (let m = 0; m < 3; m++) drawCoin(id, x + 27, y + 24 - m * 3, { k: 0.5, blank: m < 2 });
  });
}
function drawGamePlayfield(t, quiet) {
  drawWall();
  drawScene(t);
  if (L.wide) {                                     // a chrome post frames the diner on wide screens
    const x = L.scene.x + L.scene.w; ctx.fillStyle = C.chrome; ctx.fillRect(x - 4, L.hudH, 8, H - L.hudH);
    ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.strokeRect(x - 4, L.hudH - 2, 8, H - L.hudH + 4);
  }
  if (!quiet && G.o) { drawPrompt(); drawWork(); }
  drawHUD();
  if (!quiet) drawBubble();
  drawTipCoin();
}
function drawRoundCard(t) {
  drawGamePlayfield(t, true);
  dim(0.45); ui.length = 0;
  const R = roundDef(), pw = Math.min(340, W - 20), ph = 430, px = W / 2 - pw / 2, py = 100;
  panel(px, py, pw, ph);
  text(`Round ${G.round + 1} of 6`, W / 2, py + 36, { size: 18, color: C.cherry, weight: '900' });
  let ts = 28; ctx.font = `900 ${ts}px ${FONT}`;
  while (ts > 20 && ctx.measureText(R.name).width > pw - 40) { ts--; ctx.font = `900 ${ts}px ${FONT}`; }
  para(R.name, W / 2, py + 74, pw - 40, ts, { color: C.ink, weight: '900' });
  const bx = px + 16, by = py + 138, bw = pw - 32, bh = 152;
  rrect(bx, by, bw, bh, 16); fs('#fde8c2', 'rgba(42,36,51,0.22)', 2);
  ctx.save(); rrect(bx, by, bw, bh, 16); ctx.clip(); drawRoundArt(G.round, W / 2, by + bh / 2, t); ctx.restore();
  text(R.line, W / 2, py + 318, { size: 18, color: C.ink, weight: '800' });
  button('start', 'Start', W / 2, py + ph - 52, 190, 60, 'primary', beginRound);
  iconButton('back', px + 8, py + 8, 'back', toMap);
}
function drawRoundDone(t) {
  drawGamePlayfield(t, true);
  dim(0.45); ui.length = 0;
  const pw = Math.min(330, W - 30), px = W / 2 - pw / 2, py = 130, ph = 360;
  panel(px, py, pw, ph);
  text('Round done!', W / 2, py + 48, { size: 32, color: C.cherry, stroke: '#ffffff', sw: 5, weight: '900' });
  for (let i = 0; i < ORDERS; i++) {
    const k = backOut(clamp(S.doneT * 3 - i * 0.3, 0, 1)), x = W / 2 - 88 + i * 44, y = py + 106;
    ctx.save(); ctx.translate(x, y); ctx.scale(k, k); ell(0, 0, 17, 17); fs(C.butter, C.ink, 2); pawPrint(0, 1, 18, 0, C.ink); ctx.restore();
  }
  drawPip(W / 2, py + 226, 1.15, { phase: t, expr: 'happy', hat: pipHat(), tuft: Math.max(0, Math.sin(S.doneT * 6)) * 0.6 });
  button('keep', 'Keep going', W / 2, py + 270, 220, 56, 'primary', keepGoing);
  button('stop', 'Stop here', W / 2, py + 328, 170, 48, 'cream', toMap);
}
function shiftDoneHat() { return { x: W / 2 + 62, y: 60 + 300 - 101 }; }   // where the new star lands on Pip's hat
function drawShiftDone(t) {
  drawWall();
  const pw = Math.min(340, W - 20), px = W / 2 - pw / 2, py = 60, ph = 500, sh = curShift();
  panel(px, py, pw, ph);
  text('Shift done!', W / 2, py + 50, { size: 34, color: C.cherry, stroke: '#ffffff', sw: 5, weight: '900' });
  drawButter(W / 2 - 72, py + 282, 1.1, { expr: 'happy', mouth: 'smile' });
  for (const sd of [-1, 1]) for (let i = 0; i < 2; i++) {   // Butter's happy tears
    const f = (S.doneT * 1.2 + i * 0.5 + (sd > 0 ? 0.25 : 0)) % 1, tx = W / 2 - 72 + sd * (15 + f * 5), ty = py + 229 + f * 24;
    ctx.save(); ctx.globalAlpha = 1 - f; ctx.beginPath(); ctx.moveTo(tx, ty - 6); ctx.quadraticCurveTo(tx + 4, ty, tx, ty + 3.5); ctx.quadraticCurveTo(tx - 4, ty, tx, ty - 6);
    fs('#8fd3ff', '#3f8fc8', 1.2); ctx.restore();
  }
  const stars = Math.max(1, hatStars()), d = S.doneT;
  const hatK = !S.newStar ? 1 : d < 0.55 ? 0 : lerp(2.6, 1, ease(clamp((d - 0.55) / 0.5, 0, 1)));   // the star is stamped on
  drawPip(W / 2 + 72, py + 300, 1.6, { phase: t, expr: 'happy', tuft: 0.6, hat: stars, hatNew: S.newStar ? stars - 1 : undefined, hatK });
  text('Perfection!', W / 2, py + 354, { size: 22, color: C.ink, weight: '900' });
  text(S.newStar ? "A star for Pip's hat!" : `Done ${plural(sh.clears, 'time')}!`, W / 2, py + 386, { size: 18, color: '#55505e', weight: '800' });
  button('map', 'Shift map', W / 2, py + ph - 50, 200, 56, 'primary', toMap);
}
function drawPause() {
  dim(0.55); ui.length = 0;
  if (S.howto) { drawHowto(); return; }
  const pw = 300, px = W / 2 - pw / 2, py = 120;
  panel(px, py, pw, 364);
  text('Paused', W / 2, py + 44, { size: 32, color: C.ink, weight: '900' });
  button('resume', 'Keep going', W / 2, py + 120, 220, 58, 'primary', () => togglePause(false));
  button('howto', 'How to play', W / 2, py + 192, 200, 50, 'mint', openHowto);
  button('tomap', 'Shift map', W / 2, py + 254, 200, 50, 'cream', toMap);
  button('psound', muted() ? 'Sound: off' : 'Sound: on', W / 2, py + 316, 200, 50, 'cream', () => setSound(muted()));
}
// How to play: three pictures and ten words (the 'Watch me!' orders teach the rest)
function drawHowto() {
  if (S.howto === 2) { drawHowtoChange(); return; }
  const pw = Math.min(330, W - 24), px = W / 2 - pw / 2, py = 84, ph = 480;
  panel(px, py, pw, ph);
  const rowY = [py + 78, py + 210, py + 342], ax = px + 62, tx = px + 116, tsz = pw < 320 ? 18 : 20;
  // 1: tap the answer (a choice card with a tapping paw and a ring)
  rrect(ax - 40, rowY[0] - 34, 80, 62, 14); fs('#ffffff', C.ink, 2.5); text('25¢', ax, rowY[0] - 2, { size: 26, color: C.ink, weight: '900' });
  const r = 10 + ((S.t * 1.4) % 1) * 22; ell(ax + 22, rowY[0] + 22, r, r * 0.8); ctx.strokeStyle = `rgba(31,111,224,${1 - ((S.t * 1.4) % 1)})`; ctx.lineWidth = 3; ctx.stroke();
  pawPrint(ax + 24, rowY[0] + 26 + Math.sin(S.t * 6) * 2, 26, -0.3, '#ffffff'); pawPrint(ax + 24, rowY[0] + 26 + Math.sin(S.t * 6) * 2, 22, -0.3, '#f4a0b4');
  para('Tap the answer.', tx, rowY[0] - 4, px + pw - tx - 14, tsz, { color: C.ink, align: 'left', weight: '900' });
  // 2: stuck? the bulb
  iconButton('howBulb', ax - 24, rowY[1] - 24, 'hint', () => {}, { dead: true, pulse: true });
  para('Stuck? Tap the bulb.', tx, rowY[1] - 2, px + pw - tx - 14, tsz, { color: C.ink, align: 'left', weight: '900' });
  // 3: Pip shows you
  drawPip(ax, rowY[2] + 40, 0.95, { phase: S.t, expr: 'happy', hat: pipHat(), tuft: Math.sin(S.t * 4) * 0.3 + 0.3 });
  para('Pip shows you.', tx, rowY[2] - 4, px + pw - tx - 14, tsz, { color: C.ink, align: 'left', weight: '900' });
  if (howtoPages() > 1) button('howtoNext', 'Next', W / 2, py + ph - 46, 160, 56, 'primary', howtoNext);
  else button('howtoOK', 'OK', W / 2, py + ph - 46, 160, 56, 'primary', closeHowto);
}
// How to play, page 2 (Lunch Shift): giving change by counting up. A little counter plays it on a loop:
// 55¢, then a dime (65¢), a dime (75¢), a quarter ($1.00), a check. Eleven words.
function drawHowtoChange() {
  const pw = Math.min(330, W - 24), px = W / 2 - pw / 2, py = 84, ph = 480, cx = W / 2;
  panel(px, py, pw, ph);
  const give = ['d', 'd', 'q'], cyc = (S.t % 4.4) / 4.4, n = Math.min(3, Math.floor(cyc * 4.4 / 0.9));
  const sinceAdd = cyc * 4.4 - n * 0.9;
  const fake = { p: { price: 55, paid: 100, change: 45 }, sel: give.slice(0, n), addT: n > 0 ? sinceAdd : undefined };
  const fw = pw - 36, fx = cx - fw / 2, fy = py + 22;
  rrect(fx, fy, fw, 150, 14); fs(C.felt, C.ink, 2.5);
  drawCountUp(fake, fx + 16, fy + 12, fw - 32);
  give.slice(0, n).forEach((id, i) => {
    const gx = cx - 70 + i * 70, gy = fy + 100, f = i === n - 1 ? clamp(sinceAdd / 0.25, 0, 1) : 1;
    drawCoin(id, gx, gy - Math.sin(f * Math.PI) * 18, { k: 0.8, alpha: 0.4 + f * 0.6 });
  });
  const rows = [['1', 'Start at the price.'], ['2', 'Count up.'], ['3', 'Stop at what they paid.']];
  const tsz = pw < 320 ? 18 : 20, lit = n === 0 ? 0 : n < 3 ? 1 : 2;
  rows.forEach(([num, str], i) => {
    const ry = py + 214 + i * 62;
    ell(px + 40, ry, 18, 18); fs(i === lit ? C.butter : '#ffffff', C.ink, 2.5);
    text(num, px + 40, ry + 1, { size: 20, color: C.ink, weight: '900' });
    para(str, px + 70, ry - 1, pw - 84, tsz, { color: C.ink, align: 'left', weight: '900' });
  });
  button('howtoOK', 'OK', W / 2, py + ph - 46, 160, 56, 'primary', closeHowto);
}
function drawBreak() {
  dim(0.5); ui.length = 0;
  const pw = 300, px = W / 2 - pw / 2, py = 170;
  panel(px, py, pw, 250);
  text('Take a break?', W / 2, py + 48, { size: 28, color: C.ink, weight: '900' });
  drawPip(W / 2, py + 150, 0.9, { phase: S.t, expr: 'sleepy', hat: pipHat() });
  button('brkKeep', 'Keep going', W / 2, py + 200, 220, 56, 'primary', () => { S.brk = false; S.idle = 0; sfx('click'); });
}
function drawGate() {
  drawWall(); dim(0.15);
  const g = S.gate, pw = Math.min(340, W - 20), px = W / 2 - pw / 2, py = 30, ph = 580;
  panel(px, py, pw, ph, '#ffffff');
  iconButton('gExit', px + 8, py + 8, 'back', toTitle);
  text('Grown-ups only', W / 2, py + 34, { size: 22, color: C.ink, weight: '900' });
  text('Type this number in digits:', W / 2, py + 82, { size: 16, color: C.ink, weight: '700' });
  para(PR.numberWords(g.n), W / 2, py + 116, pw - 40, 22, { color: C.cherryD, weight: '900' });
  rrect(W / 2 - 90, py + 178, 180, 52, 10); fs('#f3f1ec', C.ink, 2.5);
  text(g.typed || ' ', W / 2, py + 205, { size: 30, color: C.ink, weight: '900' });
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'back', '0', 'ok'].forEach((k, i) => {
    const bx = W / 2 - 117 + (i % 3) * 80, by = py + 250 + Math.floor(i / 3) * 62, id = k === 'back' ? 'gBack' : k === 'ok' ? 'gOK' : 'g' + k;
    hit(id, bx, by, 74, 54, () => { if (k === 'back') { g.typed = g.typed.slice(0, -1); sfx('key'); } else if (k === 'ok') gateOK(); else gateKey(+k); });
    rrect(bx, by, 74, 54, 12); fs(k === 'ok' ? C.good : '#ffffff', C.ink, 2);
    text(k === 'back' ? '←' : k === 'ok' ? 'OK' : k, bx + 37, by + 28, { size: 24, color: k === 'ok' ? '#ffffff' : C.ink, weight: '900' });
  });
  text('One try. A wrong number goes back to the start.', W / 2, py + ph - 22, { size: 13, color: C.chromeD, weight: '700' });
}
function usDate(d) {                                // '2026-12-12' -> 'Dec 12, 2026'
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || '');
  return m ? ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+m[2] - 1] + ' ' + (+m[3]) + ', ' + m[1] : 'not yet';
}
function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
function pct(a, b) { return b ? Math.round(a / b * 100) + '%' : '-'; }
function mins(s) { const m = Math.round(s / 60); return m < 1 ? 'under 1 min' : m + ' min'; }
function drawParent() {
  drawWall();
  const pw = Math.min(560, W - 20), px = W / 2 - pw / 2, py = 12, ph = 616;
  panel(px, py, pw, ph, '#ffffff');
  iconButton('pBack', px + 8, py + 8, 'back', toTitle);
  text('Grown-ups', W / 2, py + 32, { size: 22, color: C.ink, weight: '900' });
  const small = { size: 13, color: '#55505e', align: 'left', weight: '700' };
  let y = py + 74;
  text('Progress on this device', px + 18, y, { size: 15, color: C.cherryD, align: 'left', weight: '900' }); y += 26;
  const open = SHIFTS.filter(shiftOpen), ids = SKILL_IDS.filter(id => open.some(o => o.n === PR.SKILLS[id].shift));
  const tight = ids.length > 3;                     // two open shifts: tighter rows so everything fits at 360x640
  for (const id of ids) {
    const s = SAVE.skills[id];
    text(PR.SKILLS[id].name, px + 18, y, { size: tight ? 14 : 15, color: C.ink, align: 'left', weight: '900' });
    text(`Level ${s.level} of 5`, px + pw - 18, y, { size: tight ? 13 : 14, color: C.ink, align: 'right', weight: '800' }); y += tight ? 17 : 20;
    text(s.tried ? `${plural(s.tried, 'order')} · ${pct(s.right, s.tried)} right first try · ${plural(s.hints, 'hint')}` : 'No orders yet', px + 18, y, small); y += tight ? 22 : 28;
  }
  for (const o of open) {
    const sh = SAVE.shifts[o.n], rd = sh.done.filter(Boolean).length;
    text(sh.clears && !rd ? `Shift ${o.n}: finished ${plural(sh.clears, 'time')}` : `Shift ${o.n}: ${rd} of 6 rounds done` + (sh.clears ? ` · finished ${plural(sh.clears, 'time')}` : ''), px + 18, y, small); y += tight ? 18 : 20;
  }
  if (tight) { text(`Time played: ${mins(SAVE.secs)} · Last: ${usDate(SAVE.last)}`, px + 18, y, small); y += 26; }
  else { text(`Time played: ${mins(SAVE.secs)}`, px + 18, y, small); y += 20; text(`Last played: ${usDate(SAVE.last)}`, px + 18, y, small); y += 28; }
  text('Settings', px + 18, y, { size: 15, color: C.cherryD, align: 'left', weight: '900' }); y += 18;
  const bw = Math.min(160, (pw - 48) / 2);
  button('pSound', muted() ? 'Sound: off' : 'Sound: on', px + pw / 2 - bw / 2 - 6, y + 26, bw, 48, 'cream', () => setSound(muted()));
  button('pMusic', SAVE.set.music ? 'Music: on' : 'Music: off', px + pw / 2 + bw / 2 + 6, y + 26, bw, 48, 'cream', () => setMusic(!SAVE.set.music)); y += 58;
  if (VOICE.ok) button('pVoice', SAVE.set.voice ? 'Read-aloud: on' : 'Read-aloud: off', px + pw / 2, y + 26, bw * 2 + 12, 48, 'cream', () => setVoice(!SAVE.set.voice));
  else text('Read-aloud needs a voice on this device.', px + pw / 2, y + 26, { size: 13, color: '#55505e', weight: '700' });
  y += tight ? 54 : 62;
  if (!tight) { text('Shifts 2 and 3: coming soon.', px + 18, y + 4, small); y += 22; }
  y += para('Privacy: progress stays in this browser on this device. The game sends nothing anywhere and has no ads.', px + 18, y + 8, pw - 36, 13, { color: '#55505e', align: 'left', weight: '700' }) + 10;
  button('pDelete', 'Delete progress', px + pw / 2, Math.min(py + ph - 40, y + 30), 220, 50, 'grey', () => { S.screen = 'confirm'; sfx('click'); });
}
function drawConfirm() {
  drawWall(); dim(0.3);
  const pw = Math.min(330, W - 20), px = W / 2 - pw / 2, py = 170;
  panel(px, py, pw, 280, '#ffffff');
  para('Delete all progress on this device?', W / 2, py + 50, pw - 40, 22, { color: C.ink, weight: '900' });
  text('This cannot be undone.', W / 2, py + 120, { size: 15, color: '#55505e', weight: '700' });
  button('yes', 'Yes, delete', W / 2, py + 180, 200, 52, 'primary', () => { deleteSave(); for (const k of SKILL_IDS) recent[k].length = 0; S.screen = 'parent'; sfx('click'); });
  button('no', 'No, keep it', W / 2, py + 240, 200, 48, 'cream', () => { S.screen = 'parent'; sfx('click'); });
}
function drawParts() {
  for (const p of parts) {
    ctx.globalAlpha = clamp(p.life / p.max * 1.4, 0, 1);
    if (p.shape === 'star') { star(p.x, p.y, p.sz * 1.5); fs(p.c, null); }
    else if (p.shape === 'heart') { heart(p.x, p.y, p.sz * 1.6); fs(p.c, '#ffffff', 1.4); }
    else { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.c; ctx.fillRect(-p.sz, -p.sz / 2, p.sz * 2, p.sz); ctx.restore(); }
  }
  ctx.globalAlpha = 1;
  for (const p of pops) {                            // amounts that pop up from the till
    const k = backOut(clamp(p.t / 0.25, 0, 1)), a = clamp((p.life - p.t) / 0.4, 0, 1);
    ctx.save(); ctx.globalAlpha = a; ctx.translate(p.x, p.y - p.t * 34); ctx.scale(k, k);
    text(p.str, 0, 0, { size: p.size, color: p.color, stroke: C.ink, sw: 6, weight: '900' });
    ctx.restore();
  }
}
function heart(x, y, r) {
  ctx.beginPath(); ctx.moveTo(x, y + r * 0.9);
  ctx.bezierCurveTo(x - r * 1.4, y - r * 0.1, x - r * 0.7, y - r * 1.2, x, y - r * 0.45);
  ctx.bezierCurveTo(x + r * 0.7, y - r * 1.2, x + r * 1.4, y - r * 0.1, x, y + r * 0.9); ctx.closePath();
}
function render() {
  ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
  ui = [];
  const t = S.t;
  switch (S.screen) {
    case 'cover': case 'title': drawTitle(t); break;
    case 'map': drawMap(); break;
    case 'roundcard': drawRoundCard(t); break;
    case 'play': drawGamePlayfield(t, false); break;
    case 'rounddone': drawRoundDone(t); break;
    case 'shiftdone': drawShiftDone(t); break;
    case 'gate': drawGate(); break;
    case 'parent': drawParent(); break;
    case 'confirm': drawConfirm(); break;
  }
  drawParts();
  if (S.screen === 'play' && S.paused) drawPause();
  else if (S.screen === 'play' && S.brk) drawBreak();
  drawFocus();
}

// ---------- main loop ----------
let last = 0, acc = 0, frames = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (!last) last = now;
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)) * TS; last = now; frames++;
  if (!S.frozen) {
    acc += dt; let n = 0;
    while (acc >= 1 / 120 && n < 240) { update(1 / 120); acc -= 1 / 120; n++; }
    if (n >= 240) acc = 0;
  }
  musicTick();
  render();
}

// ---------- start-up options for QA (?round=1.3 opens shift 1 round 3) ----------
(function boot() {
  const r = Q.get('round');
  if (r && !COVER) {
    const [sn, rn] = r.split('.').map(v => parseInt(v, 10));
    if (shiftOpen(SHIFTS[sn - 1]) && rn >= 1 && rn <= 6) { SAVE.shifts[sn].round = rn - 1; SAVE.shifts[sn].order = 0; openShift(sn); }
  }
})();

// ---------- debug hook for the automated QA (read-only snapshot plus a freeze switch) ----------
window.__wd = {
  version: CFG.VERSION,
  snapshot() {
    let stored = null;
    try { const raw = window.localStorage.getItem(CFG.SAVE_KEY); stored = raw ? JSON.parse(raw) : null; } catch (e) { stored = 'blocked'; }
    const o = G && G.o;
    return {
      screen: S.screen, paused: S.paused, brk: S.brk, idle: S.idle, wave: !!(G && G.wave), muted: muted(), frames, W, H, voice: VOICE.ok,
      howto: S.howto, spoken: VOICE.last, set: Object.assign({}, SAVE.set),
      audio: { state: AU.ctx ? AU.ctx.state : 'none', music: MUS.on, notes: MUS.notes, level: MUS.level, tune: MUS.tune, log: AU.log.slice() },
      fx: Object.assign({ parts: parts.length, popsNow: pops.map(p => p.str), tipFly: G ? G.tipFly : -1, jar: G ? G.tips : 0 }, FX),
      ui: ui.map(b => ({ id: b.id, x: b.x, y: b.y, w: b.w, h: b.h })),
      line: line && { who: line.who, str: line.str },
      words: o && S.screen === 'play' ? PR.words(o.p.prompt) + (line ? PR.words(line.str) : 0) : 0,
      promptLines: G && G.promptLines ? G.promptLines.slice() : null,
      gate: S.gate && { n: S.gate.n, typed: S.gate.typed },
      g: G && { shift: G.shift, round: G.round, orderIdx: G.orderIdx, served: G.served, levelUps: G.levelUps, stepDowns: G.stepDowns, log: G.log.slice(-40),
        cust: G.cust && G.cust.kind,
        chain: !!(o && o.chain), o: o && { skill: o.skill, demo: o.demo, phase: o.phase, tries: o.tries, tier: o.tier, sel: o.sel.slice(), typed: o.typed, back: !!o.back,
          p: JSON.parse(JSON.stringify(o.p)) } },
      levels: Object.fromEntries(SKILL_IDS.map(k => [k, SAVE.skills[k].level])),
      save: JSON.parse(JSON.stringify(SAVE)), stored,
    };
  },
  button(id) { const b = ui.find(u => u.id === id); return b ? { x: b.x + b.w / 2, y: b.y + b.h / 2, w: b.w, h: b.h } : null; },
  toClient(x, y) { const r = cv.getBoundingClientRect(); return { x: r.left + x / W * r.width, y: r.top + y / H * r.height }; },
  freeze(v) { S.frozen = v !== false; },
  sayable,
  unlock,
};

resize();
requestAnimationFrame(frame);
})();
