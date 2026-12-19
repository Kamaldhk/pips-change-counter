/* Whisker Diner: Pip's Change Counter · problems.js
   Seeded problem generators shared by the game, the worksheets and the tests. Money is always integer cents.
   Game by Kamal Ahmed. No libraries, no outside requests. */
(function (root) {
'use strict';

// ---------- coins and bills (real sizes in mm; coins are drawn to scale, bills are not) ----------
const COINS = {
  p: { id: 'p', cents: 1, name: 'penny', plural: 'pennies', mm: 19.05, metal: 'copper', ridged: false },
  n: { id: 'n', cents: 5, name: 'nickel', plural: 'nickels', mm: 21.21, metal: 'silver', ridged: false },
  d: { id: 'd', cents: 10, name: 'dime', plural: 'dimes', mm: 17.91, metal: 'silver', ridged: true },
  q: { id: 'q', cents: 25, name: 'quarter', plural: 'quarters', mm: 24.26, metal: 'silver', ridged: true },
  b1: { id: 'b1', cents: 100, name: '$1 bill', plural: '$1 bills', bill: true },
  b5: { id: 'b5', cents: 500, name: '$5 bill', plural: '$5 bills', bill: true },
};
const ORDER = ['p', 'n', 'd', 'q', 'b1', 'b5'];          // keyboard 1-6 in coin screens
const PX_PER_MM = 2.8;
const BILL_W = 100, BILL_H = 44;
const TRAY = { w: 340, h: 150 };                          // the counter mat in "phone pixels"
const coinRadius = id => COINS[id].mm * PX_PER_MM / 2;
const sumIds = ids => ids.reduce((a, id) => a + COINS[id].cents, 0);

const SKILLS = {
  coins: { name: 'Know the coins', shift: 1 },
  count: { name: 'Count coins', shift: 1 },
  pay: { name: 'Pay the exact price', shift: 1 },
  add: { name: 'Add two prices', shift: 2 },
  change: { name: 'Make change', shift: 2 },
};

// ---------- small helpers ----------
function rngFrom(seed) {
  let s = (seed >>> 0) || 1;
  return function () {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const ri = (r, a, b) => a + Math.floor(r() * (b - a + 1));       // inclusive
const pick = (r, a) => a[Math.floor(r() * a.length)];
function shuffle(r, a) {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
  return a;
}
function fmt(c) {                                         // US money: 25¢ under $1, $1.25 from $1 up
  c = Math.round(c);
  if (c < 100) return c + '¢';
  const r = c % 100;
  return '$' + Math.floor(c / 100) + '.' + (r < 10 ? '0' : '') + r;
}
function words(str) { return String(str || '').trim().split(/\s+/).filter(w => /[A-Za-z0-9]/.test(w)).length; }
function countIds(ids) { const c = {}; for (const id of ids) c[id] = (c[id] || 0) + 1; return c; }

// ---------- skill: know the coins ----------
function genCoins(level, r) {
  if (level === 1 || level === 2 || level === 4) {
    const set = level === 1 ? shuffle(r, ['p', 'n', 'd']) : shuffle(r, ['p', 'n', 'd', 'q']);
    let target = pick(r, set);
    if (level === 2 && r() < 0.4) target = 'q';             // level 2 adds the quarter
    const byName = level === 4;
    return {
      kind: 'pick-coin', choices: set, target, byName, showNames: level <= 2,
      answer: set.indexOf(target),
      prompt: byName ? `Tap the ${COINS[target].name}.` : `Tap the ${fmt(COINS[target].cents)} coin.`,
    };
  }
  if (level === 3) {
    const coin = pick(r, ['p', 'n', 'd', 'q']);
    const vals = shuffle(r, [1, 5, 10, 25]);
    return { kind: 'pick-value', coin, choices: vals, labels: vals.map(fmt), answer: vals.indexOf(COINS[coin].cents),
      prompt: `How much is a ${COINS[coin].name}?` };
  }
  for (;;) {                                               // level 5: which group is worth more?
    const tt = shuffle(r, ['p', 'n', 'd', 'q']).slice(0, 2);
    const c1 = ri(r, 1, 4), c2 = ri(r, 1, 4);
    const a = Array(c1).fill(tt[0]), b = Array(c2).fill(tt[1]);
    const va = sumIds(a), vb = sumIds(b);
    if (va === vb) continue;
    const tricky = c1 !== c2 && (c1 > c2) === (va < vb);    // more coins but worth less
    if (!tricky && r() < 0.6) continue;
    const groups = r() < 0.5 ? [a, b] : [b, a];
    return { kind: 'pick-group', groups, answer: sumIds(groups[0]) > sumIds(groups[1]) ? 0 : 1, prompt: 'Which is worth more?' };
  }
}

// ---------- skill: count coins ----------
const COUNT_SPEC = {
  1: { types: ['p', 'n'], min: 2, max: 4, cap: 20, need: 'n' },
  2: { types: ['p', 'n', 'd'], min: 2, max: 5, cap: 50, need: 'd' },
  3: { types: ['p', 'n', 'd', 'q'], min: 3, max: 6, cap: 99, need: 'q' },
  4: { types: ['p', 'n', 'd', 'q'], min: 3, max: 6, cap: 99, need: null },
  5: { types: ['p', 'n', 'd', 'q'], min: 2, max: 5, cap: 299, bills: [1, 2], minTotal: 100 },
};
const COUNT_PROMPTS = ['How much is here?', 'Count the tips.', 'How much did they leave?'];

function layoutTray(r, coins, bills) {
  const out = [];
  bills.forEach((id, i) => out.push({ id, x: 8 + BILL_W / 2, y: 18 + BILL_H / 2 + i * (BILL_H + 16), w: BILL_W, h: BILL_H }));
  const x0 = bills.length ? 116 : 0, cols = bills.length ? 3 : 4, rows = 2;
  const cw = (TRAY.w - x0) / cols, ch = TRAY.h / rows;
  const cells = [];
  for (let rr = 0; rr < rows; rr++) for (let cc = 0; cc < cols; cc++) cells.push([cc, rr]);
  const use = shuffle(r, cells);
  coins.forEach((id, i) => {
    const [cc, rr] = use[i], rad = coinRadius(id);
    const jx = Math.max(0, cw / 2 - rad - 1), jy = Math.max(0, ch / 2 - rad - 1);
    out.push({ id, x: Math.round((x0 + cc * cw + cw / 2 + (r() * 2 - 1) * Math.min(6, jx)) * 10) / 10,
      y: Math.round((rr * ch + ch / 2 + (r() * 2 - 1) * Math.min(6, jy)) * 10) / 10, r: Math.round(rad * 10) / 10 });
  });
  return out;
}
function countChoices(r, items, total) {
  const mistakes = shuffle(r, [
    items.length,                                                                    // counted coins, not their value
    items.reduce((a, id) => a + (id === 'n' ? 10 : id === 'd' ? 5 : COINS[id].cents), 0),   // swapped the nickel and the dime
    total - COINS[pick(r, items)].cents,                                             // missed one coin
  ]);
  const near = shuffle(r, [total + 5, total + 10, total - 5, total + 1, total - 1, total + 25]);
  const out = [total];
  for (const c of mistakes.concat(near)) if (c > 0 && !out.includes(c) && out.length < 3) out.push(c);
  return shuffle(r, out);
}
function genCount(level, r) {
  const sp = COUNT_SPEC[level];
  for (;;) {
    const n = ri(r, sp.min, sp.max), coins = [];
    if (sp.need) coins.push(sp.need);
    while (coins.length < n) coins.push(pick(r, sp.types));
    if (coins.filter(c => c === 'p').length > 4) continue;   // lots of pennies is tedious, not harder
    const bills = sp.bills ? Array(ri(r, sp.bills[0], sp.bills[1])).fill('b1') : [];
    const items = shuffle(r, coins), total = sumIds(items) + sumIds(bills);
    if (total > sp.cap || (sp.minTotal && total < sp.minTotal)) continue;
    const typed = level >= 4;
    const p = { kind: typed ? 'count-type' : 'count', coins: layoutTray(r, items, bills), total, prompt: pick(r, COUNT_PROMPTS) };
    if (typed) p.maxDigits = level === 5 ? 3 : 2;
    else { p.choices = countChoices(r, items.concat(bills), total); p.labels = p.choices.map(fmt); p.answer = p.choices.indexOf(total); }
    return p;
  }
}

// ---------- skill: pay the exact price ----------
const PAY_SPEC = {
  1: { types: ['p', 'n'], lo: 6, hi: 20 },
  2: { types: ['p', 'n', 'd'], lo: 15, hi: 50 },
  3: { types: ['p', 'n', 'd', 'q'], lo: 30, hi: 99 },
  4: { types: ['p', 'n', 'd', 'q'], lo: 30, hi: 99, hide: true },
  5: { types: ['p', 'n', 'd', 'q', 'b1'], lo: 110, hi: 299, hide: true },
};
const ITEMS = ['muffin', 'toast', 'tea', 'milk', 'cocoa', 'cookie', 'bagel', 'juice', 'pancake', 'waffle', 'soup'];
function genPay(level, r) {
  const sp = PAY_SPEC[level];
  const big = sp.types.slice().sort((a, b) => COINS[b].cents - COINS[a].cents);
  for (;;) {
    const price = ri(r, sp.lo, sp.hi), way = [];
    let left = price;
    while (left > 0) {                                      // one way to pay, mostly biggest coin first
      const fits = big.filter(id => COINS[id].cents <= left);
      const id = r() < 0.7 ? fits[0] : pick(r, fits);
      way.push(id); left -= COINS[id].cents;
    }
    const purse = way.slice(), extra = ri(r, 2, 4);
    for (let i = 0; i < extra; i++) purse.push(pick(r, sp.types));
    const counts = countIds(purse);
    if (purse.length > 12 || Object.keys(counts).some(k => counts[k] > 9)) continue;
    const ordered = {};
    for (const id of ORDER) if (counts[id]) ordered[id] = counts[id];
    const item = pick(r, ITEMS);
    return { kind: 'pay', price, item, purse: ordered, hideTotal: !!sp.hide, prompt: `Pay ${fmt(price)} for the ${item}.` };
  }
}

// ---------- skill: add two prices (shift 2) ----------
// lo/hi: each price; step 5 = prices end in 0 or 5; tot: [min, max] total. Levels 4-5 are typed on the keypad.
const ADD_SPEC = {
  1: { lo: 5, hi: 45, step: 5, tot: [10, 50] },
  2: { lo: 5, hi: 95, step: 5, tot: [20, 99] },
  3: { lo: 11, hi: 88, step: 1, tot: [30, 99] },
  4: { lo: 15, hi: 95, step: 5, tot: [105, 190], typed: true },
  5: { lo: 105, hi: 495, step: 5, tot: [250, 890], typed: true },
};
const LUNCH = ['soup', 'salad', 'toast', 'tea', 'milk', 'juice', 'pie', 'cookie', 'roll', 'cocoa', 'bagel', 'muffin'];
const cap = w => w.charAt(0).toUpperCase() + w.slice(1);
function priceIn(r, lo, hi, step) { return step * ri(r, Math.ceil(lo / step), Math.floor(hi / step)); }
function noCarry(a, b) {                                  // a classic slip: adding each place but forgetting to carry
  let out = 0, m = 1;
  while (a > 0 || b > 0) { out += ((a % 10 + b % 10) % 10) * m; a = Math.floor(a / 10); b = Math.floor(b / 10); m *= 10; }
  return out;
}
function addChoices(r, a, b, total) {
  const mistakes = shuffle(r, [noCarry(a, b), Math.max(a, b), total + 10, total - 10]);
  const near = shuffle(r, [total + 5, total - 5, total + 1, total - 1, total + 20]);
  const out = [total];
  for (const c of mistakes.concat(near)) if (c > 0 && c !== a && c !== b && !out.includes(c) && out.length < 3) out.push(c);
  return shuffle(r, out);
}
function genAdd(level, r) {
  const sp = ADD_SPEC[level];
  for (;;) {
    const a = priceIn(r, sp.lo, sp.hi, sp.step), b = priceIn(r, sp.lo, sp.hi, sp.step), total = a + b;
    if (total < sp.tot[0] || total > sp.tot[1]) continue;
    if (level === 3 && a % 5 === 0 && b % 5 === 0) continue;          // level 3 is about any cents
    const names = shuffle(r, LUNCH).slice(0, 2);
    const p = { kind: sp.typed ? 'add-type' : 'add', items: [{ name: names[0], cents: a }, { name: names[1], cents: b }], total,
      prompt: 'How much in all?' };
    p.say = `${cap(names[0])} is ${fmt(a)}. ${cap(names[1])} is ${fmt(b)}. How much in all?`;   // read aloud: the ticket too
    if (sp.typed) p.maxDigits = 3;
    else { p.choices = addChoices(r, a, b, total); p.labels = p.choices.map(fmt); p.answer = p.choices.indexOf(total); }
    return p;
  }
}
// The "count on" jumps Pip draws for an add order: start at the bigger price, add the dollars, the dimes, then the rest
function addJumps(p) {
  const [a, b] = p.items.map(i => i.cents), big = Math.max(a, b), small = Math.min(a, b);
  const parts = [Math.floor(small / 100) * 100, Math.floor(small % 100 / 10) * 10, small % 10].filter(v => v > 0);
  const out = []; let cur = big;
  for (const v of parts) { cur += v; out.push({ add: v, to: cur }); }
  return { start: big, jumps: out };
}

// ---------- skill: make change (shift 2) ----------
// paid: what the customer hands over; price range and step; the till holds 9 of each coin, plus $1 bills at levels 4-5.
const CHANGE_SPEC = {
  1: { paid: 50, lo: 5, hi: 45, step: 5 },
  2: { paid: 100, lo: 5, hi: 95, step: 5 },
  3: { paid: 100, lo: 1, hi: 99, step: 1 },
  4: { paid: 200, lo: 30, hi: 195, step: 1, bills: true },
  5: { paid: 500, lo: 100, hi: 495, step: 5, bills: true },
};
const PAID_MONEY = { 50: ['q', 'q'], 100: ['b1'], 200: ['b1', 'b1'], 500: ['b5'] };   // what the customer hands over
function genChange(level, r) {
  const sp = CHANGE_SPEC[level];
  for (;;) {
    const price = priceIn(r, sp.lo, sp.hi, sp.step);
    if (level === 3 && price % 5 === 0 && r() < 0.7) continue;         // mostly prices that need pennies
    if (level === 4 && price % 5 === 0 && r() < 0.5) continue;
    const change = sp.paid - price;
    if (change <= 0) continue;
    const item = pick(r, LUNCH), till = { p: 9, n: 9, d: 9, q: 9 };
    if (sp.bills) till.b1 = 9;
    return { kind: 'change', item, price, paid: sp.paid, paidMoney: PAID_MONEY[sp.paid].slice(), change, purse: till, hideTotal: level >= 4,
      prompt: `${cap(item)} is ${fmt(price)}. Give change from ${fmt(sp.paid)}.` };
  }
}
// Tank's Table two-step order: add the ticket, then make change from the total. The customer hands over the smallest of
// 50¢, $1, $2 or $5 that is more than the total; level is the child's change level (levels 4-5 hide the count-up line).
// $1 bills join the till when the change is $1 or more. Returns null when the total is $5 or more.
function changeFrom(price, level) {
  const paid = [50, 100, 200, 500].find(v => v > price);
  if (!paid || !Number.isInteger(price) || price <= 0) return null;
  const lv = Math.max(1, Math.min(5, level | 0)), till = { p: 9, n: 9, d: 9, q: 9 };
  if (paid - price >= 100) till.b1 = 9;
  const p = { kind: 'change', item: 'lunch', price, paid, paidMoney: PAID_MONEY[paid].slice(), change: paid - price, purse: till,
    hideTotal: lv >= 4, chained: true, prompt: `Lunch is ${fmt(price)}. Give change from ${fmt(paid)}.` };
  p.skill = 'change'; p.level = lv; p.sig = sig(p);
  return p;
}
// Pip's way to give change: the fewest coins, given smallest first, so it counts up from the price to what was paid
function countUpWay(purse, from, to) {
  const way = solvePay(purse, to - from);
  return way ? way.sort((x, y) => COINS[x].cents - COINS[y].cents) : null;
}

// one way to make `amount` from the coins left in `purse` ({id: count}), biggest coins first; null if none
function solvePay(purse, amount) {
  const ids = Object.keys(purse).filter(id => purse[id] > 0).sort((a, b) => COINS[b].cents - COINS[a].cents);
  const out = [];
  function go(i, left) {
    if (left === 0) return true;
    if (i >= ids.length) return false;
    const v = COINS[ids[i]].cents;
    for (let k = Math.min(purse[ids[i]], Math.floor(left / v)); k >= 0; k--) {
      for (let j = 0; j < k; j++) out.push(ids[i]);
      if (go(i + 1, left - k * v)) return true;
      out.length -= k;
    }
    return false;
  }
  return go(0, amount) ? out : null;
}

// ---------- hints (Pip's words; tier 1 = words, 2 = a picture, 3 = Pip shows) ----------
const SIZE_HINT = { p: 'A penny is the copper coin.', n: 'A nickel is big and smooth.', d: 'A dime is the smallest coin.', q: 'A quarter is the biggest coin.' };
function hint(p, tier) {
  if (tier >= 3) return 'Like this!';
  switch (p.kind) {
    case 'pick-coin':
      if (tier === 1) return p.byName ? `A ${COINS[p.target].name} is ${fmt(COINS[p.target].cents)}.` : `Look for ${fmt(COINS[p.target].cents)} on a coin.`;
      return 'Find this coin.';
    case 'pick-value': return tier === 1 ? SIZE_HINT[p.coin] : `This is a ${COINS[p.coin].name}.`;
    case 'pick-group': return tier === 1 ? 'Count each group. Then compare.' : 'Look at each total.';
    case 'count': case 'count-type': return tier === 1 ? 'Start with the biggest coin.' : 'Count up as you go.';
    case 'pay': return tier === 1 ? 'Start with the biggest coin that fits.' : 'Try this coin next.';
    case 'add': case 'add-type': return tier === 1 ? 'Start with the bigger price.' : 'Count on in jumps.';
    case 'change': return tier === 1 ? `Count up to ${fmt(p.paid)}.` : 'Follow the count-up line.';
  }
  return '';
}

// ---------- one problem ----------
const GEN = { coins: genCoins, count: genCount, pay: genPay, add: genAdd, change: genChange };
function gen(skill, level, seedOrRng) {
  const r = typeof seedOrRng === 'function' ? seedOrRng : rngFrom(seedOrRng);
  const lv = Math.max(1, Math.min(5, level | 0));
  const p = GEN[skill](lv, r);
  p.skill = skill; p.level = lv;
  p.sig = sig(p);
  return p;
}
function sig(p) {
  switch (p.kind) {
    case 'pick-coin': return p.kind + ':' + p.target + ':' + p.choices.join('');
    case 'pick-value': return p.kind + ':' + p.coin + ':' + p.choices.join(',');
    case 'pick-group': return p.kind + ':' + p.groups.map(g => g.join('')).join('|');
    case 'count': case 'count-type': return p.kind + ':' + p.coins.map(c => c.id).sort().join('') + ':' + p.total;
    case 'pay': return p.kind + ':' + p.price + ':' + JSON.stringify(p.purse);
    case 'add': case 'add-type': return p.kind + ':' + p.items.map(i => i.cents).sort((x, y) => x - y).join('+');
    case 'change': return p.kind + ':' + p.price + '/' + p.paid;
  }
  return JSON.stringify(p);
}

// the right answer as a number, for the bots and the parent-free checks (the separate checker recomputes it)
function answerValue(p) {
  if (p.kind === 'count' || p.kind === 'count-type') return p.total;
  if (p.kind === 'pay') return p.price;
  if (p.kind === 'add' || p.kind === 'add-type') return p.total;
  if (p.kind === 'change') return p.change;
  return p.answer;
}

// ---------- the parent gate: a 4-digit number written out, with a zero inside ----------
const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
function numberWords(n) {
  const parts = [];
  if (n >= 1000) { parts.push(ONES[Math.floor(n / 1000)] + ' thousand'); n %= 1000; }
  if (n >= 100) { parts.push(ONES[Math.floor(n / 100)] + ' hundred'); n %= 100; }
  if (n > 0) parts.push(n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : ''));
  return parts.length ? parts.join(' ') : 'zero';
}
function gateNumber(r) {
  const a = ri(r, 1, 9), b = ri(r, 1, 9), c = ri(r, 1, 9);
  return r() < 0.5 ? a * 1000 + b * 10 + c : a * 1000 + b * 100 + c;      // 6048 or 3507
}

const API = { COINS, ORDER, PX_PER_MM, BILL_W, BILL_H, TRAY, SKILLS, COUNT_SPEC, PAY_SPEC, ADD_SPEC, CHANGE_SPEC, coinRadius, sumIds, rngFrom, fmt,
  words, gen, sig, solvePay, countUpWay, changeFrom, addJumps, hint, answerValue, numberWords, gateNumber };
root.WDProblems = API;
if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
