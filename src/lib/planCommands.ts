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
