// Collecting folder: everything you collect. The Manavault (trading cards) and
// Collectibles (everything else) open from inside it.
// No todos: a folder only groups apps; the apps inside it feed the sticky note themselves.
import { createFolder } from '../../folder.js';

export default createFolder({
  id: 'collecting',
  name: 'Collecting',
  icon: '🗃️',
  color: '#f6e7c8',
  contains: ['card-tracking', 'collectibles'],
});
