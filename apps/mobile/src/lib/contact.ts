import { useRouter } from 'expo-router';
import { Linking } from 'react-native';
import { contactLabel, whatsAppHref, type CoachContact } from '@vela/shared';
import { useCoachContact, useCoachName } from './session';

/** A session she wants to talk about: its id travels with an in-app message. */
export interface About {
  sessionId?: string | null;
  title: string;
}

export interface ReachCoach {
  contact: CoachContact;
  /** "Message Francesca", "WhatsApp Francesca", "Open the WhatsApp group". */
  label: string;
  /** For VoiceOver, when the button leaves the app. */
  hint: string | undefined;
  /** Opens the thread, or WhatsApp. */
  open: (about?: About) => void;
}

/**
 * The way to her coach, as the coach chose it in the portal (packages/shared contact.ts):
 * the thread in the app, or the coach's WhatsApp.
 *
 * A session she wants to talk about travels with an in-app message, and is typed in as
 * "About <session>: " on a WhatsApp chat. Never into a group: everyone in it would read it.
 */
export function useReachCoach(): ReachCoach {
  const contact = useCoachContact();
  const coach = useCoachName();
  const router = useRouter();

  function open(about?: About) {
    if (contact.channel === 'messages') {
      if (about) {
        router.push({
          pathname: '/messages',
          params: { session: about.sessionId ?? '', about: about.title },
        });
      } else {
        router.push('/messages');
      }
      return;
    }
    const href = whatsAppHref(contact, about ? `About ${about.title}: ` : null);
    // wa.me is a web link: with WhatsApp installed iOS hands it over, without it Safari
    // shows WhatsApp's own page. Either way there is nothing for the app to report.
    if (href) void Linking.openURL(href).catch(() => undefined);
  }

  return {
    contact,
    label: contactLabel(contact, coach.ref),
    hint: contact.channel === 'whatsapp' ? 'Opens WhatsApp' : undefined,
    open,
  };
}
