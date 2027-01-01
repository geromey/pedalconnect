// The site in French. The pages, their scripts and the library stay in English: what they write is translated here, on its way to the screen.
// So the recordings that visitors send are the same in every language.
import { FRENCH } from './fr.js';

const HOLE = /\{[nt]?\}/, SENTENCES = /(?<=[.!?…]) /;

/** Turns { English: translation } into a function. Keys can hold what changes: {} is kept as it is, {n} is a number, {t} is translated too. A text without translation stays in English. */
export function translator(texts) {
  const spaced = (text) => text.replace(/ (?=[:;?!»%])|(?<=«) /g, '\u00a0'); // French puts a space there, which must not end a line
  const exact = new Map(), patterns = [], known = new Map();
  for (const [from, to] of Object.entries(texts)) {
    if (!HOLE.test(from)) {
      exact.set(from, spaced(to));
      const [each, there] = [from, to].map((text) => text.split(SENTENCES)); // the library may write one of them alone
      if (each.length > 1 && each.length === there.length) each.forEach((one, i) => { if (!Object.hasOwn(texts, one)) exact.set(one, spaced(there[i])); });
      continue;
    }
    const kinds = [...from.matchAll(/\{([nt]?)\}/g)].map((m) => m[1]);
    const source = from.split(HOLE).map((part, i) => (i ? (kinds[i - 1] === 'n' ? '([+-]?[\\d.]+|–)' : '((?:(?![.!?…] ).)+?)') : '') + part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join(''); // never past the end of a sentence
    patterns.push({ source: new RegExp(`^${source}$`), kinds, to: spaced(to) });
  }
  const value = (text) => (/^[+\-−]?\d+\.\d+$/.test(text) ? text.replace('.', ',') : text.replace(/^(\d{4})-(\d\d)-(\d\d)$/, '$3/$2/$1'));

  /** null if nothing in it is known */
  function find(text) {
    if (exact.has(text)) return exact.get(text);
    const measure = text.match(/^([+\-−]?\d+(?:\.\d+)?)%$/); if (measure) return `${value(measure[1])}\u00a0%`;
    if (value(text) !== text) return value(text);
    for (const { source, kinds, to } of patterns) {
      const found = source.exec(text); if (!found) continue;
      let i = 0;
      return to.replace(/\{[nt]?\}/g, () => { const n = i++; return kinds[n] === 't' ? find(found[n + 1]) ?? found[n + 1] : value(found[n + 1]); });
    }
    const small = text[0]?.toLowerCase() + text.slice(1); // the library starts some lists with a capital
    if (small !== text && exact.has(small)) { const to = exact.get(small); return to[0].toUpperCase() + to.slice(1); }
    if (/[.!?…] /.test(text)) return together(text, SENTENCES, ' ');
    if (text.endsWith('.')) { const start = find(text.slice(0, -1)); return start === null ? null : `${start}.`; }
    return together(text, /, /, ', ');
  }
  /** Several sentences, or a list */
  function together(text, between, join) {
    const parts = text.split(between); if (parts.length < 2) return null;
    const found = parts.map(find);
    return found.some((part) => part !== null) ? found.map((part, i) => part ?? parts[i]).join(join) : null;
  }
  return (text) => {
    if (known.has(text)) return known.get(text);
    const [, before, words, after] = text.match(/^(\s*)([^]*?)(\s*)$/), found = words && find(words.replace(/[ \t\r\n]+/g, ' '));
    if (known.size > 2000) known.clear(); // numbers make new texts all the time
    known.set(text, found ? before + found + after : text);
    return known.get(text);
  };
}

const PLACE = 'pedalconnect-language', LANGUAGES = ['en', 'fr'];
/** The one asked for in the address (?lang=fr), then the one chosen before, then the browser's. */
function chosen() {
  const asked = new URL(location.href).searchParams.get('lang');
  let kept = null;
  try { if (LANGUAGES.includes(asked)) localStorage.setItem(PLACE, asked); kept = localStorage.getItem(PLACE); } catch {} // private browsing: the browser's language
  return [asked, kept, navigator.language?.slice(0, 2)].find((l) => LANGUAGES.includes(l)) ?? 'en';
}
export const language = globalThis.document ? chosen() : 'en';
/** For what is not in the page: a drawing, a dialog of the browser. */
export const t = language === 'fr' ? translator(FRENCH) : (text) => text;

const ATTRIBUTES = ['aria-label', 'placeholder', 'title'], KEPT = 'pre, code, script, style, [data-language]'; // bytes and code are the same in every language
function translate(node) {
  if (node.nodeType === Node.TEXT_NODE) {
    if (node.parentElement?.closest(KEPT)) return;
    const text = t(node.data); if (text !== node.data) node.data = text;
  } else if (node.nodeType === Node.ELEMENT_NODE) {
    for (const name of ATTRIBUTES) if (node.hasAttribute(name)) { const was = node.getAttribute(name), text = t(was); if (text !== was) node.setAttribute(name, text); }
    if (!node.closest(KEPT)) for (const child of node.childNodes) translate(child);
  }
}

if (globalThis.document) {
  const other = language === 'fr' ? 'en' : 'fr';
  for (const link of document.querySelectorAll('[data-language]')) {
    link.textContent = other === 'fr' ? 'Français' : 'English'; link.lang = link.hreflang = other;
    const url = new URL(location.href); url.searchParams.set('lang', other); link.href = url.href;
    link.addEventListener('click', () => { url.hash = location.hash; link.href = url.href; }); // cave.html#buttons stays there
  }
  if (language === 'fr') {
    document.documentElement.lang = 'fr';
    document.title = t(document.title);
    const about = document.querySelector('meta[name=description]'); if (about) about.content = t(about.content);
    translate(document.body);
    // Runs before the page is drawn: the English is never seen
    new MutationObserver((changes) => {
      for (const { type, target, addedNodes } of changes) if (type === 'childList') addedNodes.forEach(translate); else translate(target);
    }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRIBUTES });
  }
}
