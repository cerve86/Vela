'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { readPace, zoneRows, zonesFromVela } from '@vela/shared';
import { palette } from '@vela/shared/tokens';
import { Card } from '@/components/ui';
import { saveZonesAction, zonesFromIntervalsAction, type ZoneFields } from './actions';

const field = 'rounded-[10px] px-2.5 py-1.5 text-sm outline-none tnum';
const fieldStyle = { background: 'var(--ghost)', color: 'var(--ink-primary)' };

const whole = (text: string) => {
  const n = Number(text.trim());
  return text.trim() && Number.isInteger(n) ? n : null;
};

/**
 * Her training zones, for the heart-rate and pace targets on her Apple Watch ("Z2 HR",
 * "Z3 Pace", "90% LTHR"). Three numbers, and Vela draws seven zones from them as she types
 * (zonesFromVela: Friel's running zones). Once any is set her runs use these, not
 * intervals.icu; for an athlete linked there, "Fill in from intervals.icu" copies hers in to
 * look over before saving.
 */
export function ZonesCard({
  clientId,
  saved,
  linked,
}: {
  clientId: string;
  saved: ZoneFields;
  /** Linked to intervals.icu: offer to fill in from there. */
  linked: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [fields, setFields] = useState<ZoneFields>(saved);
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null);
  const set = (k: keyof ZoneFields) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setFields({ ...fields, [k]: e.target.value });

  const zones = zonesFromVela({
    thresholdHr: whole(fields.thresholdHr),
    maxHr: whole(fields.maxHr),
    thresholdPaceSecPerKm: fields.thresholdPace.trim() ? readPace(fields.thresholdPace) : null,
  });
  const rows = zoneRows(zones);
  const count = Math.max(rows.hr.length, rows.pace.length);
  const changed =
    fields.thresholdHr !== saved.thresholdHr ||
    fields.maxHr !== saved.maxHr ||
    fields.thresholdPace !== saved.thresholdPace;

  const save = () =>
    startTransition(async () => {
      setNotice(null);
      const res = await saveZonesAction(clientId, fields);
      if (!res.ok) return setNotice({ text: res.error ?? 'Could not save.', error: true });
      setNotice({ text: 'Saved. Her watch gets these the next time her app syncs.', error: false });
      router.refresh();
    });
  const fillIn = () =>
    startTransition(async () => {
      setNotice(null);
      const res = await zonesFromIntervalsAction(clientId);
      if (!res.ok) return setNotice({ text: res.error, error: true });
      setFields(res.fields);
      setNotice({ text: 'Filled in from intervals.icu. Look them over, then save.', error: false });
    });

  return (
    <Card title="Training zones">
      <p className="text-sm ink-2">
        For the heart-rate and pace targets on her Apple Watch, like &ldquo;Z2 HR&rdquo; or
        &ldquo;Z3 Pace&rdquo;. Once any is set, her runs use these instead of intervals.icu.
      </p>

      <div className="mt-3 flex flex-wrap gap-3">
        <label className="text-xs font-medium ink-2">
          <span className="block pb-1">
            Threshold heart rate <span className="ink-3">(bpm)</span>
          </span>
          <input
            value={fields.thresholdHr}
            onChange={set('thresholdHr')}
            inputMode="numeric"
            className={`${field} w-20`}
            style={fieldStyle}
          />
        </label>
        <label className="text-xs font-medium ink-2">
          <span className="block pb-1">
            Maximum heart rate <span className="ink-3">(bpm)</span>
          </span>
          <input
            value={fields.maxHr}
            onChange={set('maxHr')}
            inputMode="numeric"
            className={`${field} w-20`}
            style={fieldStyle}
          />
        </label>
        <label className="text-xs font-medium ink-2">
          <span className="block pb-1">
            Threshold pace <span className="ink-3">(min:sec per km)</span>
          </span>
          <input
            value={fields.thresholdPace}
            onChange={set('thresholdPace')}
            className={`${field} w-20`}
            style={fieldStyle}
          />
        </label>
      </div>

      {count > 0 && (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="pb-2 text-left text-xs ink-3">
              Her zones: Joe Friel&rsquo;s seven running zones, the ones intervals.icu&rsquo;s are
              based on.
            </caption>
            <thead>
              <tr className="text-left text-xs ink-3">
                <th scope="col" className="pb-2 font-medium">
                  Zone
                </th>
                {rows.hr.length > 0 && (
                  <th scope="col" className="pb-2 font-medium">
                    Heart rate
                  </th>
                )}
                {rows.pace.length > 0 && (
                  <th scope="col" className="pb-2 font-medium">
                    Pace
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="tnum">
              {Array.from({ length: count }, (_, i) => (
                <tr key={i} className="border-t" style={{ borderColor: 'var(--border)' }}>
                  <th scope="row" className="py-1.5 text-left font-medium">
                    Z{i + 1}
                  </th>
                  {rows.hr.length > 0 && <td className="py-1.5">{rows.hr[i]?.range}</td>}
                  {rows.pace.length > 0 && <td className="py-1.5">{rows.pace[i]?.range}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={pending || !changed}
          onClick={save}
          className="display-face rounded-full px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
          style={{ background: palette.brand[600] }}
        >
          Save
        </button>
        {linked && (
          <button
            type="button"
            disabled={pending}
            onClick={fillIn}
            className="text-xs underline ink-2 disabled:opacity-40"
          >
            Fill in from intervals.icu
          </button>
        )}
      </div>
      <p
        role="status"
        className="mt-2 text-xs"
        style={{ color: notice?.error ? palette.status.critical : undefined }}
      >
        {notice?.text}
      </p>
    </Card>
  );
}
