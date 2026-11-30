/* =========================================================
   DIGITAL MARKETING の背景：うねって伸びる柱の群れ（three.js）
   - 一面に並んだ棒グラフのような柱が、波のように上下し続ける
   - ページを下へ進むほど、右奥へ向かって高く伸びていく（成果が育っていくイメージ）
   - マウスの近くの柱は、そっと盛り上がる
   - <canvas class="c-space" id="js-space-marketing"> があるページだけで動く
   ========================================================= */
(function () {
'use strict';
const canvas = document.getElementById('js-space-marketing');
if (!canvas || !window.THREE) return;

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const isSP = matchMedia('(max-width: 767px)').matches;

/* ---------- 調整用の設定 ---------- */
// 柱の大きさは 2 案（URL の末尾に ?bars=small を付けると、細かい柱がたくさん並ぶ案に切り替わる）
const SMALL = new URLSearchParams(location.search).get('bars') === 'small';
const SET = {
  ...(SMALL ? {
    cols: isSP ? 30 : 50,   // 横の本数
    rows: isSP ? 34 : 38,   // 奥への本数
    gap: 0.78,              // 柱の間隔
    width: 0.5,             // 柱の太さ
    wave: 0.6,              // 波の高さ
    near: 5,                // いちばん手前の列の位置
    reach: 3.2,             // マウスで盛り上がる広さ
  } : {
    cols: isSP ? 11 : 17,
    rows: isSP ? 13 : 13,
    gap: 2.35,
    width: 1.5,
    wave: 1.15,
    near: 4.4,
    reach: 6,
  }),
  grow: 7.5,                // ページの最後で、右奥の柱が伸びる高さ
  speed: 0.5,               // 波の速さ
  light: 0.8,               // 照明の明るさ
};

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (e) { return; }     // WebGL が使えない環境では、CSS のグラデーションだけになる
const BG = 0x0f0f0f;
renderer.setClearColor(BG, 1);
renderer.outputEncoding = THREE.sRGBEncoding;
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(BG, 10, 27); // three.js r128 は色の変換のあとで霧をかけるので、変換しない色のまま渡す
const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 80);

/* ---------- 柱 ---------- */
const N = SET.cols * SET.rows;
const geo = new THREE.BoxGeometry(SET.width, 1, SET.width);
geo.translate(0, 0.5, 0);   // 底を基準に伸びるように
const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, metalness: 0.05 });
mat.dithering = true;
const mesh = new THREE.InstancedMesh(geo, mat, N);
mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
mesh.frustumCulled = false;
scene.add(mesh);
const low = new THREE.Color(0x151515).convertSRGBToLinear();
const high = new THREE.Color(0x3b3b3b).convertSRGBToLinear();
const col = new THREE.Color();
const cells = [];
for (let r = 0; r < SET.rows; r++) {
  for (let c = 0; c < SET.cols; c++) {
    const i = r * SET.cols + c, v = Math.sin(i * 127.1) * 43758.5453;
    cells.push({
      x: (c - (SET.cols - 1) / 2) * SET.gap,
      z: SET.near - r * SET.gap,
      n: v - Math.floor(v),                       // 柱ごとのばらつき
      right: c / (SET.cols - 1), far: r / (SET.rows - 1),
      h: 0.2,
    });
    mesh.setColorAt(i, low);
  }
}

/* ---------- 照明 ---------- */
scene.add(new THREE.AmbientLight(0xffffff, 0.22));
const key = new THREE.DirectionalLight(0xffffff, SET.light);
key.position.set(-6, 7, 2);
scene.add(key);
const back = new THREE.DirectionalLight(0xffffff, 0.45); // 奥から。柱の上の面の縁を光らせる
back.position.set(5, 3, -9);
scene.add(back);

/* ---------- サイズ ---------- */
let W = 0, H = 0;
function resize() {
  W = innerWidth;
  H = innerHeight;
  if (!W || !H) return;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, isSP ? 1.5 : 1.75));
  renderer.setSize(W, H, false);
  camera.aspect = W / H;
  camera.fov = W < H ? 52 : 38;
  camera.updateProjectionMatrix();
}
resize();
addEventListener('resize', resize);

const pointer = { x: 0, y: 0, tx: 0, ty: 0, on: 0, ton: 0 };
addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch' || !W || !H) return;
  pointer.tx = e.clientX / W - 0.5;
  pointer.ty = e.clientY / H - 0.5;
  pointer.ton = 1;
}, { passive: true });
document.documentElement.addEventListener('pointerleave', () => { pointer.ton = 0; });

/* ---------- 毎フレーム ---------- */
const ray = new THREE.Raycaster();
const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.6);
const hit = new THREE.Vector3();
const ndc = new THREE.Vector2();
const m4 = new THREE.Matrix4();
let scroll = scrollY;
let last = performance.now();
let time = 0, first = true;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  if (!H) { resize(); return; }
  if (!reduceMotion) {
    time += dt;
    scroll += (scrollY - scroll) * 0.08;
    pointer.x += (pointer.tx - pointer.x) * 0.06;
    pointer.y += (pointer.ty - pointer.y) * 0.06;
    pointer.on += (pointer.ton - pointer.on) * 0.05;
  }
  const max = Math.max(1, document.documentElement.scrollHeight - H);
  const k = reduceMotion ? 0.5 : Math.min(1, Math.max(0, scroll / max));

  // 視点：ページを進むほど、少し低く・横に回り込む
  const a = -0.35 + k * 0.6 + pointer.x * 0.12;
  camera.position.set(Math.sin(a) * 12.5, 7.6 - k * 1.2 - pointer.y * 0.6, Math.cos(a) * 12.5);
  camera.lookAt(0, 0.9, -3.5);
  camera.updateMatrixWorld();

  ndc.set(pointer.x * 2, -pointer.y * 2);
  ray.setFromCamera(ndc, camera);
  const on = ray.ray.intersectPlane(ground, hit) ? pointer.on : 0;

  const t = time * SET.speed;
  const f = first ? 1 : 1 - Math.pow(0.0015, dt);  // 高さは、なめらかに追いつく
  first = false;
  for (let i = 0; i < N; i++) {
    const c = cells[i];
    // 大きな波 ＋ 細かいばらつき ＋ 右奥へ向かう成長
    const w = Math.sin(c.x * 0.42 + t) * 0.5 + Math.sin(c.z * 0.5 - t * 0.8 + c.x * 0.16) * 0.5 + 0.9;
    const g = Math.pow(c.right * 0.62 + c.far * 0.38, 2.6) * SET.grow * (0.12 + 0.88 * k) * (0.55 + 0.75 * c.n);
    const dx = c.x - hit.x, dz = c.z - hit.z;
    const p = on * Math.exp(-(dx * dx + dz * dz) / SET.reach) * 1.1;
    const target = 0.12 + w * SET.wave * (0.35 + 0.65 * c.n) + g + p;
    c.h += (target - c.h) * f;
    m4.makeScale(1, c.h, 1);
    m4.setPosition(c.x, 0, c.z);
    mesh.setMatrixAt(i, m4);
    col.copy(low).lerp(high, Math.min(1, Math.max(0, (c.h - 0.4) / 5 + p * 0.25)));
    mesh.setColorAt(i, col);
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.instanceColor.needsUpdate = true;
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);
})();
