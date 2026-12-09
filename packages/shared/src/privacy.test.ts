import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  CONSENT_ITEMS,
  PRIVACY_CHANGES,
  PRIVACY_POLICY_VERSION,
  SIGN_UP_CONSENTS,
  changesSince,
  consentState,
  policyDate,
  type ConsentRow,
} from './privacy.ts';

const grant = (type: string, policy_version: string, revoked_at: string | null = null) =>
  ({ type, policy_version, revoked_at }) satisfies ConsentRow;
const all = (v: string) => [
  grant('health_data_processing', v),
  grant('privacy', v),
  grant('tos', v),
];

describe('consentState', () => {
  it('is current when she agreed to this version', () => {
    assert.deepEqual(consentState(all('2026-12-05'), '2026-12-05'), { state: 'current' });
  });

  it('is current when a newer app on another phone recorded a later version', () => {
    assert.deepEqual(consentState(all('2027-01-10'), '2026-12-05'), { state: 'current' });
  });

  it('asks her to review when she agreed to an older one', () => {
    assert.deepEqual(consentState(all('2026-08-01'), '2026-12-05'), {
      state: 'outdated',
      since: '2026-08-01',
    });
  });

  it('counts her latest grant of each, as record_consent adds a row each time', () => {
    const rows = [...all('2026-08-01'), ...all('2026-12-05')];
    assert.deepEqual(consentState(rows, '2026-12-05'), { state: 'current' });
  });

  it('needs all three at the current version', () => {
    const rows = [
      grant('health_data_processing', '2026-12-05'),
      grant('privacy', '2026-12-05'),
      grant('tos', '2026-08-01'),
    ];
    assert.deepEqual(consentState(rows, '2026-12-05'), {
      state: 'outdated',
      since: '2026-08-01',
    });
  });

  it('is none without health-data consent, never given or withdrawn', () => {
    assert.deepEqual(consentState([], '2026-12-05'), { state: 'none' });
    assert.deepEqual(consentState(null), { state: 'none' });
    const withdrawn = [
      grant('health_data_processing', '2026-12-05', '2026-12-06T09:00:00Z'),
      grant('privacy', '2026-12-05'),
      grant('tos', '2026-12-05'),
    ];
    assert.deepEqual(consentState(withdrawn, '2026-12-05'), { state: 'none' });
  });

  it('ignores a revoked grant at the current version', () => {
    const rows = [...all('2026-08-01'), grant('privacy', '2026-12-05', '2026-12-06T09:00:00Z')];
    assert.equal(consentState(rows, '2026-12-05').state, 'outdated');
  });
});

describe('changesSince', () => {
  const log = [
    { version: '2027-03-01', changes: ['c'] },
    { version: '2026-12-05', changes: ['a', 'b'] },
  ];

  it('lists what changed after the version she agreed to, newest first', () => {
    assert.deepEqual(changesSince('2026-12-05', log), ['c']);
    assert.deepEqual(changesSince('2026-08-01', log), ['c', 'a', 'b']);
  });

  it('lists everything when there is no version to go by', () => {
    assert.deepEqual(changesSince(null, log), ['c', 'a', 'b']);
  });

  it('has the current version at the top of the record', () => {
    assert.equal(PRIVACY_CHANGES[0]?.version, PRIVACY_POLICY_VERSION);
    assert.ok(changesSince('2026-08-01').length > 0);
  });
});

describe('CONSENT_ITEMS', () => {
  it('asks for each sign-up consent once, in order', () => {
    assert.deepEqual(
      CONSENT_ITEMS.map((i) => i.type),
      [...SIGN_UP_CONSENTS],
    );
  });
});

describe('policyDate', () => {
  it('writes a version as a date', () => {
    assert.equal(policyDate('2026-12-05'), '5 December 2026');
    assert.equal(policyDate('nonsense'), 'nonsense');
  });
});
