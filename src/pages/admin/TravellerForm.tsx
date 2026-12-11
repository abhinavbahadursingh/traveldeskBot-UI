import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Icon } from '../../components/ui/Icon';
import { DateField } from '../../components/ui/DateField';
import { useDialogFocus } from '../../lib/useDialogFocus';
import {
  ApiError, createTraveller, deleteDraft, getDraft, saveDraft, updateTraveller, type AdminList, type AdminTraveller,
} from '../../services/admin';

interface Props {
  traveller: AdminTraveller | null; // null = add a new one
  meta: AdminList;
  onClose: () => void;
  onSaved: (t: AdminTraveller) => void;
}

const DATE_FIELDS = new Set(['date_of_birth', 'passport_expiry', 'passport_issue']);
const REQUIRED = new Set(['given_name', 'family_name', 'email']);
const GENDERS: [string, string][] = [['m', 'Male (M)'], ['f', 'Female (F)'], ['x', 'Unspecified (X)']];

const GROUPS: { title: string; note?: string; fields: string[] }[] = [
  { title: 'Name & contact', fields: ['given_name', 'middle_name', 'family_name', 'email', 'phone'] },
  { title: 'Personal', fields: ['date_of_birth', 'gender', 'id_type'] },
  { title: 'Passport', note: 'Needed for international flights.', fields: ['nationality', 'passport_number', 'passport_country', 'passport_expiry', 'passport_issue'] },
  { title: 'Address', note: 'Only some airlines ask for it.', fields: ['address_line1', 'address_city', 'address_postal', 'address_country', 'phone_country'] },
];

const AUTOSAVE_MS = 700;
const hhmm = (iso: string) => { const d = new Date(iso); return isNaN(d.getTime()) ? '' : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); };

type DraftState = { kind: 'off' | 'loading' | 'empty' | 'saving' | 'saved' | 'error'; at?: string; msg?: string; restored?: boolean };

/** Add / edit a traveller. Encrypted fields are write-only: shown as "on file", kept when left blank.
 *  Adding autosaves a draft (encrypted, per admin) so nothing typed is lost; adding the traveller clears it. */
export function TravellerForm({ traveller, meta, onClose, onSaved }: Props) {
  const isNew = !traveller;
  const box = useRef<HTMLDivElement>(null);
  useDialogFocus(box);
  const contact = new Set(meta.fields.contact);
  const label = (f: string) => meta.fields.labels[f] || f;

  const [id, setId] = useState(traveller?.id || '');
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(meta.fields.contact.map((f) => [f, traveller ? String(traveller[f as keyof AdminTraveller] || '') : ''])),
  );
  const [clear, setClear] = useState<Set<string>>(new Set());
  // Travel policy: kept in travellers.json, not part of the autosaved draft.
  const [grade, setGrade] = useState(traveller?.grade || '');
  const [travelAdmin, setTravelAdmin] = useState(!!traveller?.travel_admin);
  const grades = meta.grades ?? [];
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // Encrypted sections that already have saved details start as a summary; "Change" opens the inputs.
  const [opened, setOpened] = useState<Set<string>>(new Set());
  const [draft, setDraft] = useState<DraftState>({ kind: isNew ? 'loading' : 'off' });
  const touched = useRef(false); // autosave only after the admin types something
  const timer = useRef<number | undefined>(undefined);
  const inflight = useRef<Promise<unknown>>(Promise.resolve());
  const latest = useRef({ id, values });
  latest.current = { id, values };

  // Restore this admin's draft when the Add form opens.
  useEffect(() => {
    if (!isNew) return;
    let live = true;
    getDraft()
      .then((d) => {
        if (!live) return;
        if (d) {
          setId(d.id);
          setValues((v) => ({ ...v, ...d.values }));
          setDraft({ kind: 'saved', at: d.updated_at, restored: true });
        } else setDraft({ kind: 'empty' });
      })
      .catch((e) => live && setDraft({ kind: 'error', msg: (e as Error).message }));
    return () => { live = false; };
  }, [isNew]);

  const flush = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = undefined;
    const { id: i, values: v } = latest.current;
    setDraft((d) => ({ ...d, kind: 'saving' }));
    const p = saveDraft(i.trim(), Object.fromEntries(Object.entries(v).filter(([, x]) => x.trim())))
      .then((d) => setDraft(d ? { kind: 'saved', at: d.updated_at } : { kind: 'empty' }))
      .catch((e) => setDraft({ kind: 'error', msg: (e as Error).message }));
    inflight.current = p;
    return p;
  }, []);

  // Autosave shortly after each change.
  useEffect(() => {
    if (!isNew || !touched.current) return;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, AUTOSAVE_MS);
    return () => window.clearTimeout(timer.current);
  }, [id, values, isNew, flush]);

  // Closing the dialog (or the tab) saves what was typed since the last autosave.
  const close = () => { if (timer.current !== undefined) flush(); onClose(); };
  useEffect(() => {
    if (!isNew) return;
    const beforeUnload = () => { if (timer.current !== undefined) flush(); };
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, [isNew, flush]);

  const discard = async () => {
    window.clearTimeout(timer.current);
    timer.current = undefined;
    touched.current = false;
    await inflight.current;
    setId('');
    setValues(Object.fromEntries(meta.fields.contact.map((f) => [f, ''])));
    setErrors({});
    setError(null);
    deleteDraft().then(() => setDraft({ kind: 'empty' })).catch((e) => setDraft({ kind: 'error', msg: (e as Error).message }));
  };

  const onFile = (f: string) => !!traveller?.on_file[f] && !clear.has(f);
  const set = (f: string, v: string) => {
    touched.current = true;
    setValues((s) => ({ ...s, [f]: v }));
    if (errors[f]) setErrors((s) => { const n = { ...s }; delete n[f]; return n; });
  };
  const toggleClear = (f: string) => setClear((s) => {
    const n = new Set(s);
    if (n.has(f)) n.delete(f); else { n.add(f); set(f, ''); }
    return n;
  });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    if (isNew) {
      // Make sure the draft is up to date first: if the add is refused, nothing typed is lost.
      if (timer.current !== undefined) flush();
      await inflight.current;
    }
    const out: Record<string, string> = {};
    const cleared: string[] = [...clear];
    for (const [f, v] of Object.entries(values)) {
      const t = v.trim();
      if (contact.has(f)) {
        const was = traveller ? String(traveller[f as keyof AdminTraveller] || '') : '';
        if (t && t !== was) out[f] = t;
        else if (!t && was) cleared.push(f);
      } else if (t) out[f] = t;
    }
    const g = grade.trim().toLowerCase();
    if (g !== (traveller?.grade || '')) out.grade = g || 'default';
    if (travelAdmin && !traveller?.travel_admin) out.admin = 'true';
    else if (!travelAdmin && traveller?.travel_admin) cleared.push('admin');
    try {
      const saved = isNew
        ? await createTraveller(id.trim(), out)
        : await updateTraveller(traveller.id, {
          set: out,
          clear: cleared.filter((f) => !(f in out)),
          ...(id.trim().toUpperCase() !== traveller.id ? { new_id: id.trim() } : {}),
        });
      onSaved(saved);
    } catch (err) {
      const a = err as ApiError;
      setErrors(a.fieldErrors || {});
      setError(a.message);
    } finally {
      setSaving(false);
    }
  };

  const input = (f: string) => {
    const err = errors[f];
    const common = {
      id: 'adm-' + f,
      value: values[f] || '',
      'aria-invalid': !!err,
      'aria-describedby': err ? 'adm-' + f + '-err' : undefined,
      onChange: (e: { target: { value: string } }) => set(f, e.target.value),
      disabled: clear.has(f),
    };
    const kept = !contact.has(f) && onFile(f);
    const placeholder = kept ? (f === 'passport_number' && traveller?.passport_hint ? 'On file: ' + traveller.passport_hint + ' — blank keeps it' : 'On file — blank keeps it') : '';
    if (f === 'gender' || f === 'id_type') {
      const opts = f === 'gender' ? GENDERS : Object.entries(meta.fields.id_types);
      return (
        <select {...common}>
          <option value="">{kept ? 'On file — keep' : '—'}</option>
          {opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      );
    }
    if (DATE_FIELDS.has(f)) {
      return (
        <DateField id={common.id} value={common.value} onChange={(v) => set(f, v)} disabled={common.disabled}
          invalid={!!err} describedBy={common['aria-describedby']} label={label(f)} />
      );
    }
    return (
      <input
        type={f === 'email' ? 'email' : f === 'phone' ? 'tel' : 'text'}
        maxLength={100}
        autoComplete="off"
        placeholder={placeholder}
        {...common}
        style={f.endsWith('country') || f === 'nationality' ? { textTransform: 'uppercase' } : undefined}
      />
    );
  };

  return (
    <div className="bk-modal" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="bk-modal-box adm-form" role="dialog" aria-modal="true" aria-labelledby="adm-form-h" ref={box}
        onKeyDown={(e) => e.key === 'Escape' && close()}>
        <div className="bk-modal-h">
          <div>
            <h2 id="adm-form-h">{isNew ? 'Add traveller' : 'Edit ' + (traveller.given_name + ' ' + traveller.family_name).trim()}</h2>
            <p>Enter details exactly as on the traveller’s passport or government ID.</p>
          </div>
          <button type="button" className="bk-iconbtn" aria-label="Close" onClick={close}><Icon name="close" size={17} /></button>
        </div>

        <form onSubmit={submit} noValidate className="adm-scroll">
          {isNew && draft.restored && (
            <p className="adm-notice" role="status">
              <Icon name="info" size={15} /> Restored your unsaved draft{draft.at ? ' from ' + hhmm(draft.at) : ''}.
              <button type="button" className="adm-link" onClick={discard}>Start over</button>
            </p>
          )}
          {error && <p className="bk-err" role="alert">{error}{isNew && ' Your draft is kept — fix the highlighted fields and try again.'}</p>}
          {!meta.secure_storage && (
            <p className="adm-warn" role="status"><Icon name="warn" size={15} /> Secure storage is off (TRAVELDESK_DATA_KEY), so only name and contact can be saved.</p>
          )}

          {(
            <fieldset className="adm-group">
              <legend>Slack</legend>
              <div className="adm-grid">
                <label className="adm-field" htmlFor="adm-id">
                  <span>Slack member ID <b aria-hidden="true">*</b></span>
                  <input id="adm-id" value={id} onChange={(e) => { touched.current = true; setId(e.target.value); }} placeholder="U0123ABCDE" autoComplete="off"
                    aria-invalid={!!errors.id} aria-describedby={errors.id ? 'adm-id-err' : 'adm-id-hint'} style={{ textTransform: 'uppercase' }} required />
                  {errors.id
                    ? <em id="adm-id-err" className="adm-ferr">{errors.id}</em>
                    : traveller?.id_problem && id.trim().toUpperCase() === traveller.id
                      ? <em id="adm-id-hint" className="adm-ferr">{traveller.id_problem}</em>
                      : <small id="adm-id-hint">Slack profile → ⋮ → Copy member ID (starts with U)</small>}
                </label>
              </div>
            </fieldset>
          )}

          <fieldset className="adm-group">
            <legend>Travel policy</legend>
            <div className="adm-grid">
              <div className="adm-field">
                <label htmlFor="adm-grade">Policy grade</label>
                <input id="adm-grade" list="adm-grades" value={grade} placeholder="default" autoComplete="off" maxLength={40}
                  onChange={(e) => { setGrade(e.target.value); if (errors.grade) setErrors((s) => { const n = { ...s }; delete n.grade; return n; }); }}
                  aria-invalid={!!errors.grade} aria-describedby={errors.grade ? 'adm-grade-err' : 'adm-grade-hint'} />
                <datalist id="adm-grades">{grades.map((x) => <option key={x} value={x} />)}</datalist>
                {errors.grade
                  ? <em id="adm-grade-err" className="adm-ferr">{errors.grade}</em>
                  : <small id="adm-grade-hint">
                    {grade.trim() && grades.length && !grades.includes(grade.trim().toLowerCase())
                      ? 'The policy has no rules for this grade yet, so the default rules apply.'
                      : 'Which policy rules apply. Blank = default.'}
                  </small>}
              </div>
              <div className="adm-field">
                <span className="adm-flabel">Travel admin</span>
                <label className="adm-check" htmlFor="adm-tadmin">
                  <input id="adm-tadmin" type="checkbox" checked={travelAdmin || !!traveller?.travel_admin_env}
                    disabled={!!traveller?.travel_admin_env} onChange={(e) => setTravelAdmin(e.target.checked)} />
                  Can edit the travel policy and see the report when signed in as a traveller
                </label>
                {traveller?.travel_admin_env && <small>Set by TRAVEL_ADMIN_SLACK_IDS on the server.</small>}
                {errors.admin && <em className="adm-ferr">{errors.admin}</em>}
              </div>
            </div>
          </fieldset>

          {GROUPS.map((g) => {
            const locked = !meta.secure_storage && g.fields.every((f) => !contact.has(f));
            const encrypted = g.fields.every((f) => !contact.has(f));
            const saved = g.fields.filter((f) => traveller?.on_file[f]);
            const hasErr = g.fields.some((f) => errors[f]);
            const summary = !isNew && encrypted && saved.length > 0 && !opened.has(g.title) && !hasErr;
            return (
              <fieldset key={g.title} className="adm-group" disabled={locked}>
                <legend>{g.title}{g.note && <small> · {g.note}</small>}{encrypted && <span className="adm-lock"> Encrypted</span>}</legend>
                {summary ? (
                  <div className="adm-summary">
                    <ul>
                      {g.fields.map((f) => (
                        <li key={f} className={traveller!.on_file[f] ? 'on' : 'off'}>
                          <Icon name={traveller!.on_file[f] ? 'check' : 'close'} size={13} />
                          {label(f).replace(/ \(.*\)$/, '')}
                          {f === 'passport_number' && traveller!.passport_hint ? ' ' + traveller!.passport_hint : ''}
                          <span className="sr-only">{traveller!.on_file[f] ? ' — saved' : ' — not saved'}</span>
                        </li>
                      ))}
                    </ul>
                    <p>{saved.length} of {g.fields.length} saved. Values are stored encrypted and aren’t shown.</p>
                    <button type="button" className="bk-ghost" onClick={() => setOpened((o) => new Set(o).add(g.title))}>Change {g.title.toLowerCase()} details</button>
                  </div>
                ) : (
                <div className="adm-grid">
                  {g.fields.map((f) => (
                    <div key={f} className="adm-field">
                      <label htmlFor={'adm-' + f}>
                        {label(f)} {REQUIRED.has(f) && <b aria-hidden="true">*</b>}
                        {!contact.has(f) && traveller?.on_file[f] && (
                          <button type="button" className="adm-clear" onClick={() => toggleClear(f)} aria-pressed={clear.has(f)}>
                            {clear.has(f) ? 'Undo remove' : 'Remove'}
                          </button>
                        )}
                      </label>
                      {input(f)}
                      {!contact.has(f) && onFile(f) && (
                        <small className="adm-saved"><Icon name="check" size={12} /> Already saved{f === 'passport_number' && traveller?.passport_hint ? ' (' + traveller.passport_hint + ')' : ''} — only type to replace it</small>
                      )}
                      {errors[f] && <em id={'adm-' + f + '-err'} className="adm-ferr">{errors[f]}</em>}
                      {clear.has(f) && <small className="adm-ferr">Will be removed on save</small>}
                    </div>
                  ))}
                </div>
                )}
              </fieldset>
            );
          })}

          <div className="adm-actions">
            {isNew && (
              <span className={'adm-draft' + (draft.kind === 'error' ? ' err' : '')} role="status" aria-live="polite">
                {draft.kind === 'loading' && 'Loading draft…'}
                {draft.kind === 'saving' && 'Saving draft…'}
                {draft.kind === 'saved' && <><Icon name="check" size={13} /> Draft saved{draft.at ? ' · ' + hhmm(draft.at) : ''}</>}
                {draft.kind === 'empty' && 'Draft saves automatically as you type'}
                {draft.kind === 'error' && 'Draft not saved: ' + draft.msg}
              </span>
            )}
            {isNew && (draft.kind === 'saved' || draft.kind === 'saving') && (
              <button type="button" className="bk-ghost" onClick={discard}>Discard draft</button>
            )}
            <button type="button" className="bk-ghost" onClick={close}>{isNew ? 'Close' : 'Cancel'}</button>
            <button type="submit" className="bk-primary" disabled={saving}>
              <Icon name="check" size={16} /> {saving ? 'Saving…' : isNew ? 'Add traveller' : 'Save changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
