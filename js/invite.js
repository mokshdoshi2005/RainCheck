// Invitee flow: unlock -> ticket + RSVP -> scroll for details.
(() => {
  const TOKEN = 'party.guest';
  const app = document.getElementById('app');
  let token = api.store.get(TOKEN);
  let data = null, snapshot = '', ticket = null, busy = false, timer = null;
  let requestId = 0;

  drawContours(document.getElementById('contours'));

  function setTheme(theme) {
    if (document.body.dataset.theme === theme) return;
    document.body.dataset.theme = theme;
    dispatchEvent(new Event('resize')); // repaint contour color
  }

  /* ---------- Page 1: unlock ---------- */
  function showUnlock(message = '') {
    clearInterval(timer);
    data = ticket = null; snapshot = '';
    setTheme('midnight');
    document.body.classList.remove('unlocked', 'docked');
    document.querySelector('.tilt-button')?.remove();
    const error = h('p', { class: 'error', role: 'alert' }, message);
    const button = h('button', { class: 'primary', type: 'submit' }, 'Open my invitation');
    const form = h('form', {
      class: 'pass',
      async onsubmit(e) {
        e.preventDefault();
        const f = new FormData(e.target);
        button.disabled = true; button.textContent = 'Checking the list…'; error.textContent = '';
        const fail = (text) => {
          error.textContent = text;
          form.classList.remove('shake'); void form.offsetWidth; form.classList.add('shake');
        };
        try {
          const res = await api.guest('guest_login', { p_name: f.get('name'), p_code: f.get('code') });
          if (res.error) { fail(res.error); return; }
          token = res.token;
          api.store.set(TOKEN, token);
          await refresh();
        } catch (err) { fail(err.message); }
        finally { button.disabled = false; button.textContent = 'Open my invitation'; }
      },
    },
      field('Full name', 'name', { required: true, autocomplete: 'name', maxLength: 100, placeholder: 'As your host would write it' }),
      field('Invite code', 'code', { required: true, autocomplete: 'off', autocapitalize: 'characters', spellcheck: false, maxLength: 20, placeholder: '8 characters' }),
      error, button);
    app.replaceChildren(h('main', { class: 'unlock' },
      h('div', { class: 'door' },
        bouncyTitle('Psst. You’re invited!'),
        h('p', { class: 'lead' }, 'Pop in your full name and invite code to see your ticket.'),
        form)));
  }

  function expired(err) {
    if (err.message !== 'SESSION_EXPIRED') return false;
    token = null; api.store.set(TOKEN, null);
    showUnlock('Please enter your name and code again.');
    return true;
  }

  async function refresh() {
    const id = ++requestId, used = token;
    try {
      const next = await api.guest('guest_load', { p_token: used });
      if (id !== requestId || used !== token) return; // a newer request or sign-out wins
      const json = JSON.stringify(next);
      if (json === snapshot) return;
      const first = !data;
      data = next; snapshot = json;
      if (first) showInvite(); else update();
    } catch (err) {
      if (id !== requestId || used !== token) return;
      if (!expired(err)) {
        if (data) toast(err.message);
        else showRetry(err.message);
      }
    }
  }

  function showRetry(message) {
    app.replaceChildren(h('main', { class: 'unlock' }, h('div', { class: 'panel' },
      h('p', {}, message), h('button', { class: 'primary', onclick: refresh }, 'Try again'))));
  }

  // Run a guest action, then reload. Blocks double taps.
  async function act(name, args, done) {
    if (busy) return;
    busy = true;
    document.body.classList.add('busy');
    let ok = false;
    try { await api.guest(name, { p_token: token, ...args }); ok = true; if (done) toast(done); }
    catch (err) { if (!expired(err)) toast(err.message); }
    finally {
      busy = false;
      document.body.classList.remove('busy');
      if (token) await refresh();
    }
    return ok;
  }

  /* ---------- Page 2: ticket + details ---------- */
  function showInvite() {
    document.body.classList.add('unlocked');
    app.replaceChildren(
      h('div', { class: 'dockbar', 'aria-hidden': 'true' }),
      h('div', { id: 'dock' }),
      h('header', { class: 'hero' },
        h('div', { class: 'greeting' }, h('h1', { id: 'hello' }), h('p', { id: 'countdown', class: 'sticker' })),
        h('div', { class: 'hero-actions' }, h('div', { id: 'rsvp' }),
          h('a', { href: '#details', class: 'scroll-hint', onclick: (e) => { e.preventDefault(); document.getElementById('details').scrollIntoView({ behavior: 'smooth' }); } }, 'Party details ↓'))),
      h('div', { class: 'ribbon', 'aria-hidden': 'true' }, h('div', { id: 'ribbon' })),
      h('main', { id: 'details' }),
      h('nav', { id: 'jump', class: 'jump', 'aria-label': 'Jump to section' }));
    update();
    scrollTo(0, 0);
    placeDock();
    timer = setInterval(() => { if (!document.hidden && !busy) refresh(); }, 30000);
  }

  function renderTicket() {
    const e = data.event;
    const next = createTicket({
      title: e.title,
      date: when(e.starts_at),
      name: data.me.name,
      company: e.host_name ? `Hosted by ${e.host_name}` : '',
      type: { yes: 'Confirmed', no: 'Declined', pending: "You're invited" }[data.me.status],
      theme: e.theme,
    });
    next.addEventListener('click', () => { if (scrollY > 40) scrollTo({ top: 0, behavior: 'smooth' }); });
    return next;
  }

  // The ticket is created once; later updates only change its text, so motion listeners aren't duplicated.
  function update() {
    setTheme(data.event.theme);
    const fresh = {
      title: data.event.title, date: when(data.event.starts_at), name: data.me.name,
      company: data.event.host_name ? `Hosted by ${data.event.host_name}` : '',
      type: { yes: 'Confirmed', no: 'Declined', pending: "You're invited" }[data.me.status],
    };
    if (!ticket) {
      ticket = renderTicket();
      document.getElementById('dock').append(ticket);
      addPhoneTilt(ticket);
    } else {
      for (const [k, v] of Object.entries(fresh)) ticket.querySelector(`.ticket__${k}`).textContent = v;
      ticket.dataset.theme = data.event.theme;
      ticket.setAttribute('aria-label', `${fresh.title} ticket for ${fresh.name}`);
      ticket.querySelector('.ticket__title').classList.toggle('is-long', fresh.title.length > 18);
    }
    renderRsvp();
    document.getElementById('hello').textContent = `Hey ${data.me.name.split(' ')[0]}!`;
    const left = countdown(data.event.starts_at);
    const sticker = document.getElementById('countdown');
    sticker.textContent = left; sticker.hidden = !left;
    fillRibbon(document.getElementById('ribbon'), data.event.title);
    placeDock(); // greeting or RSVP text may have changed height
    // Don't wipe something the guest is typing.
    const details = document.getElementById('details');
    if (details.contains(document.activeElement) && document.activeElement.matches('input, select')) {
      snapshot = ''; // render on a later refresh
    } else {
      details.replaceChildren(...[aboutSection(), guestsSection(), planSection(), pollsSection(), shopSection(),
        h('button', { class: 'link', onclick: signOut }, 'Not you? Sign out')].filter(Boolean));
      const names = { about: 'Details', crew: 'Guests', plan: 'Plan', polls: 'Polls', shop: 'Shop' };
      document.getElementById('jump').replaceChildren(...[...details.querySelectorAll('section')].map((s) => h('button', {
        type: 'button',
        onclick: () => s.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth' }),
      }, names[s.className.replace('block-', '')])));
    }
  }

  function renderRsvp() {
    const { status } = data.me;
    const closed = data.event.rsvp_by && new Date(data.event.rsvp_by) < new Date();
    const choice = (value, text) => h('button', {
      class: status === value ? 'primary' : '', 'aria-pressed': String(status === value), disabled: closed,
      onclick: () => {
        if (value === 'no' && !confirm('Decline the invitation? Unpaid orders, open-task claims and votes in open polls will be removed.')) return;
        act('guest_rsvp', { p_status: value }, value === 'yes' ? 'See you there!' : 'Your host will see that you can’t make it.')
          .then((ok) => { if (ok && value === 'yes' && status !== 'yes') confetti(); });
      },
    }, text);
    document.getElementById('rsvp').replaceChildren(
      h('p', {}, closed ? `RSVPs are closed. Your reply: ${STATUS[status]}.` :
        status === 'pending' ? 'Will you join us?' : `Your reply: ${STATUS[status]}. You can change it.`),
      h('div', { class: 'row center' }, choice('yes', 'RSVP: I’m going'), choice('no', 'Decline')));
  }

  const section = (tone, title, ...body) => h('section', { class: `block-${tone}` }, h('h2', {}, title), ...body);
  const empty = (text) => h('p', { class: 'muted' }, text);

  function aboutSection() {
    const e = data.event;
    const rows = [['When', when(e.starts_at)], ['Where', [e.venue, e.address].filter(Boolean).join(', ')],
      ['Dress code', e.dress_code], ['RSVP by', e.rsvp_by ? when(e.rsvp_by) : '']];
    const d = e.starts_at && new Date(e.starts_at);
    return section('about', 'The lowdown',
      d && h('div', { class: 'datestamp', 'aria-hidden': 'true' },
        h('span', {}, d.toLocaleDateString(undefined, { month: 'long' })), h('b', {}, String(d.getDate())),
        h('span', {}, d.toLocaleDateString(undefined, { weekday: 'long' }))),
      h('dl', {}, rows.filter(([, v]) => v).map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v)))),
      e.details && h('p', { class: 'pre' }, e.details),
      /^https:\/\//i.test(e.map_url) && h('a', { href: e.map_url, target: '_blank', rel: 'noopener noreferrer' }, 'Open map'));
  }

  function guestsSection() {
    const going = data.guests.filter((g) => g.status === 'yes').length;
    const order = { yes: 0, pending: 1, no: 2 };
    return section('crew', `Who's coming (${going} of ${data.guests.length})`,
      h('ul', { class: 'list' }, [...data.guests].sort((a, b) => order[a.status] - order[b.status]).map((g) => h('li', {},
        avatar(g.name),
        h('span', { class: 'who' }, g.name + (g.is_me ? ' (you)' : '')),
        h('span', { class: `badge ${g.status}` }, STATUS[g.status])))));
  }

  function planSection() {
    const declined = data.me.status === 'no';
    const groups = [['agenda', 'Agenda'], ['task', 'Tasks'], ['activity', 'Activities']];
    const blocks = groups.map(([kind, title]) => {
      const list = data.items.filter((i) => i.kind === kind);
      return list.length && [h('h3', {}, title), h('ul', { class: `list plan-${kind}` }, list.map((i) => h('li', {},
        h('div', {},
          h('strong', { class: i.done ? 'done' : '' }, [i.time_label, i.title].filter(Boolean).join(' · ')),
          i.notes && h('div', { class: 'muted' }, i.notes),
          i.assignee_name && h('div', { class: 'muted' }, `Taken by ${i.mine ? 'you' : i.assignee_name}`),
          i.done && h('div', { class: 'muted' }, 'Done')),
        kind === 'task' && !i.done && (i.mine || (!i.assignee_name && !declined)) &&
          h('button', { onclick: () => act('guest_claim', { p_item: i.id, p_claim: !i.mine }) }, i.mine ? 'Release' : 'I’ll do it'))))];
    }).filter(Boolean);
    return section('plan', 'The plan', blocks.length ? blocks.flat() : empty('Your host hasn’t added plans yet.'));
  }

  function pollsSection() {
    if (!data.polls.length) return null;
    const declined = data.me.status === 'no';
    return section('polls', 'Have your say', data.polls.map((p) => h('div', { class: 'block' },
      h('h3', {}, p.question + (p.closed ? ' (closed)' : '')),
      p.options.map((o) => {
        const total = p.options.reduce((sum, x) => sum + (x.votes || 0), 0);
        const share = o.votes === null || !total ? 0 : Math.round((o.votes / total) * 100);
        return h('button', {
        style: `--share:${share}%`,
        class: `option ${p.my_vote === o.id ? 'primary' : ''}`, 'aria-pressed': String(p.my_vote === o.id),
        disabled: p.closed || declined,
        onclick: () => act('guest_vote', { p_option: o.id }, 'Vote saved'),
      }, h('span', {}, (p.my_vote === o.id ? '✓ ' : '') + o.label), o.votes !== null && h('span', {}, `${o.votes} vote${o.votes === 1 ? '' : 's'}`));
      }))));
  }

  function shopSection() {
    if (!data.products.length && !data.orders.length) return null;
    const declined = data.me.status === 'no';
    const products = data.products.map((p) => {
      const soldOut = p.stock === 0;
      const qty = h('input', { type: 'number', min: 1, max: Math.min(20, p.stock ?? 20), value: 1, 'aria-label': `Quantity of ${p.name}` });
      return h('div', { class: 'card' },
        h('strong', {}, p.name), p.description && h('p', { class: 'muted' }, p.description),
        h('p', {}, money(p.price) + (p.stock === null ? '' : soldOut ? ' · Sold out' : ` · ${p.stock} left`)),
        h('div', { class: 'row' }, stepper(qty, p.name, declined || soldOut), h('button', {
          class: 'primary',
          disabled: declined || soldOut,
          onclick: () => { qty.blur(); act('guest_order', { p_product: p.id, p_qty: Number(qty.value) }, 'Order placed. Pay your host below.'); },
        }, 'Order')));
    });
    return section('shop', 'Party shop',
      declined && empty('RSVP “going” to place orders.'),
      products.length ? h('div', { class: 'grid' }, products) : empty('Nothing is on sale right now.'),
      data.orders.length ? [h('h3', {}, 'Your orders'), data.orders.map(orderRow)] : null);
  }

  function orderRow(o) {
    const e = data.event, total = o.qty * o.unit_price;
    const labels = { placed: 'Payment due', reported: 'Waiting for host to confirm', paid: 'Paid', cancelled: 'Cancelled' };
    const ref = h('input', { placeholder: 'UPI reference / UTR', maxLength: 60, 'aria-label': 'Payment reference' });
    const upi = 'upi://pay?' + new URLSearchParams({
      pa: e.upi_id, pn: e.payee_name || e.host_name, am: total.toFixed(2), cu: 'INR', tn: `${o.qty} x ${o.product_name}`.slice(0, 60),
    }).toString().replace(/\+/g, '%20');
    return h('div', { class: 'card' },
      h('div', { class: 'row between' }, h('strong', {}, `${o.qty} × ${o.product_name}`), h('span', {}, money(total))),
      h('p', { class: 'muted' }, labels[o.status]),
      o.status === 'placed' && [
        e.upi_id
          ? h('div', { class: 'row' }, h('span', {}, `UPI: ${e.upi_id}${e.payee_name ? ` (${e.payee_name})` : ''}`),
              h('button', { onclick: () => copy(e.upi_id) }, 'Copy'), h('a', { class: 'button', href: upi }, 'Open UPI app'))
          : h('p', {}, 'Ask your host how to pay.'),
        h('div', { class: 'row' }, ref,
          h('button', { class: 'primary', onclick: () => { const v = ref.value; ref.blur(); act('guest_order_action', { p_order: o.id, p_action: 'paid', p_ref: v }, 'Sent to your host'); } }, 'I’ve paid'),
          h('button', { onclick: () => confirm('Cancel this order? Don’t cancel if you have already paid.') && act('guest_order_action', { p_order: o.id, p_action: 'cancel' }) }, 'Cancel order'))]);
  }

  async function signOut() {
    const old = token;
    token = null; api.store.set(TOKEN, null);
    showUnlock();
    try { await api.guest('guest_logout', { p_token: old }); } catch {}
  }

  /* ---------- Shrink the ticket into a top bar while scrolling ---------- */
  function placeDock() {
    const dock = document.getElementById('dock');
    if (!dock) return;
    const hgt = dock.offsetHeight, wid = dock.offsetWidth, vh = innerHeight;
    const actions = document.querySelector('.hero-actions').offsetHeight;
    const greet = document.querySelector('.greeting').offsetHeight;
    const startY = greet + Math.max(8, (vh - greet - actions - hgt) / 2);
    // On short screens the first screen grows so nothing overlaps.
    document.querySelector('.hero').style.minHeight = `${Math.max(vh, greet + hgt + actions + 16)}px`;
    const mini = Math.min(1, 240 / wid, 84 / hgt);
    const p = Math.min(Math.max(scrollY / (vh * 0.6), 0), 1);
    const ease = p * p * (3 - 2 * p);
    dock.style.transform = `translate(-50%, ${startY + (8 - startY) * ease}px) scale(${1 + (mini - 1) * ease})`;
    document.documentElement.style.setProperty('--dock', ease);
    document.body.classList.toggle('docked', p > 0.5);
  }
  addEventListener('scroll', placeDock, { passive: true });
  addEventListener('resize', placeDock);
  document.fonts?.ready.then(placeDock);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && data && !busy) refresh(); });

  if (token) refresh(); else showUnlock();
})();
