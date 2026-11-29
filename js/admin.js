// Host panel. Every call is checked again on the server (require_host).
(() => {
  const app = document.getElementById('app');
  const TABS = ['Invitation', 'Guests', 'Agenda & tasks', 'Polls', 'Shop'];
  let data = null, tab = 'Invitation', draft = null, busy = false;
  const inviteLink = new URL('index.html', location.href).href.split(/[?#]/)[0];

  function showLogin(message = '') {
    data = draft = null;
    const error = h('p', { class: 'error', role: 'alert' }, message);
    app.replaceChildren(h('main', { class: 'unlock' }, h('form', {
      class: 'panel',
      async onsubmit(e) {
        e.preventDefault();
        const f = new FormData(e.target);
        try { await api.signIn(f.get('email'), f.get('password')); await load(); }
        catch (err) { api.signOut(); error.textContent = err.message; }
      },
    }, h('h1', {}, 'Host sign in'),
      field('Email', 'email', { type: 'email', required: true, autocomplete: 'username' }),
      field('Password', 'password', { type: 'password', required: true, autocomplete: 'current-password' }),
      error, h('button', { class: 'primary' }, 'Sign in'))));
  }

  async function load() {
    data = await api.host('host_load');
    render();
  }

  // Save something, reload, redraw. Returns true on success.
  async function act(name, args, message = 'Saved') {
    if (busy) return false;
    busy = true;
    try { await api.host(name, args); await load(); toast(message); return true; }
    catch (err) {
      if (err.status === 401) { api.signOut(); showLogin('Please sign in again.'); }
      else toast(err.message);
      return false;
    } finally { busy = false; }
  }

  const formData = (form) => Object.fromEntries(new FormData(form));
  const submit = (fn) => async (e) => { e.preventDefault(); const form = e.target; if (await fn(formData(form), form)) form.reset(); };
  const remove = (kind, id, what) => h('button', {
    class: 'danger',
    onclick: () => confirm(`Delete ${what}? This cannot be undone.`) && act('host_delete', { p_kind: kind, p_id: id }, 'Deleted'),
  }, 'Delete');

  function render() {
    const view = { Invitation: invitationTab, Guests: guestsTab, 'Agenda & tasks': planTab, Polls: pollsTab, Shop: shopTab }[tab];
    app.replaceChildren(h('div', { class: 'admin-wrap' },
      h('header', { class: 'bar' }, h('h1', {}, 'Host panel'),
        h('div', { class: 'row' },
          h('button', { onclick: () => act('host_load', {}, 'Refreshed') }, 'Refresh'),
          h('button', { onclick: () => { api.signOut(); showLogin(); } }, 'Sign out'))),
      h('nav', { class: 'tabs', role: 'tablist' }, TABS.map((t) => h('button', {
        role: 'tab', 'aria-selected': String(t === tab), onclick: () => { tab = t; render(); },
      }, t))),
      h('main', { class: 'content' }, view())));
  }

  /* ---------- 1. Create invitation ---------- */
  const toLocal = (iso) => {
    if (!iso) return '';
    const d = new Date(iso);
    return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  };

  function invitationTab() {
    // Unsaved edits are kept in `draft` while you switch tabs.
    const e = draft || { ...data.event, starts_at: toLocal(data.event.starts_at), rsvp_by: toLocal(data.event.rsvp_by) };
    const preview = h('div', { class: 'preview' });
    const drawPreview = (v) => preview.replaceChildren(createTicket({
      title: v.title || 'My Party', date: when(v.starts_at), name: 'Guest Name',
      company: v.host_name ? `Hosted by ${v.host_name}` : '', type: "You're invited", theme: v.theme,
    }));
    drawPreview(e);
    const text = (label, name, extra = {}) => field(label, name, { value: e[name] ?? '', maxLength: 200, ...extra });
    const published = h('input', { type: 'checkbox', name: 'published', checked: !!e.published });
    const read = (form) => ({ ...formData(form), published: published.checked });

    return [h('h2', {}, 'Invitation'), preview,
      h('form', {
        class: 'form-grid',
        oninput(ev) { draft = read(ev.currentTarget); drawPreview(draft); },
        async onsubmit(ev) {
          ev.preventDefault();
          const v = read(ev.target);
          if (v.map_url && !/^https:\/\//i.test(v.map_url)) return toast('The map link must start with https://');
          const iso = (s) => (s ? new Date(s).toISOString() : '');
          draft = null; // so the redraw shows what the server saved
          if (!(await act('host_save_event', { p: { ...v, starts_at: iso(v.starts_at), rsvp_by: iso(v.rsvp_by) } }, 'Invitation saved'))) draft = v;
        },
      },
        text('Party title', 'title', { required: true, maxLength: 60 }), text('Hosted by', 'host_name', { maxLength: 60 }),
        text('Starts', 'starts_at', { type: 'datetime-local' }), text('RSVP deadline', 'rsvp_by', { type: 'datetime-local' }),
        text('Venue', 'venue'), text('Address', 'address'),
        text('Map link (https://)', 'map_url', { maxLength: 500 }), text('Dress code', 'dress_code'),
        field('Ticket theme', 'theme', { tag: 'select', value: e.theme, options: [['midnight', 'Midnight'], ['sunset', 'Sunset'], ['paper', 'Paper'], ['random', 'Random (new colours on each load)']] }),
        text('Your UPI ID (for shop payments)', 'upi_id'), text('UPI payee name', 'payee_name'),
        h('div', { class: 'wide' }, field('Other details', 'details', { tag: 'textarea', rows: 5, value: e.details, maxLength: 3000 })),
        h('label', { class: 'check wide' }, published, 'Published: invited guests can open it'),
        h('button', { class: 'primary wide' }, 'Save invitation'))];
  }

  /* ---------- 2. Guest list + sharing ---------- */
  const message = (g) => `Hi ${g.full_name}! You're invited to ${data.event.title}.\n\nOpen: ${inviteLink}\nName: ${g.full_name}\nInvite code: ${g.code}`;

  function guestsTab() {
    const count = (s) => data.guests.filter((g) => g.status === s).length;
    return [h('h2', {}, 'Guest list'),
      !data.event.published && h('p', { class: 'error' }, 'Not published yet. Guests can’t open it until you publish on the Invitation tab.'),
      h('dl', { class: 'stats' }, [['yes', 'Going'], ['no', 'Not going'], ['pending', 'Waiting']].map(([key, label]) =>
        h('div', {}, h('dt', {}, label), h('dd', {}, String(count(key)))))),
      h('div', { class: 'row' }, h('input', { readOnly: true, value: inviteLink, 'aria-label': 'Invite link' }),
        h('button', { onclick: () => copy(inviteLink) }, 'Copy link'),
        navigator.share && h('button', { onclick: () => navigator.share({ title: data.event.title, url: inviteLink }).catch(() => {}) }, 'Share')),
      h('form', { onsubmit: submit(({ names }) => act('host_add_guests', { p_names: names.split('\n') }, 'Guest list updated. Duplicate names are skipped.')) },
        h('div', { class: 'row' }, field('Add guests (one full name per line)', 'names', { tag: 'textarea', rows: 4, required: true, cols: 40 })),
        h('button', { class: 'primary' }, 'Add guests')),
      h('ul', { class: 'list' }, data.guests.map((g) => h('li', {},
        h('div', {}, h('strong', {}, g.full_name), ' ', h('span', { class: `badge ${g.status}` }, STATUS[g.status]),
          h('div', { class: 'muted' }, `Code: ${g.code}`),
          h('div', { class: 'row' },
            h('button', { onclick: () => copy(message(g)) }, 'Copy invite'),
            h('a', { class: 'button', target: '_blank', rel: 'noopener noreferrer', href: `https://wa.me/?text=${encodeURIComponent(message(g))}` }, 'WhatsApp'),
            h('button', { onclick: () => confirm('Make a new code? The old one stops working and this guest is signed out.') && act('host_reset_code', { p_id: g.id }, 'New code created') }, 'New code'),
            remove('guest', g.id, `${g.full_name}, with their votes and orders`))))))];
  }

  /* ---------- 3. Agenda, tasks, activities ---------- */
  function planTab() {
    const name = (id) => data.guests.find((g) => g.id === id)?.full_name;
    return [h('h2', {}, 'Agenda, tasks & activities'),
      h('form', { class: 'form-grid', onsubmit: submit((v) => act('host_add_item', { p: v }, 'Added')) },
        field('Type', 'kind', { tag: 'select', options: [['agenda', 'Agenda'], ['task', 'Task'], ['activity', 'Activity']] }),
        field('Title', 'title', { required: true, maxLength: 120 }),
        field('Time (optional)', 'time_label', { placeholder: '7:30 PM', maxLength: 40 }),
        field('Assign to (tasks; or leave open)', 'assignee', { tag: 'select', options: [['', 'Open to volunteers'], ...data.guests.filter((g) => g.status !== 'no').map((g) => [g.id, g.full_name])] }),
        h('div', { class: 'wide' }, field('Notes', 'notes', { maxLength: 500 })),
        h('button', { class: 'primary wide' }, 'Add to plan')),
      h('ul', { class: 'list' }, data.items.map((i) => h('li', {},
        h('div', {}, h('strong', { class: i.done ? 'done' : '' }, [i.time_label, i.title].filter(Boolean).join(' · ')),
          h('div', { class: 'muted' }, [i.kind, name(i.assignee), i.notes].filter(Boolean).join(' · '))),
        h('div', { class: 'row' }, h('button', { onclick: () => act('host_toggle_item', { p_id: i.id }) }, i.done ? 'Reopen' : 'Done'), remove('item', i.id, i.title)))))];
  }

  /* ---------- 4. Polls ---------- */
  function pollsTab() {
    return [h('h2', {}, 'Polls'),
      h('form', { class: 'form-grid', onsubmit: submit((v) => act('host_add_poll', { p_question: v.question, p_options: v.options.split('\n') }, 'Poll created')) },
        h('div', { class: 'wide' }, field('Question', 'question', { required: true, maxLength: 200 })),
        h('div', { class: 'wide' }, field('Options (one per line, at least two)', 'options', { tag: 'textarea', rows: 4, required: true })),
        h('button', { class: 'primary wide' }, 'Create poll')),
      data.polls.map((p) => h('div', { class: 'card' }, h('strong', {}, p.question + (p.closed ? ' (closed)' : '')),
        h('ul', { class: 'list' }, p.options.map((o) => h('li', {}, h('span', {}, o.label), h('span', {}, String(o.votes))))),
        h('div', { class: 'row' }, h('button', { onclick: () => act('host_toggle_poll', { p_id: p.id }) }, p.closed ? 'Reopen' : 'Close voting'), remove('poll', p.id, 'this poll'))))];
  }

  /* ---------- 5. Shop + orders ---------- */
  function shopTab() {
    const paid = data.orders.filter((o) => o.status === 'paid').reduce((s, o) => s + o.qty * o.unit_price, 0);
    const setOrder = (o, status, label, ask) => h('button', {
      onclick: () => confirm(ask) && act('host_set_order', { p_id: o.id, p_status: status }, 'Order updated'),
    }, label);
    return [h('h2', {}, 'Shop'),
      !data.event.upi_id && h('p', { class: 'muted' }, 'Add your UPI ID on the Invitation tab so guests know where to pay.'),
      h('form', { class: 'form-grid', onsubmit: submit((v) => act('host_save_product', { p: v }, 'Item added')) },
        field('Item name', 'name', { required: true, maxLength: 100 }),
        field('Price (₹)', 'price', { type: 'number', min: 0, step: '0.01', required: true }),
        field('Stock (blank = unlimited)', 'stock', { type: 'number', min: 0, step: 1 }),
        field('Description', 'description', { maxLength: 300 }),
        h('button', { class: 'primary wide' }, 'Add item')),
      h('ul', { class: 'list' }, data.products.map((p) => h('li', {},
        h('div', {}, h('strong', {}, p.name), h('div', { class: 'muted' }, `${money(p.price)} · stock: ${p.stock ?? 'unlimited'}${p.active ? '' : ' · hidden'}`)),
        h('div', { class: 'row' }, h('button', { onclick: () => act('host_save_product', { p: { id: p.id, active: !p.active } }) }, p.active ? 'Hide' : 'Show'), remove('product', p.id, p.name))))),
      h('h3', {}, `Orders · ${money(paid)} confirmed paid`),
      h('p', { class: 'muted' }, 'A guest saying “I’ve paid” is not proof. Check your bank or UPI app before confirming.'),
      !data.orders.length && h('p', { class: 'muted' }, 'No orders yet.'),
      h('ul', { class: 'list' }, data.orders.map((o) => h('li', {},
        h('div', {}, h('strong', {}, `${o.guest_name}: ${o.qty} × ${o.product_name}`),
          h('div', { class: 'muted' }, `${money(o.qty * o.unit_price)} · ${{ placed: 'unpaid', reported: 'says paid, check it', paid: 'paid', cancelled: 'cancelled' }[o.status]}${o.payment_ref ? ` · ref ${o.payment_ref}` : ''}`)),
        o.status !== 'cancelled' && h('div', { class: 'row' },
          o.status !== 'paid' && setOrder(o, 'paid', 'Confirm paid', 'Have you seen this money in your account?'),
          o.status !== 'placed' && setOrder(o, 'placed', 'Mark unpaid', 'Move this order back to unpaid?'),
          setOrder(o, 'cancelled', 'Cancel', 'Cancel this order? Refund the guest yourself if they already paid.')))))];
  }

  if (api.isHost()) load().catch((e) => showLogin(e.message)); else showLogin();
})();
