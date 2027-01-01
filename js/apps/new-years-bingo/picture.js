// The card drawn as a picture (PNG), to print, share, or use as a wallpaper.
import { freeIndex, isDone, bingos } from './card.js';

const W = 1500, PAD = 70, GAP = 12, FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

// Break text into lines that fit `width`, splitting a word only if it's too long by itself.
function wrap(g, text, width) {
  const lines = [];
  let line = '';
  for (let word of text.split(/\s+/)) {
    if (line && g.measureText(`${line} ${word}`).width <= width) { line += ` ${word}`; continue; }
    if (line) lines.push(line);
    while (word.length > 1 && g.measureText(word).width > width) {
      let n = word.length - 1;
      while (n > 1 && g.measureText(word.slice(0, n)).width > width) n--;
      lines.push(word.slice(0, n));
      word = word.slice(n);
    }
    line = word;
  }
  return [...lines, line];
}

export function drawCard(card) {
  const letters = card.size === 5;
  const top = 250 + (letters ? 80 : 0);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = top + W - PAD * 2 + PAD;
  const g = canvas.getContext('2d');
  g.fillStyle = '#101a3a';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#f3cf73';
  g.font = `800 100px ${FONT}`;
  g.fillText(String(card.year), W / 2, 100);
  g.fillStyle = '#ffffff';
  g.font = `600 52px ${FONT}`;
  g.fillText(card.title, W / 2, 190, W - PAD * 2);

  const step = (W - PAD * 2 + GAP) / card.size;
  const cell = step - GAP;
  if (letters) {
    g.fillStyle = '#f3cf73';
    g.font = `800 64px ${FONT}`;
    [...'BINGO'].forEach((l, i) => g.fillText(l, PAD + i * step + cell / 2, top - 40));
  }
  const won = new Set(bingos(card).flat());
  card.cells.forEach((c, i) => {
    const x = PAD + (i % card.size) * step, y = top + Math.floor(i / card.size) * step;
    const free = i === freeIndex(card), done = isDone(card, i);
    g.fillStyle = won.has(i) ? '#f3cf73' : done ? '#f8e6b4' : '#fffdf6';
    g.beginPath();
    g.roundRect(x, y, cell, cell, 18);
    g.fill();
    g.fillStyle = '#1b2447';
    const text = free ? '★ FREE' : c.text.trim();
    if (text) {
      let size = 46, lines; // the largest text that fits the square without splitting a word
      const tooWide = () => text.split(/\s+/).some((w) => g.measureText(w).width > cell - 36);
      do { size -= 2; g.font = `600 ${size}px ${FONT}`; lines = wrap(g, text, cell - 36); } while (size > 18 && (tooWide() || lines.length * size * 1.2 > cell - 70));
      lines.forEach((l, k) => g.fillText(l, x + cell / 2, y + cell / 2 + (k - (lines.length - 1) / 2) * size * 1.2));
    }
    if (done && !free) {
      g.font = `800 36px ${FONT}`;
      g.fillStyle = '#15803d';
      g.fillText('✓', x + cell - 26, y + 28);
    }
  });
  return canvas;
}

export function savePicture(card) {
  drawCard(card).toBlob((blob) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `bingo-${card.year}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  }, 'image/png');
}
