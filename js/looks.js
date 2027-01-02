// The mannequin wears the saved outfits one after another: arrows or a swipe, a heart for favorites, and a closer look. Under it stands the style check, and an idea can be tried on and saved at once. Building an outfit is in dressing.js, storage in app.js.
import { dresser } from './mannequin.js';
import { wornOf, pictureOf } from './dressing.js';
import { showCheck } from './stylepanel.js';

const $ = id => document.getElementById(id);
/** Where each view looks: how much larger, and the height that stays in place, as shares of the picture. */
const VIEWS = { Whole: [1, 0.5], Top: [1.9, 0.2], Legs: [1.8, 0.7], Shoes: [3, 0.985] };
/** The outfit `step` places further, round and round. */
export const beside = (list, id, step) => list[(Math.max(0, list.findIndex(o => o.id === id)) + step + list.length) % list.length];

let close = () => {};
/** `id`: the outfit to start with. `tools`: { outfits(), pieces(), read(piece), name(outfit), like(outfit), save(outfit), edit(outfit), leave() }. */
export function openLooks(id, tools) {
  close(); let now = tools.outfits().find(o => o.id === id) ?? tools.outfits()[0], liked = false, view = 'Whole', turn = 0, drawn = 0, dress = dresser(tools.read), from = null, trial = null;
  const off = new AbortController(), on = (at, type, f) => at.addEventListener(type, f, { signal: off.signal, passive: true });
  const list = () => tools.outfits().filter(o => !liked || o.liked), stage = $('lookStage');
  const put = pic => { stage.width = pic.width; stage.height = pic.height; stage.getContext('2d').drawImage(pic, 0, 0); };
  /** The outfit on the mannequin: the saved one, or with an idea that is being tried on. */
  const shown = () => trial ? { ...now, layers: trial.worn.layers.map(l => ({ id: l.piece.id, open: !!l.open, tuck: !!l.tuck })), pieces: Object.fromEntries(Object.entries(trial.worn.pieces).filter(([, p]) => p).map(([s, p]) => [s, p.id])) } : now;
  /** First the saved small picture, so that switching feels immediate, then the sharp one. */
  async function paint() {
    const mine = ++turn, o = shown(); stage.dataset.sharp = '';
    try {
      if (!trial) { const small = await createImageBitmap(new Blob([o.picture], { type: 'image/jpeg' })); if (mine !== turn) { small.close(); return; } put(small); small.close(); }
      await new Promise(r => setTimeout(r, 180)); if (mine !== turn) return;                          // no work for outfits that are only passed by
      if (++drawn % 6 === 0) { dress.clear(); dress = dresser(tools.read); }                          // keeps memory use small on a phone
      const c = await dress({ body: o.body, ...wornOf(o, tools.pieces()) }); if (mine === turn) { put(c); stage.dataset.sharp = o.id; } c.width = c.height = 0;
    } catch (e) { if (mine === turn) console.error(e); }
  }
  function choices(box, names, value, pick) { box.replaceChildren(...names.map(n => { const b = Object.assign(document.createElement('button'), { type: 'button', textContent: n, onclick: () => pick(n) }); b.setAttribute('aria-pressed', n === value); return b; })); }
  function texts() {
    const all = list(), o = now, name = tools.name(shown());
    $('lookCount').textContent = `Outfit ${all.findIndex(q => q.id === o.id) + 1} of ${all.length}`; $('lookName').textContent = name; stage.setAttribute('aria-label', `Mannequin wearing ${name}`);
    const score = showCheck($('lookCheckBody'), wornOf(shown(), tools.pieces()), tools.pieces(), { again: texts, use: idea => { trial = idea; texts(); paint(); $('lookBox').scrollIntoView({ block: 'center', behavior: 'smooth' }); } });
    $('lookScore').hidden = score === null; if (score !== null) { $('lookScore').textContent = `Style ${score.toFixed(1)}`; $('lookScore').setAttribute('aria-label', `Style score ${score.toFixed(1)} of 10. Show why`); }
    $('lookTry').hidden = !trial; $('lookTryText').textContent = trial ? `Trying on: ${trial.text}` : ''; $('lookBack').hidden = $('lookNext').hidden = all.length < 2;
    $('lookLike').setAttribute('aria-pressed', !!o.liked); $('lookLike').setAttribute('aria-label', o.liked ? 'Remove from favorites' : 'Add to favorites');
    $('lookFilter').hidden = !liked && !tools.outfits().some(q => q.liked); choices($('lookFilter'), ['All', 'Favorites'], liked ? 'Favorites' : 'All', n => { liked = n === 'Favorites'; if (!list().includes(now)) { now = list()[0]; trial = null; paint(); } texts(); });
    choices($('lookView'), Object.keys(VIEWS), view, n => { view = n; zoom(); texts(); });
  }
  function zoom() { const [k, y] = VIEWS[view]; stage.style.transformOrigin = `50% ${y * 100}%`; stage.style.transform = `scale(${k})`; }
  const go = step => { const next = beside(list(), now.id, step); if (next.id === now.id) return; now = next; trial = null; texts(); paint(); };
  $('lookBack').onclick = () => go(-1); $('lookNext').onclick = () => go(1);
  $('lookLike').onclick = async () => { const o = await tools.like(now); if (o?.id === now.id) now = o; if (!list().length) liked = false; if (!list().some(q => q.id === now.id)) { now = list()[0]; trial = null; paint(); } texts(); };
  $('lookScore').onclick = () => $('lookCheck').scrollIntoView({ block: 'start', behavior: 'smooth' });
  $('lookUndo').onclick = () => { trial = null; texts(); paint(); };
  $('lookKeep').onclick = async () => {
    const mine = trial, o = shown(), b = $('lookKeep'); b.disabled = true;
    try { const saved = await tools.save({ ...o, picture: await pictureOf(o, tools.pieces(), tools.read) }); if (trial === mine && now.id === o.id) { trial = null; now = saved; texts(); } }
    catch (e) { console.error(e); if (trial === mine) $('lookTryText').textContent = e?.name === 'QuotaExceededError' ? 'This phone is out of space, so the change was not saved.' : 'The change was not saved. Try again.'; }
    b.disabled = false;
  };
  const box = $('lookBox'); on(box, 'touchstart', e => { from = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null; });
  on(box, 'touchend', e => { if (!from) return; const x = e.changedTouches[0].clientX - from[0], y = e.changedTouches[0].clientY - from[1]; from = null; if (Math.abs(x) > 45 && Math.abs(x) > Math.abs(y) * 1.5) go(x < 0 ? 1 : -1); });
  on(window, 'keydown', e => { if ($('looks').hidden || $('menu').open) return; if (e.key === 'ArrowLeft') go(-1); if (e.key === 'ArrowRight') go(1); });
  close = () => { turn++; off.abort(); dress.clear(); stage.width = stage.height = 1; $('lookCheckBody').replaceChildren(); close = () => {}; };
  $('lookDone').onclick = () => { close(); tools.leave(); }; $('lookEdit').onclick = () => { close(); tools.edit(shown()); };
  zoom(); texts(); paint();
}
