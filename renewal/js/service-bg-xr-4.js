/* =========================================================
   XR&EXPERIENCE の背景：線で描かれていく、ミニチュアの部屋（three.js）
   - 3DVR のドールハウスのような部屋（リビング・ギャラリー・ショップ）が、細い線だけで描かれて完成する（面は塗らない）
   - 画面に入ってくると、床 → 壁 → 家具の順に、線がのびていく。ゆっくり向きを変える（視点は回らない）
   - <canvas class="c-space" id="js-space-xr"> があるページだけで動く
   ========================================================= */
(function () {
'use strict';
const canvas = document.getElementById('js-space-xr');
if (!canvas || !window.THREE) return;

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const isSP = matchMedia('(max-width: 767px)').matches;

/* ---------- 調整用の設定 ---------- */
const SET = {
  line: isSP ? 0.14 : 0.17, // 線の濃さ
  draw: 5,              // 描き終わるまでの秒数
  scroll: 0.55,         // スクロールに対して流れる速さ（1 で中身と同じ速さ）
  sway: 0.26,           // 向きが変わる大きさ
  dust: isSP ? 90 : 200,
};
/* 部屋の配置  x：画面の左右の端を ±1 / y：縦位置 / z：奥行き（大きいほど手前）/ s：大きさ / ry：向き */
const LAYOUT = [
  { g: 'gallery', x: -0.5, y: 0.4,   z: -1.0, s: 2.2,  ry: 0.85 },
  { g: 'living',  x: 0.62, y: -6.8,  z: -0.6, s: 2.3,  ry: 0.75 },
  { g: 'shop',    x: -0.7, y: -14.4, z: 0.2,  s: 2.0,  ry: 0.9 },
  { g: 'gallery', x: 0.3,  y: -21.8, z: -2.0, s: 2.6,  ry: 0.7 },
  { g: 'living',  x: -0.9, y: -29.4, z: -0.4, s: 2.1,  ry: 0.85 },
];
const LOOP = 37;
const TOP = 10;
const BG = 0x0d0d0d;

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (e) { return; }
renderer.setClearColor(BG, 1);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 60);
camera.position.z = 13;

/* ---------- 部品：箱・円柱などを集めて 1 つの形にする ---------- */
function merge(list) {
  const gs = list.map((g) => (g.index ? g.toNonIndexed() : g)), out = new THREE.BufferGeometry();
  ['position', 'normal'].forEach((n) => {
    const a = new Float32Array(gs.reduce((s, g) => s + g.attributes[n].array.length, 0));
    let o = 0;
    gs.forEach((g) => { a.set(g.attributes[n].array, o); o += g.attributes[n].array.length; });
    out.setAttribute(n, new THREE.BufferAttribute(a, 3));
  });
  return out;
}
// 箱（x, z は中心、y は底の高さ）
const box = (w, h, d, x, y, z) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y + h / 2, z); return g; };
const cyl = (r1, r2, h, x, y, z, seg = 20) => { const g = new THREE.CylinderGeometry(r1, r2, h, seg); g.translate(x, y + h / 2, z); return g; };
const ball = (r, x, y, z) => { const g = new THREE.IcosahedronGeometry(r, 0); g.translate(x, y, z); return g; };
// 奥の壁（z = -1.25）に掛かる額。inner を付けると、枠だけ
const frameZ = (w, h, x, y) => [box(w, 0.04, 0.05, x, y, -1.2), box(w, 0.04, 0.05, x, y + h - 0.04, -1.2), box(0.04, h, 0.05, x - w / 2 + 0.02, y, -1.2), box(0.04, h, 0.05, x + w / 2 - 0.02, y, -1.2)];
const frameX = (w, h, z, y) => [box(0.05, 0.04, w, -1.2, y, z), box(0.05, 0.04, w, -1.2, y + h - 0.04, z), box(0.05, h, 0.04, -1.2, y, z - w / 2 + 0.02), box(0.05, h, 0.04, -1.2, y, z + w / 2 - 0.02)];
const FLOOR = [box(2.6, 0.08, 2.6, 0, -0.08, 0)];
const WALLS = [[box(2.6, 1.7, 0.08, 0, 0, -1.29)], [box(0.08, 1.7, 2.6, -1.29, 0, 0)]];
/* 部屋：組み上がる順に並べた部品の一覧 */
const ROOMS = {
  living: [
    FLOOR, ...WALLS,
    [box(1.7, 0.02, 1.3, 0.1, 0, 0.1)],                                                                              // ラグ
    [box(1.3, 0.2, 0.6, 0.05, 0.1, -0.78), box(1.3, 0.42, 0.16, 0.05, 0.1, -1.04), box(0.16, 0.36, 0.6, -0.62, 0.1, -0.78), box(0.16, 0.36, 0.6, 0.72, 0.1, -0.78), box(0.5, 0.1, 0.42, -0.26, 0.3, -0.74), box(0.5, 0.1, 0.42, 0.36, 0.3, -0.74)], // ソファ
    [box(0.8, 0.05, 0.46, 0.1, 0.24, 0.1), box(0.05, 0.24, 0.05, -0.24, 0, -0.06), box(0.05, 0.24, 0.05, 0.44, 0, -0.06), box(0.05, 0.24, 0.05, -0.24, 0, 0.26), box(0.05, 0.24, 0.05, 0.44, 0, 0.26), box(0.2, 0.03, 0.14, 0, 0.29, 0.1)],     // テーブル
    [box(0.52, 0.18, 0.5, -0.82, 0.1, 0.5), box(0.14, 0.44, 0.5, -1.02, 0.1, 0.5), box(0.52, 0.3, 0.1, -0.82, 0.1, 0.28), box(0.52, 0.3, 0.1, -0.82, 0.1, 0.72)],                                                                    // 一人掛け
    [cyl(0.16, 0.16, 0.03, 1.05, 0, -0.95), cyl(0.018, 0.018, 1.0, 1.05, 0, -0.95, 8), cyl(0.12, 0.2, 0.24, 1.05, 0.96, -0.95)],                                                                                                       // ランプ
    [...frameZ(0.7, 0.5, -0.35, 0.85), ...frameZ(0.4, 0.5, 0.4, 0.85)],                                             // 額
    [...frameX(1.0, 0.8, -0.2, 0.6), box(0.04, 0.8, 0.03, -1.2, 0.6, -0.2), box(0.04, 0.03, 1.0, -1.2, 0.98, -0.2)], // 窓
    [cyl(0.13, 0.1, 0.22, -1.0, 0, -0.98), ball(0.2, -1.0, 0.46, -0.98), ball(0.14, -0.9, 0.64, -0.92), ball(0.13, -1.08, 0.68, -1.02)], // 植物
  ],
  gallery: [
    FLOOR, ...WALLS,
    [...frameZ(0.62, 0.8, -0.72, 0.5), box(0.5, 0.68, 0.02, -0.72, 0.56, -1.23)],
    [...frameZ(0.9, 0.6, 0.28, 0.6), box(0.78, 0.48, 0.02, 0.28, 0.66, -1.23)],
    [...frameX(0.7, 0.8, -0.5, 0.5), ...frameX(0.7, 0.8, 0.5, 0.5)],
    [box(0.46, 0.55, 0.46, 0.55, 0, -0.3)],                                                                          // 展示台
    [(() => { const g = new THREE.TorusGeometry(0.2, 0.09, 7, 13); g.scale(0.95, 1.15, 1); g.rotateY(0.6); g.translate(0.55, 0.86, -0.3); return g; })()], // 彫刻
    [box(0.36, 0.3, 0.36, -0.35, 0, 0.15), cyl(0.06, 0.13, 0.34, -0.35, 0.3, 0.15), ball(0.11, -0.35, 0.68, 0.15)],  // 小さな台と器
    [box(0.95, 0.16, 0.34, 0.35, 0.14, 0.75), box(0.06, 0.14, 0.28, 0.0, 0, 0.75), box(0.06, 0.14, 0.28, 0.7, 0, 0.75)], // ベンチ
    [box(2.2, 0.03, 0.03, 0, 1.56, -0.7), cyl(0.05, 0.05, 0.14, -0.7, 1.42, -0.7, 12), cyl(0.05, 0.05, 0.14, 0, 1.42, -0.7, 12), cyl(0.05, 0.05, 0.14, 0.7, 1.42, -0.7, 12)], // 照明
  ],
  shop: [
    FLOOR, ...WALLS,
    [box(1.7, 0.04, 0.3, 0.2, 0.45, -1.1), box(1.7, 0.04, 0.3, 0.2, 0.85, -1.1), box(1.7, 0.04, 0.3, 0.2, 1.25, -1.1), box(0.04, 1.3, 0.3, -0.64, 0, -1.1), box(0.04, 1.3, 0.3, 1.04, 0, -1.1)], // 棚
    [box(0.16, 0.2, 0.14, -0.4, 0.49, -1.1), cyl(0.06, 0.08, 0.24, -0.1, 0.49, -1.1), box(0.22, 0.14, 0.16, 0.3, 0.49, -1.1), cyl(0.05, 0.07, 0.2, 0.75, 0.49, -1.1), box(0.14, 0.24, 0.14, -0.35, 0.89, -1.1), ball(0.1, 0.1, 0.99, -1.1), box(0.2, 0.18, 0.16, 0.6, 0.89, -1.1), cyl(0.06, 0.06, 0.2, 0.3, 1.29, -1.1), box(0.18, 0.16, 0.14, 0.8, 1.29, -1.1)], // 商品
    [box(0.5, 0.6, 1.4, -0.85, 0, 0.35), box(0.6, 0.05, 1.5, -0.85, 0.6, 0.35)],                                     // カウンター
    [box(0.24, 0.17, 0.02, -0.85, 0.67, 0.0), box(0.08, 0.05, 0.08, -0.85, 0.63, 0.0)],                              // 画面
    [cyl(0.16, 0.16, 0.05, -0.28, 0.38, 0.1), cyl(0.02, 0.02, 0.38, -0.28, 0, 0.1, 8), cyl(0.16, 0.16, 0.05, -0.28, 0.38, 0.65), cyl(0.02, 0.02, 0.38, -0.28, 0, 0.65, 8)], // スツール
    [cyl(0.4, 0.4, 0.05, 0.6, 0.4, 0.35, 32), cyl(0.04, 0.16, 0.4, 0.6, 0, 0.35), cyl(0.06, 0.09, 0.2, 0.5, 0.45, 0.3), box(0.16, 0.12, 0.16, 0.74, 0.45, 0.4)], // 丸い展示台
    [0, 0.5, 1].flatMap((k) => [cyl(0.008, 0.008, 0.4, -0.85, 1.3, -0.1 + k * 0.9, 6), cyl(0.04, 0.13, 0.12, -0.85, 1.18, -0.1 + k * 0.9)]), // 吊り照明
  ],
};
// 面は見せず、奥の線を隠すためだけに使う
const mat = new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2 });
const GEO = {};
Object.keys(ROOMS).forEach((k) => {
  GEO[k] = ROOMS[k].map((list) => {
    const g = merge(list), e = new THREE.EdgesGeometry(g, 24), p = e.attributes.position, from = new Float32Array(p.array.length);
    for (let i = 0; i < p.count; i += 2) for (let n = 0; n < 2; n++) from.set([p.getX(i), p.getY(i), p.getZ(i)], (i + n) * 3); // 線の始点（ここからのびる）
    e.setAttribute('aFrom', new THREE.BufferAttribute(from, 3));
    return { g, e };
  });
});
const items = LAYOUT.map((c, i) => {
  const group = new THREE.Group(), turn = new THREE.Group();
  const parts = GEO[c.g].map(({ g, e }, n) => {
    const p = new THREE.Group(), mesh = new THREE.Mesh(g, mat), u = { uG: { value: 0 }, uA: { value: SET.line } };
    mesh.renderOrder = 0;
    const line = new THREE.LineSegments(e, new THREE.ShaderMaterial({
      uniforms: u, transparent: true, depthWrite: false,
      vertexShader: 'attribute vec3 aFrom; uniform float uG; varying float vF; void main() { vec4 mv = modelViewMatrix * vec4(mix(aFrom, position, uG), 1.0); vF = smoothstep(24.0, 11.0, -mv.z); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform float uA; varying float vF; void main() { gl_FragColor = vec4(vec3(1.0), uA * vF); }',
    }));
    line.renderOrder = 1;
    p.add(mesh, line);
    turn.add(p);
    return { p, u, at: n / GEO[c.g].length };
  });
  turn.position.y = -0.6;
  group.add(turn);
  scene.add(group);
  return { ...c, group, turn, parts, t: reduceMotion ? 1 : 0, ph: i * 1.4 };
});

/* ---------- 漂う粒子 ---------- */
const dp = new Float32Array(SET.dust * 3);
for (let i = 0; i < SET.dust; i++) { dp[i * 3] = (Math.random() - 0.5) * 24; dp[i * 3 + 1] = (Math.random() - 0.5) * 14; dp[i * 3 + 2] = 3 - Math.random() * 13; }
const dg = new THREE.BufferGeometry();
dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
const dust = new THREE.Points(dg, new THREE.PointsMaterial({ color: 0x707070, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0.5, depthWrite: false }));
scene.add(dust);

/* ---------- サイズ ---------- */
let W = 0, H = 0, halfH = 1, halfW = 1;
function resize() {
  W = innerWidth;
  H = innerHeight;
  if (!W || !H) return;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, isSP ? 1.5 : 1.75));
  renderer.setSize(W, H, false);
  camera.aspect = W / H;
  camera.updateProjectionMatrix();
  halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.z;
  halfW = halfH * camera.aspect;
}
resize();
addEventListener('resize', resize);

const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch' || !W || !H) return;
  pointer.tx = e.clientX / W - 0.5;
  pointer.ty = e.clientY / H - 0.5;
}, { passive: true });

/* ---------- 毎フレーム ---------- */
const ease = (t) => 1 - Math.pow(1 - t, 3);
let scroll = scrollY, last = performance.now(), time = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  if (!H) { resize(); return; }
  if (!reduceMotion) {
    time += dt;
    scroll += (scrollY - scroll) * 0.1;
    pointer.x += (pointer.tx - pointer.x) * 0.04;
    pointer.y += (pointer.ty - pointer.y) * 0.04;
  }
  const up = reduceMotion ? 0 : scroll * (2 * halfH / H) * SET.scroll;
  const fit = Math.min(1, 0.4 + halfW / 13);
  for (const it of items) {
    const far = (camera.position.z - it.z) / camera.position.z, hh = halfH * far;
    const y = ((it.y + up - TOP) % LOOP + LOOP) % LOOP - LOOP + TOP;
    const seen = Math.abs(y) < hh + it.s * 2;
    it.group.visible = seen;
    if (!seen) { if (!reduceMotion) it.t = 0; continue; }
    // 画面の下から 2 割ほど入ったところで、組み上がり始める
    if (y > -hh * 0.9 || it.t > 0) it.t = Math.min(1, it.t + dt / SET.draw);
    it.group.position.set(it.x * halfW * far, y + Math.sin(time * 0.3 + it.ph) * 0.08, it.z);
    it.group.scale.setScalar(it.s * fit);
    it.turn.rotation.y = it.ry - Math.PI / 2 + Math.sin(time * 0.14 + it.ph) * SET.sway + pointer.x * 0.2;
    it.group.rotation.x = 0.52 + pointer.y * 0.08;
    for (const q of it.parts) {
      const t = Math.max(0, Math.min(1, (it.t - q.at * 0.7) / 0.3));
      q.p.visible = t > 0;
      q.u.uG.value = ease(t);
    }
  }
  dust.position.y = Math.sin(time * 0.1) * 0.3;
  camera.position.x = pointer.x * 0.5;
  camera.position.y = -pointer.y * 0.3;
  camera.lookAt(0, 0, -2);
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);
})();
