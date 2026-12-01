/* =========================================================
   BUSINESS SUPPORT の背景：ひろがり、重なり合う波紋（three.js）
   - 奥まで並んだ点の水面に、あちこちから波紋が静かに広がり、出会ったところで重なる（対話が人と企業をつなぐイメージ）
   - マウスを動かすと、その場所からも小さな波紋が広がる。スクロールすると、視点が少しずつ低くなる
   - <canvas class="c-space" id="js-space-business"> があるページだけで動く
   ========================================================= */
(function () {
'use strict';
const canvas = document.getElementById('js-space-business');
if (!canvas || !window.THREE) return;

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const isSP = matchMedia('(max-width: 767px)').matches;

/* ---------- 調整用の設定 ---------- */
const SET = {
  cols: isSP ? 80 : 190, rows: isSP ? 110 : 120, // 点の数
  gap: isSP ? 0.26 : 0.24,   // 点の間隔
  height: 0.46,              // 波の高さ
  every: 2.6,                // 次の波紋が生まれるまでの秒数
  speed: 1.5,                // 波紋が広がる速さ
  alpha: isSP ? 0.5 : 1,     // 点の濃さ
};
const N = 6;                 // 同時に広がる波紋の数

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
} catch (e) { return; }      // WebGL が使えない環境では、CSS のグラデーションだけになる
renderer.setClearColor(0x0d0d0d, 1);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 80);

const pos = new Float32Array(SET.cols * SET.rows * 3);
for (let r = 0, i = 0; r < SET.rows; r++) for (let c = 0; c < SET.cols; c++, i += 3) {
  pos[i] = (c - (SET.cols - 1) / 2 + (r % 2) * 0.5) * SET.gap;
  pos[i + 2] = 5 - r * SET.gap;
}
const geo = new THREE.BufferGeometry();
geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
const drops = Array.from({ length: N }, () => new THREE.Vector4(0, 0, -99, 0)); // x, z, 生まれた時刻, 強さ
const U = { uTime: { value: 0 }, uPix: { value: 1 }, uH: { value: SET.height }, uAlpha: { value: SET.alpha }, uSpeed: { value: SET.speed }, uDrop: { value: drops } };
const points = new THREE.Points(geo, new THREE.ShaderMaterial({
  uniforms: U, transparent: true, depthWrite: false, depthTest: false,
  vertexShader: `
    uniform float uTime, uPix, uH, uSpeed;
    uniform vec4 uDrop[${N}];
    varying float vA;
    void main() {
      vec3 p = position;
      float y = sin(p.x * 0.5 + uTime * 0.35) * 0.08 + sin(p.z * 0.6 - uTime * 0.3) * 0.08, ring = 0.0;
      for (int i = 0; i < ${N}; i++) {
        float age = uTime - uDrop[i].z;
        float d = distance(p.xz, uDrop[i].xy), r = age * uSpeed;
        float life = smoothstep(0.0, 0.6, age) * exp(-age * 0.26) * uDrop[i].w;
        float band = exp(-pow((d - r) / 0.95, 2.0));           // 波紋の先頭のまわりだけ
        float w = cos((d - r) * 4.2) * band * life;
        y += w * uH;
        ring += band * life * (0.5 + 0.5 * cos((d - r) * 4.2));
      }
      p.y = y;
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * mv;
      float far = smoothstep(26.0, 9.0, -mv.z), near = smoothstep(1.5, 4.5, -mv.z);
      gl_PointSize = uPix * clamp(${isSP ? '11.0' : '17.0'} / -mv.z, 1.3, 3.0);
      vA = far * near * (0.24 + 1.25 * ring);
    }`,
  fragmentShader: 'uniform float uAlpha; varying float vA; void main() { gl_FragColor = vec4(vec3(0.82), min(0.85, vA * uAlpha)); }',
}));
points.frustumCulled = false;
scene.add(points);

/* ---------- サイズ ---------- */
let W = 0, H = 0;
function resize() {
  W = innerWidth;
  H = innerHeight;
  if (!W || !H) return;
  const dpr = Math.min(devicePixelRatio || 1, 1.5);
  renderer.setPixelRatio(dpr);
  renderer.setSize(W, H, false);
  U.uPix.value = dpr;
  camera.aspect = W / H;
  camera.fov = W < H ? 58 : 42;
  camera.updateProjectionMatrix();
}
resize();
addEventListener('resize', resize);

/* ---------- 波紋 ---------- */
let head = 0, time = 0, next = 0, lastTouch = -9;
const add = (x, z, w) => { drops[head].set(x, z, time, w); head = (head + 1) % N; };
for (let i = 0; i < 3; i++) { time = i * 1.6 - 3.2; add((i - 1) * 4.2, -3 - i * 1.5, 1); }
time = 0;
const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3(), ndc = new THREE.Vector2();
addEventListener('pointermove', (e) => {
  if (reduceMotion || e.pointerType === 'touch' || !W || !H || time - lastTouch < 1.1) return;
  ndc.set(e.clientX / W * 2 - 1, 1 - e.clientY / H * 2);
  ray.setFromCamera(ndc, camera);
  if (!ray.ray.intersectPlane(plane, hit) || hit.z < -16) return;
  lastTouch = time;
  add(hit.x, hit.z, 0.6);
}, { passive: true });

/* ---------- 毎フレーム ---------- */
let scroll = scrollY, last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  if (!H) { resize(); return; }
  if (!reduceMotion) {
    time += dt;
    scroll += (scrollY - scroll) * 0.08;
    if (time > next) {
      next = time + SET.every * (0.7 + Math.random() * 0.6);
      const a = isSP ? 3 : 7;
      add((Math.random() - 0.5) * a * 2, 1 - Math.random() * 11, 0.8 + Math.random() * 0.35);
    }
  }
  const k = reduceMotion ? 0.3 : Math.min(1, scroll / Math.max(1, document.documentElement.scrollHeight - H));
  U.uTime.value = time;
  camera.position.set(Math.sin(k * 1.6) * 1.4, 4.6 - k * 1.9, 8);
  camera.lookAt(0, -0.2, -4);
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);
})();
