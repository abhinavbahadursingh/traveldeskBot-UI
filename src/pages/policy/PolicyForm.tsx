import { useState } from 'react';
import {
  BANDS, BAND_LABEL, CABINS, CABIN_LABEL, MODES, MODE_LABEL, TIERS, parseAmount, splitNames,
  type FlightRules, type HotelRules, type PolicyDoc, type PolicyMode,
} from '../../lib/policy';

interface Props {
  doc: PolicyDoc;
  /** The defaults the service sent: copied in when a grade gets rules of its own. */
  defaults: PolicyDoc;
  errors: Record<string, string>;
  onChange?: (doc: PolicyDoc) => void; // none: read-only (an old version)
  grade: string;
  onGrade: (g: string) => void;
}

const GRADE = /^[a-z0-9][a-z0-9_-]{0,39}$/;

/** A number field that keeps what was typed (so "12k" stays visible next to its error). */
function NumField({ label, path, value, onValue, errors, hint, disabled, suffix }: {
  label: string; path: string; value: number | null | undefined; onValue: (v: number | null) => void;
  errors: Record<string, string>; hint?: string; disabled?: boolean; suffix?: string;
}) {
  const [text, setText] = useState(value == null || Number.isNaN(value) ? '' : String(value));
  const err = errors[path];
  const id = 'f-' + path.replace(/[^a-z0-9]+/gi, '-');
  return (
    <label className="sp-field" htmlFor={id}>
      <span>{label}{suffix ? ' (' + suffix + ')' : ''}</span>
      <input id={id} inputMode="numeric" value={text} disabled={disabled} aria-invalid={!!err} aria-describedby={id + '-h'}
        onChange={(e) => { setText(e.target.value); onValue(parseAmount(e.target.value)); }} />
      <small id={id + '-h'}>{err ? <span className="sp-err" role="alert">{err}</span> : hint || 'Empty: no limit.'}</small>
    </label>
  );
}

function NamesField({ label, path, value, onValue, errors, hint, disabled }: {
  label: string; path: string; value: string[]; onValue: (v: string[]) => void; errors: Record<string, string>; hint: string; disabled?: boolean;
}) {
  const [text, setText] = useState(value.join(', '));
  const err = errors[path];
  return (
    <label className="sp-field">
      <span>{label}</span>
      <textarea rows={2} value={text} disabled={disabled} aria-invalid={!!err}
        onChange={(e) => { setText(e.target.value); onValue(splitNames(e.target.value)); }} />
      <small>{err ? <span className="sp-err" role="alert">{err}</span> : hint}</small>
    </label>
  );
}

/** The policy as a form: mode, the short-haul limit, rules per traveller grade, the city tier list. */
export function PolicyForm({ doc, defaults, errors, onChange, grade, onGrade }: Props) {
  const ro = !onChange;
  const [newGrade, setNewGrade] = useState('');
  const [newCity, setNewCity] = useState('');
  const set = (d: Partial<PolicyDoc>) => onChange?.({ ...doc, ...d });
  const kinds = doc.rules[grade] ?? {};
  const base = doc.rules.default ?? defaults.rules.default;
  const setKind = (kind: 'flight' | 'hotel', v: FlightRules | HotelRules | undefined) => {
    const next = { ...kinds, [kind]: v };
    if (!v) delete next[kind];
    set({ rules: { ...doc.rules, [grade]: next } });
  };
  const f = kinds.flight;
  const h = kinds.hotel;
  const setF = (p: Partial<FlightRules>) => f && setKind('flight', { ...f, ...p });
  const setH = (p: Partial<HotelRules>) => h && setKind('hotel', { ...h, ...p });
  const fp = `rules.${grade}.flight.`;
  const hp = `rules.${grade}.hotel.`;
  const k = (s: string) => grade + ':' + s; // fields start over when the grade changes
  const addGrade = () => {
    const g = newGrade.trim().toLowerCase();
    if (!GRADE.test(g) || doc.rules[g]) return;
    set({ rules: { ...doc.rules, [g]: {} } });
    setNewGrade('');
    onGrade(g);
  };
  const tiers = Object.entries(doc.settings.city_tiers).sort(([a, x], [b, y]) => x - y || a.localeCompare(b));
  const setTiers = (t: Record<string, number>) => set({ settings: { ...doc.settings, city_tiers: t } });

  return (
    <fieldset disabled={ro} className={'sp-form' + (ro ? ' sp-ro' : '')}>
      <section className="sp-card" aria-labelledby="sp-general">
        <h2 id="sp-general">General</h2>
        <div className="sp-grid">
          <label className="sp-field">
            <span>Name</span>
            <input value={doc.name} aria-invalid={!!errors.name} onChange={(e) => set({ name: e.target.value })} />
            {errors.name && <small className="sp-err" role="alert">{errors.name}</small>}
          </label>
          <label className="sp-field">
            <span>Mode</span>
            <select value={doc.mode} onChange={(e) => set({ mode: e.target.value as PolicyMode })}>
              {MODES.map((m) => <option key={m} value={m}>{MODE_LABEL[m]}</option>)}
            </select>
            {errors.mode && <small className="sp-err" role="alert">{errors.mode}</small>}
          </label>
          <NumField key={k('km')} label="Domestic short haul is under" suffix="km" path="settings.short_haul_km"
            value={doc.settings.short_haul_km} errors={errors} hint="Between the two airports, in a straight line. Default 1,000."
            onValue={(v) => set({ settings: { ...doc.settings, short_haul_km: v as number } })} />
        </div>
      </section>

      <section className="sp-card" aria-labelledby="sp-grades">
        <h2 id="sp-grades">Rules by traveller grade</h2>
        <p className="bk-fine">A traveller’s grade is set on the Travellers tab (Policy grade); anyone without one is “default”. A grade with no rules of its own uses the default’s.</p>
        <div className="sp-grades" role="group" aria-label="Grade">
          {Object.keys(doc.rules).sort((a, b) => (a === 'default' ? -1 : b === 'default' ? 1 : a.localeCompare(b))).map((g) => (
            <button key={g} type="button" aria-pressed={g === grade} onClick={() => onGrade(g)}>{g}</button>
          ))}
          {!ro && (
            <span className="sp-checks">
              <input aria-label="New grade" placeholder="new grade, e.g. senior" value={newGrade} onChange={(e) => setNewGrade(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addGrade(); } }} />
              <button type="button" className="bk-sec" onClick={addGrade} disabled={!GRADE.test(newGrade.trim().toLowerCase())}>Add grade</button>
            </span>
          )}
        </div>
        {errors.rules && <p className="sp-err" role="alert">{errors.rules}</p>}
        {errors['rules.' + grade] && <p className="sp-err" role="alert">{errors['rules.' + grade]}</p>}

        <h3>Flights</h3>
        {grade !== 'default' && (
          <label className="sp-checks">
            <input type="checkbox" checked={!!f} onChange={(e) => setKind('flight', e.target.checked ? structuredClone(base.flight) : undefined)} />
            Own flight rules (otherwise the default’s)
          </label>
        )}
        {f && (
          <div className="sp-grid" key={k('flight')}>
            <div className="sp-field">
              <span>Allowed cabins</span>
              <div className="sp-checks">
                {CABINS.map((c) => (
                  <label key={c}>
                    <input type="checkbox" checked={f.allowed_cabins.includes(c)}
                      onChange={(e) => setF({ allowed_cabins: e.target.checked ? [...f.allowed_cabins, c] : f.allowed_cabins.filter((x) => x !== c) })} />
                    {CABIN_LABEL[c]}
                  </label>
                ))}
              </div>
              <small>{errors[fp + 'allowed_cabins'] ? <span className="sp-err" role="alert">{errors[fp + 'allowed_cabins']}</span> : 'None ticked: any cabin.'}</small>
            </div>
            <NumField label="Max fare per one-way" suffix="₹" path={fp + 'max_fare_inr'} value={f.max_fare_inr} errors={errors}
              hint="Per person, each direction. Empty: no cap." onValue={(v) => setF({ max_fare_inr: v })} />
            {BANDS.map((b) => (
              <NumField key={b} label={'Max fare, ' + BAND_LABEL[b].toLowerCase()} suffix="₹" path={fp + 'max_fare_by_band.' + b}
                value={f.max_fare_by_band[b]} errors={errors} hint="Replaces the cap above for this distance. Empty: the cap above."
                onValue={(v) => setF({ max_fare_by_band: { ...f.max_fare_by_band, [b]: v } })} />
            ))}
            <NumField label="Book at least" suffix="days ahead" path={fp + 'min_advance_days'} value={f.min_advance_days} errors={errors}
              onValue={(v) => setF({ min_advance_days: v })} />
            <NumField label="Max stops" path={fp + 'max_stops'} value={f.max_stops} errors={errors} onValue={(v) => setF({ max_stops: v })} />
            <NumField label="Max journey time" suffix="hours" path={fp + 'max_duration_hours'} value={f.max_duration_hours} errors={errors}
              hint="Each direction, door to door at the airports." onValue={(v) => setF({ max_duration_hours: v })} />
            <label className="sp-field">
              <span>Refundable fares</span>
              <span className="sp-checks"><label><input type="checkbox" checked={f.refundable_required} onChange={(e) => setF({ refundable_required: e.target.checked })} />Required</label></span>
            </label>
            <NamesField label="Preferred airlines" path={fp + 'preferred_airlines'} value={f.preferred_airlines} errors={errors}
              hint="Codes or names, comma-separated. A preference only: shown as “Preferred”." onValue={(v) => setF({ preferred_airlines: v })} />
            <NamesField label="Blocked airlines" path={fp + 'blocked_airlines'} value={f.blocked_airlines} errors={errors}
              hint="Codes or names. Booking one is out of policy." onValue={(v) => setF({ blocked_airlines: v })} />
          </div>
        )}

        <h3>Hotels</h3>
        {grade !== 'default' && (
          <label className="sp-checks">
            <input type="checkbox" checked={!!h} onChange={(e) => setKind('hotel', e.target.checked ? structuredClone(base.hotel) : undefined)} />
            Own hotel rules (otherwise the default’s)
          </label>
        )}
        {h && (
          <div className="sp-grid" key={k('hotel')}>
            {TIERS.map((t, i) => (
              <NumField key={t} label={'Max per night, tier ' + (i + 1) + ' city'} suffix="₹" path={hp + 'max_per_night_inr.' + t}
                value={h.max_per_night_inr[t]} errors={errors} hint="Per room: the stay ÷ nights ÷ rooms."
                onValue={(v) => setH({ max_per_night_inr: { ...h.max_per_night_inr, [t]: v } })} />
            ))}
            <NumField label="Max star rating" path={hp + 'max_stars'} value={h.max_stars} errors={errors} onValue={(v) => setH({ max_stars: v })} />
            <label className="sp-field">
              <span>Free cancellation</span>
              <span className="sp-checks"><label><input type="checkbox" checked={h.free_cancellation_required} onChange={(e) => setH({ free_cancellation_required: e.target.checked })} />Required</label></span>
            </label>
            <NamesField label="Preferred hotel chains" path={hp + 'preferred_chains'} value={h.preferred_chains} errors={errors}
              hint="A preference only: shown as “Preferred”." onValue={(v) => setH({ preferred_chains: v })} />
          </div>
        )}
      </section>

      <section className="sp-card" aria-labelledby="sp-cities">
        <h2 id="sp-cities">City tiers</h2>
        <p className="bk-fine">Hotel caps depend on the city’s tier. A city not listed here counts as tier 2, and the badge says so.</p>
        {errors['settings.city_tiers'] && <p className="sp-err" role="alert">{errors['settings.city_tiers']}</p>}
        <div className="sp-tiers">
          {tiers.map(([city, tier]) => (
            <div key={city} style={{ display: 'contents' }}>
              <span>{city}{errors['settings.city_tiers.' + city] && <small className="sp-err" role="alert"> {errors['settings.city_tiers.' + city]}</small>}</span>
              <select aria-label={'Tier of ' + city} value={tier} onChange={(e) => setTiers({ ...doc.settings.city_tiers, [city]: Number(e.target.value) })}>
                {[1, 2, 3].map((n) => <option key={n} value={n}>Tier {n}</option>)}
              </select>
              {!ro ? (
                <button type="button" className="bk-ghost" aria-label={'Remove ' + city}
                  onClick={() => { const t = { ...doc.settings.city_tiers }; delete t[city]; setTiers(t); }}>✕</button>
              ) : <span />}
            </div>
          ))}
          {!ro && (
            <>
              <input aria-label="Add a city" placeholder="Add a city" value={newCity} onChange={(e) => setNewCity(e.target.value)} />
              <span />
              <button type="button" className="bk-sec" disabled={!newCity.trim()}
                onClick={() => { setTiers({ ...doc.settings.city_tiers, [newCity.trim().toLowerCase()]: 1 }); setNewCity(''); }}>Add</button>
            </>
          )}
        </div>
      </section>
    </fieldset>
  );
}
