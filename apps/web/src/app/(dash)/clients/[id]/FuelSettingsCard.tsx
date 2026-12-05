'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import type { FuelSettings } from '@vela/api';
import { palette } from '@vela/shared/tokens';
import { Card } from '@/components/ui';
import { saveFuelSettingsAction } from './actions';

/**
 * How fuelling reaches her. Fuel for training shows for every athlete. A restrictive-pattern
 * flag takes every amount off her cards and keeps the food log off whatever else is set.
 * The food log is off unless you turn it on; switching it off hides the log, the scanner
 * and the kcal totals and deletes nothing — the export has all of it.
 * (The column is still clients.calorie_tracking.)
 */
export function FuelSettingsCard({
  clientId,
  settings,
}: {
  clientId: string;
  settings: FuelSettings;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const save = (next: FuelSettings) =>
    startTransition(async () => {
      setError(null);
      const res = await saveFuelSettingsAction(clientId, next);
      if (!res.ok) setError(res.error ?? 'Could not save.');
      else router.refresh();
    });
  return (
    <Card title="Fuelling">
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          disabled={pending}
          checked={settings.restrictivePattern}
          onChange={(e) => save({ ...settings, restrictivePattern: e.target.checked })}
          className="mt-1"
          style={{ accentColor: palette.brand[600] }}
        />
        <span>
          Restrictive patterns.
          <span className="ink-3"> No amounts on her cards, and no food log.</span>
        </span>
      </label>
      <label className="mt-3 flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          disabled={pending || settings.restrictivePattern}
          checked={settings.calorieTracking && !settings.restrictivePattern}
          onChange={(e) => save({ ...settings, calorieTracking: e.target.checked })}
          className="mt-1"
          style={{ accentColor: palette.brand[600] }}
        />
        <span>
          Food log.
          <span className="ink-3">
            {' '}
            What she eats, by meal, with the barcode scanner and kcal totals, opened from her Fuel
            tab. Fuel for training shows either way. Turning it off deletes nothing she logged.
          </span>
        </span>
      </label>
      <a
        href={`/api/clients/${clientId}/food-log.csv`}
        className="mt-3 inline-block text-xs underline ink-2"
      >
        Download her food log (CSV)
      </a>
      {error && (
        <p className="mt-2 text-xs" style={{ color: palette.status.critical }}>
          {error}
        </p>
      )}
    </Card>
  );
}
