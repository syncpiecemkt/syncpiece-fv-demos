/* =========================================================
   BLOG・CONTACT のタイトル帯：点と線がつながってできるモチーフ
   - 散らばっていた点がゆっくり集まり、線でつながって形になる。形になったあとも、ゆっくり揺れ続ける
   - 線の上には TOP と同じ四角い粒子が乗り、まわりにも塵のように漂う
   - <canvas class="c-plexus" data-motif="bulb / bubble"> で形を選ぶ（bulb：電球＝アイデア / bubble：吹き出し＝対話）
   ========================================================= */
(function () {
'use strict';
const canvas = document.querySelector('.c-plexus');
const ctx = canvas && canvas.getContext('2d');
if (!ctx) return;

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const isSP = matchMedia('(max-width: 767px)').matches;
const motif = canvas.dataset.motif === 'bubble' ? 'bubble' : 'bulb';

/* ---------- 調整用の設定 ---------- */
const SET = {
  x: isSP ? 0.77 : 0.745,     // モチーフの中心（帯の左上を 0、右下を 1）
  y: { bulb: isSP ? 0.5 : 0.53, bubble: isSP ? 0.31 : 0.5 }[motif],
  size: { bulb: isSP ? 0.31 : 0.33, bubble: isSP ? 0.14 : 0.27 }[motif], // 大きさ（帯の高さに対する割合）
  reveal: 2.8,                // 形になるまでの秒数
  line: 0.42,                 // 線の濃さ
  grain: isSP ? 1000 : 2600,  // 線の上の粒子の数
  dust: isSP ? 160 : 420,     // まわりに漂う塵の数
  drift: isSP ? 16 : 44,      // 帯全体にうっすら漂う点の数
  link: isSP ? 80 : 150,      // 漂う点どうしをつなぐ距離（px）
};

/* ---------- 形の輪郭（左回り・上がプラス） ---------- */
function outline() {
  const p = [];
  if (motif === 'bulb') {
    // 丸い部分（右下から左下へぐるっと）→ 首 → 口金
    for (let i = 0; i <= 15; i++) {
      const a = -0.86 + (Math.PI + 1.72) * (i / 15);
      p.push([Math.cos(a) * 0.84, 0.34 + Math.sin(a) * 0.84]);
    }
    p.push([-0.4, -0.52], [-0.36, -0.72], [-0.36, -0.94], [-0.2, -1.12], [0.2, -1.12], [0.36, -0.94], [0.36, -0.72], [0.4, -0.52]);
  } else {
    const c = (x, y, a0) => { for (let i = 0; i <= 3; i++) { const a = a0 + (Math.PI / 2) * (i / 3); p.push([x + Math.cos(a) * 0.42, y + Math.sin(a) * 0.42]); } };
    c(0.92, 0.52, 0);
    p.push([0.35, 0.98], [-0.3, 0.9]);
    c(-0.92, 0.52, Math.PI / 2);
    c(-0.92, -0.24, Math.PI);
    p.push([-0.62, -0.68], [-0.78, -1.14], [-0.06, -0.66], [0.45, -0.7]);
    c(0.92, -0.24, -Math.PI / 2);
  }
  return p;
}
const poly = outline();
const inside = (x, y) => {
  let r = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [a, b] = poly[i], [c, d] = poly[j];
    if ((b > y) !== (d > y) && x < (c - a) * (y - b) / (d - b) + a) r = !r;
  }
  return r;
};
const edgeDist = (x, y) => {
  let m = 9;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [a, b] = poly[i], [c, d] = poly[j];
    const t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (y - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2)));
    m = Math.min(m, Math.hypot(x - a - (c - a) * t, y - b - (d - b) * t));
  }
  return m;
};

/* ---------- 点を三角形でつなぐ（ドロネー三角形分割） ---------- */
function triangulate(pts) {
  const P = pts.concat([[-20, -20], [20, -20], [0, 30]]), n = pts.length;
  const circ = (t) => {
    const [a, b, c] = t.map((i) => P[i]);
    const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1])) || 1e-9;
    const s = (q) => q[0] * q[0] + q[1] * q[1];
    const x = (s(a) * (b[1] - c[1]) + s(b) * (c[1] - a[1]) + s(c) * (a[1] - b[1])) / d;
    const y = (s(a) * (c[0] - b[0]) + s(b) * (a[0] - c[0]) + s(c) * (b[0] - a[0])) / d;
    return { t, x, y, r: (a[0] - x) ** 2 + (a[1] - y) ** 2 };
  };
  let T = [circ([n, n + 1, n + 2])];
  for (let i = 0; i < n; i++) {
    const edge = new Map();
    T = T.filter((q) => {
      if ((P[i][0] - q.x) ** 2 + (P[i][1] - q.y) ** 2 > q.r) return true;
      for (let k = 0; k < 3; k++) {
        const e = [q.t[k], q.t[(k + 1) % 3]], key = Math.min(...e) + '_' + Math.max(...e);
        edge.has(key) ? edge.delete(key) : edge.set(key, e);
      }
      return false;
    });
    edge.forEach((e) => T.push(circ([e[0], e[1], i])));
  }
  return T.map((q) => q.t).filter((t) => t.every((i) => i < n));
}

/* ---------- 手前と奥の 2 枚の面をつくる ---------- */
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const nodes = [], links = [];
[1, -1].forEach((side) => {
  const pts = poly.map((q) => q.slice());
  for (let i = 0; i < 4000 && pts.length < poly.length + (side > 0 ? 17 : 10); i++) {
    const x = (rnd() - 0.5) * 2.8, y = (rnd() - 0.5) * 2.5;
    if (!inside(x, y) || edgeDist(x, y) < 0.13) continue;
    if (pts.some((q) => Math.hypot(q[0] - x, q[1] - y) < 0.27)) continue;
    pts.push([x, y]);
  }
  const base = nodes.length, seen = new Set();
  pts.forEach(([x, y], i) => {
    const rim = i < poly.length;
    nodes.push({ x, y, z: rim ? 0 : side * 0.75 * Math.sqrt(edgeDist(x, y)) });
  });
  triangulate(pts).forEach((t) => {
    if (!inside((pts[t[0]][0] + pts[t[1]][0] + pts[t[2]][0]) / 3, (pts[t[0]][1] + pts[t[1]][1] + pts[t[2]][1]) / 3)) return;
    for (let k = 0; k < 3; k++) {
      const a = t[k], b = t[(k + 1) % 3], key = Math.min(a, b) + '_' + Math.max(a, b);
      if (seen.has(key)) continue;
      seen.add(key);
      // 奥の面の輪郭は手前と同じなので、重ねて描かない
      if (side < 0 && a < poly.length && b < poly.length) continue;
      links.push({ a: base + a, b: base + b, k: side > 0 ? 1 : 0.45 });
    }
  });
});
// 形の中の小さな飾り（電球：フィラメントと口金の線 / 吹き出し：3 つの点）
const addPath = (arr, close) => {
  const base = nodes.length;
  arr.forEach(([x, y, z]) => nodes.push({ x, y, z: z || 0 }));
  for (let i = 0; i < arr.length - (close ? 0 : 1); i++) links.push({ a: base + i, b: base + (i + 1) % arr.length, k: 1.5 });
};
if (motif === 'bulb') {
  addPath([[-0.16, -0.52], [-0.2, 0.02], [-0.3, 0.3], [-0.1, 0.16], [0, 0.38], [0.1, 0.16], [0.3, 0.3], [0.2, 0.02], [0.16, -0.52]]);
  addPath([[-0.36, -0.78], [0.36, -0.7]]);
  addPath([[-0.36, -0.92], [0.36, -0.84]]);
} else {
  [-0.52, 0, 0.52].forEach((cx) => addPath([0, 1, 2, 3, 4, 5].map((i) => [cx + Math.cos(i * 1.0472) * 0.13, 0.14 + Math.sin(i * 1.0472) * 0.13, 0.1]), true));
}
nodes.forEach((q) => {
  const a = rnd() * 6.28, r = 1.4 + rnd() * 2.4;
  q.sx = q.x + Math.cos(a) * r; q.sy = q.y + Math.sin(a) * r * 0.7; q.sz = (rnd() - 0.5) * 3;
  q.d = 0.42 * Math.max(0, Math.min(1, (1.2 - q.y) / 2.4)) + rnd() * 0.2; // 上から順に集まる
  q.ph = rnd() * 6.28;
});
// 線の上の粒子（長い線ほど多く）・塵・線の上を流れる光
const len = links.map((l) => Math.hypot(nodes[l.a].x - nodes[l.b].x, nodes[l.a].y - nodes[l.b].y) * l.k);
const total = len.reduce((s, v) => s + v, 0);
const grains = [];
links.forEach((l, i) => { for (let j = Math.round(SET.grain * len[i] / total); j > 0; j--) grains.push({ l, t: rnd(), o: (rnd() - 0.5) * 0.03, p: (rnd() - 0.5) * 0.03, a: 0.35 + 0.65 * rnd() }); });
const dust = Array.from({ length: SET.dust }, () => {
  const l = links[rnd() * links.length | 0], n = nodes[l.a], k = 1.02 + rnd() * rnd() * 0.9;
  return { x: n.x * k + (rnd() - 0.5) * 0.3, y: n.y * k + (rnd() - 0.5) * 0.3, z: n.z + (rnd() - 0.5), ph: rnd() * 6.28, a: 0.1 + 0.35 * rnd() };
});
const pulses = Array.from({ length: isSP ? 6 : 14 }, () => ({ l: links[rnd() * links.length | 0], t: rnd(), v: 0.35 + rnd() * 0.5 }));
const floats = Array.from({ length: SET.drift }, () => ({ x: rnd(), y: rnd(), vx: (rnd() - 0.5) * 0.008, vy: (rnd() - 0.5) * 0.012, a: 0.4 + 0.6 * rnd() }));

/* ---------- サイズ ---------- */
let W = 0, H = 0, dpr = 1;
function resize() {
  W = canvas.clientWidth;
  H = canvas.clientHeight;
  dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = W * dpr;
  canvas.height = H * dpr;
}
resize();
addEventListener('resize', () => { resize(); if (reduceMotion) requestAnimationFrame(frame); });

const ptr = { x: 0, y: 0, tx: 0, ty: 0 };
addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch') return;
  ptr.tx = e.clientX / innerWidth - 0.5;
  ptr.ty = e.clientY / innerHeight - 0.5;
}, { passive: true });

/* ---------- 毎フレーム ---------- */
let last = performance.now(), time = 0;
const dot = (x, y, s) => ctx.fillRect(Math.round(x - s / 2), Math.round(y - s / 2), s, s);
function frame(now) {
  if (!reduceMotion) requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  if (!W || !H) { resize(); if (!W || !H) return; }
  if (scrollY > H) return;               // 画面の外に出たら描かない
  time += dt;
  const T = reduceMotion ? 1 : Math.min(1, time / SET.reveal);
  ptr.x += (ptr.tx - ptr.x) * 0.04;
  ptr.y += (ptr.ty - ptr.y) * 0.04;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = ctx.strokeStyle = '#fff';

  // 帯全体に漂う点と線（ごくうっすら）
  ctx.lineWidth = 0.6;
  floats.forEach((f) => {
    f.x = (f.x + f.vx * dt + 1) % 1;
    f.y = (f.y + f.vy * dt + 1) % 1;
    f.px = f.x * W; f.py = f.y * H;
    ctx.globalAlpha = 0.3 * f.a * T;
    dot(f.px, f.py, 2);
  });
  for (let i = 0; i < floats.length; i++) for (let j = i + 1; j < floats.length; j++) {
    const d = Math.hypot(floats[i].px - floats[j].px, floats[i].py - floats[j].py);
    if (d > SET.link) continue;
    ctx.globalAlpha = 0.13 * (1 - d / SET.link) * T;
    ctx.beginPath(); ctx.moveTo(floats[i].px, floats[i].py); ctx.lineTo(floats[j].px, floats[j].py); ctx.stroke();
  }

  // モチーフ：左右にゆっくり揺れる
  const a = Math.sin(time * 0.32) * 0.42 + ptr.x * 0.5, b = Math.sin(time * 0.23) * 0.1 + ptr.y * 0.25;
  const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
  const R = H * SET.size, cx = W * SET.x, cy = H * SET.y, D = 6;
  const proj = (x, y, z) => {
    const x1 = x * ca + z * sa, z1 = z * ca - x * sa, y1 = y * cb - z1 * sb, z2 = y * sb + z1 * cb, k = D / (D - z2);
    return [cx + x1 * k * R, cy - y1 * k * R, 0.72 + z2 * 0.32];
  };
  nodes.forEach((q) => {
    const t = Math.max(0, Math.min(1, (T - q.d) / 0.38)), e = 1 - Math.pow(1 - t, 3);
    const w = 0.012;
    const x = q.sx + (q.x - q.sx) * e + Math.sin(time * 0.8 + q.ph) * w, y = q.sy + (q.y - q.sy) * e + Math.cos(time * 0.7 + q.ph) * w, z = q.sz + (q.z - q.sz) * e;
    q.e = e;
    q.q = [x, y, z];
    q.s = proj(x, y, z);
  });
  ctx.lineWidth = 0.8;
  links.forEach((l) => {
    const A = nodes[l.a], B = nodes[l.b];
    l.on = Math.max(0, (Math.min(A.e, B.e) - 0.8) / 0.2);   // 両端の点が着いてから、線がつながる
    if (!l.on) return;
    ctx.globalAlpha = Math.max(0, SET.line * l.k * l.on * (A.s[2] + B.s[2]) / 2 * 0.8);
    ctx.beginPath(); ctx.moveTo(A.s[0], A.s[1]); ctx.lineTo(A.s[0] + (B.s[0] - A.s[0]) * l.on, A.s[1] + (B.s[1] - A.s[1]) * l.on); ctx.stroke();
  });
  grains.forEach((g) => {
    if (g.t > g.l.on) return;
    const A = nodes[g.l.a].q, B = nodes[g.l.b].q;
    const s = proj(A[0] + (B[0] - A[0]) * g.t + g.o, A[1] + (B[1] - A[1]) * g.t + g.p, A[2] + (B[2] - A[2]) * g.t);
    ctx.globalAlpha = Math.max(0, 0.5 * g.a * Math.min(1, g.l.k) * s[2]);
    dot(s[0], s[1], 1);
  });
  dust.forEach((d) => {
    const s = proj(d.x + Math.sin(time * 0.3 + d.ph) * 0.06, d.y + Math.cos(time * 0.26 + d.ph) * 0.06, d.z);
    ctx.globalAlpha = Math.max(0, d.a * T * s[2]);
    dot(s[0], s[1], 2);
  });
  nodes.forEach((q) => {
    ctx.globalAlpha = Math.max(0, Math.min(1, (0.25 + 0.75 * q.e) * q.s[2]));
    dot(q.s[0], q.s[1], isSP ? 2 : 3);
  });
  pulses.forEach((p) => {
    p.t += p.v * dt;
    if (p.t >= 1) { p.t = 0; const nx = links.filter((l) => l.a === p.l.b); p.l = nx.length ? nx[Math.random() * nx.length | 0] : links[Math.random() * links.length | 0]; }
    if (p.l.on < 1) return;
    const A = nodes[p.l.a].s, B = nodes[p.l.b].s;
    ctx.globalAlpha = 0.9 * Math.sin(p.t * Math.PI);
    dot(A[0] + (B[0] - A[0]) * p.t, A[1] + (B[1] - A[1]) * p.t, isSP ? 3 : 4);
  });
}
requestAnimationFrame(frame);
})();
