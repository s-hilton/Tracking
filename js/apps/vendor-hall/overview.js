// Overview: the plan and how close it is, where vendors stand, the leading locations,
// and what's coming up.
import { h } from '../../ui.js';
import { VENDOR_STATUSES } from './config.js';
import { vendors, locations, getPlan, savePlan, dueBy, todayIso, addDays, daysSince, shortDate, money, nameOf, byPromise, isOpen, RECORDS } from './data.js';
import { view, field, panel, formFor, section, dueLabel } from './parts.js';
import { editVendor } from './vendors.js';
import { editLocation, locationCard } from './locations.js';
import { editTask } from './tasks.js';

const AHEAD_DAYS = 14;

const tile = (label, value, hint, share) => h('div', { class: 'hall-tile' },
  h('span', { class: 'muted small' }, label),
  h('strong', {}, value),
  share == null ? null : h('span', { class: 'hall-bar', 'aria-hidden': 'true' }, h('span', { style: `width:${Math.min(100, Math.round(share * 100))}%` })),
  hint ? h('span', { class: 'muted small' }, hint) : null);

export function overview(ctx) {
  const plan = getPlan();
  const all = vendors.all();
  const signed = all.filter((v) => v.status === 'signed');
  const interested = all.filter((v) => v.status === 'interested');
  const rent = (list) => list.reduce((n, v) => n + (v.monthlyRent ?? 0), 0);
  const places = locations.all().filter((l) => isOpen('location', l)).sort(byPromise);
  const lead = places[0];

  const spots = (label, spot, target) => {
    const inNow = signed.filter((v) => v.spot === spot).length;
    const maybe = interested.filter((v) => v.spot === spot).length;
    return tile(label, target ? `${inNow} of ${target}` : String(inNow), `signed${maybe ? `, ${maybe} interested` : ''}`, target ? inNow / target : null);
  };
  const undecided = signed.filter((v) => v.spot === 'either').length;
  const toOpening = plan.openBy ? -daysSince(plan.openBy) : null;

  return view(
    h('div', { class: 'hall-head' },
      h('div', { class: 'hall-vision' },
        h('h2', {}, plan.name || 'Your vendor hall'),
        h('p', { class: plan.vision ? 'hall-text' : 'muted' }, plan.vision || 'A place to buy, hang out, and stay a while. Add the name, the vision, and how many vendors and seats you\'re aiming for.')),
      h('button', { class: 'btn', onclick: () => editPlan(ctx) }, 'Edit plan')),
    h('div', { class: 'hall-tiles' },
      spots('Permanent vendors', 'permanent', plan.permanentSpots),
      spots('Temporary vendors', 'temporary', plan.temporarySpots),
      undecided ? tile('Spot undecided', String(undecided), 'signed, permanent or temporary') : null,
      tile('Seats', plan.seats ? plan.seats.toLocaleString() : '—', lead?.seats != null ? `${lead.seats.toLocaleString()} fit at ${nameOf(lead)}` : 'aiming for'),
      tile('Vendor rent signed', `${money(rent(signed))} / mo`, [
        rent(interested) ? `${money(rent(interested))} more if interested vendors sign` : '',
        lead?.monthlyRent != null ? `${nameOf(lead)} costs ${money(lead.monthlyRent)}` : '',
      ].filter(Boolean).join('; ')),
      tile('Opening', plan.openBy ? shortDate(plan.openBy) : '—', toOpening == null ? 'no date yet' : toOpening > 0 ? `${toOpening} day${toOpening === 1 ? '' : 's'} to go` : toOpening === 0 ? 'today!' : 'date has passed')),
    section('Vendor outreach',
      h('div', { class: 'hall-counts' }, ...Object.entries(VENDOR_STATUSES).map(([key, s]) => h('button', {
        class: `hall-count-card ${s.tone}`,
        title: `Show vendors: ${s.label}`,
        onclick: () => ctx.go('vendors', { status: key, spot: '', category: '', query: '', vendorView: 'list' }),
      }, h('strong', {}, String(all.filter((v) => v.status === key).length)), h('span', {}, s.label)))),
      all.length ? null : h('button', { class: 'btn hall-start', onclick: () => editVendor(ctx) }, '+ Add your first vendor')),
    section('Leading locations', places.length
      ? h('div', { class: 'hall-cards' }, ...places.slice(0, 3).map((l) => locationCard(ctx, l)))
      : h('button', { class: 'btn hall-start', onclick: () => editLocation(ctx) }, '+ Add a location')),
    section(`Coming up in the next ${AHEAD_DAYS} days`, comingUp(ctx)));
}

function comingUp(ctx) {
  const list = dueBy(addDays(todayIso(), AHEAD_DAYS));
  if (!list.length) return h('p', { class: 'muted hall-empty' }, 'No meetings, tours, follow-ups, or to-dos with a date in that time.');
  return h('ul', { class: 'hall-tasks' }, ...list.map((d) => h('li', {},
    h('button', {
      class: 'hall-task-text',
      onclick: () => (d.type === 'task' ? editTask(ctx, d.item) : ctx.go(d.kind, { recordId: d.item.id })),
    }, d.type === 'task' ? d.item.text : d.type === 'meeting' ? `${RECORDS[d.kind].meeting}: ${nameOf(d.item)}` : `Follow up: ${nameOf(d.item)}`),
    dueLabel(d.date))));
}

function editPlan(ctx) {
  const f = formFor(getPlan());
  panel(ctx, 'The plan', h('div', { class: 'hall-form-grid' },
    field('Name', f.text('name', { placeholder: 'A working name is fine' })),
    field('Hoping to open', f.date('openBy')),
    field('Seats', f.number('seats')),
    field('Permanent vendor spots', f.number('permanentSpots')),
    field('Temporary vendor spots', f.number('temporarySpots')),
    field('The vision', f.area('vision', { rows: 6, placeholder: 'What it feels like, who it\'s for, and why people stay…' }), true)), {
    submit(close) { savePlan(f.trimmed()); close(); ctx.refresh(); },
  });
}
