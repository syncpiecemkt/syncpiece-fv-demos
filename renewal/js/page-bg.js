/* =========================================================
   WORKS（一覧・詳細）の背景：大きくうねる線の束
   - TOP の 07 CONTACT と同じ、何十本もの細い線でできたリボンが、画面を横切ってゆっくりうねる
   - スクロールすると、少しだけ遅れて上へ流れ、うねり方も変わる（奥行きの差が出る）
   - <canvas class="c-space" id="js-page-bg"> があるページだけで動く
   ========================================================= */
(function () {
'use strict';
const canvas = document.getElementById('js-page-bg');
const ctx = canvas && canvas.getContext('2d');
if (!ctx) return;

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const isSP = matchMedia('(max-width: 767px)').matches;

/* ---------- 調整用の設定 ---------- */
const SET = {
  alpha: isSP ? 0.16 : 0.2,   // 線の濃さ
  lines: isSP ? 20 : 30,      // リボン 1 本の線の数
  seg: isSP ? 60 : 110,       // 線のなめらかさ
  speed: 0.16,                // うねる速さ
  scroll: 0.00055,            // スクロールでうねり方が変わる量
  drift: 0.12,                // スクロールで上へ流れる量（1 で中身と同じ速さ）
};
/* リボン：y＝縦の位置（画面の高さに対する割合） / h＝うねりの大きさ / w＝幅 / ph＝形のずれ / a＝濃さ */
const RIBBONS = [
  { y: 0.36, h: 0.3, w: 0.62, ph: 0.4, a: 1 },
  { y: 0.82, h: 0.26, w: 0.46, ph: 3.1, a: 0.6 },
];

let W = 0, H = 0, dpr = 1, lastW = 0;
function resize() {
  // スマホでアドレスバーが出入りしたときの、高さだけの変化では作り直さない
  if (isSP && innerWidth === lastW) return;
  lastW = innerWidth;
  W = innerWidth;
  H = innerHeight;
  dpr = Math.min(devicePixelRatio || 1, 1.5);
  canvas.width = W * dpr;
  canvas.height = H * dpr;
}
resize();
addEventListener('resize', resize);

let scroll = scrollY, last = performance.now(), time = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  if (!reduceMotion) {
    time += dt;
    scroll += (scrollY - scroll) * 0.08;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 0.8;
  const t = time * SET.speed, s = scroll * SET.scroll;
  const span = isSP ? W * 2 : W * 1.1;        // スマホは横に引き伸ばして、線が詰まりすぎないように
  for (const r of RIBBONS) {
    for (let j = 0; j < SET.lines; j++) {
      const v = j / (SET.lines - 1) - 0.5;
      ctx.globalAlpha = SET.alpha * r.a * (1 - Math.abs(v) * 1.1); // 束の端ほど薄く
      ctx.beginPath();
      for (let i = 0; i <= SET.seg; i++) {
        const u = i / SET.seg, k = u * 6.2832;
        const cy = Math.sin(k * 0.85 + t + r.ph + s) * r.h * 0.62 + Math.sin(k * 0.45 - t * 0.6 + r.ph * 1.7) * r.h * 0.38;
        const tw = k * 0.8 + t * 0.7 + r.ph * 0.6 + s * 1.4;
        const wd = r.w * (0.7 + 0.3 * Math.sin(k * 0.7 + t * 0.4 + r.ph));
        const x = (u - 0.5) * span + W / 2 + v * wd * H * 0.25 * Math.sin(tw);
        const y = (r.y + cy + v * wd * Math.cos(tw)) * H - Math.min(scroll * SET.drift, H * 0.5);
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.stroke();
    }
  }
}
requestAnimationFrame(frame);
})();
