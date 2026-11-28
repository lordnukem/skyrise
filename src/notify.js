// Event cards (Sprint 13): animated notifications for the moments that matter, dropped in at the
// top of the stage. Each card has a kind (its colour and icon), a title, a line of text, an
// optional action button, and a timer bar; tapping the card dismisses it. Urgent cards (a fire)
// stay until dismissed by the game. At most MAX_SHOWN are on screen; the rest wait in a queue,
// and a card with the same key replaces the one already showing.
//
// The plain status line stays for hints and build feedback; cards are for events.
// Under reduced motion cards appear and leave without movement, and nothing bursts or shakes.

export const KINDS = {
  star: { icon: 'star', tone: 'gold', burst: true },
  vip: { icon: 'crown', tone: 'gold' },
  'vip-poor': { icon: 'crown', tone: 'warn' },
  fire: { icon: 'fire', tone: 'danger', urgent: true, shake: true },
  good: { icon: 'check', tone: 'good' },
  event: { icon: 'mic', tone: 'event' },
  movein: { icon: 'door', tone: 'good' },
  warn: { icon: 'warning', tone: 'warn' },
  money: { icon: 'coin', tone: 'warn' },
  festival: { icon: 'party', tone: 'event', burst: true },
};
const MAX_SHOWN = 2;
const HOLD_MS = 5200;

// Small inline SVG icons, drawn here so they need no files.
const ICONS = {
  star: '<path d="M12 2.6l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17l-5.7 3.1 1.2-6.4L2.8 9.3l6.4-.8z"/>',
  crown: '<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/><rect x="5" y="19.5" width="14" height="2" rx="1"/>',
  fire: '<path d="M12 2c1 4 5 6 5 11a5 5 0 0 1-10 0c0-2.4 1.2-3.9 2.4-5 .1 1.8.9 3 2.1 3.5C11 9 10 6 12 2z"/>',
  check: '<path d="M4 12.5l5 5L20 6.5" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>',
  mic: '<rect x="9" y="2.5" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0" fill="none" stroke="currentColor" stroke-width="2"/><rect x="11" y="17" width="2" height="4.5"/>',
  door: '<rect x="5" y="2.5" width="14" height="19" rx="1.5"/><circle cx="15.5" cy="12" r="1.3" fill="#fff"/>',
  warning: '<path d="M12 3l10 18H2z"/><rect x="11" y="9" width="2" height="6.5" fill="#fff"/><rect x="11" y="17" width="2" height="2" fill="#fff"/>',
  coin: '<circle cx="12" cy="12" r="9.5"/><path d="M12 6.5v11M15 9c-.6-1-1.6-1.4-3-1.4s-3 .8-3 2.2c0 3.2 6 1.6 6 4.6 0 1.4-1.4 2.3-3 2.3-1.5 0-2.6-.5-3.2-1.6" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>',
  party: '<path d="M3 21l5-13 8 8z"/><circle cx="16" cy="4" r="1.5"/><circle cx="20" cy="9" r="1.2"/><circle cx="13" cy="3" r="1"/><path d="M14 10l5-5" stroke="currentColor" stroke-width="1.6"/>',
};
export const iconSvg = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">${ICONS[name] || ICONS.warning}</svg>`;

export function createNotifier(root, { reduced = () => false } = {}) {
  const queue = [];
  const shown = new Map();           // key -> { el, timer }
  let seq = 0;
  const debug = { shown: 0, total: 0, kinds: [] };

  function pump() {
    while (shown.size < MAX_SHOWN && queue.length) open(queue.shift());
  }

  function open(card) {
    const kind = KINDS[card.kind] || KINDS.warn;
    const el = document.createElement('div');
    el.className = `ecard tone-${kind.tone}${kind.urgent ? ' urgent' : ''}${reduced() ? ' still' : ''}`;
    el.setAttribute('role', kind.urgent ? 'alert' : 'status');
    el.dataset.kind = card.kind;
    el.innerHTML = `<span class="ecard-icon">${iconSvg(kind.icon)}</span>`
      + '<span class="ecard-text"><strong></strong><span></span></span>'
      + (card.action ? '<button type="button" class="ecard-action"></button>' : '')
      + (card.extra || '')
      + (kind.urgent || card.sticky ? '' : '<i class="ecard-timer"></i>');
    el.querySelector('strong').textContent = card.title;
    el.querySelector('.ecard-text > span').textContent = card.body || '';
    if (card.action) {
      const b = el.querySelector('.ecard-action');
      b.textContent = card.action.label;
      b.addEventListener('click', (e) => { e.stopPropagation(); card.action.run(); if (!kind.urgent) close(card.key); });
    }
    el.addEventListener('click', () => close(card.key));
    if (kind.shake && !reduced()) el.classList.add('shake');
    root.appendChild(el);
    if (kind.burst && !reduced()) burst(el, card.kind === 'star' ? ['#ffd166', '#f6b73c', '#fff3c4'] : ['#ef476f', '#06d6a0', '#ffd166', '#8ecae6']);
    const hold = card.hold || HOLD_MS;
    const timer = kind.urgent || card.sticky ? null : setTimeout(() => close(card.key), hold);
    if (timer) el.style.setProperty('--hold', `${hold}ms`);
    shown.set(card.key, { el, timer });
    debug.shown = shown.size; debug.total++; debug.kinds.push(card.kind);
  }

  function close(key) {
    const s = shown.get(key);
    if (!s) { const i = queue.findIndex(c => c.key === key); if (i >= 0) queue.splice(i, 1); return; }
    shown.delete(key);
    clearTimeout(s.timer);
    if (reduced()) s.el.remove();
    else { s.el.classList.add('leaving'); setTimeout(() => s.el.remove(), 260); }
    debug.shown = shown.size;
    pump();
  }

  // A shower of little paper squares from the card.
  function burst(el, colours) {
    for (let i = 0; i < 18; i++) {
      const p = document.createElement('i');
      p.className = 'confetti';
      p.style.setProperty('--x', `${(Math.random() - 0.5) * 220}px`);
      p.style.setProperty('--y', `${40 + Math.random() * 90}px`);
      p.style.setProperty('--r', `${(Math.random() - 0.5) * 720}deg`);
      p.style.left = `${20 + Math.random() * 60}%`;
      p.style.background = colours[i % colours.length];
      p.style.animationDelay = `${Math.random() * 120}ms`;
      el.appendChild(p);
      setTimeout(() => p.remove(), 1400);
    }
  }

  return {
    // card: { kind, title, body, key?, action?: { label, run }, sticky?, hold?, extra? (HTML, trusted) }
    show(card) {
      card.key = card.key || `c${++seq}`;
      if (shown.has(card.key)) close(card.key);
      const i = queue.findIndex(c => c.key === card.key);
      if (i >= 0) queue.splice(i, 1);
      // Urgent cards jump the queue.
      if (KINDS[card.kind]?.urgent) queue.unshift(card); else queue.push(card);
      pump();
      return card.key;
    },
    dismiss: close,
    isShown: (key) => shown.has(key),
    clear() { queue.length = 0; for (const k of [...shown.keys()]) close(k); },
    debug,
  };
}

// A VIP review's stars, stamped in one after another (good: five gold; poor: two of five).
export function vipStars(good) {
  const n = good ? 5 : 2;
  let html = '<span class="vip-stars" aria-hidden="true">';
  for (let i = 0; i < 5; i++) html += `<i class="${i < n ? 'on' : 'off'}" style="--i:${i}"></i>`;
  return html + '</span>';
}

const QUOTES = {
  good: ['"Spotless rooms, quick lifts. I\'ll be back."', '"The best stay in the city."', '"Five stars, no question."', '"Wonderful service from lobby to suite."'],
  poor: ['"I waited ages and the room was not ready."', '"Not up to standard."', '"I expected better from this tower."', '"Disappointing. Fix the rooms."'],
};
export const vipQuote = (good, seed = 0) => { const q = QUOTES[good ? 'good' : 'poor']; return q[Math.abs(seed) % q.length]; };
