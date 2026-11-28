const MOTION = {
  tilt: 14,      // max degrees
  ease: 0.1,     // 0-1, lower is floatier
  reach: 1.6,    // how far past the ticket edge the mouse still steers
};

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text; // textContent: guest input can't inject HTML
  return node;
}

function createTicket(data) {
  const root = el('article', 'ticket');
  root.dataset.theme = data.theme || 'midnight';
  root.setAttribute('aria-label', `${data.title} ticket for ${data.name}`);
  const card = el('div', 'ticket__card');

  // Flat, clipped layers: artwork and light effects.
  const face = el('div', 'ticket__face');
  const art = el('div', 'ticket__art');
  if (data.image) art.style.backgroundImage = `url(${JSON.stringify(data.image)})`;
  face.append(art);
  ['holo', 'sparkle', 'glare'].forEach((name) => face.append(el('div', `ticket__${name}`)));
  face.setAttribute('aria-hidden', 'true');

  // Raised layers: these float above the face for parallax.
  const title = el('p', 'ticket__title', data.title);
  title.classList.toggle('is-long', data.title.length > 18);
  const info = el('div', 'ticket__info');
  const holder = el('div', 'ticket__holder');
  holder.append(el('p', 'ticket__name', data.name), el('p', 'ticket__company', data.company));
  info.append(el('p', 'ticket__date', data.date), holder, el('p', 'ticket__type', data.type));

  card.append(face, title, info);
  root.append(card);
  addMotion(root);
  return root;
}

function addMotion(root) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const clamp = (v) => Math.min(Math.max(v, -1), 1);
  const target = { x: 0, y: 0, a: 0 };
  const now = { x: 0, y: 0, a: 0 };
  let frame = null;
  let touching = false; // a finger on screen overrides phone tilt

  function tick() {
    let moving = false;
    for (const k in now) {
      now[k] += (target[k] - now[k]) * MOTION.ease;
      if (Math.abs(target[k] - now[k]) > 0.001) moving = true;
      else now[k] = target[k];
    }
    root.style.setProperty('--x', (now.x + 1) / 2);
    root.style.setProperty('--y', (now.y + 1) / 2);
    root.style.setProperty('--ry', `${now.x * MOTION.tilt}deg`);
    root.style.setProperty('--rx', `${-now.y * MOTION.tilt}deg`);
    root.style.setProperty('--active', now.a);
    frame = moving ? requestAnimationFrame(tick) : null;
  }
  const start = () => { if (frame === null) frame = requestAnimationFrame(tick); };

  function steer(e) {
    const r = root.getBoundingClientRect(); // root never rotates, so no jitter
    const x = (e.clientX - r.left - r.width / 2) / (r.width / 2);
    const y = (e.clientY - r.top - r.height / 2) / (r.height / 2);
    const near = Math.abs(x) <= MOTION.reach && Math.abs(y) <= MOTION.reach * 1.5;
    Object.assign(target, near ? { x: clamp(x), y: clamp(y), a: 1 } : { x: 0, y: 0, a: 0 });
    start();
  }
  const reset = () => { Object.assign(target, { x: 0, y: 0, a: 0 }); start(); };

  // Used by tilt.js: x and y run from -1 to 1.
  root.steerTo = (x, y) => {
    if (touching) return;
    Object.assign(target, { x: clamp(x), y: clamp(y), a: 1 });
    start();
  };
  addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') touching = true; });
  ['pointerup', 'pointercancel'].forEach((n) => addEventListener(n, () => { touching = false; }));

  addEventListener('pointermove', steer);
  addEventListener('pointerdown', steer);
  addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') reset(); });
  addEventListener('pointercancel', reset);
  document.documentElement.addEventListener('pointerleave', reset);
}
