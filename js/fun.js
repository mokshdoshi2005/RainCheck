// Playful extras for the guest pages. Purely visual: safe to edit or remove pieces.
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const POP = ['#ffe45c', '#ff8fc4', '#7ff0c0', '#b9a8ff', '#ff9d6c'];

// Headline whose letters drop in once. Screen readers get the plain sentence.
function bouncyTitle(text) {
  let n = 0;
  return h('h1', { class: 'bouncy', 'aria-label': text },
    text.split(' ').map((word) => [
      h('span', { class: 'word', 'aria-hidden': 'true' },
        [...word].map((letter) => h('span', { class: 'letter', style: `--i:${n++}` }, letter))),
      ' ',
    ]));
}

function countdown(iso) {
  if (!iso) return '';
  const day = (d) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  const days = Math.round((day(new Date(iso)) - day(new Date())) / 86400000);
  if (days < 0) return '';
  return days === 0 ? 'It’s today!' : days === 1 ? 'It’s tomorrow!' : `${days} days to go`;
}

function fillRibbon(node, title) {
  if (node.dataset.title === title) return;
  node.dataset.title = title;
  node.replaceChildren(...[0, 1].map(() =>
    h('span', {}, Array.from({ length: 6 }, () => `${title}  ✦  `).join(''))));
}

function avatar(name) {
  const words = name.trim().split(/\s+/);
  const initials = [words[0], words.length > 1 ? words[words.length - 1] : '']
    .map((w) => [...w][0] || '').join('').toUpperCase();
  const colour = POP[[...name].reduce((sum, c) => sum + c.codePointAt(0), 0) % POP.length];
  return h('span', { class: 'avatar', style: `background:${colour}`, 'aria-hidden': 'true' }, initials);
}

function stepper(input, name, disabled) {
  const button = (step, symbol, label) => h('button', {
    type: 'button', 'aria-label': `${label} ${name}`, disabled,
    onclick: () => {
      const next = (Number(input.value) || 1) + step;
      input.value = Math.min(Number(input.max), Math.max(1, next));
    },
  }, symbol);
  input.disabled = disabled;
  return h('div', { class: 'stepper' }, button(-1, '−', 'One fewer'), input, button(1, '+', 'One more'));
}

function confetti() {
  if (calm()) return;
  const layer = h('div', { class: 'confetti', 'aria-hidden': 'true' });
  for (let i = 0; i < 90; i++) {
    layer.append(h('i', {
      style: `left:${Math.random() * 100}%;background:${POP[i % POP.length]};` +
        `--drift:${Math.random() * 200 - 100}px;--spin:${Math.random() * 900 - 450}deg;` +
        `animation-delay:${Math.random() * 0.5}s;animation-duration:${1.6 + Math.random() * 1.4}s`,
    }));
  }
  document.body.append(layer);
  setTimeout(() => layer.remove(), 3800);
}
