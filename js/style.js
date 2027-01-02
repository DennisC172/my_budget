// The style check. It never sees a photo: it gets an outfit as facts (pieces with type, colors, pattern, fit, length) and returns findings, each with a mark from 0 to 1 and its reason.
// Plain rules, no AI. WEIGHTS says how much each part and each rule counts; taste.js softens rules from feedback. To add a rule: write it in its part, give it a weight here and a principle in theory.js. Weight 0: it explains, but doesn't count.
import { toLab, rgbOf, nameOf } from './color.js';
import { TOPS, LOWER, widthOf, WAIST, dropOf } from './draw.js';
import { familyOf, groupOf, nameType, isExtra } from './types.js';
import { LOOKS, inText } from './looks-table.js';
import { onWheel, turn, schemeOf, hasHue, isWarm, NEAR, OPPOSITE } from './theory.js';
import { layerOf, canOpen, canTuck, slotOf, addLayer, bestOpen, hiddenBy, kindOfSlot } from './mannequin.js';
import { isMetal, jewelColors } from './jewelry.js';

export const WEIGHTS = {
  parts: { color: 0.5, style: 0.2, volume: 0.2, length: 0.1 },
  rules: { scheme: 0, warmth: 0, focus: 3, extension: 1, contrast: 2, pairs: 2, count: 1, echo: 1, leather: 1, level: 3, look: 3, signs: 3, tones: 1, gems: 1, pattern: 3, season: 3, balance: 3, waist: 1, line: 1, hems: 2, top: 1, legs: 1 },
};
/** The whole outfit can score at most this much more than its colors: good proportions don't make up for a color clash. */
const AHEAD = 2;
export { LOOKS };
export const PARTS = { color: 'Color', style: 'Style', volume: 'Volume', length: 'Lengths' };

/* ---------- color ---------- */
const FAMILY = { cream: 'beige', tan: 'brown', rust: 'brown', mustard: 'yellow', 'dark green': 'green', navy: 'dark blue', blue: 'dark blue', denim: 'dark blue', charcoal: 'grey', 'light grey': 'grey', burgundy: 'purple', lilac: 'purple' };
/** The eleven rows of the "Colour Dressing Guide": what goes with a main color, and what makes a tonal outfit with it. White and black go with every color in it. */
const GUIDE = { pink: 'light blue,dark blue,grey,red,beige', red: 'light blue,dark blue,grey,pink,beige', orange: 'green,light blue,dark blue,beige,brown', beige: 'dark blue,purple,brown,yellow,orange', yellow: 'green,dark blue,beige', green: 'orange,purple,yellow,light blue', 'light blue': 'pink,red,orange,dark blue,purple', 'dark blue': 'pink,red,yellow,grey,light blue,purple', purple: 'orange,grey,green,light blue,dark blue', brown: 'beige,orange', grey: 'pink,red,dark blue,purple' };
/** The six sets of the "Old Money" picture. */
const SETS = [['#76220b', '#fff9f2', '#000000'], ['#33471d', '#a4a494', '#f6e5d0'], ['#3e6394', '#ebd8c1', '#af7b4c'], ['#aed1ff', '#ebe4e1', '#747474'], ['#000000', '#e1e1e1', '#ffffff'], ['#003274', '#ffffff', '#a27751']].map(s => s.map(h => toLab(...rgbOf(h))));
const apart = (p, q) => Math.hypot(p[0] - q[0], (p[1] - q[1]) * 2, (p[2] - q[2]) * 2);
/** Lightness, strength, hue. quiet: a color that goes with the others without asking for attention: greys, very dark ones, earth tones and denim. */
export function toneOf(hex) {
  const lab = toLab(...rgbOf(hex)), C = Math.hypot(lab[1], lab[2]), h = (Math.atan2(lab[2], lab[1]) * 180 / Math.PI + 360) % 360, L = lab[0], name = nameOf(lab);
  return { lab, L, C, h, wheel: onWheel(h), name, family: FAMILY[name] ?? name, quiet: C < 0.04 || L < 0.22 || L < 0.36 && C < 0.08 && h > 230 && h < 300 || h > 45 && h < 125 && C < 0.095 || h > 20 && h <= 45 && C < 0.065 && L < 0.55 || h > 225 && h < 275 && C < 0.1 };
}
/** White, cream, ivory and light beige: the light neutrals that are worn together on purpose. */
const isPale = t => t.C < 0.02 ? t.L >= 0.93 : t.L >= 0.8 && t.C < 0.08 && t.h > 45 && t.h < 125;
const ROUGH = /corduroy|cable|suede|denim|jeans|linen|flannel|knit/i, rough = p => p.pattern === 'Textured' || ROUGH.test(p.type), isBold = p => !!p.pattern && !['Plain', 'Textured'].includes(p.pattern);
const listed = (a, b) => a === b || [a, b].some(f => f === 'white' || f === 'black') ? true : !GUIDE[a] || !GUIDE[b] ? null : GUIDE[a].split(',').includes(b) || GUIDE[b].split(',').includes(a);

/* ---------- facts ---------- */
const BY_FAMILY = { 'T-shirts': 1.3, 'Shirts': 2.3, 'Short-sleeve shirts': 1.8, 'Polos': 2, 'Knitwear': 2.5, 'Sweatshirts and sport': 1, 'Denim jackets': 1.6, 'Military jackets': 1.7, 'Bomber jackets': 1.7, 'Leather jackets': 2, 'Light jackets': 1.8, 'Sports jackets': 0.6, 'Cardigans': 2.4, 'Tailored': 3.5, 'Coats': 3, 'Warm jackets': 1.3, 'Jeans': 1.6, 'Workwear and cargo': 1.4, 'Casual pants': 2.2, 'Dress trousers': 3.1, 'Sweatpants and sport': 0.5, 'Shorts': 1.2, 'Skirts': 2, 'Dresses': 2.5 };
const BY_TYPE = { 'Dress shirt': 3.3, 'Denim shirt': 1.7, 'Flannel shirt': 1.6, 'Work shirt': 1.6, 'Western shirt': 1.7, 'Turtleneck': 2.8, 'Sports jersey': 0.2, 'Basketball jersey': 0, 'Parka': 1.5, 'Fishtail parka': 1.5, 'Long puffer coat': 1.2, 'Linen trousers': 2.6, 'Linen pants': 2, 'Drawstring pants': 1.3, 'Denim shorts': 1, 'Baggy jean shorts': 0.9, 'Sweat shorts': 0.4, 'Athletic shorts': 0, 'Basketball shorts': 0, 'Swim shorts': 0.3, 'Curb chain': 1.3, 'Figaro chain': 1.6, 'Rope chain': 2, 'Fine chain': 2.7, 'Pendant necklace': 2.1, 'Cross necklace': 1.8, 'Dog tags': 0.9, 'Pearl necklace': 3, 'Beaded necklace': 1.2, 'Curb bracelet': 1.6, 'Rope bracelet': 2, 'Beaded bracelet': 1.3, 'Pearl bracelet': 3, 'Leather bracelet': 1.3, 'Cuff bracelet': 2.3, 'Bangle': 2.6, 'Baseball cap': 0.9, 'Beanie': 1.3, 'Bucket hat': 1, 'Fedora': 3, 'Flat cap': 2.3, 'Chunky knit scarf': 1.7, 'Draped scarf': 3, 'Bandana': 1.2, 'Backpack': 1.2, 'Tote bag': 1.6, 'Messenger bag': 1.8, 'Crossbody bag': 1.5, 'Duffel bag': 1.7, 'Briefcase': 3.6, 'Sneakers': 1.4, 'Boots': 2, 'Dress shoes': 3.9, 'Loafers': 2.9 };
const TAG = { Formal: 0.6, 'Smart casual': 0.3, Sporty: -0.5 };
/** How dressy a piece is, from 0 (gym) to 4 (suit). */
export const levelOf = p => Math.min(4, Math.max(0, (BY_TYPE[p.type] ?? BY_FAMILY[familyOf(p.type)] ?? 2) + (TAG[p.style] ?? 0)));
/** Sweatshirts and sports tops aren't usually tucked in, so that is never advised. */
const tucks = p => familyOf(p.type) !== 'Sweatshirts and sport';
const WARM = /puffer|parka|^coat$|coat$|sherpa|aviator|ski|cable-knit|duffle|shearling|beanie|chunky/i, COOL = /shorts|linen|tank|swim/i;
/** How loose a bottom is at the leg: 0 regular, below slim, 1 and more wide. */
const legs = p => { const t = LOWER[p.type], v = { Slim: 0.92, Loose: 1.1 }[p.volume] ?? 1; return t.skirt ? 0.3 : t.len < 600 ? ((t.hip ?? 1) * v - 1.04) * 8 : (t.leg * v - 100) / 40; };
const chest = p => (widthOf(p.type, p.volume) - 1.02) * 10;
const STEP = { Short: 0.91, Long: 1.09 }, reach = p => TOPS[p.type].len * (STEP[p.size] ?? 1);                     // neck to hem, 8 px per cm
const call = p => (p.colors?.[0] ? toneOf(p.colors[0].hex).name + ' ' : '') + nameType(p.type).toLowerCase().replace(/^(t-shirt|t-)/, 'T-shirt'.slice(0, 7)), the = p => 'the ' + call(p).replace('t-shirt', 'T-shirt');
/** How far down a hem reaches, in percent of the height from neck to floor on the mannequin. */
const FLOOR = 1206, shareOf = len => Math.round(len / FLOOR * 100);
const many = p => /s$/.test(p.type), verb = (p, one, more) => many(p) ? more : one;
const words = l => l.join(', ').replace(/, ([^,]*)$/, ' and $1'), one = l => new Set(l.map(s => s.name)).size === 1;
const up = s => s[0].toUpperCase() + s.slice(1);

/** From what the mannequin wears, { layers: [{ piece, open, tuck }], pieces: { slot: piece } }, to what can be seen: every visible piece with the share of the outfit it covers. */
export function describe({ layers, pieces }) {
  const types = layers.map(l => ({ type: l.piece.type, open: l.open })), dress = layers.find(l => layerOf(l.piece.type) === 'dress'), bottom = dress ? null : pieces.bottom ?? null, seen = []; let room = 0.5;
  const last = layers.findLastIndex((l, i) => l.tuck && canTuck(types, i, bottom));
  const list = layers.map((l, i) => ({ piece: l.piece, open: !!l.open && canOpen(l.piece.type), tuck: i <= last }));
  // From the outside in: a closed layer hides the ones under it, except a little at the neck
  let hidden = false; for (const l of list.toReversed()) { const s = hidden ? 0.02 : l.open ? room * 0.65 : room; seen.push({ ...l, share: s }); if (!hidden) room -= s; hidden ||= !l.open; }
  const rest = { bottom: 0.38, shoes: 0.06, belt: 0.02, scarf: 0.08, hat: 0.05, bag: 0.05 }, extra = Object.entries(pieces).filter(([s, p]) => p && !(dress && (s === 'bottom' || s === 'belt')) && !hiddenBy(s, types.map((t, i) => ({ ...t, tuck: layers[i].tuck })), pieces)).map(([slot, piece]) => ({ slot: kindOfSlot(slot), piece, share: rest[slot] ?? 0.03 }));
  return { layers: list, outer: list.at(-1) ?? null, bottom, dress: !!dress, seen: [...seen, ...extra], waist: !!bottom && last >= 0 && (last === list.length - 1 || list.slice(last + 1).every(l => l.open || reach(l.piece) < 560)), pieces };
}

/* ---------- rules ---------- */
function colorRules(o, say, { look, pairs }) {
  const all = o.seen.filter(s => s.piece.colors?.[0] && s.share > 0.03).map(s => ({ ...s, ...toneOf(s.piece.colors[0].hex) })), big = all.filter(s => s.share >= 0.1), loud = [];
  for (const s of all) if (!s.quiet && !loud.some(l => turn(l.wheel, s.wheel) < 25)) loud.push(s);
  const names = loud.map(l => l.name), ids = loud.map(l => l.piece.id);
  const wants = LOOKS[look], okay = (a, b) => listed(a.family, b.family) !== false || pairs.some(p => p.includes(a.name) && p.includes(b.name));
  // Two strong colors: how far apart they are on the wheel, and whether one leads. Opposites strengthen each other, so they work as a main color and a small accent, and fight when both are large.
  const area = l => all.filter(s => !s.quiet && turn(s.wheel, l.wheel) < 25).reduce((n, s) => n + s.share, 0), rivals = loud.length === 2 ? loud.toSorted((a, b) => area(b) - area(a)) : null, both = rivals && `${up(rivals[0].name)} and ${rivals[1].name}`;
  const fight = rivals && area(rivals[1]) > area(rivals[0]) * 0.4 && Math.max(...rivals.map(l => l.C)) > 0.085, far = rivals && turn(rivals[0].wheel, rivals[1].wheel), pair = !rivals ? null
    : okay(rivals[0], rivals[1]) && pairs.some(p => p.includes(rivals[0].name) && p.includes(rivals[1].name)) ? [0.9, `You like ${rivals[0].name} with ${rivals[1].name}, so the app accepts them together.`]
    : far <= NEAR ? [0.9, `${both} are neighbors on the color wheel (analogous), so they look related.`]
    : listed(rivals[0].family, rivals[1].family) ? [fight ? 0.4 : 0.85, `${both} ${fight ? 'are paired in your color guide, but both are strong and large, so they compete. One of them smaller or softer would be easier to wear' : 'are paired in your color guide, and one of them leads'}.`]
    : far >= OPPOSITE ? fight ? [0.25, `${both} are opposites on the color wheel (complementary), and both cover a large part, so they fight for attention. Keep one large and use the other only as a small accent.`] : [0.9, `${both} are opposites on the color wheel (complementary). One leads and the other is a small accent, which makes both look fresh.`]
    : fight ? [0.25, `${both} are two strong colors that are neither close nor opposite on the color wheel, and both are large, so they clash.`] : [0.6, `${both} are neither close nor opposite on the color wheel. Because ${rivals[1].name} stays small, it is only a light clash.`];
  if (!loud.length && wants?.loud === 0) say('focus', 1, `All colors are quiet, which suits ${inText(look)}.`, []);
  else if (loud.length && loud.length <= 2 && wants?.loud === 2) say('focus', pair && pair[0] < 0.4 ? 0.45 : 1, pair && pair[0] < 0.4 ? pair[1] + ` Strong colors suit ${inText(look)}, but one should lead.` : `${up(names.join(' and '))} ${loud.length > 1 ? 'are strong colors' : 'is a strong color'}, which suits ${inText(look)}.`, ids);
  else if (loud.length && wants?.loud === 0) say('focus', loud.length > 1 ? 0.25 : 0.7, `${up(names.join(' and '))} ${loud.length > 1 ? 'are strong colors' : 'is a strong color'}. ${look} outfits are usually quieter.`, ids);
  else if (loud.length > 1 && wants?.loud === 1) say('focus', loud.length > 2 ? 0.2 : Math.min(0.45, pair[0]), `${up(words(names))} are strong colors. ${look} outfits usually keep to one.`, ids);
  else if (!loud.length) say('focus', 0.82, 'All colors are quiet, so nothing clashes. One stronger color would give the eye a focus.', all.map(s => s.piece.id));
  else if (loud.length === 1) say('focus', 1, `${up(names[0])} is the one strong color, and the rest stays quiet around it.`, ids);
  else if (pair) say('focus', ...pair, ids);
  else say('focus', 0.2, `${up(names.slice(0, -1).join(', '))} and ${names.at(-1)} all ask for attention. One strong color is easier to wear.`, ids);

  // Theory: how the hues relate, warm against cool, and how much of the outfit the strong colors cover
  const { key, name: scheme, hues } = schemeOf(big), hue = hues.map(s => s.name), two = words(hue);
  if (big.length) say('scheme', 1, ({ neutral: () => `${up(words([...new Set(big.map(s => s.name))]))} ${big.every(s => s.name === big[0].name) ? 'has' : 'have'} little hue of ${big.every(s => s.name === big[0].name) ? 'its' : 'their'} own, so lightness, fabric and shape do the work.`, accent: () => `${up(two)} is the only hue, and the neutral colors leave it room.`, mono: () => `Everything is one hue, ${two} (monochromatic), which looks calm and long.`, near: () => `${up(two)} are neighbors on the color wheel (analogous), so they blend softly.`, opposite: () => `${up(two)} lie opposite each other on the color wheel (complementary), ${fight ? 'so the same amount of each looks restless' : 'so each makes the other clearer'}.`, two: () => `${up(two)} are neither neighbors nor opposites on the color wheel, so they rely on neutrals and lightness to work.`, triad: () => `${up(two)} are spread evenly over the color wheel (triadic). Let one of them lead.`, split: () => `${up(two)}: one hue faces two neighbors across the color wheel (split complementary), ${fight ? 'which needs one color to lead' : 'which is lively but ordered'}.`, mixed: () => `${up(two)} follow no simple pattern on the color wheel.` }[key])(), [], true, { scheme });
  const warm = all.filter(s => hasHue(s) && isWarm(s)), cool = all.filter(s => hasHue(s) && !isWarm(s)), list = l => words([...new Set(l.map(s => s.name))]);
  if (warm.length && cool.length) say('warmth', 1, `${up(list(warm))} ${one(warm) ? 'is' : 'are'} warm and ${list(cool)} ${one(cool) ? 'is' : 'are'} cool, so the warm parts come forward.`, [], true); else if (warm.length + cool.length > 1) say('warmth', 1, `All the hues are ${warm.length ? 'warm' : 'cool'}, which gives one temperature to the outfit.`, [], true);
  if (loud.length) { const share = all.filter(s => !s.quiet).reduce((n, s) => n + s.share, 0), part = share > 0.6 ? 'most' : share > 0.35 ? 'about half' : share > 0.15 ? 'about a quarter' : 'only a small part'; if (fight && pair[0] < (wants?.loud === 2 ? 0.4 : 0.5)) say('extension', 0.45, `${rivals[0].name[0].toUpperCase() + rivals[0].name.slice(1)} and ${rivals[1].name} cover ${part} of the outfit between them, and neither clearly leads.`, ids); else say('extension', share <= 0.35 ? 1 : share <= 0.6 || wants?.loud === 2 ? 0.85 : 0.55, `Strong color covers ${part} of the outfit${share <= 0.35 ? ', so it works as an accent.' : share <= 0.6 ? ', so it leads and the quiet colors support it.' : wants?.loud === 2 ? `, a bold choice that ${inText(look)} allows.` : ', so nothing quiet is left to balance it.'}`, ids); }
  const small = all.find(s => s.share < 0.1 && !['belt'].includes(s.slot) && big.some(b => apart(b.lab, s.lab) < 0.1)), large = small && big.find(b => apart(b.lab, small.lab) < 0.1);
  if (small) say('echo', 1, `The ${large.name} of ${the(large.piece)} returns in ${the(small.piece)}, which ties the outfit together.`, [large.piece.id, small.piece.id]);

  // Light and dark between the two largest neighbors: top and bottom, or an open layer and what is under it
  const top = big.filter(s => s.slot !== 'bottom').sort((a, b) => b.share - a.share)[0], low = big.find(s => s.slot === 'bottom');
  if (top && low) {
    const d = apart(top.lab, low.lab), dL = Math.abs(top.L - low.L), pair = [top.piece.id, low.piece.id];
    if (d < 0.055) say('contrast', 0.85, `Top and bottom are the same ${top.name}, which makes one long line.`, pair);
    else if (d < 0.13 && dL < 0.11 && isPale(top) && isPale(low)) {
      // Sources disagree about white with cream: tonal and elegant, or a near miss. They agree on what makes it look chosen: another cloth, a pattern, or a belt between them
      const belt = o.waist && o.pieces.belt?.colors?.[0] && toneOf(o.pieces.belt.colors[0].hex), cloth = [top.piece, low.piece].filter(rough), print = [top.piece, low.piece].find(isBold);
      const by = [belt && Math.min(top.L, low.L) - belt.L > 0.15 && `the ${belt.name} belt`, cloth.length === 1 && `the fabric of ${the(cloth[0])}`, print && `the pattern of ${the(print)}`].filter(Boolean).slice(0, 2), names = top.name === low.name ? `Two shades of ${top.name}` : `${up(top.name)} with ${low.name}`;
      if (by.length) say('contrast', 0.88, `${names} is a soft, tonal match. ${up(words(by))} ${by.length > 1 ? 'keep' : 'keeps'} the two apart, so it looks chosen.`, pair);
      else say('contrast', 0.65, `${names} is a soft, tonal match, but both pieces are plain and nothing separates them, so it can look like a missed match. A belt or a fabric with texture, such as linen or a knit, would help.`, pair);
    }
    else if (d < 0.13 && dL < 0.11) say('contrast', 0.45, `${up(the(top.piece))} and ${the(low.piece)} are almost the same color, which can look like a failed match. Make them equal or clearly different.`, pair);
    else if (dL >= 0.25) say('contrast', 1, `${top.L > low.L ? 'A light top over a darker bottom' : 'A dark top over a lighter bottom'} separates the two clearly.`, pair);
    else say('contrast', 0.75, 'Top and bottom are similar in lightness, so the outfit looks soft rather than sharp.', pair);
  }

  // The two guides Dennis sent. They are starting points: a pair that is in neither costs little
  const main = big.filter((s, i) => big.findIndex(b => b.family === s.family) === i);
  if (main.length >= 2) {
    const pair = main.flatMap((a, i) => main.slice(i + 1).map(b => [a, b])), no = pair.filter(([a, b]) => !okay(a, b)), mine = pair.find(([a, b]) => listed(a.family, b.family) === false && okay(a, b)), set = main.length > 2 && SETS.find(s => main.every(m => s.some(c => apart(c, m.lab) < 0.2)) && new Set(main.map(m => s.reduce((best, c, i) => apart(c, m.lab) < apart(s[best], m.lab) ? i : best, 0))).size === main.length), text = [...new Set(main.map(m => m.name))].join(', '), who = main.map(m => m.piece.id);
    if (set && no.length) say('pairs', 0.95, `${up(text)} is one of the sets in your Old Money picture. Your other guide doesn't pair ${no[0][0].name} with ${no[0][1].name}, so this is a matter of taste.`, who);
    else if (set) say('pairs', 1, `${up(text)} is close to a set in your Old Money picture.`, who);
    else if (no.length) say('pairs', no.every(([a, b]) => a.quiet && b.quiet) ? 0.7 : 0.55, `Your color guide doesn't pair ${no[0][0].name} with ${no[0][1].name}. It can still work if you like it.`, no[0].map(s => s.piece.id), false, no[0].map(s => s.name));
    else if (mine) say('pairs', 0.95, `You like ${mine[0].name} with ${mine[1].name}, so the app accepts them together.`, who);
    else if (pair.every(([a, b]) => listed(a.family, b.family))) say('pairs', 0.95, `Your color guide pairs ${text.replace(/, ([^,]*)$/, ' and $1')}.`, who);
  }
  const kinds = all.reduce((l, s) => l.some(o => apart(o.lab, s.lab) < 0.14) ? l : [...l, s], []).length;
  if (wants?.most && kinds > wants.most) say('count', 0.4, `${look} outfits usually stay with ${wants.most} colors or fewer. This one has ${kinds}.`, all.map(s => s.piece.id)); else if (kinds > 4) say('count', 0.3, `${['Five', 'Six', 'Seven', 'Eight'][kinds - 5] ?? 'Many'} different colors are a lot for one outfit. Three is a good aim: one main, one supporting and one small.`, all.map(s => s.piece.id)); else say('count', kinds === 4 ? 0.75 : 1, kinds === 4 ? 'Four different colors is the upper end of calm.' : `${kinds === 1 ? 'One color' : kinds === 2 ? 'Two colors' : 'Three colors'} in total keeps it calm.`, [], kinds === 4);
  const { belt, shoes } = o.pieces; if (o.waist && belt?.colors?.[0] && shoes?.colors?.[0] && shoes.type !== 'Sneakers') {
    const [a, b] = [belt, shoes].map(p => toneOf(p.colors[0].hex)), same = apart(a.lab, b.lab) < 0.2 || a.family === b.family; say('leather', same ? 1 : 0.35, same ? 'Belt and shoes match.' : `The ${a.name} belt and the ${b.name} shoes don't match. Leather usually looks best in one color.`, [belt.id, shoes.id]); }
}
/** Pieces whose type says nothing about how dressy they are. */
const vague = s => s.slot === 'belt' || ['Hat', 'Bag', 'Scarf'].includes(s.piece.type);
function styleRules(o, say) {
  const list = o.seen.filter(s => !vague(s) && s.share > 0.03).map(s => ({ p: s.piece, v: levelOf(s.piece) })).sort((a, b) => a.v - b.v);
  if (list.length >= 2) {
    const a = list[0], b = list.at(-1), d = b.v - a.v, ids = [a.p.id, b.p.id];
    if (d <= 1.15) say('level', 1, `All pieces are about equally ${a.v > 2.6 ? 'dressy' : b.v < 1.3 ? 'sporty' : 'relaxed'}.`, []);
    else if (d <= 2.05) say('level', 0.95, `${up(the(b.p))} ${verb(b.p, 'dresses', 'dress')} up ${the(a.p)}. Mixing dressy with relaxed is one of the ideas in your pictures.`, ids);
    else say('level', d <= 2.6 ? 0.5 : 0.15, `${up(the(b.p))} ${verb(b.p, 'is', 'are')} much dressier than ${the(a.p)}, so they look like parts of two outfits.`, ids);
  }
  const seen = o.seen.filter(s => s.share > 0.03).map(s => s.piece), bold = seen.filter(isBold), cloth = seen.filter(rough);
  if (bold.length >= 2) say('pattern', bold.length > 2 ? 0.15 : 0.4, `${up(bold.map(the).join(' and '))} both have a pattern, and they compete.`.replace('both', bold.length > 2 ? 'all' : 'both'), bold.map(p => p.id));
  else if (bold.length) say('pattern', 1, `Only ${the(bold[0])} has a pattern, so it gets the attention.`, [bold[0].id]);
  else if (!seen.some(p => p.pattern)) { /* a photo of an outfit: patterns are not recognized, so nothing is said about them */ }
  else if (cloth.length) say('pattern', 1, `No patterns, but ${the(cloth[0])} ${verb(cloth[0], 'adds', 'add')} texture.`, [cloth[0].id]);
  else say('pattern', 0.85, 'Everything is plain. A knit, denim or corduroy piece would add texture.', []);
  const warm = seen.find(p => WARM.test(p.type)), cool = seen.find(p => COOL.test(p.type) && groupOf(p.type) === 'Bottoms'); if (warm && cool) say('season', 0.2, `${up(the(warm))} ${verb(warm, 'is', 'are')} for cold weather and ${the(cool)} ${verb(cool, 'is', 'are')} for warm weather.`, [warm.id, cool.id]);
}
const GEMS_MOST = 4, NUMBER = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'];
/** Necklaces and bracelets, if they can be seen: do they match each other, the clothes and the look? Their colors don't count in the color rules, because they are so small. */
function gemRules(o, say, { look }) {
  const own = o.seen.filter(s => s.slot === 'necklace' || s.slot === 'bracelet').map(s => ({ ...s.piece, colors: jewelColors(s.piece.type, s.piece.colors) })); if (!own.length) return;
  const name = p => `${p.colors?.[0]?.name ?? ''} ${nameType(p.type).toLowerCase()}`.trim(), text = words(own.map(p => 'the ' + name(p))), ids = own.map(p => p.id), are = own.length > 1 ? 'are' : verb(own[0], 'is', 'are'), metals = own.filter(p => isMetal(p.type)), chains = own.filter(p => slotOf(p.type) === 'necklace'), lengths = new Set(chains.map(p => p.size ?? 'Regular')).size;
  const clothes = o.seen.filter(s => !['hat', 'bag', 'scarf', 'belt', 'necklace', 'bracelet'].includes(s.slot) && s.share > 0.03), level = clothes.reduce((n, s) => n + levelOf(s.piece), 0) / clothes.length, far = own.find(p => Math.abs(levelOf(p) - level) > 1.3), wants = LOOKS[look], typical = own.find(p => wants?.gems?.includes(p.type));
  if (wants?.bare && o.seen.some(s => s.slot === 'necklace')) say('gems', 0.4, `${up('the ' + name(own.find(p => slotOf(p.type) === 'necklace')))} can be seen. ${look} usually shows no necklace.`, ids);
  else if (new Set(metals.map(p => p.colors?.[0]?.name)).size > 1) say('gems', 0.6, `${up(text)} are different metals. One metal looks more deliberate.`, ids);
  else if (own.length > (wants?.gemsMost ?? GEMS_MOST)) say('gems', 0.55, `${NUMBER[own.length]} pieces of jewelry compete with each other. ${wants ? `For ${inText(look)}, ${NUMBER[wants.gemsMost ?? GEMS_MOST].toLowerCase()}` : NUMBER[GEMS_MOST]} or fewer look calmer.`, ids);
  else if (lengths < chains.length) say('gems', 0.7, 'The necklaces have the same length, so they hang close together. Different lengths look more deliberate.', chains.map(p => p.id));
  else if (typical) say('gems', 1, `${up('the ' + name(typical))} ${verb(typical, 'is', 'are')} typical of ${inText(look)}.`, [typical.id]);
  else if (wants?.gems && !far && metals.length) say('gems', 0.85, `${up('the ' + name(metals[0]))} ${verb(metals[0], 'is', 'are')} less usual for ${inText(look)}.`, ids);
  else if (far) say('gems', 0.55, `${up('the ' + name(far))} ${verb(far, 'looks', 'look')} ${levelOf(far) > level ? 'dressier' : 'more casual'} than the clothes.`, [far.id]);
  else say('gems', 0.95, metals.length > 1 ? `${up(text)} are the same metal, so they belong together.` : `${up(text)} ${are} a small accent that suits the clothes.`, ids);
}
/** How well the pieces suit the chosen look. */
function lookRules(o, say, { look }) {
  const wants = LOOKS[look]; if (!wants) return; const [from, to] = wants.level, off = [];
  for (const s of o.seen) { if (vague(s) || s.share <= 0.05 && !isExtra(s.piece.type)) continue; const p = s.piece, v = levelOf(p), slack = s.slot === 'shoes' ? 0.3 : 0; if (v < from - slack) off.push([p, 'casual']); else if (v > to + slack) off.push([p, 'dressy']); else if (!wants.print && p.pattern === 'Graphic' || wants.plain && p.pattern && !['Plain', 'Textured'].includes(p.pattern)) off.push([p, 'print']); }
  const [p, why] = off[0] ?? [], more = off.length > 2 ? ' Other pieces don\'t suit it either.' : off.length > 1 ? ` ${up(the(off[1][0]))} ${verb(off[1][0], "doesn't", "don't")} suit it either.` : '';
  if (!p) say('look', 1, `Every piece suits ${inText(look)}.`, []);
  else say('look', off.length > 1 ? 0.2 : 0.4, why === 'print' ? `The ${p.pattern === 'Graphic' ? 'print' : 'pattern'} on ${the(p)} doesn't suit ${inText(look)}.${more}` : `${up(the(p))} ${verb(p, 'is', 'are')} too ${why} for ${inText(look)}.${more}`, off.map(x => x[0].id));

  // Typical pieces and colors
  const seen = o.seen.filter(s => s.share > 0.03), named = inText(look), has = l => seen.map(s => s.piece).filter(p => l.includes(p.type) || l.includes(familyOf(p.type)));
  if (wants.suit) {
    const jacket = o.layers.map(l => l.piece).find(p => /blazer/i.test(p.type)), low = o.bottom, suit = jacket && low && familyOf(low.type) === 'Dress trousers';
    if (!jacket) say('signs', 0.2, `${look} asks for a suit, and there is no suit jacket or blazer.`, []);
    else if (suit && jacket.colors?.[0] && low.colors?.[0] && apart(toneOf(jacket.colors[0].hex).lab, toneOf(low.colors[0].hex).lab) < 0.13) say('signs', 1, 'Jacket and trousers have the same color, like a suit.', [jacket.id, low.id]);
    else say('signs', 0.7, `${up(the(jacket))} without matching dress trousers looks like separate pieces. ${look} asks for a suit.`, [jacket.id, ...low ? [low.id] : []]);
  } else if (wants.signs) {
    const own = has(wants.signs), n = own.length, text = words(own.map(the));
    if (!n) say('signs', 0.2, `Nothing here is typical of ${named}. ${wants.try} would show it.`, []);
    else if (wants.max && n > wants.max) say('signs', 0.7, `${up(text)} are all typical of ${named}. Together they can look like a uniform, and one or two are enough.`, own.map(p => p.id));
    else say('signs', n >= wants.enough ? 1 : 0.6, `${up(text)} ${n > 1 || many(own[0]) ? 'are' : 'is'} typical of ${named}${n >= wants.enough ? '' : ', but one more typical piece would make it clearer'}.`, own.map(p => p.id));
  }
  if (wants.tones) {
    const big = seen.filter(s => s.share >= 0.1 && s.piece.colors?.[0]).map(s => ({ p: s.piece, ...toneOf(s.piece.colors[0].hex) })), other = big.filter(t => t.quiet && !['white', 'black', ...wants.tones].includes(t.family)), all = words([...new Set(big.filter(t => !other.includes(t)).map(t => t.name))]);
    if (other.length) say('tones', 0.7, `${up(other[0].name)} is not a usual color for ${named}.`, other.map(t => t.p.id)); else if (big.length && big.every(t => t.quiet)) say('tones', 1, `${up(all)} ${/ and /.test(all) ? 'are usual colors' : 'is a usual color'} for ${named}.`, []);
  }
}
function volumeRules(o, say, { look }) {
  if (!o.bottom || !o.layers.length) return;
  const coat = o.layers.find(l => layerOf(l.piece.type) === 'coat'), tops = o.layers.filter(l => l !== coat), wide = Math.max(...(tops.length ? tops : o.layers).map(l => chest(l.piece))), leg = legs(o.bottom), id = (tops.at(-1) ?? o.outer).piece, ids = [id.id, o.bottom.id], low = the(o.bottom), long = coat && reach(coat.piece) >= 760;
  if (wide > 1.1 && leg > 0.9) o.waist ? say('balance', 0.85, `Top and bottom are both loose, but the visible waist keeps a shape.`, ids) : long ? say('balance', 0.85, `The long coat joins the loose layers into one shape.`, [coat.piece.id]) : LOOKS[look]?.loose ? say('balance', 0.95, `Top and bottom are both loose, which is part of ${inText(look)}.`, ids) : say('balance', 0.3, `${up(the(id))} and ${low} are both loose and the waist disappears. ${tucks(o.layers[0].piece) ? 'Tuck in, or make' : 'Make'} one of them slimmer.`, ids);
  else if (leg > 0.7) o.waist ? say('balance', 1, `The volume is in one place: ${low}, with the top tucked in.`, ids) : say('balance', 0.7, `${up(low)} ${verb(o.bottom, 'is', 'are')} wide. Wide bottoms look more deliberate with a tucked or shorter top.`, ids);
  else if (wide > 1.1) say('balance', leg < 0.3 ? 0.95 : 0.85, `The volume is on top, and ${low} ${verb(o.bottom, 'stays', 'stay')} slimmer.`, ids);
  else if (wide < -0.9 && leg < -0.5) say('balance', 0.75, 'Top and bottom are both slim. A looser piece would add shape.', ids);
  else say('balance', 0.9, 'Top and bottom are balanced, with no extremes.', ids);
  if (o.waist) say('waist', 1, `The top takes about ${shareOf(WAIST + dropOf(o.bottom.rise))}% of the height below the neck and the legs ${100 - shareOf(WAIST + dropOf(o.bottom.rise))}%, close to one third and two thirds. That makes the legs look longer.`, ids); else if (!long) say('waist', 0.65, `The top takes about ${shareOf(Math.max(...o.layers.map(l => reach(l.piece))))}% of the height below the neck, ${Math.max(...o.layers.map(l => reach(l.piece))) / FLOOR > 0.42 ? 'nearer to one half than to one third' : 'close to one third'}.${tucks(o.layers[0].piece) ? ' Tucked in, it would make the legs look longer.' : ''}`, ids, true);
  if (long) say('line', 1, `${up(the(coat.piece))} makes one long line.`, [coat.piece.id]);
}
function lengthRules(o, say) {
  for (let i = o.layers.length - 1; i > 0; i--) { const a = o.layers[i].piece, b = o.layers[i - 1]; if (b.tuck || layerOf(b.piece.type) === 'dress') continue; const d = (reach(b.piece) - reach(a)) / 8; if (d > 13) { say('hems', 0.35, `${up(the(b.piece))} hangs about ${Math.round(d)} cm below ${the(a)}, which looks untidy.`, [a.id, b.piece.id]); break; } else if (i === o.layers.length - 1) say('hems', 1, d > 0 ? `${up(the(b.piece))} shows just below ${the(a)}, as a layer should.` : `${up(the(a))} covers the hem of ${the(b.piece)}.`, [a.id, b.piece.id]); }
  const outer = o.outer; if (outer && !outer.tuck && !o.dress && layerOf(outer.piece.type) !== 'coat') { const n = reach(outer.piece); if (n > 655) say('top', 0.5, `${up(the(outer.piece))} ends far down the thigh, which makes the legs look shorter.`, [outer.piece.id]); }
  if (o.bottom && !LOWER[o.bottom.type].skirt && !(LOWER[o.bottom.type].len < 600)) {
    const s = o.bottom.size, leg = legs(o.bottom);
    if (s === 'Long' && leg < 0.3) say('legs', 0.5, `${up(the(o.bottom))} are long and narrow, so they bunch up at the ankle.`, [o.bottom.id]); else say('legs', 1, s === 'Short' || LOWER[o.bottom.type].len ? 'The trousers end above the shoe, which shows the ankle.' : 'The trousers end at the shoe.', [o.bottom.id]);
  }
}

/** Marks below 0.3 on average count as 0, so that the scores of ordinary outfits lie further apart. */
const shown = v => Math.max(0, (v - 0.3) / 0.7) * 10;
/** How to judge, if nothing else is asked. look: a name in LOOKS. strength: { rule: 0 to 1 }, how much a rule still counts after feedback. quiet: rules that only inform. pairs: [name, name] of colors the user likes together. */
export const STANDARD = { weights: WEIGHTS, look: 'Any look', strength: {}, quiet: [], pairs: [] }, CALMED = 0.85;
/** { score: 0 to 10, parts: { color: { score, findings } … }, findings } or { missing: text }. A finding: { part, rule, mark, fault, text, ids, hint }. fault: it is criticism, whatever feedback made of its mark. hint: good to know, but nothing is wrong. */
export function check(worn, how) {
  const { weights, strength, ...taste } = how = { ...STANDARD, ...how };
  const o = describe(worn); if (!o.layers.length || !o.bottom && !o.dress) return { missing: !o.layers.length && !o.bottom ? 'Put on a top and a bottom to check the outfit.' : o.layers.length ? 'Add a bottom to check the outfit.' : 'Add a top to check the outfit.' };
  const findings = [], say = part => (rule, mark, text, ids = [], hint = false, more) => { const s = strength[rule] ?? 1; findings.push({ part, rule, mark: mark * s + CALMED * (1 - s), fault: mark <= 0.75, text, ids, hint: hint || mark <= 0.75 && taste.quiet.includes(rule), ...(Array.isArray(more) ? { pair: more } : more) }); };
  colorRules(o, say('color'), taste); styleRules(o, say('style')); gemRules(o, say('style'), taste); lookRules(o, say('style'), taste); volumeRules(o, say('volume'), taste); lengthRules(o, say('length'));
  const parts = {}; let sum = 0, all = 0;
  for (const part of Object.keys(PARTS)) { const f = findings.filter(x => x.part === part), n = f.reduce((s, x) => s + weights.rules[x.rule], 0); if (!n) continue; const score = f.reduce((s, x) => s + weights.rules[x.rule] * x.mark, 0) / n; parts[part] = { score: shown(score), findings: f }; sum += score * weights.parts[part]; all += weights.parts[part]; }
  // A real problem isn't averaged away by everything that is fine
  const loss = findings.reduce((l, f) => l + (f.mark <= 0.2 ? 2 : f.mark <= 0.4 ? 0.8 : 0), 0); return { score: Math.max(0, Math.min(shown(sum / all) - loss, (parts.color?.score ?? 10) + AHEAD)), parts, findings };
}

/* ---------- ideas ---------- */
const recolor = q => `Choose the ${nameType(q.type).toLowerCase().replace('t-shirt', 'T-shirt')} in ${q.colors[0].name}`;
const kindOf = p => slotOf(p.type) ?? layerOf(p.type);
/** Calm colors nearly every garment is sold in, for advice on clothes that are not in the wardrobe. */
const CALM = { white: '#f4f4f2', navy: '#1a2442', gray: '#85878a', black: '#1a1a1c', beige: '#d9c7a3', brown: '#5f4030', olive: '#5c5f3c' };
/** The worn pieces in other, calm colors: made-up pieces for `ideas`, when the outfit belongs to someone else. */
export const recolored = worn => [...worn.layers.map(l => l.piece), worn.pieces.bottom, worn.pieces.shoes].filter(Boolean).flatMap(p => Object.entries(CALM).filter(([name]) => name !== 'white' || p !== worn.pieces.bottom).map(([name, hex]) => ({ ...p, id: `${p.id} in ${name}`, of: p.id, colors: [{ name, hex, share: 1 }] })));
/** Changes one thing at a time, checks again and returns the best few changes that help: { text, why, worn, score, gain }. At most one for each piece that is worn. */
export function ideas(worn, wardrobe, how, most = 3, least = 0.3) {
  const { weights } = how = { ...STANDARD, ...how }, now = check(worn, how); if (now.missing) return []; const on = new Set([...worn.layers.map(l => l.piece.id), ...Object.values(worn.pieces).filter(Boolean).map(p => p.id)]), tries = [], free = wardrobe.filter(p => !on.has(p.id) && p.colors?.[0]);
  const put = (key, text, layers, pieces = worn.pieces) => tries.push({ key, text, worn: { layers, pieces } }), change = (i, more) => worn.layers.map((l, j) => j === i ? { ...l, ...more } : l), types = worn.layers.map(l => ({ type: l.piece.type, open: l.open }));
  worn.layers.forEach((l, i) => {
    const p = l.piece, k = kindOf(p), tuckable = k !== 'dress' && canTuck(types, i, worn.pieces.bottom), tucked = worn.layers.some((q, j) => j >= i && q.tuck && canTuck(types, j, worn.pieces.bottom));
    if (tuckable && !tucked && tucks(p)) put('wear' + i, `Tuck in ${the(p)}`, change(i, { tuck: true }));
    if (canOpen(p.type) && i > 0) put('wear' + i, `${l.open ? 'Close' : 'Open'} ${the(p)}`, change(i, { open: !l.open, tuck: false }));
    for (const q of free) if (q.of) { if (q.of === p.id) put('color' + i, recolor(q), change(i, { piece: q })); } else if (kindOf(q) === k) put('swap' + i, `Wear ${the(q)} instead of ${the(p)}`, change(i, { piece: q, open: canOpen(q.type) && (canOpen(p.type) ? l.open : i > 0), tuck: l.tuck }));
    if (i > 0 && worn.layers.length > 2) put('swap' + i, `Leave out ${the(p)}`, worn.layers.filter((_, j) => j !== i));
  });
  for (const [s, p] of Object.entries(worn.pieces)) { if (!p) continue; for (const q of free) if (q.of) { if (q.of === p.id) put('color' + s, recolor(q), worn.layers, { ...worn.pieces, [s]: q }); } else if (slotOf(q.type) === kindOfSlot(s)) put(s, `Wear ${the(q)} instead of ${the(p)}`, worn.layers, { ...worn.pieces, [s]: q }); if (['scarf', 'hat', 'bag', 'necklace', 'bracelet'].includes(kindOfSlot(s))) { const { [s]: _, ...rest } = worn.pieces; put(s, `Leave out ${the(p)}`, worn.layers, rest); } }
  if (worn.layers.length === 1) for (const q of free) if (!q.of && ['knit', 'jacket', 'coat'].includes(layerOf(q.type)) && canOpen(q.type)) put('more', `Add ${the(q)}`, addLayer(worn.layers.map(l => ({ ...l, type: l.piece.type })), { type: q.type, piece: q, open: bestOpen(types, q.type) }).map(({ piece, open, tuck }) => ({ piece, open, tuck })));
  const best = new Map();
  for (const t of tries) { const c = check(t.worn, how), gain = c.missing ? 0 : c.score - now.score; if (gain >= least && gain > (best.get(t.key)?.gain ?? 0)) best.set(t.key, { ...t, score: c.score, gain, after: c }); }
  return [...best.values()].sort((a, b) => b.gain - a.gain).slice(0, most).map(({ key, after, ...t }) => {
    // Why: the rule that improved most
    const before = Object.fromEntries(now.findings.map(f => [f.rule, f])), f = after.findings.map(f => ({ f, d: weights.parts[f.part] * weights.rules[f.rule] * (f.mark - (before[f.rule]?.mark ?? 0.7)) })).sort((a, b) => b.d - a.d)[0].f; return { ...t, why: f.text };
  });
}
