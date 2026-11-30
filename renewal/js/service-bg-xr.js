/* =========================================================
   XR&EXPERIENCE の背景：光の入り口が、奥へ何枚も重なる空間（three.js）
   - 枠の向こうにまた枠があり、いちばん奥から静かに光が漏れてくる
   - 視点は動かない（回ったり、前へ進んだりしない）。光だけが、奥から手前へゆっくり伝わる
   - マウスを動かすと、奥の枠ほどわずかにずれて、奥行きが感じられる
   - <canvas class="c-space" id="js-space-xr"> があるページだけで動く
   （点群の部屋を見渡す前の案は、service-bg-xr-room.js に残してある）
   ========================================================= */
(function () {
'use strict';
const canvas = document.getElementById('js-space-xr');
if (!canvas || !window.THREE) return;

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const isSP = matchMedia('(max-width: 767px)').matches;

/* ---------- 調整用の設定 ---------- */
const SET = {
  light: 1,          // 全体の明るさ
  wave: 0.05,        // 奥から手前へ伝わる光の強さ
  waveSec: 11,       // 光が伝わる間隔（秒）
  parallax: 0.05,    // マウスで奥の枠がずれる量
  shift: 0.16,       // スクロールで奥の枠が上下にずれる量（ページ全体で）
};

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
} catch (e) { return; } // WebGL が使えない環境では、CSS のグラデーションだけになる

const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const U = {
  uRes: { value: new THREE.Vector2(1, 1) },
  uPix: { value: 1 },
  uTime: { value: 0 },
  uShift: { value: new THREE.Vector2(0, 0) },
  uLight: { value: SET.light },
  uWave: { value: 0 },
  uWaveA: { value: reduceMotion ? 0 : SET.wave },
};
scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
  uniforms: U,
  vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `
    precision highp float;
    uniform vec2 uRes, uShift;
    uniform float uPix, uTime, uLight, uWave, uWaveA;
    const int N = 7;   // 枠の数
    float box(vec2 p, vec2 h, float r) { vec2 q = abs(p) - h + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
    float noise(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
    void main() {
      float asp = uRes.x / uRes.y;
      vec2 p = (gl_FragCoord.xy / uRes - 0.5) * vec2(asp, 1.0);
      float px = uPix / uRes.y;                                  // 1px の大きさ
      // いちばん手前の壁
      float c = 0.095 - 0.04 * length(p / vec2(asp, 1.0));
      float s = 0.9;
      for (int i = 0; i < N; i++) {
        float f = float(i) + 1.0, k = f / float(N);
        vec2 o = uShift * k;                                     // 奥ほど大きくずれる
        // 奥の枠ほど、光のゆらぎで影の向きがわずかに変わる
        vec2 ld = vec2(0.5 + 0.2 * sin(uTime * 0.16 + f), -0.8) * 0.055 * s;
        vec2 h = vec2(asp, 1.0) * 0.5 * s;
        float r = 0.045 * s;
        float d = box(p - o, h, r);
        float lit = exp(-pow(f - uWave, 2.0) * 0.55) * uWaveA;   // 奥から手前へ伝わる光
        // 枠の手前側：奥から漏れた光が、縁のまわりの壁をほのかに照らす
        if (d > 0.0) {
          c += (0.03 + lit * 0.9) * exp(-d / (0.06 * s)) * (0.4 + 0.6 * k);
        }
        // 枠の中：一段奥の壁。手前の枠が、上と左から影を落とす
        float wall = 0.07 + 0.14 * k * k + lit * 0.5;
        float sh = box(p - o - ld, h, r);
        float shade = smoothstep(-0.005 * s, -0.12 * s, sh);
        float grad = 0.8 + 0.35 * clamp((p.y - o.y) / (h.y * 2.0) + 0.5, 0.0, 1.0);
        float inner = wall * grad * mix(0.3, 1.0, shade);
        c = mix(c, inner, smoothstep(px, -px, d));
        // 縁の細い光（右下の縁ほど明るい＝厚みに見える）
        vec2 n = normalize((p - o) / h + 1e-4);
        float edge = smoothstep(px * 1.6, 0.0, abs(d));
        c += edge * (0.07 + 0.1 * k + lit) * (0.35 + 0.65 * smoothstep(-0.6, 0.9, dot(n, vec2(0.6, -0.8))));
        s *= 0.735;
      }
      // いちばん奥の光
      vec2 q = (p - uShift) / (vec2(asp, 1.0) * 0.5 * s / 0.735);
      c += 0.1 * exp(-dot(q, q) * 0.35) * smoothstep(1.02, 0.95, max(abs(q.x), abs(q.y)));
      c *= uLight;
      c += (noise(gl_FragCoord.xy) - 0.5) / 160.0;               // 暗いグラデーションの縞を防ぐ
      gl_FragColor = vec4(vec3(c), 1.0);
    }`,
  depthTest: false, depthWrite: false,
})));

/* ---------- サイズ ---------- */
let W = 0, H = 0;
function resize() {
  W = innerWidth;
  H = innerHeight;
  if (!W || !H) return;
  const dpr = Math.min(devicePixelRatio || 1, 1.5);
  renderer.setPixelRatio(dpr);
  renderer.setSize(W, H, false);
  U.uRes.value.set(W * dpr, H * dpr);
  U.uPix.value = dpr;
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
    scroll += (scrollY - scroll) * 0.06;
    pointer.x += (pointer.tx - pointer.x) * 0.03;
    pointer.y += (pointer.ty - pointer.y) * 0.03;
  }
  const max = Math.max(1, document.documentElement.scrollHeight - H);
  const k = reduceMotion ? 0.5 : scroll / max;
  U.uTime.value = time;
  U.uWave.value = 11 - ((time % SET.waveSec) / SET.waveSec) * 16; // 奥（7枚目）の向こうから、手前を通り過ぎるまで
  U.uShift.value.set(-pointer.x * SET.parallax * 2, pointer.y * SET.parallax + (k - 0.5) * SET.shift * (isSP ? 0.6 : 1));
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);
})();
