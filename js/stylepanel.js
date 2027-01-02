// Shows the answer of style.js on a screen: the look, the score, the four parts, the reasons and the ideas. It decides nothing itself, and it doesn't know which screen it is on.
import { check, ideas, PARTS, LOOKS, WEIGHTS } from './style.js';
import { PRINCIPLES, summary } from './theory.js';
import { howFrom, nameOfOutfit, disagree, disagreed, learned, forget } from './taste.js';

const $ = id => document.getElementById(id), el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const number = v => v.toFixed(1), bar = (name, score) => { const fill = el('i', {}); fill.style.width = `${score * 10}%`; return el('div', { className: 'part' }, el('span', { textContent: name }), el('span', { className: 'bar', ariaHidden: 'true' }, fill), el('b', { textContent: number(score) })); };
/** The chosen look and the feedback, shared by all screens. `start(taste, save)` is called once; `save(taste)` stores a change. */
export const mine = { taste: null, save: () => {}, start(taste, save) { this.taste = taste; this.save = save; }, change(next) { this.taste = next; this.save(next); } };
export const judging = () => howFrom(mine.taste);
/**
 * Fills `box` and returns the score, or null while the outfit is incomplete. `worn`: as in style.js. `wardrobe`: the pieces that ideas may use. `again()`: called after the look or the feedback changed.
 * `use(idea)`: called when an idea is tapped; without it, ideas are only shown. `more`: made-up pieces for ideas beyond the wardrobe.
 */
export function showCheck(box, worn, wardrobe, { use, more = [], again }) {
  const how = judging(), c = check(worn, how); if (c.missing) { box.replaceChildren(el('p', { className: 'status', textContent: c.missing })); return null; }
  const outfit = nameOfOutfit(worn), wrong = c.findings.filter(f => f.mark <= 0.75 && !f.hint).sort((a, b) => a.mark - b.mark), know = c.findings.filter(f => f.hint), fine = c.findings.filter(f => !f.hint && !wrong.includes(f)), tips = ideas(worn, [...wardrobe, ...more], how);
  const look = el('select', { onchange: () => { mine.change({ ...mine.taste, look: look.value }); again(); } }, ...Object.keys(LOOKS).map(n => el('option', { value: n, textContent: n }))); look.value = how.look;
  const reason = f => { const no = f.fault && disagreed(mine.taste, f, outfit), b = el('button', { type: 'button', className: 'no', textContent: no ? 'Undo' : 'Disagree', ariaLabel: `${no ? 'Take back: you disagreed with' : 'Disagree with'}: ${f.text}`, onclick: () => { mine.change(disagree(mine.taste, f, outfit, Date.now())); again(); } }); return el('li', { className: no ? 'off' : '' }, el('span', {}, el('b', { textContent: PRINCIPLES[f.rule][0] }), f.text), ...no || wrong.includes(f) ? [b] : []); };      // only criticism can be disagreed with, which keeps the list calm
  const list = (title, items) => items.length ? [el('h3', { textContent: title }), el('ul', {}, ...items.map(reason))] : [], n = learned(mine.taste).length;
  box.replaceChildren(
    el('label', { className: 'look-choice' }, 'Judge as', look), el('div', { className: 'parts' }, ...Object.entries(c.parts).map(([k, p]) => bar(PARTS[k], p.score))),
    el('p', { className: 'reading', textContent: summary(c, WEIGHTS) }),
    ...list('Could be better', wrong), ...list('What works', fine), ...list('Good to know', know), el('h3', { textContent: 'Ideas to try' }),
    ...tips.length ? tips.map(t => el(use ? 'button' : 'div', { className: 'idea', ...(use && { type: 'button', onclick: () => use(t) }) }, el('span', {}, el('b', { textContent: t.text }), el('small', { textContent: t.why })), el('span', { className: 'gain', textContent: number(t.score), ariaLabel: `New score ${number(t.score)}` })))
      : [el('p', { className: 'status', textContent: more.length ? 'No single change would raise the score.' : 'No single change with your clothes would raise the score.' })],
    el('details', { className: 'theory' }, el('summary', { textContent: 'The theory behind these words' }), el('dl', {}, ...[...new Map(c.findings.map(f => PRINCIPLES[f.rule])).entries()].flatMap(([name, means]) => [el('dt', { textContent: name }), el('dd', { textContent: means })]))),
    ...n ? [el('button', { type: 'button', className: 'quiet learnedlink', textContent: `What the app learned (${n})`, onclick: () => showLearned(again) })] : []);
  return c.score;
}
/** Fills a list with everything learned. Each item can be forgotten. */
export function learnedInto(box, again = () => {}) {
  const fill = () => {
    const list = learned(mine.taste); box.replaceChildren(...list.length ? list.map(x => el('li', {}, el('span', {}, el('b', { textContent: x.title }), el('small', { textContent: x.effect })), el('button', { type: 'button', className: 'no', textContent: 'Forget', ariaLabel: `Forget: ${x.title}`, onclick: () => { mine.change(forget(mine.taste, x)); fill(); again(); } })))
      : [el('li', { className: 'status', textContent: 'Nothing yet. Tap “Disagree” beside a reason in any style check.' })]);
  };
  fill();
}
/** The same list on top of a style check, so that the outfit stays open behind it. */
function showLearned(again) {
  const page = $('learned'); learnedInto($('learnedList'), again);
  $('learnedClose').onclick = () => page.close(); page.onclick = e => { if (e.target === page) page.close(); }; if (!page.open) page.showModal();
}
