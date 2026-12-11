import { useId, useState } from 'react';
import { POLICY_LABEL, policyReasons, type PolicyEvaluation } from '../lib/policy';

interface Props {
  policy: PolicyEvaluation | null | undefined;
  /** No expandable list (inside another button, or in a tight row): the reasons go in the title. */
  compact?: boolean;
}

/** Green "In policy", red "Out of policy" (its reasons expand), grey "Can't check", and a small
 *  "Preferred" tag. Nothing when no travel policy applies. */
export function PolicyBadge({ policy, compact = false }: Props) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  if (!policy) return null;
  const reasons = policyReasons(policy);
  const label = POLICY_LABEL[policy.status];
  const tone = policy.status === 'in' ? 'in' : policy.status === 'out' ? 'out' : 'unknown';
  const preferred = policy.preferred && <span className="pb-pref" title="A preferred airline or hotel chain">Preferred</span>;
  if (compact || !reasons.length) {
    return (
      <span className="pb">
        <span className={'pb-chip pb-' + tone} title={reasons.join('\n') || undefined}
          aria-label={label + (reasons.length ? ': ' + reasons.join('; ') : '')}>
          <span className="pb-dot" aria-hidden="true" />{label}
        </span>
        {preferred}
      </span>
    );
  }
  return (
    <span className="pb">
      <button type="button" className={'pb-chip pb-' + tone + ' pb-btn'} aria-expanded={open} aria-controls={listId}
        onClick={(e) => { e.stopPropagation(); setOpen((v) => !v); }}>
        <span className="pb-dot" aria-hidden="true" />{label}
        <span className="pb-count">{reasons.length}</span>
        <span className="pb-caret" aria-hidden="true">{open ? '▴' : '▾'}</span>
      </button>
      {preferred}
      {open && (
        <ul id={listId} className="pb-list">
          {reasons.map((r) => <li key={r}>{r}</li>)}
        </ul>
      )}
    </span>
  );
}
