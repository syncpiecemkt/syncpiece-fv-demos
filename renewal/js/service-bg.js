/* =========================================================
   サービス下層ページの背景：奥行きのある空間（three.js）
   - 奥の一点へ消えていく床と天井の線 ＋ 空間に浮かぶWEBサイトの画面（ワイヤーフレーム）＋ 漂う粒子
   - スクロールすると、空間の奥へ進んでいく。マウスを動かすと、少しだけ視点が動く
   - <canvas class="c-space" id="js-space"> があるページだけで動く
   ========================================================= */
(function () {
'use strict';
const canvas = document.getElementById('js-space');
if (!canvas || !window.THREE) return;

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const isSP = matchMedia('(max-width: 767px)').matches;

/* ---------- 調整用の設定 ---------- */
const SET = {
  depth: 46,                          // 空間の奥行き
  windows: isSP ? 8 : 12,             // 浮かぶ画面の数
  windowAlpha: isSP ? 0.09 : 0.12,     // 画面の線の濃さ
  windowFill: 0.3,                    // 画面の面の濃さ
  gridAlpha: isSP ? 0.11 : 0.13,      // 床・天井の線の濃さ
  dust: isSP ? 260 : 620,             // 粒子の数
  scroll: 0.0052,                     // スクロール 1px で進む距離
  drift: 0.22,                        // 何もしなくても進む速さ（1秒あたり）
};

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
} catch (e) { return; }               // WebGL が使えない環境では、CSS のグラデーションだけになる
renderer.setClearColor(0x000000, 0);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(52, 1, 0.1, 100);

const uTravel = { value: 0 };
const uPixel = { value: 1 };

/* ---------- 床と天井の線 ---------- */
const FLOOR_Y = 3.6, GRID_W = 30, ROW_GAP = 2;
(function () {
  const pos = [], move = [], SEG = 40;
  const line = (x0, y, z0, x1, z1, m) => {
    for (let k = 0; k < SEG; k++) {
      const a = k / SEG, b = (k + 1) / SEG;
      pos.push(x0 + (x1 - x0) * a, y, z0 + (z1 - z0) * a, x0 + (x1 - x0) * b, y, z0 + (z1 - z0) * b);
      move.push(m, m);
    }
  };
  [-FLOOR_Y, FLOOR_Y].forEach((y) => {
    for (let x = -GRID_W; x <= GRID_W; x += 2) line(x, y, 0, x, -SET.depth, 0);
    for (let z = 0; z < SET.depth; z += ROW_GAP) line(-GRID_W, y, -z, GRID_W, -z, 1);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aMove', new THREE.Float32BufferAttribute(move, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: { uTravel, uA: { value: SET.gridAlpha } },
    vertexShader: `
      attribute float aMove; uniform float uTravel, uA; varying float vA;
      void main() {
        vec3 p = position;
        p.z += aMove * mod(uTravel, ${ROW_GAP.toFixed(1)});
        float d = -p.z / ${SET.depth.toFixed(1)};
        // 奥は霧に消え、手前と左右の端もなだらかに消える
        vA = uA * (1.0 - smoothstep(0.25, 1.0, d)) * smoothstep(0.02, 0.16, d) * (1.0 - smoothstep(0.35, 1.0, abs(p.x) / ${GRID_W.toFixed(1)})) * (p.y > 0.0 ? 0.4 : 1.0);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: 'varying float vA; void main() { gl_FragColor = vec4(vec3(1.0), vA); }',
    transparent: true, depthWrite: false, depthTest: false,
  });
  const o = new THREE.LineSegments(g, m);
  o.frustumCulled = false;
  o.renderOrder = 0;
  scene.add(o);
})();

/* ---------- 漂う粒子 ---------- */
(function () {
  const pos = new Float32Array(SET.dust * 3);
  for (let i = 0; i < SET.dust; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 30;
    pos[i * 3 + 1] = (Math.random() - 0.5) * 8;
    pos[i * 3 + 2] = -Math.random() * SET.depth;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const m = new THREE.ShaderMaterial({
    uniforms: { uTravel, uPixel },
    vertexShader: `
      uniform float uTravel, uPixel; varying float vA;
      void main() {
        vec3 p = position;
        p.z = -mod(-p.z - uTravel, ${SET.depth.toFixed(1)});
        float d = -p.z / ${SET.depth.toFixed(1)};
        vA = 0.5 * (1.0 - smoothstep(0.3, 1.0, d)) * smoothstep(0.02, 0.12, d);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = uPixel * clamp(14.0 / max(0.1, -mv.z), 1.0, 3.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: 'varying float vA; void main() { gl_FragColor = vec4(vec3(1.0), vA); }',
    transparent: true, depthWrite: false, depthTest: false,
  });
  const o = new THREE.Points(g, m);
  o.frustumCulled = false;
  o.renderOrder = 1;
  scene.add(o);
})();

/* ---------- 浮かぶWEBサイトの画面（ワイヤーフレーム） ---------- */
// 画面の中身：3 種類のレイアウト（幅 w・高さ h の枠の中に、線を足していく）
function windowLines(w, h, type) {
  const p = [];
  const L = (x0, y0, x1, y1) => p.push(x0 - w / 2, h / 2 - y0, 0, x1 - w / 2, h / 2 - y1, 0);
  const R = (x, y, rw, rh) => { L(x, y, x + rw, y); L(x + rw, y, x + rw, y + rh); L(x + rw, y + rh, x, y + rh); L(x, y + rh, x, y); };
  const bar = h * 0.09, m = w * 0.07;
  R(0, 0, w, h);
  L(0, bar, w, bar);
  for (let i = 0; i < 3; i++) R(m * 0.5 + i * bar * 0.5, bar * 0.4, bar * 0.2, bar * 0.2);
  if (type === 0) {             // メインビジュアル ＋ 3 列
    R(m, bar + m, w - m * 2, h * 0.36);
    L(m * 1.8, bar + h * 0.22, w * 0.5, bar + h * 0.22);
    L(m * 1.8, bar + h * 0.28, w * 0.38, bar + h * 0.28);
    const cw = (w - m * 4) / 3;
    for (let i = 0; i < 3; i++) R(m + i * (cw + m), h * 0.66, cw, h * 0.24);
  } else if (type === 1) {      // 左に文章・右に画像
    for (let i = 0; i < 6; i++) L(m, h * (0.26 + i * 0.09), w * (i % 3 === 2 ? 0.32 : 0.46), h * (0.26 + i * 0.09));
    R(m, h * 0.8, w * 0.2, h * 0.08);
    R(w * 0.55, bar + m, w * 0.45 - m, h * 0.91 - m * 2);
    L(w * 0.55, h - m, w - m, bar + m);
  } else {                      // 商品が並ぶ一覧
    const cw = (w - m * 4) / 3, ch = h * 0.24;
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 3; c++) {
        const x = m + c * (cw + m), y = bar + m + r * (ch + h * 0.14);
        R(x, y, cw, ch);
        L(x, y + ch + h * 0.05, x + cw * 0.7, y + ch + h * 0.05);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  return g;
}
const lineGeos = [0, 1, 2].map((t) => windowLines(3.2, 2, t));
const planeGeo = new THREE.PlaneGeometry(3.2, 2);
const edgeGeo = (() => {        // 厚み（奥の枠と、四隅をつなぐ線）
  const g = new THREE.EdgesGeometry(new THREE.BoxGeometry(3.2, 2, 0.16));
  g.translate(0, 0, -0.081);
  return g;
})();
const rnd = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); }; // 毎回同じ並びにする
const windows = [];
for (let i = 0; i < SET.windows; i++) {
  const group = new THREE.Group();
  const base = { transparent: true, depthWrite: false, depthTest: false };
  const line = new THREE.LineBasicMaterial({ color: 0xffffff, ...base });
  const side = new THREE.LineBasicMaterial({ color: 0xffffff, ...base });
  const fill = new THREE.MeshBasicMaterial({ color: 0x232323, side: THREE.DoubleSide, ...base });
  const objs = [new THREE.LineSegments(edgeGeo, side), new THREE.Mesh(planeGeo, fill), new THREE.LineSegments(lineGeos[i % 3], line)];
  objs.forEach((o) => group.add(o));
  const dir = i % 2 ? 1 : -1;
  group.scale.setScalar(0.85 + rnd(i, 4) * 0.75);
  scene.add(group);
  windows.push({
    group, line, side, fill, objs,
    x: dir * (4.4 + rnd(i, 1) * 4.2),        // 画面の中央は空けて、文字の邪魔をしない
    y: (rnd(i, 2) - 0.5) * 5.2,
    z: (i / SET.windows) * SET.depth,
    ry: -dir * (0.35 + rnd(i, 3) * 0.4),     // 通り道のほうへ少し向ける
    ph: rnd(i, 5) * 6.28,
  });
}

/* ---------- サイズ ---------- */
let W = 0, H = 0;
function resize() {
  W = innerWidth;
  H = innerHeight;
  if (!W || !H) return;
  const dpr = Math.min(devicePixelRatio || 1, isSP ? 1.5 : 2);
  renderer.setPixelRatio(dpr);
  renderer.setSize(W, H, false);
  camera.aspect = W / H;
  camera.updateProjectionMatrix();
  uPixel.value = dpr;
}
resize();
addEventListener('resize', resize);

/* ---------- 視点 ---------- */
const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch' || !W || !H) return;
  pointer.tx = e.clientX / W - 0.5;
  pointer.ty = e.clientY / H - 0.5;
}, { passive: true });

/* ---------- 毎フレーム ---------- */
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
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
  const travel = (reduceMotion ? 0 : scroll * SET.scroll) + time * SET.drift;
  uTravel.value = travel;

  const spread = Math.min(1, 0.45 + (W / H) * 0.32); // 縦長の画面（スマホ）では、画面どうしを中央に寄せる
  windows.forEach((w) => {
    const d = (((w.z - travel) % SET.depth) + SET.depth) % SET.depth; // 視点からの距離。通り過ぎたら、また奥から出てくる
    w.group.position.set(w.x * spread, w.y + Math.sin(time * 0.35 + w.ph) * 0.14, -d);
    w.group.rotation.set(Math.sin(time * 0.22 + w.ph) * 0.06, w.ry + Math.sin(time * 0.18 + w.ph) * 0.08, 0);
    const a = (1 - smooth(SET.depth * 0.3, SET.depth * 0.95, d)) * smooth(1.5, 6, d);
    w.line.opacity = a * SET.windowAlpha;
    w.side.opacity = a * SET.windowAlpha * 0.5;
    w.fill.opacity = a * SET.windowFill;
    const order = 10 + Math.round((SET.depth - d) * 20) * 3;          // 奥から順に描く
    w.objs.forEach((o, k) => { o.renderOrder = order + k; });
  });

  camera.position.set(pointer.x * 0.9, -pointer.y * 0.5, 0);
  camera.rotation.set(-pointer.y * 0.04, -pointer.x * 0.06, 0);
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);
})();
