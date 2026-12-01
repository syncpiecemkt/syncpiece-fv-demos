/* =========================================================
   COMPANY の背景：奥行きの中に浮かぶ、パズルのピース（three.js）
   - 代表メッセージの「パズル」と「10 pieces」から。黒い空間に、マットなピースが手前から奥まで浮かぶ
   - ページを下へ進むほど、ばらばらだったピースが少しずつ集まり、Action agenda で 1 枚の絵になる
   - マウスを動かすと、奥行きがわずかにずれる
   - <canvas class="c-space" id="js-page-bg-company"> があるページだけで動く
   ========================================================= */
(function () {
'use strict';
const canvas = document.getElementById('js-page-bg-company');
if (!canvas || !window.THREE) return;

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const isSP = matchMedia('(max-width: 767px)').matches;

/* ---------- 調整用の設定 ---------- */
const SET = {
  cols: isSP ? 5 : 11, rows: isSP ? 10 : 7, // ピースの数
  size: isSP ? 1.05 : 1.45,                // 散らばっているときの、ピース 1 つの大きさ（集まると、画面いっぱいの大きさになる）
  color: 0x252525,                         // ピースの色
  key: 0.9, rim: 0.6,                     // 照明の明るさ
  wallZ: -7,                               // 集まったときの奥行き
  from: 0.12, to: 0.92,                    // 集まり始め・集まり終わり（Action agenda の終わりまでを 0〜1）
  dust: isSP ? 160 : 420,                  // 漂う粒子の数
};
const BG = 0x0d0d0d;

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (e) { return; }                    // WebGL が使えない環境では、CSS のグラデーションだけになる
renderer.setClearColor(BG, 1);
renderer.outputEncoding = THREE.sRGBEncoding;
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(BG, 9, 27);      // three.js r128 は色の変換のあとで霧をかけるので、変換しない色のまま渡す
const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 60);

let seed = 11;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

/* ---------- ピースの形：となりと必ずかみ合うように、境目ごとに凸か凹かを決める ---------- */
const { cols, rows, size } = SET;
const vEdge = [], hEdge = [];              // 縦の境目・横の境目（外周は 0＝まっすぐ）
for (let r = 0; r < rows; r++) { vEdge.push([]); for (let c = 0; c <= cols; c++) vEdge[r].push(c === 0 || c === cols ? 0 : rnd() < 0.5 ? 1 : -1); }
for (let r = 0; r <= rows; r++) { hEdge.push([]); for (let c = 0; c < cols; c++) hEdge[r].push(r === 0 || r === rows ? 0 : rnd() < 0.5 ? 1 : -1); }
// 始点から (ux, uy) の向きへ 1 辺を引く。s：凸の向き（進む向きの右側がプラス）
function side(sh, x, y, ux, uy, s) {
  const P = (t, n) => [x + ux * t + uy * n * s, y + uy * t - ux * n * s];
  if (s) {
    sh.lineTo(...P(0.37, 0));
    sh.bezierCurveTo(...P(0.43, 0.02), ...P(0.4, 0.09), ...P(0.375, 0.13));
    sh.bezierCurveTo(...P(0.33, 0.23), ...P(0.42, 0.27), ...P(0.5, 0.27));
    sh.bezierCurveTo(...P(0.58, 0.27), ...P(0.67, 0.23), ...P(0.625, 0.13));
    sh.bezierCurveTo(...P(0.6, 0.09), ...P(0.57, 0.02), ...P(0.63, 0));
  }
  sh.lineTo(...P(1, 0));
}
const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(SET.color).convertSRGBToLinear(), roughness: 0.6, metalness: 0.12 });
mat.dithering = true;
const pieces = [];
for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
  const sh = new THREE.Shape();
  sh.moveTo(-0.5, -0.5);
  side(sh, -0.5, -0.5, 1, 0, hEdge[r][c]);             // 下の辺（左→右）。プラスで下へ出っぱる
  side(sh, 0.5, -0.5, 0, 1, vEdge[r][c + 1]);          // 右の辺（下→上）。プラスで右へ出っぱる
  side(sh, 0.5, 0.5, -1, 0, -hEdge[r + 1][c]);         // 上の辺（右→左）。となりの下の辺とかみ合う
  side(sh, -0.5, 0.5, 0, -1, -vEdge[r][c]);            // 左の辺（上→下）
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.018, bevelOffset: -0.02, bevelSegments: 2, curveSegments: 8 });
  g.translate(0, 0, -0.07);
  const mesh = new THREE.Mesh(g, mat);
  scene.add(mesh);
  pieces.push({
    mesh,
    hx: c - (cols - 1) / 2, hy: r - (rows - 1) / 2,     // 集まったときの位置（ピースいくつ分か）
    // 散らばっているときの位置：画面の外まで広く、手前から奥まで
    ux: (rnd() - 0.5) * 2, uy: (rnd() - 0.5) * 2, z: (isSP ? 0 : 1.6) - Math.pow(rnd(), 0.75) * 16,
    rx: (rnd() - 0.5) * 2.6, ry: (rnd() - 0.5) * 2.6, rz: (rnd() - 0.5) * 3,
    v: 0.5 + rnd(), ph: rnd() * 6.28, d: rnd() * 0.35,
  });
}

/* ---------- 漂う粒子 ---------- */
const dp = new Float32Array(SET.dust * 3);
for (let i = 0; i < SET.dust; i++) { dp[i * 3] = (rnd() - 0.5) * 26; dp[i * 3 + 1] = (rnd() - 0.5) * 18; dp[i * 3 + 2] = 4 - rnd() * 18; }
const dg = new THREE.BufferGeometry();
dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
const dust = new THREE.Points(dg, new THREE.PointsMaterial({ color: 0x8c8c8c, size: 2, sizeAttenuation: false, transparent: true, opacity: 0.55, depthWrite: false }));
scene.add(dust);

/* ---------- 照明 ---------- */
scene.add(new THREE.AmbientLight(0xffffff, 0.12));
const key = new THREE.DirectionalLight(0xffffff, SET.key);
key.position.set(-5, 6, 6);
scene.add(key);
const rim = new THREE.DirectionalLight(0xffffff, SET.rim);  // 斜め後ろから、輪郭だけを拾う
rim.position.set(7, -1, -4);
scene.add(rim);

/* ---------- サイズ ---------- */
let W = 0, H = 0, end = 1;
const CAM = 11;
function resize() {
  W = innerWidth;
  H = innerHeight;
  if (!W || !H) return;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, isSP ? 1.5 : 1.75));
  renderer.setSize(W, H, false);
  camera.aspect = W / H;
  camera.updateProjectionMatrix();
}
resize();
addEventListener('resize', resize);
const agenda = document.querySelector('.p-agenda');

const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch' || !W || !H) return;
  pointer.tx = e.clientX / W - 0.5;
  pointer.ty = e.clientY / H - 0.5;
}, { passive: true });

/* ---------- 毎フレーム ---------- */
const smooth = (t) => t * t * t * (t * (t * 6 - 15) + 10);
let scroll = scrollY, last = performance.now(), time = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  if (!H) { resize(); return; }
  if (!reduceMotion) {
    time += dt;
    scroll += (scrollY - scroll) * 0.07;
    pointer.x += (pointer.tx - pointer.x) * 0.04;
    pointer.y += (pointer.ty - pointer.y) * 0.04;
  }
  end = agenda ? agenda.offsetTop + agenda.offsetHeight - H : document.documentElement.scrollHeight - H;
  if (scroll > end + H * 1.1) return;      // 明るいセクションに隠れたら描かない
  const p = reduceMotion ? 0 : Math.max(0, Math.min(1, scroll / Math.max(1, end)));
  const k = Math.max(0, Math.min(1, (p - SET.from) / (SET.to - SET.from)));

  const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  // 集まったときに、画面の端まで届く大きさ
  const wh = tan * (CAM - SET.wallZ) * 2 * 1.16, full = Math.max(wh / rows, wh * camera.aspect / cols);
  for (const q of pieces) {
    const t = smooth(Math.max(0, Math.min(1, (k - q.d) / 0.65)));
    // 散らばった位置：その奥行きで見える範囲いっぱいに広げ、スクロールで手前ほど速く上へ流れる
    const hh = tan * (CAM - q.z), hw = hh * camera.aspect, span = hh * 2 + size * 3;
    let y = q.uy * span / 2 + p * 9 * (6 / (CAM - q.z));
    y = ((y + span / 2) % span + span) % span - span / 2;
    const x = q.ux * (hw + size * 0.6);
    const m = q.mesh, f = 1 - t;
    m.position.set(
      x + (q.hx * full - x) * t + Math.sin(time * 0.22 * q.v + q.ph) * 0.18 * f,
      y + (q.hy * full - y) * t + Math.cos(time * 0.2 * q.v + q.ph) * 0.18 * f,
      q.z + (SET.wallZ - q.z) * t
    );
    m.scale.setScalar(size + (full - size) * t);
    m.rotation.set((q.rx + time * 0.05 * q.v) * f, (q.ry + time * 0.06 * q.v) * f, (q.rz + time * 0.03 * q.v) * f);
  }
  dust.rotation.y = Math.sin(time * 0.03) * 0.2;
  dust.position.y = p * 3 + Math.sin(time * 0.1) * 0.3;
  key.position.x = -5 + pointer.x * 6 + Math.sin(time * 0.12) * 1.5;
  camera.position.set(pointer.x * 0.9, -pointer.y * 0.6, CAM);
  camera.lookAt(0, 0, -5);
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);
})();
