// Notes about the hall: a list beside an editor that saves as you type.
import { h } from '../../ui.js';
import { TOPICS } from './config.js';
import { notes, stamp, used } from './data.js';

const sorted = () => [...notes.all()].sort((a, b) => Number(b.pinned) - Number(a.pinned) || (b.updated ?? 0) - (a.updated ?? 0));

export function notesView(ctx) {
  const { state } = ctx;
  if (!notes.get(state.noteId)) state.noteId = sorted()[0]?.id ?? null;
  let query = '';

  const list = h('ul', { class: 'hall-notes-list' });
  const change = (changes) => {
    const note = notes.get(state.noteId);
    if (note) notes.upsert(stamp({ ...note, ...changes }));
    drawList();
  };
  const title = h('input', { class: 'hall-note-title', placeholder: 'Title', 'aria-label': 'Title', oninput: () => change({ title: title.value }) });
  const topic = h('input', { class: 'input hall-select', placeholder: 'Topic', 'aria-label': 'Topic', oninput: () => change({ topic: topic.value }) });
  topic.setAttribute('list', 'hall-topics');
  const topics = h('datalist', { id: 'hall-topics' });
  const body = h('textarea', { class: 'hall-note-body', placeholder: 'Start writing…', 'aria-label': 'Note', oninput: () => change({ body: body.value }) });
  const pin = h('button', { class: 'btn ghost', onclick: () => { change({ pinned: !notes.get(state.noteId)?.pinned }); show(); } });
  const editor = h('div', { class: 'hall-note-editor' },
    h('div', { class: 'hall-toolbar' },
      h('button', { class: 'btn ghost hall-note-back', onclick: () => el.classList.remove('editing') }, '‹ Notes'),
      topic, topics,
      h('span', { class: 'spacer' }),
      pin,
      h('button', { class: 'btn ghost danger', onclick: removeCurrent }, 'Delete')),
    title, body);
  const empty = h('p', { class: 'muted hall-notes-empty' }, 'Jot down ideas for the layout, the vendor mix, events, and anything else.');

  function drawList() {
    const q = query.trim().toLowerCase();
    const shown = sorted().filter((n) => !q || [n.title, n.body, n.topic].join(' ').toLowerCase().includes(q));
    list.replaceChildren(...shown.map((n) => h('li', {}, h('button', {
      class: `hall-note-item${n.id === state.noteId ? ' on' : ''}`,
      onclick: () => { state.noteId = n.id; show(); el.classList.add('editing'); },
    },
    h('strong', {}, `${n.pinned ? '📌 ' : ''}${n.title || 'Untitled'}`),
    h('span', { class: 'muted small' }, n.body.split('\n').find((line) => line.trim()) || 'No text'),
    h('span', { class: 'muted small' }, [n.topic, new Date(n.updated).toLocaleDateString()].filter(Boolean).join(' · '))))));
    if (!shown.length && q) list.append(h('li', { class: 'muted small' }, 'No notes match.'));
  }

  // Fill the editor. Boxes that already say the right thing are left alone, so an update
  // from another device doesn't move the cursor.
  function show() {
    const note = notes.get(state.noteId);
    editor.hidden = !note;
    empty.hidden = Boolean(note);
    if (note) {
      for (const [box, value] of [[title, note.title], [topic, note.topic], [body, note.body]]) if (box.value !== value) box.value = value;
      pin.textContent = note.pinned ? 'Unpin' : 'Pin';
      topics.replaceChildren(...[...new Set([...used(notes, 'topic'), ...TOPICS])].map((value) => h('option', { value })));
    }
    drawList();
  }

  function create() {
    const note = stamp({ title: '', body: '', topic: '', pinned: false });
    notes.upsert(note);
    state.noteId = note.id;
    show();
    el.classList.add('editing');
    title.focus();
  }

  function removeCurrent() {
    if (!notes.get(state.noteId) || !confirm('Delete this note?')) return;
    notes.remove(state.noteId);
    state.noteId = sorted()[0]?.id ?? null;
    el.classList.remove('editing');
    show();
  }

  const el = h('div', { class: 'hall-notes' },
    h('aside', { class: 'hall-notes-side' },
      h('button', { class: 'btn primary', onclick: create }, '+ New note'),
      h('input', { class: 'input', type: 'search', placeholder: 'Search notes…', 'aria-label': 'Search notes', oninput: (e) => { query = e.target.value; drawList(); } }),
      list),
    editor, empty);

  // Data changed: update in place instead of being rebuilt under the cursor.
  el.update = () => {
    if (!notes.get(state.noteId)) { state.noteId = sorted()[0]?.id ?? null; el.classList.remove('editing'); }
    show();
  };
  show();
  return el;
}
