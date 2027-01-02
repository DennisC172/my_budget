import { allPieces, imagesOf, putPieces, putPreview, deletePiece, allOutfits, putOutfits, deleteOutfit, readTaste, putTaste } from './db.js';
import { pack, unpack, backupDue } from './backup.js';
import { findGarment, canvas, release } from './cutout.js';
import { findOutfit } from './outfit.js';
import { complete, canComplete, canMirror } from './complete.js';
import { LOWER } from './draw.js';
import { lookOf, suggest } from './learn.js';
import { GROUPS, groupOf, nameType, isExtra } from './types.js';
import { openDressing, pictureOf, idsOf, assemble, wornOf } from './dressing.js';
import { showCheck, learnedInto, judging, mine as style } from './stylepanel.js';
import { FRESH } from './taste.js';
import { check, recolored } from './style.js';
import { openLooks } from './looks.js';
import { setUpMenu } from './menu.js';
import { pickType } from './picker.js';
import { fillStart, startPage, startSay } from './startpage.js';
import { openAdvice, closeAdvice } from './advice.js';
import { openColors, closeColors } from './colorscreen.js';
import { METALS, isJewelry, isMetal, hasLength, firstColor, jewelColors, flat } from './jewelry.js';
import { mainColors, NAMED, PALETTE, nameOfHex } from './color.js';

const $ = id => document.getElementById(id);
const PATTERNS = ['Plain', 'Textured', 'Striped', 'Checked', 'Graphic', 'Other pattern'];
const GEN = 16;                                        // raise when completed garments should be made again
const SIZES = ['Short', 'Regular', 'Long'], WAISTS = ['Low', 'Normal', 'High'], VOLUMES = ['Slim', 'Regular', 'Loose'], STYLES = ['Casual', 'Smart casual', 'Formal', 'Sporty'];
const MAX = 1000;
const LOOKS = 'wardrobe-looks';                      // remembers for which GEN the outfit pictures were made
let pieces = [], outfits = [], shelf = 'clothes', filter = 'All', urls = [], draft = null, tool = 'erase', backupFile = null;

function show(id) { for (const v of ['home', 'editor', 'outfit', 'settings', 'dressing', 'looks', 'advice', 'colors-screen', 'start']) $(v).hidden = v !== id; scrollTo(0, 0); }
function el(tag, props = {}, ...kids) { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; }
const cap = s => s[0].toUpperCase() + s.slice(1);
const label = p => p.name || cap(`${p.colors[0]?.name ?? ''} ${nameType(p.type).replace(/^(Casual|Zip|Dress) (?=shirt|jacket|trousers)/, m => p.type.startsWith('Dress ') ? m : '').toLowerCase()}`.trim().replace(/^(\w+) \1\b/i, '$1'));

/* ---------- wardrobe ---------- */
async function refresh() {
  outfits = (await allOutfits()).sort((a, b) => b.added - a.added);
  pieces = (await allPieces()).sort((a, b) => b.added - a.added);
  urls.forEach(URL.revokeObjectURL); urls = [];
  const present = Object.keys(GROUPS).filter(g => pieces.some(p => groupOf(p.type) === g));
  if (filter !== 'All' && !present.includes(filter)) filter = 'All';
  const onOutfits = shelf === 'outfits' && pieces.length > 0; $('filters').hidden = onOutfits || present.length < 2;
  $('filters').replaceChildren(...['All', ...present].map(g => {
    const b = el('button', { textContent: g, onclick: () => { filter = g; refresh(); } }); b.setAttribute('aria-pressed', g === filter); return b;
  }));
  $('grid').replaceChildren(...pieces.filter(p => filter === 'All' || groupOf(p.type) === filter).map(p => {
    let url = ''; if (p.preview) { url = URL.createObjectURL(new Blob([p.preview], { type: 'image/png' })); urls.push(url); }
    const dots = el('span', { className: 'dots' }, ...p.colors.map(c => { const i = el('i'); i.style.background = c.hex; return i; }));
    return el('button', { className: 'piece', onclick: () => editPiece(p) },
      el('span', { className: 'pic' }, el('img', { src: url, alt: '' })), el('span', { className: 'label', textContent: label(p) }), dots);
  }));
  $('outfits').replaceChildren(...outfits.map(o => {
    const url = URL.createObjectURL(new Blob([o.picture], { type: 'image/jpeg' })); urls.push(url);
    const c = check(wornOf(o, pieces), judging());
    return el('button', { className: 'piece look', onclick: () => wearOne(o.id) }, el('span', { className: 'pic' }, el('img', { src: url, alt: '' }), o.liked ? el('i', { className: 'liked', textContent: '♥', title: 'Favorite' }) : '', c.missing ? '' : el('b', { className: 'mark', textContent: c.score.toFixed(1), ariaLabel: `Style ${c.score.toFixed(1)} of 10` })), el('span', { className: 'label', textContent: lookName(o) }));
  }));
  $('shelf').hidden = !pieces.length; $('shelf').replaceChildren(...[['clothes', 'Clothes'], ['outfits', 'Outfits']].map(([k, t]) => { const b = el('button', { textContent: t, onclick: () => { shelf = k; refresh(); } }); b.setAttribute('aria-pressed', k === shelf); return b; }));
  $('grid').hidden = $('addPieces').hidden = onOutfits; $('outfits').hidden = $('looksDock').hidden = !onOutfits; $('noOutfits').hidden = !onOutfits || outfits.length > 0;
  $('empty').hidden = pieces.length > 0; $('remind').hidden = !backupDue([...pieces, ...outfits], lastBackup());
}

/* ---------- outfits on the mannequin ---------- */
/** The photo, mask and colors of one piece, ready to draw with. */
async function readPiece(p) {
  const own = await imagesOf(p.id), [photo, mask] = await Promise.all([load(new Blob([own.photo], { type: 'image/jpeg' })), load(new Blob([own.mask], { type: 'image/png' }))]);
  return { photo: toCanvas(photo), mask: toCanvas(mask), colors: labelled(p.colors) };
}
const lookName = o => o.name || cap((idsOf(o).toReversed().map(id => pieces.find(p => p.id === id)).filter(Boolean).map(p => p.name || label(p).toLowerCase()).join(', ')) || 'empty outfit');      // its last piece was just deleted
/** `back`: where to go when the screen is left, if not to the lists. */
function tryOn(o, back) {
  show('dressing');
  openDressing(o, pieces, { read: readPiece, label, ask, remove: deleteOutfit, save: async q => { await putOutfits([{ ...q, ...(outfits.find(x => x.id === q.id)?.liked && { liked: true }) }]); navigator.storage?.persist?.(); }, leave: async () => { await refresh(); if (back) back(); else show('home'); } });
}
/** The mannequin wears the saved outfits, starting with this one. */
function wearOne(id) {
  if (!outfits.length) { shelf = 'outfits'; refresh(); return show('home'); }                    // the last one was just deleted
  show('looks');
  openLooks(id, { outfits: () => outfits, pieces: () => pieces, read: readPiece, name: lookName, edit: o => tryOn(o, () => wearOne(o.id)), leave: () => { shelf = 'outfits'; refresh(); show('home'); },
    save: async o => { await putOutfits([o]); await refresh(); return outfits.find(q => q.id === o.id); },
    like: async o => { const now = (await allOutfits()).find(q => q.id === o.id); if (!now) return null; const next = { ...now, liked: !now.liked }; await putOutfits([next]); await refresh(); return outfits.find(q => q.id === o.id); } });
}
/** The page that explains one way to add or check clothes and offers the camera and the photos. */
function begin(name) { fillStart(name, { go: action => ({ jewelryList: newJewelry, mannequin: () => tryOn(null), advice: advise })[action](), list: box => learnedInto(box) }); show('start'); }
/** What happens with the photo chosen on each of those pages. */
const WITH_PHOTO = { outfit: f => newOutfit(f), check: f => newOutfit(f, true), single: f => newPiece(f), jewelry: f => newPiece(f, 'Pendant necklace') };
/** Outfits recommended from the wardrobe. */
const ideaTools = (again, close) => ({ pieces: () => pieces, outfits: () => outfits, read: readPiece, name: lookName, label, leave: async () => { await refresh(); show('home'); }, save: async o => { await putOutfits([o]); navigator.storage?.persist?.(); await refresh(); }, open: o => { close(); tryOn(o, again); } });
function advise() { show('advice'); openAdvice(ideaTools(advise, closeAdvice)); }
function matchColors() { show('colors-screen'); openColors(ideaTools(matchColors, closeColors)); }
const wornIn = id => outfits.filter(o => idsOf(o).includes(id));
/** After a piece changed or was deleted, the outfits that use it get a new picture. An outfit with nothing left is removed. */
let renewal = Promise.resolve();
function renewOutfits(list) { return list.length ? renewal = renewal.then(() => renewNow(list.map(o => o.id))) : renewal; }   // one after another, so that quick changes don't overwrite each other
async function renewNow(ids) {
  const stored = async id => (await allOutfits()).find(o => o.id === id);
  for (const id of ids) {
    try {
      const o = await stored(id); if (!o) continue;
      const has = id => pieces.some(q => q.id === id), kept = { ...o, layers: o.layers.filter(l => has(l.id)), pieces: Object.fromEntries(Object.entries(o.pieces).filter(([, p]) => has(p))) };
      if (!idsOf(kept).length) { await deleteOutfit(id); continue; }
      const picture = await pictureOf(kept, pieces, readPiece);
      if (JSON.stringify(await stored(id)) === JSON.stringify(o)) await putOutfits([{ ...kept, picture }]);   // unless edited or deleted meanwhile
    } catch (e) { console.error(e); }
  }
  await refresh();
}
/** Draws the small pictures that are missing: after the upgrade to version 6, or after restoring a backup. */
async function addPreviews() {
  const missing = pieces.filter(p => !p.preview); if (!missing.length) return;
  for (const p of missing) {
    const own = await imagesOf(p.id); if (!own) continue;
    try { await putPreview(p.id, await preview(toCanvas(await load(new Blob([p.whole && own.full || own.cutout], { type: 'image/png' }))))); } catch (e) { console.error(e); }
  }
  await refresh();
}
const PREVIEW = 360;
/** A smaller, smoothly scaled copy. */
function shrink(c, size) {
  const k = Math.min(1, size / Math.max(c.width, c.height)), s = canvas(Math.max(1, Math.round(c.width * k)), Math.max(1, Math.round(c.height * k))), x = s.getContext('2d');
  x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, s.width, s.height); return s;
}
const preview = c => bytes(shrink(c, PREVIEW), 'image/png');

/* ---------- editor ---------- */
const load = blob => new Promise((resolve, reject) => {
  const url = URL.createObjectURL(blob), img = new Image();
  img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
  img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('unreadable')); }; img.src = url;
});
function toCanvas(img, max = Infinity) {
  const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const c = canvas(Math.round(img.naturalWidth * k), Math.round(img.naturalHeight * k));
  const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height); return c;
}
function draw() { if (view === 'photo') paint($('canvas'), draft); else drawFull($('canvas'), draft.done, view === 'estimate'); }
/** Shows a completed garment. With `tint`, the parts that were not photographed turn orange. */
function drawFull(c, { full, real }, tint) {
  c.width = full.width; c.height = full.height; const x = c.getContext('2d'); x.drawImage(full, 0, 0); if (!tint) return;
  x.globalCompositeOperation = 'source-atop'; x.fillStyle = '#f08a24a0'; x.fillRect(0, 0, c.width, c.height); x.drawImage(real, 0, 0); x.globalCompositeOperation = 'source-over';
}
const estimated = done => done.cutout ? 'The photographed part, recolored' : done.drawn ? 'Shown by type, in the photographed color' : `About ${Math.min(95, Math.max(5, Math.round((1 - done.share) * 20) * 5))}% estimated`;
let view = 'photo';
const VIEWS = { full: 'Complete', estimate: 'Show estimates', photo: 'Photographed' };
function viewButtons(box, now, pick, tint = true) { box.replaceChildren(...Object.entries(VIEWS).filter(([k]) => tint || k !== 'estimate').map(([k, t]) => { const b = el('button', { type: 'button', textContent: t, onclick: () => pick(k) }); b.setAttribute('aria-pressed', k === now); return b; })); }
let viewing = 0;
async function setView(v) {
  const mine = ++viewing, own = draft;
  if (v !== 'photo' && !draft.done) { draft.type = $('type').value; let done; try { done = await complete(draft); } catch (e) { console.error(e); } if (mine !== viewing || own !== draft) return; draft.done = done; if (!done) v = 'photo'; }
  view = v; $('tools').hidden = v !== 'photo'; $('viewNote').hidden = v === 'photo';
  if (v === 'estimate' && (draft.done.drawn || draft.done.cutout)) view = 'full';
  if (v !== 'photo') $('viewNote').textContent = `${estimated(draft.done)}. ${draft.done.cutout ? '' : draft.done.drawn ? 'Pick the exact type, fit and length below.' : 'The rest is from your photo.'} ${draft.colors[0]?.picked ? 'Shown in the color you picked.' : 'The color is read from the photo.'}`;
  viewButtons($('view'), view, setView, !draft.done?.drawn && !draft.done?.cutout); draw(); if (isJewelry($('type').value)) jewelRows();
}
function viewBar() { const by = canComplete({ ...draft, type: $('type').value }), on = !!draft.mask && (by || !!draft.colors[0]?.picked); $('view').hidden = $('wholeRow').hidden = !on; $('sizeRow').hidden = !on || !by || isExtra($('type').value); $('riseRow').hidden = !on || !LOWER[$('type').value]; $('makeRow').hidden = !on || !canMirror({ ...draft, type: $('type').value }); $('make').checked = draft.make === 'photo'; $('whole').checked = !!draft.whole; setView(on && draft.whole ? 'full' : 'photo'); jewelRows(); }
function paint(c, { photo, mask }) {
  const x = c.getContext('2d', { willReadFrequently: true });
  if (c.width !== photo.width || c.height !== photo.height) { c.width = photo.width; c.height = photo.height; }
  x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, c.width, c.height);
  if (!mask) { x.drawImage(photo, 0, 0); return; }
  x.drawImage(mask, 0, 0); x.globalCompositeOperation = 'source-in'; x.drawImage(photo, 0, 0); x.globalCompositeOperation = 'source-over';
}
const colorsOf = c => mainColors(c.getContext('2d').getImageData(0, 0, c.width, c.height));
function readColors() { draft.colors = jewelColors($('type').value, colorsOf($('canvas'))); showColors(); }
/** Jewelry has a metal and, for necklaces, a length, but no pattern or volume. A piece picked from the list has no photo to show or to brush. */
function jewelRows() {
  const type = $('type').value, own = isJewelry(type); $('patternRow').hidden = $('volumeRow').hidden = own; $('metalRow').hidden = !own || !isMetal(type);
  $('metal').replaceChildren(...Object.entries(METALS).map(([name, hex]) => { const b = el('button', { type: 'button', textContent: cap(name), onclick: () => { draft.colors = [{ share: 1, name, hex, fixed: true, picked: true }]; showColors(); draft.done = null; draft.whole = true; viewBar(); } }); b.setAttribute('aria-pressed', draft.colors[0]?.hex === hex); return b; }));
  if (own) { $('sizeRow').hidden = !hasLength(type); $('makeRow').hidden = true; } if (draft.listed) { $('view').hidden = $('wholeRow').hidden = $('tools').hidden = true; $('viewNote').textContent = 'The mannequin wears it like this, in the color you choose.'; }
}
/** A necklace or bracelet without a photo: its picture is the one the app has for that type. */
function newJewelry() {
  pickType('', type => { draft = { photo: canvas(1, 1), mask: canvas(1, 1), undo: [], colors: [firstColor(type)], type, pattern: 'Plain', volume: 'Regular', style: 'Casual', name: '', listed: true, whole: true }; openEditor(); $('save').disabled = false; viewBar(); }, ['Necklaces', 'Bracelets']);
}
/** The stored photo and outline of such a piece. */
async function listedImages(p) {
  const pic = await flat(p), photo = canvas(pic.width, pic.height), g = photo.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, pic.width, pic.height); g.drawImage(pic, 0, 0); return { ...p, photo, mask: pic, own: null, done: null };
}
function showColors() {
  $('colors').replaceChildren(...draft.colors.map((c, i) => {
    const dot = el('span', { className: 'swatch' }); dot.style.background = c.hex;
    const b = el('button', { type: 'button', onclick: () => editColor(i) }, dot, cap(c.name)); b.setAttribute('aria-label', `${i ? 'Color' : 'Main color'}: ${c.name}. Change`); return b;
  }), ...(draft.colors.length < 4 ? [el('button', { type: 'button', textContent: 'Add a color', onclick: () => editColor(draft.colors.length) })] : []));
}
function editColor(i) {
  scrollTo(0, 0); let main = JSON.stringify(draft.colors[0]);
  pickColor(draft, i, () => {
    showColors(); const now = JSON.stringify(draft.colors[0]); if (now === main) return; main = now;   // only the main color changes the picture
    draft.done = null; draft.whole = true; viewBar();
  });
}

/* ---------- color palette ---------- */
// colors[0] is the garment's main color. `picked` means the user chose it, so the drawing uses it instead of the photo's color.
/** Before version 7 only the color's name could be changed. Such a label now sets the color too. */
const labelled = colors => colors.map((c, i) => c.fixed && !c.picked && NAMED[c.name] && nameOfHex(c.hex) !== c.name ? { ...c, hex: NAMED[c.name], ...(i === 0 && { picked: true }) } : { ...c });
let paletteTimer, paletteLate = null;
/** Opens the palette for color `i` of `p` and calls `changed` after each choice, slightly delayed so that fast changes stay smooth. */
function pickColor(p, i, changed) {
  closePalette(); const own = canvas(1, 1); paint(own, p); const photo = colorsOf(own);
  p.look ??= lookOf({ ...p, colors: photo, group: groupOf(p.type) });         // similar pieces are recognized by their color in photos
  const later = () => { clearTimeout(paletteTimer); paletteLate = () => { paletteLate = null; changed(); }; paletteTimer = setTimeout(() => paletteLate?.(), 120); fill(); };
  const set = hex => {
    hex = hex.toLowerCase(); const back = i === 0 && hex === photo[0]?.hex;
    p.colors[i] = back ? { ...photo[0] } : { share: 0, ...p.colors[i], hex, name: nameOfHex(hex), fixed: true, ...(i === 0 && { picked: true }) }; later();
  };
  const chip = (hex, name) => { const b = el('button', { type: 'button', className: 'cell', onclick: () => set(hex) }); b.style.background = hex; b.setAttribute('aria-label', name); b.setAttribute('aria-pressed', p.colors[i]?.hex === hex); return b; };
  function fill() {
    const c = p.colors[i]; $('paletteTitle').textContent = `${i ? 'Color' : 'Main color'}${c ? ': ' + c.name : ''}`; $('paletteNow').style.background = c?.hex ?? 'transparent';
    $('palettePhoto').replaceChildren('From the photo', ...photo.map(q => chip(q.hex, `${q.name}, from the photo`)));
    $('paletteGrid').replaceChildren(...PALETTE.flat().map(h => chip(h, nameOfHex(h)))); $('anyColor').value = c?.hex ?? '#808080';
    $('paletteMain').hidden = !i || !c; $('paletteRemove').hidden = !c || p.colors.length < 2;
  }
  $('anyColor').oninput = e => set(e.target.value);
  $('paletteMain').onclick = () => { const [c] = p.colors.splice(i, 1); p.colors.unshift({ ...c, fixed: true, picked: true }); i = 0; later(); };
  $('paletteRemove').onclick = () => { p.colors.splice(i, 1); if (i === 0) p.colors[0] = { ...p.colors[0], fixed: true, picked: true }; else p.colors[0].fixed = true; later(); closePalette(); };
  fill(); $('palette').hidden = false; document.body.classList.add('picking');
}
function closePalette() { clearTimeout(paletteTimer); paletteLate?.(); $('palette').hidden = true; document.body.classList.remove('picking'); }
function options(box, list, key) {
  box.replaceChildren(...list.map(v => {
    const b = el('button', { type: 'button', textContent: v, onclick: () => { draft[key] = v; options(box, list, key); if (key !== 'style') reshape(); } });
    b.setAttribute('aria-pressed', draft[key] === v); return b;
  }));
}
/** The user changed what the garment is: remember that, and draw it again. */
function reshape() { draft.taught = !isJewelry($('type').value); draft.done = null; draft.pattern = $('pattern').value; if (draft.mask) { const v = view; viewBar(); if (v !== 'photo' && !$('view').hidden) setView('full'); } }
function setType(t) { $('type').value = t; $('type').textContent = nameType(t); }
function openEditor() {
  $('editorTitle').textContent = draft.id ? 'Edit piece' : 'New piece'; $('remove').hidden = !draft.id;
  setType(draft.type); $('pattern').value = draft.pattern; $('name').value = draft.name;
  options($('volume'), VOLUMES, 'volume'); draft.size ??= 'Regular'; options($('size'), SIZES, 'size'); draft.rise ??= 'Normal'; options($('rise'), WAISTS, 'rise'); options($('style'), STYLES, 'style'); $('undo').disabled = true; $('working').textContent = '';
  jewelRows(); view = 'photo'; $('view').hidden = $('viewNote').hidden = $('wholeRow').hidden = $('sizeRow').hidden = $('riseRow').hidden = $('makeRow').hidden = true; draw(); showColors(); show('editor');
}
async function newPiece(file, type = 'T-shirt') {
  let img; try { img = await load(file); } catch { return startSay('That photo could not be opened. Try another one.'); }
  const mine = draft = { photo: toCanvas(img, MAX), mask: null, undo: [], colors: [], type, pattern: 'Plain', volume: 'Regular', style: 'Casual', name: '' };
  openEditor(); $('save').disabled = true; $('tools').hidden = true; $('colors').textContent = '';
  $('working').textContent = 'Cutting out the piece…';
  let mask;
  try { mask = await findGarment(mine.photo); } catch (e) { console.error(e); }
  if (draft !== mine) return;                       // cancelled meanwhile
  if (mask) { mine.mask = mask; $('working').textContent = ''; }
  else {                                            // still usable: keep the whole photo and let the brush do it
    mine.mask = canvas(mine.photo.width, mine.photo.height); const x = mine.mask.getContext('2d'); x.fillRect(0, 0, mine.photo.width, mine.photo.height);
    $('working').textContent = 'The background could not be removed. Erase it with the brush, or try again.';
  }
  draw(); readColors(); $('save').disabled = false; $('tools').hidden = false;
}
async function editPiece(p) {
  const own = await imagesOf(p.id);
  const [photo, mask] = await Promise.all([load(new Blob([own.photo], { type: 'image/jpeg' })), load(new Blob([own.mask], { type: 'image/png' }))]);
  draft = { ...p, colors: labelled(p.colors), photo: toCanvas(photo), mask: toCanvas(mask), undo: [], own };
  openEditor(); $('save').disabled = false; $('tools').hidden = !!draft.listed; viewBar();
}
const bytes = (c, type, q) => new Promise((resolve, reject) => c.toBlob(b => b ? resolve(b.arrayBuffer()) : reject(new Error('image not saved')), type, q));
function cropped(c = $('canvas')) {
  const { width: w, height: h } = c, d = c.getContext('2d').getImageData(0, 0, w, h).data;
  let l = w, t = h, r = -1, b = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 40) { if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; if (y > b) b = y; }
  if (r < 0) return null;
  const o = canvas(r - l + 1, b - t + 1); o.getContext('2d').drawImage(c, -l, -t); return o;
}
/** `own` holds the images as already stored: the photo is never encoded twice, and the cutout only again after the brush was used. */
async function record({ photo, mask, undo, done, full, fullReal, own, brushed, ...rest }, cut) {
  const kept = brushed ? null : own;
  rest.gen = GEN; rest.look ??= lookOf({ mask, ...rest, group: groupOf(rest.type) });
  if (rest.fit || rest.whole) { done ??= await complete({ photo, mask, ...rest }); rest.whole = !!rest.whole && !!done; if (done) { rest.share = done.share; rest.full = await bytes(done.full, 'image/png'); rest.fullReal = await bytes(done.real, 'image/png'); } }
  return { ...rest, preview: await preview(rest.whole && done ? done.full : cut), id: rest.id ?? crypto.randomUUID(), added: rest.added ?? Date.now(),
    photo: own?.photo ?? await bytes(photo, 'image/jpeg', 0.85), mask: kept?.mask ?? await bytes(mask, 'image/png'), cutout: kept?.cutout ?? await bytes(cut, 'image/png') };
}
async function save() {
  closePalette(); if (draft.listed) draft = await listedImages({ ...draft, type: $('type').value });
  const own = canvas(1, 1); paint(own, draft); const cut = cropped(own); if (!cut) { $('working').textContent = 'Everything is erased. Bring back the piece before saving.'; return; }
  $('save').disabled = true;
  try {
    await putPieces([await record({ ...draft, type: $('type').value, pattern: $('pattern').value, name: $('name').value.trim() }, cut)]);
    navigator.storage?.persist?.(); const used = draft.id ? wornIn(draft.id) : []; draft = null; shelf = 'clothes'; await refresh(); show('home'); renewOutfits(used);
  } catch (e) { console.error(e); $('save').disabled = false; $('working').textContent = e?.name === 'QuotaExceededError' ? 'This phone is out of space, so the piece was not saved.' : 'The piece was not saved. Try again.'; }
}

/* ---------- outfit photo ---------- */
let outfit = null;
/** `checking`: the photo is opened for advice, so the style check comes first and saving is only an extra. */
async function newOutfit(file, checking = false) {
  let img; try { img = await load(file); } catch { return startSay('That photo could not be opened. Try another one.'); }
  const mine = outfit = { id: crypto.randomUUID(), found: [], checking }, c = $('outfitPhoto'), small = toCanvas(img, MAX), msg = t => { if (outfit === mine) $('outfitMsg').textContent = t; };
  c.width = small.width; c.height = small.height; c.getContext('2d').drawImage(small, 0, 0);
  $('found').replaceChildren(); $('outfitSave').hidden = $('foundView').hidden = $('photoCheck').hidden = true;
  $('outfitTitle').textContent = checking ? 'Check a photo' : 'Clothes in this photo'; $('outfitCancel').textContent = checking ? 'Done' : 'Cancel'; $('outfitSave').className = checking ? 'secondary' : 'primary'; $('found').before($('foundView')); if (checking) $('foundView').before($('photoCheck')); else $('found').after($('photoCheck'));
  msg('Finding the person…'); show('outfit');
  let found;
  try { found = await findOutfit(img, msg); } catch (e) { console.error(e); if (outfit === mine) msg('The clothes could not be separated. Close other apps and try again, or add each piece on its own.'); return; }
  finally { release(); }
  if (outfit !== mine) return;                       // cancelled meanwhile
  msg('Completing the hidden parts…'); mine.found = found.map(newFound);
  for (const p of mine.found) { await new Promise(r => setTimeout(r, 20)); if (outfit !== mine) return; await finishPiece(p); }
  if (outfit !== mine) return;
  showFound();
}
function newFound(p) {
  const c = canvas(1, 1); paint(c, p); p = { volume: 'Regular', size: 'Regular', rise: 'Normal', style: 'Casual', pattern: 'Plain', ...p, keep: true, whole: true, colors: colorsOf(c) };
  p.look = lookOf({ ...p, group: groupOf(p.type) }); const s = suggest(p.look, pieces); return s ? { ...p, ...s, taught: true, learned: true } : p;
}
async function finishPiece(p) { try { p.done = await complete(p); } catch (e) { console.error(e); p.done = null; } }
let foundView = 'full';
function showFound() {
  const { found } = outfit;
  $('outfitMsg').textContent = found.length ? outfit.checking ? 'Nothing is saved unless you choose to. If a type or color below is wrong, correct it and the score follows. Patterns are not judged.' : 'Pick the exact type of each piece, and it is drawn that way. The app remembers your choices for similar clothes.'
    : 'No clothes were found. Use a photo with one person, well lit, with most of the body in frame.';
  $('foundView').hidden = !found.some(p => p.done); const tint = found.some(p => p.done && !p.done.drawn && !p.done.cutout); if (!tint && foundView === 'estimate') foundView = 'full';
  viewButtons($('foundView'), foundView, k => { foundView = k; showFound(); }, tint);
  $('found').replaceChildren(...found.map(p => {
    const c = canvas(1, 1); paint(c, p); p.cut = cropped(c); if (!p.cut) { p.keep = false; return ''; }
    p.colors ??= colorsOf(c); let pic = p.cut; if (p.done && foundView !== 'photo') { pic = canvas(1, 1); drawFull(pic, p.done, foundView === 'estimate'); } pic = shrink(pic, 560);
    const again = async () => { p.taught = true; p.learned = false; await finishPiece(p); if (outfit) showFound(); };
    const pick = (list, key, name) => { const q = el('select', { onchange: () => { p[key] = q.value; again(); } }, ...list.map(v => el('option', { value: v, textContent: v === 'Regular' || v === 'Normal' ? name : key === 'rise' ? v + ' waist' : v }))); q.value = p[key]; q.setAttribute('aria-label', name); return q; };
    const s = el('button', { type: 'button', className: 'typebutton', textContent: nameType(p.type), onclick: () => pickType(p.type, t => { p.type = t; again(); }) }); s.setAttribute('aria-label', `Type: ${nameType(p.type)}. Change`);
    const dots = el('button', { type: 'button', className: 'dots pickdots', onclick: () => { const i = outfit.found.indexOf(p); pickColor(p, 0, async () => { await finishPiece(p); if (!outfit) return; if (foundView === 'photo') foundView = 'full'; const y = scrollY; showFound(); scrollTo(0, y); }); $('found').children[i]?.scrollIntoView({ block: 'start' }); } }, ...p.colors.map(q => { const i = el('i', { title: q.name }); i.style.background = q.hex; return i; }), 'Change color');
    const box = el('div', { className: 'found' }, el('span', { className: 'pic' }, pic), dots, s);
    const b = el('button', { type: 'button', className: 'quiet', onclick: () => { p.keep = !p.keep; mark(); } }), mark = () => { b.textContent = p.keep ? 'Leave out' : 'Include'; box.classList.toggle('off', !p.keep); saveLabel(); };
    if (p.done?.drawn && p.type !== 'Belt' && !isJewelry(p.type) && !isExtra(p.type)) box.append(el('span', { className: 'pair' }, pick(VOLUMES, 'volume', 'Fit'), pick(SIZES, 'size', 'Length'), LOWER[p.type] ? pick(WAISTS, 'rise', 'Waist') : ''));
    box.append(el('span', { className: 'share', textContent: p.learned ? 'Suggested from your earlier choices' : p.done ? estimated(p.done) : 'Photographed part only' }));
    if (canMirror(p)) box.append(el('button', { type: 'button', className: 'quiet', textContent: p.make === 'photo' ? 'Draw by type instead' : 'Keep shape from photo', onclick: async () => { p.make = p.make === 'photo' ? 'type' : 'photo'; await finishPiece(p); if (outfit) showFound(); } }));
    box.append(b);
    if (p.joined) box.append(el('button', { type: 'button', className: 'quiet', textContent: 'Join with inner layer', onclick: async () => {
      const mine = outfit; outfit.found = found.filter(q => q.layer !== 'inner').map(q => q === p ? newFound(p.joined) : q); for (const q of mine.found) if (q.done === undefined) await finishPiece(q); if (outfit === mine) showFound(); } }));
    mark(); return box;
  }).filter(Boolean));
  saveLabel();
}
function saveLabel() { const n = outfit.found.filter(p => p.keep).length; $('outfitSave').hidden = !outfit.found.length; $('outfitSave').disabled = !n; $('outfitSave').textContent = n ? `Save ${count(n)}` : 'Nothing selected'; judge(); }
/** The style check of the clothes in the photo, without saving them. Patterns are not recognized in photos, so they are left out. */
function judge() {
  const worn = assemble(outfit.found.filter(p => p.keep).map((p, i) => ({ ...p, id: `${outfit.id} ${i}`, pattern: undefined }))); $('photoCheck').hidden = !outfit.found.length;
  const score = showCheck($('photoCheckBody'), worn, pieces, { more: recolored(worn), again: judge }); $('photoScore').textContent = score === null ? '' : `${score.toFixed(1)} of 10`;
}
async function saveOutfit() {
  $('outfitSave').disabled = true;
  try {
    const id = crypto.randomUUID(), now = Date.now(), list = [];   // the shared outfit id remembers which pieces were worn together
    for (const [i, { photo, mask, cut, colors, type, layer, fit, done, whole, volume, size, rise, style, pattern, make, look, taught }] of outfit.found.filter(p => p.keep).entries())
      list.push(await record({ photo, mask, colors, type, fit, done, whole, outfit: id, ...(layer && { layer }), ...(make && { make }), ...(taught && { taught }), look, pattern, volume, size, ...(LOWER[type] && { rise }), style, name: '', added: now - i }, cut));
    await putPieces(list); navigator.storage?.persist?.(); outfit = null; shelf = 'clothes'; await refresh(); show('home');
  } catch (e) { console.error(e); $('outfitSave').disabled = false; $('outfitMsg').textContent = e?.name === 'QuotaExceededError' ? 'This phone is out of space, so nothing was saved.' : 'The pieces were not saved. Try again.'; }
}

/* brush */
let last = null;
const at = e => { const c = $('canvas'), r = c.getBoundingClientRect(); return [(e.clientX - r.left) * c.width / r.width, (e.clientY - r.top) * c.height / r.height, c.width / r.width]; };
function stroke(e) {
  const [x, y, k] = at(e), m = draft.mask.getContext('2d');
  m.globalCompositeOperation = tool === 'erase' ? 'destination-out' : 'source-over'; m.strokeStyle = '#000'; m.lineCap = 'round'; m.lineWidth = $('brush').value * k;
  m.beginPath(); m.moveTo(...(last ?? [x, y])); m.lineTo(x + 0.01, y); m.stroke(); m.globalCompositeOperation = 'source-over'; last = [x, y]; draw();
}
$('canvas').onpointerdown = e => {
  if (!draft?.mask || !e.isPrimary || view !== 'photo') return; draft.done = null; draft.brushed = true; $('canvas').setPointerCapture(e.pointerId);
  const c = canvas(draft.mask.width, draft.mask.height); c.getContext('2d').drawImage(draft.mask, 0, 0);
  draft.undo.push(c); if (draft.undo.length > 8) draft.undo.shift(); $('undo').disabled = false; last = null; stroke(e);
};
$('canvas').onpointermove = e => { if (last && e.isPrimary) stroke(e); };
$('canvas').onpointerup = $('canvas').onpointercancel = () => { if (last) { last = null; recolor(); } };
function recolor() { if (!draft.keep && !draft.colors.some(c => c.fixed)) readColors(); }   // never overwrite a choice the user made
$('undo').onclick = () => { draft.mask = draft.undo.pop(); draft.done = null; $('undo').disabled = !draft.undo.length; draw(); recolor(); };
$('tools').onclick = e => { const t = e.target.dataset.tool; if (!t) return; tool = t; for (const b of $('tools').querySelectorAll('[data-tool]')) b.setAttribute('aria-pressed', b.dataset.tool === t); };

function ask(text, yes, no = 'Keep it') {
  $('confirmText').textContent = text; $('confirmYes').textContent = yes; $('confirmNo').textContent = no; $('confirm').hidden = false; $('confirmNo').focus();
  return new Promise(r => { $('confirmYes').onclick = () => { $('confirm').hidden = true; r(true); }; $('confirmNo').onclick = () => { $('confirm').hidden = true; r(false); }; });
}

/* ---------- backup ---------- */
const lastBackup = () => { try { return JSON.parse(localStorage.getItem('wardrobe-backup')); } catch { return null; } };
async function makeBackup() {
  $('backup').disabled = true; $('backupMsg').textContent = 'Preparing…';
  try {
    const list = await allPieces(), saved = await allOutfits();
    backupFile = new File(await pack(list, imagesOf, saved, style.taste), `wardrobe-${new Date().toISOString().slice(0, 10)}.zip`, { type: 'application/zip' });
    $('backup').hidden = true; $('saveBackup').hidden = false; $('backupMsg').textContent = `Ready: ${count(list.length)}${saved.length ? ` and ${looks(saved.length)}` : ''}, ${mb(backupFile.size)}.`;
  } catch (e) { console.error(e); $('backupMsg').textContent = 'The backup could not be made. Try again.'; }
  $('backup').disabled = false;
}
// Separate tap: iPhone only opens the share sheet directly after a tap.
async function saveBackup() {
  try {
    if (navigator.canShare?.({ files: [backupFile] })) await navigator.share({ files: [backupFile] });
    else { const a = el('a', { href: URL.createObjectURL(backupFile), download: backupFile.name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
    try { localStorage.setItem('wardrobe-backup', JSON.stringify({ at: Date.now() })); } catch {}
    $('backupMsg').textContent = 'Backup file handed over.'; $('remind').hidden = true;
  } catch (e) { if (e.name !== 'AbortError') $('backupMsg').textContent = 'The file could not be shared. Try again.'; }
}
async function restore(file) {
  $('backupMsg').textContent = 'Checking the file…';
  let data; try { data = await unpack(file, groupOf); }
  catch (e) { console.error(e); $('backupMsg').textContent = "That file isn't a wardrobe backup, or it is damaged. Nothing was changed."; return; }
  const have = new Set(pieces.map(p => p.id)), clash = data.ids.filter(id => have.has(id)).length, twice = data.outfits.filter(o => outfits.some(q => q.id === o.id)).length; let done = 0, saved = false;
  $('backupMsg').textContent = '';
  if ((clash || twice) && !await ask(`${[clash && count(clash), twice && looks(twice)].filter(Boolean).join(' and ')} in this backup ${clash + twice === 1 ? 'is' : 'are'} already here. Replace with the backup version?`, 'Replace', 'Cancel')) return;
  try { for (; done < data.ids.length; done++) await putPieces([await data.read(done)]); await putOutfits(data.outfits); if (data.taste) style.change(data.taste); saved = true; }
  catch (e) { console.error(e); }
  await refresh(); await catchUp(); await openSettings();
  $('backupMsg').textContent = saved ? `Restored ${count(done)}${data.outfits.length ? ` and ${looks(data.outfits.length)}` : ''}.` : `Restored ${done} of ${count(data.ids.length)}. The phone may be out of space. You can restore the same file again.`;
}
const looks = n => `${n} ${n === 1 ? 'outfit' : 'outfits'}`;
const count = n => `${n} ${n === 1 ? 'piece' : 'pieces'}`, mb = n => `${(n / 1e6).toFixed(1)} MB`;
async function openSettings() {
  backupFile = null; $('backup').hidden = false; $('saveBackup').hidden = true; $('backupMsg').textContent = '';
  const size = pieces.reduce((s, p) => s + p.bytes + (p.preview?.byteLength ?? 0), 0) + outfits.reduce((s, o) => s + o.picture.byteLength, 0);
  $('storage').textContent = `${count(pieces.length)}${outfits.length ? ` and ${looks(outfits.length)}` : ''}, ${mb(size)}.`; show('settings');
}

/* ---------- start ---------- */
const say = t => { $('status').textContent = t; };
const VERSION = 31;                                    // keep equal to the number of APP in sw.js
const ready = () => say(`Ready to use offline. Version ${VERSION}`);
let full = false, partly = false, again = [5, 20, 60];                   // full: this phone has no space left. partly: the website doesn't have the whole new version yet. again: seconds until each new try
function follow(sw, first) {                         // reports a download until it is finished
  const start = first ? 'Saving the app for offline use (about 90 MB).' : `Version ${VERSION}. Downloading an update.`; $('reload').hidden = true; full = partly = false; say(`${start} Keep the app open…`);
  navigator.serviceWorker.onmessage = ({ data }) => { if (data.full) full = true; else if (data.incomplete) partly = true; else if (data.files) say(`${start} File ${data.saved + 1} of ${data.files}. Keep the app open…`); };
  const check = () => {
    if (sw.state === 'activated') { if (first) ready(); else { say('An update is ready.'); $('reload').hidden = false; } }
    if (sw.state === 'redundant' && $('reload').hidden) setTimeout(failed, 400);                  // the reason can arrive a moment after the failure
  };
  const failed = () => {
    const wait = full || partly ? undefined : again.shift(); if (wait) { say(`${start} The connection was interrupted. Trying again…`); setTimeout(() => offline(first), wait * 1000); }
    else if (partly) say(`${first ? 'Not saved for offline use yet.' : `Version ${VERSION}. An update was found, but it is not complete on the website yet, so nothing was changed.`} Check that all files were uploaded, wait a few minutes and open the app again.`);
    else say(full ? `This phone is out of space, so the ${first ? 'app' : 'update'} could not be saved. Free some space and open the app again.` : `${first ? 'Not saved for offline use yet.' : `Version ${VERSION}. The update did not finish.`} Open the app again on Wi-Fi. It goes on where it stopped.`);
  };
  sw.onstatechange = check; check();
}
async function offline(retry) {                      // retry: undefined on the first call, afterwards whether the app was never saved before
  if (!('serviceWorker' in navigator)) return say("This browser can't keep the app for offline use.");
  const first = retry ?? !navigator.serviceWorker.controller; if (!first && retry === undefined) ready();
  try {
    const reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
    let seen; const look = () => { const sw = reg.installing; if (sw && sw !== seen) { follow(sw, first && !seen); seen = sw; } };
    reg.onupdatefound = look; look(); if (!seen && retry === undefined) ready(); if (retry !== undefined) return;
    // An app reopened from the background does not load again, so ask for updates then too
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
  } catch (e) { console.error(e); if (first) say('Not saved for offline use yet. Open the app again with a good connection.'); }
}
$('paletteDone').onclick = closePalette;
$('reload').onclick = () => location.reload();
$('pattern').replaceChildren(...PATTERNS.map(v => el('option', { textContent: v })));
$('whole').onchange = () => { draft.whole = $('whole').checked; };
$('type').onclick = () => { closePalette(); const was = $('type').value; pickType(was, t => {
  setType(t); if (draft.listed) { if (!isMetal(t) || !isMetal(was)) draft.colors = [firstColor(t)]; } else if (isJewelry(t)) draft.colors = jewelColors(t, draft.colors); else if (isJewelry(was) && !draft.colors[0]?.picked) { const c = canvas(1, 1); paint(c, draft); draft.colors = colorsOf(c); }
  showColors(); jewelRows(); reshape(); }, draft.listed ? ['Necklaces', 'Bracelets'] : null); };
$('pattern').onchange = reshape;
$('make').onchange = () => { draft.make = $('make').checked ? 'photo' : 'type'; draft.done = null; viewBar(); if (!$('view').hidden) setView('full'); };
$('newLook').onclick = () => tryOn(null); $('ideas').onclick = advise;
const list = name => async () => { shelf = name; await refresh(); show('home'); };
setUpMenu({ goClothes: list('clothes'), goOutfits: list('outfits'), goFromPhoto: () => begin('outfit'), goSingle: () => begin('single'), goJewelry: () => begin('jewelry'), goColors: matchColors, goAdvice: advise, goMannequin: () => tryOn(null), goLooks: () => outfits.length ? wearOne() : begin('looks'), goLearned: () => begin('learned'), goCheck: () => begin('check'), openSettings }, () => shelf === 'outfits' && pieces.length ? 'goOutfits' : 'goClothes');
$('add').onclick = () => begin('single'); $('addOutfit').onclick = () => begin('outfit'); $('checkPhoto').onclick = () => begin('check');
for (const id of ['cameraFile', 'libraryFile']) $(id).onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) { startSay('Opening the photo…'); WITH_PHOTO[startPage()]?.(f); } };
$('startBack').onclick = () => show('home');
$('outfitCancel').onclick = () => { closePalette(); outfit = null; begin(startPage()); };
$('outfitSave').onclick = saveOutfit;
$('cancel').onclick = () => { closePalette(); const stored = draft?.id; draft = null; if (stored) show('home'); else begin(startPage()); };
$('save').onclick = save; $('details').onsubmit = e => e.preventDefault();
$('remove').onclick = async () => { const used = wornIn(draft.id); if (await ask(`Delete this piece?${used.length ? ` It will be taken out of ${looks(used.length)}.` : ''} This cannot be undone.`, 'Delete')) { await deletePiece(draft.id); draft = null; await refresh(); show('home'); await renewOutfits(used); } };
$('closeSettings').onclick = () => show('home');
$('backup').onclick = makeBackup; $('saveBackup').onclick = saveBackup;
$('restore').onclick = () => $('restoreFile').click();
$('restoreFile').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) restore(f); };
const iosTab = /iPhone|iPad/.test(navigator.userAgent) && !navigator.standalone;
$('install').hidden = !iosTab;
/** Pieces from outfit photos saved by an older version are completed again, one at a time. */
async function renew() {
  for (const p of pieces.filter(p => p.outfit && p.gen !== GEN)) {
    try {
      const own = await imagesOf(p.id); if (!own) continue;
      const [photo, mask] = await Promise.all([load(new Blob([own.photo], { type: 'image/jpeg' })), load(new Blob([own.mask], { type: 'image/png' }))]);
      const piece = { size: 'Regular', ...p, colors: labelled(p.colors), whole: own.full ? !!p.whole : true, photo: toCanvas(photo), mask: toCanvas(mask), own }, c = canvas(1, 1); paint(c, piece);
      const next = await record(piece, cropped(c));
      if ((await allPieces()).some(q => q.id === p.id && q.gen !== GEN)) await putPieces([next]);   // unless edited or deleted meanwhile
    } catch (e) { console.error(e); }                  // the piece stays as it was and is tried again next time
  }
}
/** Work left over after an update or a restore. */
async function catchUp() {
  if (pieces.some(p => p.outfit && p.gen !== GEN)) { await renew(); await refresh(); }
  await addPreviews();
  // Outfit pictures are made again when the drawings have changed
  let drawn; try { drawn = localStorage.getItem(LOOKS); } catch {} if (drawn !== String(GEN)) { await renewOutfits(outfits); try { localStorage.setItem(LOOKS, GEN); } catch {} }
}
$('remindBackup').onclick = openSettings;
readTaste().then(t => style.start(t ?? FRESH, next => putTaste(next).catch(e => console.error(e)))).then(refresh).then(catchUp).catch(e => { console.error(e); say('Your wardrobe could not be opened. Close the app and open it again.'); });
offline();
