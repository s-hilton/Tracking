// Planning folder: New Year's Bingo Cards opens from inside it.
// To put more apps inside it, add their ids to `contains`, e.g. ['notes', 'web:abc123'].
// No todos: a folder only groups apps; the apps inside it feed the sticky note themselves.
import { createFolder } from '../../folder.js';

export default createFolder({
  id: 'planning',
  name: 'Planning',
  icon: '🗺️',
  color: '#d9e8f6',
  contains: ['new-years-bingo'],
});
