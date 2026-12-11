// What a typed or spoken line in the plan's change box asks for: a command for
// the plan itself (lock, unlock, check out, the stay in or out of the cart), or
// null for a change to the trip, which goes to the planner as text.
//
// Only short lines that are clearly a command match ("lock it", "book karo",
// "बुक करो"). "Book a nicer hotel" or "lock in a sunset cruise" are changes.

export type PlanCommand = 'lock' | 'unlock' | 'checkout' | 'drop_stay' | 'keep_stay';

const clean = (t: string) => t.toLowerCase()
  .replace(/[.!?,।]+/g, ' ')
  .replace(/^\s*(?:ok(?:ay)?|yes|haan|ha|please|pls|now|great|perfect|done|looks good|that'?s good|accha|theek hai|ठीक है|हाँ)\b\s*/g, '')
  .replace(/\s+(?:please|pls|now|for me|ji|na)\s*$/g, '')
  .replace(/\s+/g, ' ')
  .trim();

const THE_PLAN = '(?:it|this|that|the plan|my plan|this plan|the trip|this trip|everything|all)';
const KARO = '(?:karo|kar do|kardo|kar dijiye|kijiye)';

const RULES: [PlanCommand, RegExp][] = [
  ['unlock', new RegExp(`^(?:unlock(?: ${THE_PLAN})?|unlock ${KARO}|${THE_PLAN} unlock ${KARO}|अनलॉक(?: करो| कर दो| कीजिए)?)$`)],
  ['lock', new RegExp(`^(?:lock(?: ${THE_PLAN})?(?: in)?|lock ${KARO}|${THE_PLAN} lock ${KARO}|finali[sz]e(?: ${THE_PLAN})?|freeze(?: ${THE_PLAN})?|(?:that'?s|this is) final|लॉक(?: करो| कर दो| कीजिए)?)$`)],
  ['checkout', new RegExp(`^(?:book(?: ${THE_PLAN})?|book ${KARO}|${THE_PLAN} book ${KARO}|go ahead(?: and book(?: it)?)?|check ?out|proceed to (?:checkout|payment)|pay(?: now)?|confirm(?: (?:the )?booking)?|बुक(?: करो| कर दो| कीजिए)?)$`)],
  ['drop_stay', /^(?:(?:remove|drop|skip|take out|leave out) (?:the )?(?:hotel|stay)(?: from (?:the )?cart)?|(?:no|without (?:the|a)) (?:hotel|stay)(?: booking)?|(?:just|only) (?:the )?flights?|book only (?:the )?flights?|hotel (?:hatao|mat karo|nahi chahiye))$/],
  ['keep_stay', /^(?:(?:add|put|keep) (?:the )?(?:hotel|stay)(?: back)?(?: in(?:to)?(?: the)? cart)?(?: back)?|(?:book|include) (?:the )?(?:hotel|stay) too|hotel bhi(?: book karo)?)$/],
];

export function planCommand(text: string): PlanCommand | null {
  const t = clean(text);
  if (!t || t.length > 60) return null;
  for (const [cmd, re] of RULES) if (re.test(t)) return cmd;
  return null;
}

// "share this trip with Asha", "share with ravi@example.com", "send the plan to Asha",
// "Asha ke saath share karo", "Asha ko bhejo": who to share the trip with (a name or email,
// as typed), or null. The page saves the trip if needed, then asks the service for a link
// with this person invited (traveldesk-bot POST /api/trips/:id/share {invite}).
const SHARE_RULES: RegExp[] = [
  new RegExp(`^(?:share|send)(?: ${THE_PLAN})? (?:with|to) (.+)$`),
  new RegExp(`^(.+?) (?:ke saath|ke sath|ko) (?:share|bhej)(?: ${KARO}|o| do| dijiye)?$`),
  /^(.+?) (?:के साथ|को) (?:शेयर|भेज)(?: करो| कर दो| दो| दीजिए)?$/,
];

export function shareTarget(text: string): string | null {
  const raw = String(text || '').trim().replace(/[.!?।]+$/, '');
  if (!raw || raw.length > 120) return null;
  // Not clean(): an email's dots must stay.
  const t = raw.toLowerCase()
    .replace(/^\s*(?:ok(?:ay)?|please|pls|can you|could you|now)\b[\s,]*/g, '')
    .replace(/[,]+/g, ' ')
    .replace(/\s+(?:please|pls|now|ji)\s*$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  for (const re of SHARE_RULES) {
    const m = re.exec(t);
    if (!m) continue;
    // The name or email as the traveller typed it (case kept), found again in the original text.
    const who = m[1].replace(/^(?:my |our )?(?:friend |colleague |wife |husband )?/, '').trim();
    const at = raw.toLowerCase().lastIndexOf(who);
    const original = at >= 0 ? raw.slice(at, at + who.length) : who;
    if (!who || who.length > 80 || /^(?:it|this|that|everyone|all|them)$/.test(who)) return null;
    return original.trim();
  }
  return null;
}

// "show details of the hotel", "show details of Ramada", "hotel 1 details", "details of stay 2",
// "hotel ki details dikhao", "होटल की डिटेल्स दिखाओ": which hotel's details popup to open, or null.
// `{ index }` is 1-based; `{ name }` is the name as typed; `{}` means the plan's (only) stay.
export type DetailsTarget = { index?: number; name?: string };

const DETAILS_RULES: RegExp[] = [
  /^(?:(?:can you |could you )?(?:show|open|see|view|give)(?: me)?(?: the)? (?:full )?(?:details|info|information)(?: (?:of|for|about|on) (.+))?)$/,
  /^(?:show|open|view)(?: me)? (.+?)(?:'s)? (?:details|info)$/,
  /^(?:details|info)(?: (?:of|for|about|on) (.+))?$/,
  /^(.+?) (?:details|info)$/,
  /^(.+?) (?:ki|ka|ke) (?:details|detail|info|jankari)(?: (?:dikhao|batao|dikha do|bata do|dikhaiye))?$/,
  /^(.+?) की (?:डिटेल्स|डिटेल|जानकारी)(?: (?:दिखाओ|बताओ|दिखा दो|दिखाइए))?$/,
];
const GENERIC_STAY = /^(?:the |this |that |my |our )?(?:hotel|stay|room|property|accommodation|होटल)$/;
const NUMBERED = /^(?:the )?(?:(?:(?:hotel|stay|option|number|no)\s*(?:#|number|no)?|#)\s*(\d{1,2})|(\d{1,2})(?:st|nd|rd|th)? (?:hotel|stay|option)|(first|second|third|1st|2nd|3rd) (?:hotel|stay|option|one))$/;
const ORDINAL: Record<string, number> = { first: 1, second: 2, third: 3, '1st': 1, '2nd': 2, '3rd': 3 };

export function detailsTarget(text: string): DetailsTarget | null {
  const raw = String(text || '').trim().replace(/[.!?।]+$/, '');
  if (!raw || raw.length > 100) return null;
  const t = clean(raw);
  for (const re of DETAILS_RULES) {
    const m = re.exec(t);
    if (!m) continue;
    const what = (m[1] || '').replace(/^(?:the |this |that )?/, '').trim();
    if (!what || GENERIC_STAY.test(what)) return {};
    const n = NUMBERED.exec(what) || /^(\d{1,2})$/.exec(what);
    if (n) {
      const word = n[3];
      const index = word ? ORDINAL[word] : Number(n[1] || n[2]);
      return index >= 1 ? { index } : null;
    }
    // A name: only for something that reads like one (not "the flight", "day 2", "the plan").
    if (/^(?:flights?|the flights?|plan|trip|day \d+|it|this|that|everything|weather|cost|budget)$/.test(what)) return null;
    const at = raw.toLowerCase().indexOf(what);
    return { name: at >= 0 ? raw.slice(at, at + what.length) : what };
  }
  return null;
}

/** Which of `hotels` a target means (0-based), or -1. A name matches on its words, case ignored. */
export function pickHotel(target: DetailsTarget, hotels: { name: string }[]): number {
  if (!hotels.length) return -1;
  if (target.index != null) return target.index >= 1 && target.index <= hotels.length ? target.index - 1 : -1;
  if (!target.name) return hotels.length === 1 ? 0 : -1;
  const words = target.name.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1);
  if (!words.length) return -1;
  return hotels.findIndex((h) => {
    const name = h.name.toLowerCase();
    return words.every((w) => name.includes(w));
  });
}
