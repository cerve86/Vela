'use client';

import { useState, useTransition } from 'react';
import { palette } from '@vela/shared/tokens';
import type { ContactChannel } from '@vela/shared';
import { saveContactAction } from './actions';

const field = 'rounded-[14px] px-3.5 py-2.5 text-sm outline-none';
const fieldStyle = { background: 'var(--ghost)', color: 'var(--ink-primary)' };

const CHANNELS: { value: ContactChannel; title: string; body: string }[] = [
  {
    value: 'messages',
    title: 'Messages in Vela',
    body: 'Athletes write in the app, and you answer in Messages here. A message can carry the session it’s about.',
  },
  {
    value: 'whatsapp',
    title: 'WhatsApp',
    body: 'Their buttons open your WhatsApp. Your notes and programme updates still arrive in their app, where replying opens WhatsApp.',
  },
];

/**
 * How her athletes reach her: one channel, and her WhatsApp link (kept when she is on
 * messages, so switching back is one click). Empty link and Save clears it.
 */
export function Contact({ channel, url }: { channel: ContactChannel; url: string }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [picked, setPicked] = useState<ContactChannel>(channel);
  const [value, setValue] = useState(url);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        setError(null);
        setSaved(null);
        startTransition(async () => {
          const res = await saveContactAction(fd);
          if (!res.ok) setError(res.error ?? 'Something went wrong.');
          else {
            setValue(res.url ?? '');
            setSaved(
              res.channel === 'whatsapp'
                ? 'Saved. Your athletes’ contact buttons open your WhatsApp.'
                : 'Saved. Your athletes write to you in Messages.',
            );
          }
        });
      }}
      className="space-y-4"
    >
      <fieldset className="space-y-2">
        <legend className="sr-only">How athletes reach you</legend>
        {CHANNELS.map((c) => (
          <label
            key={c.value}
            className="flex cursor-pointer items-start gap-3 rounded-[14px] px-3.5 py-3"
            style={{
              background: picked === c.value ? 'var(--ghost)' : 'transparent',
              border: '1px solid var(--border)',
            }}
          >
            <input
              type="radio"
              name="channel"
              value={c.value}
              checked={picked === c.value}
              onChange={() => setPicked(c.value)}
              className="mt-1"
            />
            <span>
              <span className="block text-sm font-semibold">{c.title}</span>
              <span className="mt-0.5 block text-xs ink-2">{c.body}</span>
            </span>
          </label>
        ))}
      </fieldset>

      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-64 flex-1">
          <label htmlFor="whatsapp" className="mb-1.5 block text-xs font-medium ink-2">
            WhatsApp link or number{' '}
            <span className="ink-3">{picked === 'whatsapp' ? '(needed)' : '(optional)'}</span>
          </label>
          <input
            id="whatsapp"
            name="whatsapp"
            inputMode="url"
            autoComplete="off"
            maxLength={300}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="https://wa.me/6591234567"
            aria-describedby="whatsapp-help"
            aria-invalid={error ? true : undefined}
            className={`${field} w-full`}
            style={fieldStyle}
          />
        </div>
        <button
          type="submit"
          disabled={pending}
          className="display-face rounded-full px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
          style={{ background: palette.brand[600] }}
        >
          {pending ? 'Saving…' : 'Save'}
        </button>
      </div>
      <p id="whatsapp-help" className="text-xs ink-3">
        A wa.me link, a group invite link, or your number with its country code (+44 7700 900123).
        With a group link, everyone in the group reads what athletes post there, so nothing private
        (a session, their running clips, their week) is typed in for them.
      </p>
      {error && (
        <p className="text-sm" role="alert" style={{ color: palette.status.critical }}>
          {error}
        </p>
      )}
      {saved && (
        <p className="text-sm ink-2" role="status">
          {saved}
        </p>
      )}
    </form>
  );
}
