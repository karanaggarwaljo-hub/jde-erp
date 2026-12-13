/**
 * An HSN code for a part that was added without one.
 *
 * The owner: "why always the HSN code of the newly added items is blank, can you make it filled
 * automatically" (December 2026). Every part added from Stock that week had none, so its line on a
 * GST bill had none either. A blank HSN box now means "work it out", in this order:
 *
 *   1. The same part already in Stock under the same name (another brand of it): its code.
 *   2. A word in the name that settles it: filter → 8421, bearing → 8482, seal → 4016, and so on,
 *      unless the part's category says otherwise. "Bush - Steering Ram Bush" in Pins & Bushes is a
 *      bush, not a ram: when the shop has never used the word's code in that category, the
 *      category's own code wins. Where the shop uses a longer code under the heading (271019 for
 *      oils), that one.
 *   3. The code most of the company's own parts in the same category use.
 *   4. 8431, parts of earth-moving machinery: what most JCB parts are.
 *
 * So the result is never blank. It is the best guess from the shop's own records first and common
 * HSN headings second, shown in the form before saving so it can be corrected; an accountant should
 * still confirm the codes on the parts that sell most.
 */

import { cleanHsnCode } from '@/lib/hsn';

/** A part as far as its HSN code is concerned. */
export type HsnPart = { name?: string | null; category?: string | null; hsn_code?: string | null };

export type HsnGuess = {
  code: string;
  /** Why this code, in a few words, for the hint under the HSN box. */
  why: string;
};

/** The usual code for earth-moving machinery parts (JCB backhoes are heading 8429). */
export const MACHINERY_PARTS_HSN = '8431';

/** A word in the name that settles the code. Read top to bottom, first match wins: "oil filter" is a
 *  filter and "oil seal" is a seal, so those come before oil; "gear lever" is a lever, not a gear. */
/** `broad` marks the two catch-all rules (machine parts, gears and shafts): a word like "boom" or
 *  "hub" says where a part goes more than what it is, so the shop's own similar parts outrank them. */
const RULES: ReadonlyArray<{ test: RegExp; code: string; what: string; broad?: boolean }> = [
  { test: /\b(filters?|elements?|strainers?|separators?)\b/, code: '8421', what: 'filters' },
  { test: /\b(seals?|o[\s-]?rings?|orings?)\b/, code: '4016', what: 'rubber seals' },
  { test: /\bgaskets?\b/, code: '8484', what: 'gaskets' },
  { test: /\bbearings?\b/, code: '8482', what: 'bearings' },
  { test: /\bgreas(e)?\s*(gun|pump)s?\b/, code: '8424', what: 'grease guns' },
  { test: /\b(brake|break)\s*(oil|fluid)s?\b/, code: '3819', what: 'brake fluid' },
  { test: /\b(coolant|anti[\s-]?freeze)\b/, code: '3820', what: 'coolant' },
  { test: /\b(adhesives?|loctite|sealant|glassi|anabond|araldite)\b/, code: '3506', what: 'adhesives' },
  { test: /\bpaints?\b/, code: '3208', what: 'paint' },
  // Not "oil cooler", "oil pump", "grease nipple" and the like: those are parts, not the oil.
  {
    test: /(?<!\b(brake|break)\s*)\b(oils?|greas(e)?|lubricants?|lube|servo|castrol|veedol|mobil)\b(?!\s*(coolers?|pumps?|guns?|caps?|pipes?|hoses?|tanks?|levels?|pressure|sensors?|switch(es)?|gauges?|cups?|nipples?|pans?|sumps?|dipsticks?))/,
    code: '2710', what: 'oils and grease',
  },
  { test: /\bpumps?\b/, code: '8413', what: 'pumps' },
  { test: /\b(valves?|nipples?)\b/, code: '8481', what: 'valves and nipples' },
  { test: /\b(pistons?|liners?|cylinder\s*heads?|con(necting)?\s*rods?|crank\s*shafts?|crankshafts?|cam\s*shafts?|camshafts?|injectors?|nozzles?)\b/, code: '8409', what: 'engine parts' },
  // Before cylinders: a jack pipe is a pipe.
  { test: /\b(hoses?|(hydra(ulic)?|diesel|fuel|jack|tractor|rubber)\s*pipes?)\b/, code: '4009', what: 'hoses and hydraulic pipes' },
  { test: /\b(jacks?|rams?|cylinders?)\b/, code: '8412', what: 'hydraulic cylinders' },
  { test: /\b(bolts?|nuts?|washers?|screws?|studs?|rivets?)\b/, code: '7318', what: 'bolts, nuts and washers' },
  { test: /\bsprings?\b/, code: '7320', what: 'springs' },
  { test: /\bbulbs?\b/, code: '8539', what: 'bulbs' },
  // Before lights: a light switch is a switch.
  { test: /\b(switch(es)?|relays?|connectors?|fuses?|dandi)\b/, code: '8536', what: 'switches and relays' },
  { test: /\b(lamps?|lights?|horns?|wipers?|indicators?)\b/, code: '8512', what: 'lights and horns' },
  { test: /\b(starters?|self\s*motors?|alt[ei]rnators?|alt[ei]nators?|dynamos?)\b/, code: '8511', what: 'starters and alternators' },
  { test: /\b(solenoids?|coils?)\b/, code: '8505', what: 'solenoids and coils' },
  { test: /\bbatter(y|ies)\b/, code: '8507', what: 'batteries' },
  { test: /\b(tyres?|tires?)\b/, code: '4011', what: 'tyres' },
  { test: /\bbelts?\b/, code: '4010', what: 'belts' },
  // Before blades: a 9 blade fan is a fan.
  { test: /\bfans?\b/, code: '8414', what: 'fans' },
  { test: /\b(mountings?|rubbers?)\b/, code: '4016', what: 'rubber mountings' },
  {
    test: /\b(levers?|l[ei]a?vers?|handles?|knobs?|caps?|pins?|bush(es)?|bushings?|buckets?|teeth|tooth|tips?|adapters?|booms?|dippers?|kpc|cutters?|cutting\s*edges?|blades?|stabili[sz]ers?|slew|swing|tubes?)\b/,
    code: MACHINERY_PARTS_HSN, what: 'machine parts like pins, bushes and buckets', broad: true,
  },
  {
    test: /\b(gears?|shafts?|planetary|pinions?|crown|spiders?|cross|universal\s*joints?|u[\s/-]?j|propellers?|couplings?|clutch(es)?|differentials?|gearbox(es)?|transmissions?|hubs?|axles?)\b/,
    code: '8483', what: 'gears, shafts and couplings', broad: true,
  },
];

const tidy = (value: unknown) => String(value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');

/** The most used of these codes, the lower code on a tie so the answer never depends on order. */
function mostUsed(codes: readonly string[]): string {
  const counts = new Map<string, number>();
  for (const code of codes) counts.set(code, (counts.get(code) ?? 0) + 1);
  let best = '';
  let bestCount = 0;
  for (const [code, count] of counts) {
    if (count > bestCount || (count === bestCount && code < best)) {
      best = code;
      bestCount = count;
    }
  }
  return best;
}

/** Words that say nothing about what a part is, left out when two names are compared. */
const FILLER = new Set(['jcb', 'kit', 'set', 'assy', 'assembly', 'complete', 'original', 'orignal', 'with', 'and', 'for', 'the', 'new', 'big', 'small', 'extra', 'xtra', 'half', 'full', 'standard']);

/** The first two words that describe the part ("boom tube" in "Boom Tube (2006)"), or '' when the
 *  name has fewer. Numbers, models like 3DX and short marks like o/m are skipped. */
function head(name: string): string {
  const words = name.split(/[^a-z0-9]+/).filter((word) => word.length >= 3 && /^[a-z]+$/.test(word) && !FILLER.has(word));
  return words.length >= 2 ? `${words[0]} ${words[1]}` : '';
}

/** A code's 4-digit heading: 271019 and 2710 are the same kind of goods. */
const heading = (code: string) => code.slice(0, 4);

/** The code a part should carry when none was typed. Never blank. */
export function guessHsn(part: HsnPart, known: readonly HsnPart[]): HsnGuess {
  const name = tidy(part.name);
  const category = tidy(part.category);
  // Only parts with a real code teach anything.
  const coded = known
    .map((other) => ({ name: tidy(other.name), category: tidy(other.category), code: cleanHsnCode(other.hsn_code) }))
    .filter((other) => other.code);
  // The shop's own code under a heading, when it uses a longer one (271019 under 2710).
  const ownCodeUnder = (code: string, among = coded) => mostUsed(among.filter((other) => other.code.startsWith(code)).map((other) => other.code)) || ownCodeUnderAll(code);
  const ownCodeUnderAll = (code: string) => mostUsed(coded.filter((other) => other.code.startsWith(code)).map((other) => other.code)) || code;

  if (name) {
    const sameName = coded.filter((other) => other.name === name);
    if (sameName.length > 0) {
      return { code: mostUsed(sameName.map((other) => other.code)), why: `same as ${String(part.name).trim()} already in Stock` };
    }
  }

  const rules = name ? RULES.filter((candidate) => candidate.test.test(name)) : [];
  // A part named like others ("Boom Tube (2006)" beside "boom tube 3dx (2018)") is coded like them,
  // unless the name says plainly what it is: "rear hub seal" is a seal, whatever "rear hub
  // bearing" is coded as.
  const words = head(name);
  if (words && !rules.some((rule) => !rule.broad)) {
    const alike = coded.filter((other) => head(other.name) === words);
    if (alike.length > 0) return { code: mostUsed(alike.map((other) => other.code)), why: `same as your other “${words}” parts` };
  }

  const sameCategory = category ? coded.filter((other) => other.category === category) : [];
  const categoryCode = mostUsed(sameCategory.map((other) => other.code));
  const categoryHeading = mostUsed(sameCategory.map((other) => heading(other.code)));
  const categoryWhy = `used by your other ${String(part.category).trim()} parts`;
  // A name of several things ("Bush - Steering Ram Bush") names a bush and a ram. The category
  // says which: a word whose code the category mostly uses wins.
  const agreeing = rules.find((rule) => heading(rule.code) === categoryHeading);
  if (agreeing) return { code: ownCodeUnder(agreeing.code, sameCategory), why: `usual code for ${agreeing.what}` };
  // A category that is almost all one code (every jack part 8412) outranks words that disagree
  // when the name is several things ("boom piston" in jack is a jack part, not an engine piston).
  // One plain word still wins: coolant kept among the oils is still coolant.
  const share = sameCategory.filter((other) => heading(other.code) === categoryHeading).length;
  const plain = rules.length === 1 && !rules[0].broad;
  if (!plain && sameCategory.length >= 3 && share / sameCategory.length >= 0.6) return { code: categoryCode, why: categoryWhy };
  if (rules.length > 0) return { code: ownCodeUnder(rules[0].code, sameCategory), why: `usual code for ${rules[0].what}` };
  if (sameCategory.length > 0) return { code: categoryCode, why: categoryWhy };

  return { code: ownCodeUnderAll(MACHINERY_PARTS_HSN), why: 'usual code for JCB machine parts' };
}

/** The code to save: what was typed, as typed, or the guess when the box was left blank. */
export function hsnToSave(typed: unknown, part: HsnPart, known: readonly HsnPart[]): string {
  return String(typed ?? '').trim() || guessHsn(part, known).code;
}
