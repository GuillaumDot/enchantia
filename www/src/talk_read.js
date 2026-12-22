// www/src/talk_read.js — Lire une longue réplique (CORE pur, 0 DOM/Three/aléa) : où en est le lecteur (du texte au-dessus, du texte dit en
// dessous : « Lire la suite »), quand la page suit la voix, glisser ou toucher, et le fil des derniers échanges. La page est posée d'avance,
// mots invisibles : « le bas » est le bas du dernier mot dévoilé (low), pas celui de la boîte. Seul un geste du lecteur décroche la page.

export const SCROLL_CFG = Object.freeze({ bottomPad: 18, edgePad: 4, dragPx: 10, maxHistory: 6 });

export function isAtBottom(scrollTop, clientHeight, low, pad = SCROLL_CFG.bottomPad) {
  return low <= clientHeight + SCROLL_CFG.edgePad || scrollTop + clientHeight >= low - pad;
}

// low : bas du dernier mot dévoilé. hasDown : du texte déjà dit reste sous le bord.
export function scrollState(scrollTop, clientHeight, low) {
  const overflow = low > clientHeight + SCROLL_CFG.edgePad;
  return { overflow, hasUp: overflow && scrollTop > SCROLL_CFG.edgePad, hasDown: overflow && scrollTop + clientHeight < low - SCROLL_CFG.edgePad, atBottom: isAtBottom(scrollTop, clientHeight, low) };
}

// La page suit la voix tant que le lecteur ne l'a pas décrochée et n'a pas le doigt dessus.
export function shouldAutoScroll(pinned, dragging) { return !!pinned && !dragging; }

export function isScrollDrag(startY, endY, threshold = SCROLL_CFG.dragPx) {
  return Math.abs((endY || 0) - (startY || 0)) >= threshold;
}

export function pushExchange(log, who, text, max = SCROLL_CFG.maxHistory) {
  const out = Array.isArray(log) ? log.slice() : [];
  const clean = String(text || '').trim();
  if (!clean) return out;
  const last = out[out.length - 1];
  if (last && last.who === who && last.text === clean) return out;
  out.push({ who: who === 'you' ? 'you' : 'npc', text: clean });
  return out.length > max ? out.slice(out.length - max) : out;
}
