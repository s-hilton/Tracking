// The rules of a bingo card, with no screen code. Every change returns a new card.
//
// A card: { id, title, year, size, free, cells, created, updated }. `cells` are the
// squares row by row, each { text, done }, where done is the day it was marked off ('' if not).
import { uid } from '../../storage.js';

export const SIZES = [3, 4, 5];
export const MAX_TEXT = 70;

const empty = () => ({ text: '', done: '' });
export const fillCells = (cells, size) => Array.from({ length: size * size }, (_, i) => ({ ...empty(), ...cells?.[i] }));

// In December you're planning next year; otherwise, this one.
export const planningYear = (now = new Date()) => now.getFullYear() + (now.getMonth() === 11 ? 1 : 0);
export const newCard = () => ({ id: uid(), title: 'New Year’s Bingo', year: planningYear(), size: 5, free: true, cells: fillCells([], 5) });

// Where the free space is, or -1 (a 4 × 4 card has no middle square).
export const freeIndex = (card) => (card.free && card.size % 2 ? (card.size ** 2 - 1) / 2 : -1);
export const isDone = (card, i) => i === freeIndex(card) || Boolean(card.cells[i].done);
export const capacity = (size, free) => size * size - (free && size % 2 ? 1 : 0);
export const filled = (card) => card.cells.filter((c, i) => c.text.trim() && i !== freeIndex(card));
export const emptyCount = (card) => capacity(card.size, card.free) - filled(card).length;

// The next empty square after `from`, wrapping around; -1 when the card is full.
export function nextEmpty(card, from = -1) {
  const n = card.cells.length;
  for (let k = 1; k <= n; k++) {
    const i = (from + k + n) % n;
    if (i !== freeIndex(card) && !card.cells[i].text.trim()) return i;
  }
  return -1;
}

const withCell = (card, i, cell) => ({ ...card, cells: card.cells.map((c, j) => (j === i ? cell : c)) });
// Emptying a square also unmarks it.
export const setText = (card, i, text) => withCell(card, i, { text, done: text.trim() ? card.cells[i].done : '' });
export const setDone = (card, i, done) => withCell(card, i, { ...card.cells[i], done });

// Change the size or the free space, keeping everything written (and its marks).
// Returns null if it wouldn't all fit.
export function reshape(card, size, free) {
  const goals = filled(card);
  if (goals.length > capacity(size, free)) return null;
  const next = { ...card, size, free, cells: fillCells([], size) };
  if (size === card.size) { // same grid: only what's in the middle has to move
    next.cells = fillCells(card.cells, size);
    const mid = freeIndex(next);
    if (mid >= 0) {
      const moved = next.cells[mid];
      next.cells[mid] = empty();
      if (moved.text.trim()) next.cells[nextEmpty(next)] = moved;
    }
    return next;
  }
  const mid = freeIndex(next);
  for (let i = 0; i < next.cells.length && goals.length; i++) if (i !== mid) next.cells[i] = goals.shift();
  return next;
}

// Mix up the written squares; marks travel with them, and empty squares stay put.
export function shuffle(card) {
  const spots = card.cells.map((c, i) => i).filter((i) => i !== freeIndex(card) && card.cells[i].text.trim());
  const goals = spots.map((i) => card.cells[i]);
  for (let i = goals.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [goals[i], goals[j]] = [goals[j], goals[i]];
  }
  const cells = [...card.cells];
  spots.forEach((spot, k) => { cells[spot] = goals[k]; });
  return { ...card, cells };
}

// Every finished row, column, and diagonal, as lists of square numbers.
export function bingos(card) {
  const n = card.size;
  const side = [...Array(n).keys()];
  const lines = [
    ...side.map((r) => side.map((c) => r * n + c)),
    ...side.map((c) => side.map((r) => r * n + c)),
    side.map((i) => i * n + i),
    side.map((i) => i * n + n - 1 - i),
  ];
  return lines.filter((line) => line.every((i) => isDone(card, i)));
}
