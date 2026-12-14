// Collectibles app: a log of everything you collect that isn't a trading card in
// The Manavault (coins, comics, figures, LEGO, sneakers, watches, and so on).
// Self-contained: this folder + supabase/migrations/*_collectibles.sql.
// It lives in the Collecting folder on the dashboard (js/apps/collecting/collecting.js).
//
// Each item: name, category, quantity, condition, grading, what you paid (and when),
// what it's worth now, where it's kept, a photo (shrunk and stored with the item so it
// syncs), notes, and whether you own it, want it, or sold it (and for how much).
// No todos: a log of things you own; nothing in it comes due.
import { uid } from '../../storage.js';
import { h, loadStyles } from '../../ui.js';
import { createCollection } from '../../cloud.js';
import { loadSetting, saveSetting, onSetting } from '../../synced.js';

loadStyles(new URL('./collectibles.css', import.meta.url));

// Suggested categories (you can type any other).
const CATEGORIES = ['Coins', 'Comics', 'Sports cards', 'Figures', 'Funko Pops', 'LEGO', 'Sneakers', 'Watches', 'Stamps', 'Vinyl', 'Video games', 'Toys', 'Books', 'Art', 'Memorabilia'];
const CONDITIONS = ['Mint', 'Near mint', 'Excellent', 'Very good', 'Good', 'Fair', 'Poor'];
const STATUSES = { owned: 'Own it', wanted: 'Want it', sold: 'Sold' };
const SORTS = { recent: 'Newest first', name: 'Name', value: 'Value (high to low)', gain: 'Gain (high to low)', category: 'Category' };

const num = (v) => (v === '' || v == null || Number.isNaN(Number(v)) ? null : Number(v));
const store = createCollection({
  table: 'collectibles',
  key: 'collectibles',
  big: true, // photos make the records larger, so the device copy lives in IndexedDB
  toRow: (x) => ({
    id: x.id, name: x.name, category: x.category, status: x.status, qty: x.qty, condition: x.condition, grading: x.grading,
    paid: x.paid, paid_on: x.paidOn, value: x.value, valued_on: x.valuedOn, sold_for: x.soldFor, sold_on: x.soldOn,
    location: x.location, photo: x.photo, link: x.link, notes: x.notes,
    created_at: new Date(x.created ?? Date.now()).toISOString(), updated_at: new Date(x.updated ?? Date.now()).toISOString(),
  }),
  fromRow: (r) => ({
    id: r.id, name: r.name ?? '', category: r.category ?? '', status: r.status || 'owned', qty: r.qty ?? 1, condition: r.condition ?? '', grading: r.grading ?? '',
    paid: num(r.paid), paidOn: r.paid_on ?? '', value: num(r.value), valuedOn: r.valued_on ?? '', soldFor: num(r.sold_for), soldOn: r.sold_on ?? '',
    location: r.location ?? '', photo: r.photo ?? '', link: r.link ?? '', notes: r.notes ?? '',
    created: Date.parse(r.created_at) || 0, updated: Date.parse(r.updated_at) || 0,
  }),
  order: { column: 'created_at', ascending: false },
});

const blank = () => ({ id: uid(), name: '', category: '', status: 'owned', qty: 1, condition: '', grading: '', paid: null, paidOn: '', value: null, valuedOn: '', soldFor: null, soldOn: '', location: '', photo: '', link: '', notes: '' });
const today = () => new Date().toISOString().slice(0, 10);
const money = (v) => (v == null ? '—' : v.toLocaleString(undefined, { style: 'currency', currency: 'USD' }));
const signed = (v) => (v == null ? '—' : `${v >= 0 ? '+' : '−'}${money(Math.abs(v))}`);
const qtyOf = (x) => Math.max(1, Math.round(Number(x.qty) || 1));
// Paid and value are for the whole line (all of its quantity).
const gainOf = (x) => (x.status === 'sold' ? (x.soldFor != null && x.paid != null ? x.soldFor - x.paid : null) : (x.value != null && x.paid != null ? x.value - x.paid : null));
const save = (x) => store.upsert({ ...x, created: x.created ?? Date.now(), updated: Date.now() });

// Shrink a photo to at most 640px on its long side, as a JPEG, so it syncs with the item.
function shrink(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 640 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL('image/jpeg', 0.8));
    };
    img.onerror = () => reject(new Error('That file is not a picture this browser can read.'));
    img.src = URL.createObjectURL(file);
  });
}

export default {
  id: 'collectibles',
  name: 'Collectibles',
  icon: '🏺',
  color: '#b7791f',
  size: { w: 980, h: 680 },

  mount(root) {
    // How you like to see it (synced): category, status, sort, and grid or list.
    const ui = { category: '', status: 'owned', sort: 'recent', view: 'grid', ...loadSetting('collectibles:ui', {}) };
    let text = '';
    const keep = () => saveSetting('collectibles:ui', { ...ui }); // a copy, so the next change isn't already in it

    const host = h('div', { class: 'app collectibles' });
    root.append(host);

    const all = () => store.all();
    const categories = () => [...new Set([...all().map((x) => x.category).filter(Boolean), ...CATEGORIES])];
    const usedCategories = () => [...new Set(all().map((x) => x.category).filter(Boolean))].sort((a, b) => a.localeCompare(b));

    function shown() {
      const q = text.trim().toLowerCase();
      const list = all().filter((x) => (!ui.category || x.category === ui.category)
        && (ui.status === 'all' || x.status === ui.status)
        && (!q || [x.name, x.category, x.location, x.notes, x.condition, x.grading].some((v) => v?.toLowerCase().includes(q))));
      const by = {
        recent: (a, b) => (b.created ?? 0) - (a.created ?? 0),
        name: (a, b) => a.name.localeCompare(b.name),
        value: (a, b) => (b.value ?? -1) - (a.value ?? -1),
        gain: (a, b) => (gainOf(b) ?? -Infinity) - (gainOf(a) ?? -Infinity),
        category: (a, b) => (a.category || '~').localeCompare(b.category || '~') || a.name.localeCompare(b.name),
      }[ui.sort] ?? (() => 0);
      return list.sort(by);
    }

    function totals(list) {
      const owned = list.filter((x) => x.status === 'owned');
      const sold = list.filter((x) => x.status === 'sold');
      const sum = (l, f) => l.reduce((n, x) => n + (f(x) ?? 0), 0);
      return {
        items: sum(owned, qtyOf),
        value: sum(owned, (x) => x.value),
        paid: sum(owned, (x) => x.paid),
        gain: owned.some((x) => gainOf(x) != null) ? sum(owned, gainOf) : null,
        soldFor: sum(sold, (x) => x.soldFor),
        soldGain: sold.some((x) => gainOf(x) != null) ? sum(sold, gainOf) : null,
        sold: sold.length,
        wanted: list.filter((x) => x.status === 'wanted').length,
      };
    }

    function render() {
      const list = shown();
      const scope = all().filter((x) => !ui.category || x.category === ui.category);
      const t = totals(scope);
      const search = h('input', { class: 'input', type: 'search', placeholder: 'Search name, place, or notes', value: text, 'aria-label': 'Search collectibles',
        oninput: (e) => { text = e.target.value; drawItems(); } });
      const select = (options, value, onChange, label) => h('select', { class: 'input', 'aria-label': label, onchange: (e) => onChange(e.target.value) },
        ...Object.entries(options).map(([k, v]) => h('option', { value: k, selected: k === value }, v)));
      const itemsBox = h('div', { class: 'col-items' });
      function drawItems() {
        const now = shown();
        itemsBox.replaceChildren(now.length ? (ui.view === 'list' ? table(now) : grid(now))
          : h('div', { class: 'col-empty muted' }, all().length ? 'Nothing matches.' : 'Nothing logged yet. Tap “+ Add item” to log your first collectible.'));
      }

      host.replaceChildren(
        h('div', { class: 'col-top' },
          h('div', { class: 'col-stats' },
            stat('Items', t.items.toLocaleString()),
            stat('Value', money(t.value)),
            stat('Paid', money(t.paid)),
            stat('Gain', signed(t.gain), t.gain == null ? '' : t.gain >= 0 ? 'up' : 'down'),
            t.sold ? stat(`Sold (${t.sold})`, `${money(t.soldFor)}`, '', t.soldGain == null ? '' : `${signed(t.soldGain)} vs paid`) : null,
            t.wanted ? stat('Wanted', String(t.wanted)) : null),
          h('button', { class: 'btn primary', onclick: () => edit(blank()) }, '+ Add item')),
        h('div', { class: 'col-cats', role: 'group', 'aria-label': 'Category' },
          ...['', ...usedCategories()].map((c) => h('button', {
            class: `col-chip${ui.category === c ? ' on' : ''}`, 'aria-pressed': String(ui.category === c),
            onclick: () => { ui.category = c; keep(); render(); },
          }, c || 'Everything', h('span', { class: 'muted' }, ` ${all().filter((x) => (!c || x.category === c) && x.status === 'owned').length}`)))),
        h('div', { class: 'col-bar' },
          search,
          select({ owned: 'Own', wanted: 'Want', sold: 'Sold', all: 'All' }, ui.status, (v) => { ui.status = v; keep(); render(); }, 'Show'),
          select(SORTS, ui.sort, (v) => { ui.sort = v; keep(); drawItems(); }, 'Sort'),
          h('div', { class: 'seg' },
            h('button', { class: ui.view === 'grid' ? 'on' : '', onclick: () => { ui.view = 'grid'; keep(); render(); } }, '▦ Grid'),
            h('button', { class: ui.view === 'list' ? 'on' : '', onclick: () => { ui.view = 'list'; keep(); render(); } }, '☰ List')),
          h('button', { class: 'btn ghost', title: 'Download as a spreadsheet', onclick: () => exportCsv(list) }, 'CSV')),
        itemsBox);
      drawItems();
    }

    const stat = (label, value, tone = '', sub = '') => h('div', { class: 'col-stat' },
      h('span', { class: 'muted' }, label), h('b', { class: tone }, value), sub ? h('span', { class: 'muted small' }, sub) : null);

    const pic = (x) => (x.photo ? h('img', { src: x.photo, alt: '', loading: 'lazy' }) : h('span', { class: 'col-nopic', 'aria-hidden': 'true' }, (x.category || x.name || '?').slice(0, 1).toUpperCase()));

    const grid = (list) => h('div', { class: 'col-grid' }, ...list.map((x) => h('button', { class: `col-card ${x.status}`, onclick: () => edit(x), title: x.name },
      h('div', { class: 'col-pic' }, pic(x), qtyOf(x) > 1 ? h('span', { class: 'col-qty' }, `×${qtyOf(x)}`) : null, x.status !== 'owned' ? h('span', { class: 'col-flag' }, STATUSES[x.status]) : null),
      h('span', { class: 'col-name' }, x.name || 'Untitled'),
      h('span', { class: 'muted small' }, [x.category, x.grading || x.condition].filter(Boolean).join(' · ') || ' '),
      h('span', { class: 'col-money' }, x.status === 'sold' ? `Sold ${money(x.soldFor)}` : money(x.value),
        gainOf(x) != null ? h('span', { class: gainOf(x) >= 0 ? 'up' : 'down' }, ` ${signed(gainOf(x))}`) : null))));

    const table = (list) => h('div', { class: 'col-table-wrap' }, h('table', { class: 'col-table' },
      h('thead', {}, h('tr', {}, ...['', 'Name', 'Category', 'Qty', 'Condition', 'Paid', 'Value', 'Gain', 'Where'].map((c) => h('th', {}, c)))),
      h('tbody', {}, ...list.map((x) => h('tr', { class: x.status, onclick: () => edit(x) },
        h('td', { class: 'col-thumb' }, pic(x)),
        h('td', {}, h('b', {}, x.name || 'Untitled'), x.status !== 'owned' ? h('span', { class: 'col-flag inline' }, STATUSES[x.status]) : null),
        h('td', {}, x.category), h('td', { class: 'num' }, String(qtyOf(x))), h('td', {}, x.grading || x.condition),
        h('td', { class: 'num' }, money(x.paid)), h('td', { class: 'num' }, x.status === 'sold' ? money(x.soldFor) : money(x.value)),
        h('td', { class: `num ${gainOf(x) == null ? '' : gainOf(x) >= 0 ? 'up' : 'down'}` }, signed(gainOf(x))),
        h('td', { class: 'muted' }, x.location))))));

    function exportCsv(list) {
      const cols = [['Name', 'name'], ['Category', 'category'], ['Status', 'status'], ['Qty', 'qty'], ['Condition', 'condition'], ['Grading', 'grading'], ['Paid', 'paid'], ['Paid on', 'paidOn'], ['Value', 'value'], ['Valued on', 'valuedOn'], ['Sold for', 'soldFor'], ['Sold on', 'soldOn'], ['Where', 'location'], ['Link', 'link'], ['Notes', 'notes']];
      const cell = (v) => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
      const csv = [cols.map((c) => c[0]).join(','), ...list.map((x) => cols.map((c) => cell(x[c[1]])).join(','))].join('\n');
      const a = h('a', { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv' })), download: `collectibles-${today()}.csv` });
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }

    // ---- Add or edit one item ----
    function edit(start) {
      const isNew = !store.get(start.id);
      const d = { ...start };
      const error = h('p', { class: 'col-error', 'aria-live': 'polite' });
      const input = (key, { list, ...props } = {}) => {
        const el = h('input', { class: 'input', value: d[key] ?? '', ...props, oninput: (e) => { d[key] = props.type === 'number' ? num(e.target.value) : e.target.value; } });
        if (list) el.setAttribute('list', list); // a read-only property, so set as an attribute
        return el;
      };
      const field = (label, control, wide = false) => h('label', { class: `col-field${wide ? ' wide' : ''}` }, h('span', { class: 'muted small' }, label), control);
      const cats = h('datalist', { id: 'col-cats' }, ...categories().map((c) => h('option', { value: c })));
      const conds = h('datalist', { id: 'col-conds' }, ...CONDITIONS.map((c) => h('option', { value: c })));

      const photoBox = h('div', { class: 'col-photo' });
      const fileIn = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async (e) => {
        const f = e.target.files?.[0]; if (!f) return;
        try { d.photo = await shrink(f); drawPhoto(); error.textContent = ''; } catch (err) { error.textContent = err.message; }
      } });
      const drawPhoto = () => photoBox.replaceChildren(
        d.photo ? h('img', { src: d.photo, alt: 'Photo' }) : h('span', { class: 'col-nopic big' }, 'No photo'),
        h('div', { class: 'col-photo-btns' },
          h('button', { type: 'button', class: 'btn', onclick: () => fileIn.click() }, d.photo ? 'Change photo' : 'Add photo'),
          d.photo ? h('button', { type: 'button', class: 'btn ghost', onclick: () => { d.photo = ''; drawPhoto(); } }, 'Remove') : null),
        fileIn);
      drawPhoto();

      const soldBox = h('div', { class: 'col-form-row' });
      const drawSold = () => soldBox.replaceChildren(...(d.status === 'sold' ? [
        field('Sold for (total)', input('soldFor', { type: 'number', min: 0, step: '0.01', inputmode: 'decimal' })),
        field('Sold on', input('soldOn', { type: 'date' }))] : []));
      drawSold();
      const status = h('div', { class: 'seg', role: 'group', 'aria-label': 'Status' });
      const drawStatus = () => status.replaceChildren(...Object.entries(STATUSES).map(([k, v]) => h('button', {
        type: 'button', class: d.status === k ? 'on' : '', 'aria-pressed': String(d.status === k),
        onclick: () => { d.status = k; if (k === 'sold' && !d.soldOn) d.soldOn = today(); drawStatus(); drawSold(); },
      }, v)));
      drawStatus();

      const close = () => { overlay.remove(); document.removeEventListener('keydown', onKey); render(); };
      const onKey = (e) => { if (e.key === 'Escape') close(); };
      document.addEventListener('keydown', onKey);
      const submit = (e) => {
        e.preventDefault();
        if (!d.name.trim()) { error.textContent = 'Give it a name.'; form.querySelector('input:not([type=file])').focus(); return; }
        if (d.value != null && d.value !== start.value) d.valuedOn = today();
        save({ ...d, name: d.name.trim(), category: d.category.trim(), qty: qtyOf(d) });
        close();
      };
      const form = h('form', { class: 'col-form', onsubmit: submit },
        h('div', { class: 'col-form-head' }, h('h3', {}, isNew ? 'Add a collectible' : 'Edit collectible'), h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Close', onclick: close }, '✕')),
        h('div', { class: 'col-form-body' },
          photoBox,
          h('div', { class: 'col-form-fields' },
            field('Name', input('name', { required: true, maxlength: 120, placeholder: 'e.g. 1964 Kennedy half dollar' }), true),
            field('Category', input('category', { list: 'col-cats', placeholder: 'Coins, comics, LEGO …' })),
            field('Quantity', input('qty', { type: 'number', min: 1, step: 1, inputmode: 'numeric' })),
            field('Status', status, true),
            field('Condition', input('condition', { list: 'col-conds' })),
            field('Graded', input('grading', { placeholder: 'e.g. PSA 9, CGC 9.8' })),
            field('Paid (total)', input('paid', { type: 'number', min: 0, step: '0.01', inputmode: 'decimal' })),
            field('Bought on', input('paidOn', { type: 'date' })),
            field('Worth now (total)', input('value', { type: 'number', min: 0, step: '0.01', inputmode: 'decimal' })),
            field('Where it is', input('location', { placeholder: 'Shelf, safe, box 3 …' })),
            h('div', { class: 'col-field wide' }, soldBox),
            field('Link', input('link', { type: 'url', placeholder: 'A listing or price guide' }), true),
            field('Notes', h('textarea', { class: 'input', rows: 3, oninput: (e) => { d.notes = e.target.value; } }, d.notes), true),
            d.valuedOn ? h('p', { class: 'muted small wide' }, `Value last changed ${d.valuedOn}.`) : null,
            d.link ? h('a', { class: 'small wide', href: d.link, target: '_blank', rel: 'noopener' }, 'Open link ↗') : null)),
        error,
        h('div', { class: 'col-form-foot' },
          isNew ? null : h('button', { type: 'button', class: 'btn ghost danger', onclick: () => { if (confirm(`Delete “${d.name || 'this item'}”? This can't be undone.`)) { store.remove(d.id); close(); } } }, 'Delete'),
          h('span', { class: 'grow' }),
          h('button', { type: 'button', class: 'btn', onclick: close }, 'Cancel'),
          h('button', { class: 'btn primary' }, isNew ? 'Add' : 'Save')),
        cats, conds);
      const overlay = h('div', { class: 'col-overlay', onmousedown: (e) => { if (e.target === overlay) close(); } }, form);
      host.append(overlay);
      form.querySelector('input:not([type=file])').focus();
    }

    render();
    const offStore = store.subscribe(() => { if (!host.querySelector('.col-overlay')) render(); });
    const offUi = onSetting('collectibles:ui', (v) => { Object.assign(ui, v); render(); });
    return () => { offStore(); offUi(); };
  },
};
