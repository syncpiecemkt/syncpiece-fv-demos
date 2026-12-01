/* =========================================================
   BRANDING&GRAPHIC の背景：光と影の立体（three.js）
   - 丸・四角・弧・カードなどのマットな立体が、黒い壁の手前に浮かび、壁に影を落とす
   - スクロールすると、手前の立体ほど速く、奥の立体ほどゆっくり流れる（奥行きの差が出る）
   - マウスを動かすと、照明の位置が動いて、影の落ち方が変わる
   - <canvas class="c-space" id="js-space-branding"> があるページだけで動く
   ========================================================= */
(function () {
'use strict';
const canvas = document.getElementById('js-space-branding');
if (!canvas || !window.THREE) return;

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const isSP = matchMedia('(max-width: 767px)').matches;

/* ---------- 調整用の設定 ---------- */
// 濃さは 2 案（URL の末尾に ?bg=strong を付けると、前の濃さに切り替わる）
const STRONG = new URLSearchParams(location.search).get('bg') === 'strong';
const SET = {
  ...(STRONG ? {
    key: 1.1,           // 主な照明の明るさ
    rim: 0.6,           // 輪郭を浮かび上がらせる、横からの光の明るさ
    color: 0x383838,    // 立体の色
    wall: 0x1d1d1d,     // 壁の色
  } : {
    key: 0.85,
    rim: 0.28,
    color: 0x212121,
    wall: 0x161616,
  }),
  scroll: 0.6,          // スクロールに対して流れる速さ（1 で中身と同じ速さ）
  spin: 1,              // 立体がゆっくり回る速さ
};

/* 立体の配置
   x：画面の左右の端を ±1 とした横位置 / y：縦位置（上がプラス） / z：奥行き（大きいほど手前。壁は -4）
   s：大きさ / r：最初の向き / v：回る速さ（x, y, z） */
const LAYOUT = [
  { g: 'ring',   x: 0.62,  y: 3.0,   z: 0.4,  s: 1.55, r: [0.5, -0.6, 0],     v: [0.05, 0.09, 0] },
  { g: 'box',    x: -0.96, y: 0.6,   z: -1.2, s: 1.25, r: [0.35, 0.6, 0.1],   v: [0.03, 0.06, 0] },
  { g: 'card',   x: 0.2,   y: -1.6,  z: -2.0, s: 1.35, r: [-0.4, 0.5, 0.3],   v: [0.02, 0.05, 0.02] },
  { g: 'arch',   x: 0.94,  y: -3.4,  z: 0.2,  s: 1.35, r: [0.2, -0.5, 0.5],   v: [0.02, 0.05, 0.04] },
  { g: 'sphere', x: -0.62, y: -4.6,  z: -0.8, s: 1.15, r: [0, 0, 0],          v: [0, 0, 0] },
  { g: 'card',   x: 0.5,   y: -7.0,  z: -2.4, s: 1.5,  r: [0.5, -0.5, -0.35], v: [0.03, 0.04, 0] },
  { g: 'half',   x: -0.98, y: -8.6,  z: 0.6,  s: 1.5,  r: [0.3, 0.6, 0.8],    v: [0.02, 0.06, 0.03] },
  { g: 'box',    x: 0.88,  y: -10.4, z: -0.6, s: 1.3,  r: [0.6, 0.5, 0.2],    v: [0.04, 0.05, 0] },
  { g: 'ring',   x: -0.4,  y: -12.6, z: -2.0, s: 1.35, r: [0.9, 0.5, 0],      v: [0.06, 0.04, 0] },
  { g: 'sphere', x: 0.4,   y: -14.4, z: 0.8,  s: 0.55, r: [0, 0, 0],          v: [0, 0, 0] },
  { g: 'arch',   x: -0.9,  y: -16.4, z: -0.6, s: 1.4,  r: [-0.2, 0.5, 2.4],   v: [0.02, 0.05, 0.03] },
];
const LOOP = 21.5;      // 縦に並んだ立体が、ひとまわりする長さ

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (e) { return; } // WebGL が使えない環境では、CSS のグラデーションだけになる
renderer.setClearColor(0x0c0c0c, 1);
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 60);
camera.position.z = 14;

/* ---------- 立体の形 ---------- */
// 角の丸い四角（厚みと、面取りつき）
function slab(w, h, d, r, bevel) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return extrude(s, d, bevel);
}
function extrude(shape, d, bevel) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 5, curveSegments: 64 });
  g.center();
  return g;
}
// 弧（ロゴの部品のような、太い四分円）
function arch() {
  const s = new THREE.Shape();
  s.absarc(0, 0, 1.3, 0, Math.PI / 2, false);
  s.absarc(0, 0, 0.62, Math.PI / 2, 0, true);
  return extrude(s, 0.5, 0.05);
}
// 半円
function half() {
  const s = new THREE.Shape();
  s.absarc(0, 0, 1.1, 0, Math.PI, false);
  return extrude(s, 0.55, 0.05);
}
const GEO = {
  ring: new THREE.TorusGeometry(0.95, 0.34, 48, 128),
  sphere: new THREE.SphereGeometry(1, 64, 48),
  box: slab(1.5, 1.5, 1.4, 0.05, 0.05),
  card: slab(1.75, 1.05, 0.02, 0.03, 0.015),
  arch: arch(),
  half: half(),
};

const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(SET.color).convertSRGBToLinear(), roughness: 0.62, metalness: 0.1 });
mat.dithering = true;   // 暗いグラデーションの縞を防ぐ
const items = LAYOUT.map((c, i) => {
  const mesh = new THREE.Mesh(GEO[c.g], mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);
  return { ...c, mesh, ph: i * 1.7 };
});

/* ---------- 壁 ---------- */
const wallMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(SET.wall).convertSRGBToLinear(), roughness: 0.95, metalness: 0 });
wallMat.dithering = true;
const wall = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), wallMat);
wall.position.z = -4;
wall.receiveShadow = true;
scene.add(wall);

/* ---------- 照明 ---------- */
scene.add(new THREE.AmbientLight(0xffffff, 0.1));
const key = new THREE.SpotLight(0xffffff, SET.key, 0, 0.62, 1, 0);
key.castShadow = true;
key.shadow.mapSize.set(isSP ? 1024 : 2048, isSP ? 1024 : 2048);
key.shadow.camera.near = 4;
key.shadow.camera.far = 34;
key.shadow.radius = isSP ? 4 : 6;
key.shadow.bias = -0.0006;
key.shadow.normalBias = 0.03;
key.target.position.set(1, -0.6, -4);
scene.add(key, key.target);
const rim = new THREE.DirectionalLight(0xffffff, SET.rim);
rim.position.set(9, -2, -2.5);   // 斜め後ろから。壁には当たらず、輪郭だけを拾う
scene.add(rim);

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
let scroll = scrollY;
let last = performance.now();
let time = 0;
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

  // 縦長の画面（スマホ）では、立体を小さくして、左右の端に寄せる
  const fit = Math.min(1, 0.5 + halfW / 14);
  items.forEach((it) => {
    const m = it.mesh;
    // 上下にはみ出したら、反対側から出てくる（8 は、画面の外に十分出る高さ）
    const y = ((it.y + up - 8) % LOOP + LOOP) % LOOP - LOOP + 8;
    m.position.set(it.x * halfW, y + Math.sin(time * 0.4 + it.ph) * 0.12, it.z);
    m.scale.setScalar(it.s * fit);
    m.rotation.set(
      it.r[0] + Math.sin(time * 0.25 + it.ph) * 0.12 + time * it.v[0] * SET.spin,
      it.r[1] + time * it.v[1] * SET.spin,
      it.r[2] + time * it.v[2] * SET.spin
    );
  });

  key.position.set(-6 + pointer.x * 9 + Math.sin(time * 0.15) * 0.8, 6.5 - pointer.y * 6, 12);
  camera.position.x = pointer.x * 0.7;
  camera.position.y = -pointer.y * 0.4;
  camera.lookAt(0, 0, -2);
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);
})();
