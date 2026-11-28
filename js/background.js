// Animated contour lines: 3D value noise (x, y, time) traced with marching squares.
// Colors come from --bg-line in themes.css.
const CONTOUR = {
  cell: 10,     // px; smaller is smoother but slower
  scale: 260,   // px; size of the shapes
  levels: 14,   // more = more lines
  morph: 0.07,  // how fast shapes change
  drift: 6,     // px per second of sideways movement
  fps: 30,
};

function drawContours(canvas) {
  const seed = Math.floor(Math.random() * 2 ** 31); // new landscape on every load
  const angle = Math.random() * Math.PI * 2;        // new drift direction too
  const ctx = canvas.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const hash = (x, y, z) => {
    let n = seed ^ Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177);
    n = Math.imul(n ^ (n >>> 13), 1103515245);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const smooth = (t) => t * t * (3 - 2 * t);
  const mix = (a, b, t) => a + (b - a) * t;
  const noise = (x, y, z) => {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const u = smooth(x - xi), v = smooth(y - yi);
    const plane = (k) => mix(
      mix(hash(xi, yi, k), hash(xi + 1, yi, k), u),
      mix(hash(xi, yi + 1, k), hash(xi + 1, yi + 1, k), u), v);
    return mix(plane(zi), plane(zi + 1), smooth(z - zi));
  };

  let w, h, cols, rows, field, color, seconds = 0;

  function resize() {
    const d = Math.min(devicePixelRatio || 1, 2);
    w = innerWidth; h = innerHeight;
    canvas.width = w * d; canvas.height = h * d;
    ctx.setTransform(d, 0, 0, d, 0, 0);
    cols = Math.ceil(w / CONTOUR.cell) + 1;
    rows = Math.ceil(h / CONTOUR.cell) + 1;
    field = new Float32Array(cols * rows);
    color = getComputedStyle(document.body).getPropertyValue('--bg-line').trim();
    paint();
  }

  function paint() {
    const c = CONTOUR.cell, s = CONTOUR.scale;
    const dx = Math.cos(angle) * CONTOUR.drift * seconds;
    const dy = Math.sin(angle) * CONTOUR.drift * seconds;
    const z = seconds * CONTOUR.morph;
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const x = (i * c + dx) / s, y = (j * c + dy) / s;
        field[j * cols + i] = noise(x, y, z) * 0.8 + noise(x * 2.1, y * 2.1, z + 17) * 0.2;
      }
    }

    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = color;
    for (let l = 1; l < CONTOUR.levels; l++) {
      const level = l / CONTOUR.levels;
      ctx.lineWidth = l % 4 === 0 ? 1.8 : 0.8;
      ctx.beginPath();
      for (let j = 0; j < rows - 1; j++) {
        for (let i = 0; i < cols - 1; i++) {
          const k = j * cols + i;
          const v = [field[k], field[k + 1], field[k + cols + 1], field[k + cols]];
          const above = v.map((n) => n >= level);
          if (above[0] === above[1] && above[1] === above[2] && above[2] === above[3]) continue;
          const corner = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
          const pts = [];
          for (let e = 0; e < 4; e++) {
            const f = (e + 1) % 4;
            if (above[e] === above[f]) continue;
            const t = (level - v[e]) / (v[f] - v[e]);
            pts.push([mix(corner[e][0], corner[f][0], t) * c,
                      mix(corner[e][1], corner[f][1], t) * c]);
          }
          // Saddle (4 crossings): the cell's average picks the pairing, which limits flicker.
          if (pts.length === 4 && ((v[0] + v[1] + v[2] + v[3]) / 4 >= level) !== above[0]) {
            pts.unshift(pts.pop());
          }
          for (let p = 0; p < pts.length; p += 2) {
            ctx.moveTo(...pts[p]);
            ctx.lineTo(...pts[p + 1]);
          }
        }
      }
      ctx.stroke();
    }
  }

  addEventListener('resize', resize);
  resize();
  if (still) return; // reduced motion: random but static

  let last = performance.now();
  requestAnimationFrame(function loop(time) {
    const elapsed = time - last;
    if (elapsed >= 1000 / CONTOUR.fps - 1) {
      seconds += Math.min(elapsed, 100) / 1000; // no jump after a hidden tab
      last = time;
      paint();
    }
    requestAnimationFrame(loop);
  });
}
