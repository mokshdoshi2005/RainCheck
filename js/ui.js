// Tiny DOM helpers. Text is always inserted as text, never as HTML.
function h(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k === 'class') node.className = v;
    else if (k in node && k !== 'list') node[k] = v;
    else node.setAttribute(k, v);
  }
  node.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}

function toast(message) {
  let box = document.querySelector('.toast');
  if (!box) document.body.append((box = h('div', { class: 'toast', role: 'status' })));
  box.textContent = message;
  box.classList.add('show');
  clearTimeout(box.timer);
  box.timer = setTimeout(() => box.classList.remove('show'), 4000);
}

const money = (n) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(n);
const when = (iso) => iso
  ? new Date(iso).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })
  : 'Date to be announced';
const STATUS = { yes: 'Going', no: 'Not going', pending: 'No reply yet' };

async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast('Copied'); }
  catch { prompt('Copy this:', text); }
}

// Form field with a visible label.
function field(label, name, props = {}) {
  const { tag = 'input', options, ...rest } = props;
  const input = h(tag, { name, ...rest },
    (options || []).map(([value, text]) => h('option', { value }, text)));
  if (options && rest.value !== undefined) input.value = rest.value;
  return h('label', { class: 'field' }, h('span', {}, label), input);
}

// "Random" theme: one new base hue per page load; themes.css derives the rest from it.
document.documentElement.style.setProperty('--h', Math.floor(Math.random() * 360));
// iOS only shows :active (press feedback) when a touch listener exists.
document.addEventListener('touchstart', () => {}, { passive: true });
