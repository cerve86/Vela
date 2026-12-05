/**
 * How an athlete reaches her coach: one channel per coach, and the coach's choice.
 *
 * The coach picks it in portal Settings (profiles.contact_channel): the thread in the Vela
 * app, which she answers from the portal's Messages, or her WhatsApp (profiles.whatsapp_url).
 * Every "message your coach" button in the app and the companion follows it, so nobody has
 * to guess which one she reads.
 *
 * The thread stays in the app either way: the coach's notes and the programme notices
 * arrive there. With WhatsApp chosen it is read-only, and replying opens WhatsApp.
 *
 * Types only are imported, so this can be transpiled for the companion like checkin.ts.
 */

export type ContactChannel = 'messages' | 'whatsapp';

export interface CoachContact {
  channel: ContactChannel;
  /** Her coach's WhatsApp link when the channel is WhatsApp; null otherwise. */
  whatsapp: string | null;
  /**
   * The link is a group invite: everyone in the group reads what she posts, so nothing
   * private (a session, her clips, her week) is typed in for her, and buttons say "group".
   */
  group: boolean;
}

/** The three shapes the database accepts (profiles.whatsapp_url's check). */
const WA_CHAT = /^https:\/\/(wa\.me\/[0-9]+|api\.whatsapp\.com\/send\?phone=[0-9]+)/i;
const WA_GROUP = /^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]+/i;

export const IN_APP: CoachContact = { channel: 'messages', whatsapp: null, group: false };

/**
 * Her coach's channel, from the coach's profile row.
 *
 * WhatsApp only with a link that is one. A row read before contact_channel existed (no
 * channel at all) is read the way the migration set it: WhatsApp when a link is set.
 */
export function coachContact(channel: unknown, url: unknown): CoachContact {
  const link = typeof url === 'string' ? url.trim() : '';
  const chat = WA_CHAT.test(link);
  const group = !chat && WA_GROUP.test(link);
  const wantsWhatsApp = channel === 'whatsapp' || (channel == null && link !== '');
  if (!wantsWhatsApp || (!chat && !group)) return IN_APP;
  return { channel: 'whatsapp', whatsapp: link, group };
}

/**
 * The WhatsApp link to open, with a message typed in for her (?text=…) when there is one to
 * type and the link can carry it: a group invite can't, and a link that already carries a
 * text keeps its own. Null when her coach is on messages.
 */
export function whatsAppHref(contact: CoachContact, text?: string | null): string | null {
  const u = contact.whatsapp;
  if (!u) return null;
  if (!text || contact.group || /[?&]text=/i.test(u)) return u;
  return `${u}${u.indexOf('?') >= 0 ? '&' : '?'}text=${encodeURIComponent(text)}`;
}

/** The button: "Message Sam", "WhatsApp Sam", or "Open the WhatsApp group". */
export function contactLabel(contact: CoachContact, coachName: string): string {
  if (contact.channel === 'messages') return `Message ${coachName}`;
  return contact.group ? 'Open the WhatsApp group' : `WhatsApp ${coachName}`;
}
