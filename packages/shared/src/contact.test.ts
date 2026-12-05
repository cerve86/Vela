import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { IN_APP, coachContact, contactLabel, whatsAppHref } from './contact.ts';

const CHAT = 'https://wa.me/6591234567';
const GROUP = 'https://chat.whatsapp.com/GroupInvite42';

describe('coachContact', () => {
  it('is the thread in the app unless the coach chose WhatsApp', () => {
    assert.deepEqual(coachContact('messages', CHAT), IN_APP);
    assert.deepEqual(coachContact('whatsapp', CHAT), {
      channel: 'whatsapp',
      whatsapp: CHAT,
      group: false,
    });
  });

  it('knows a group invite', () => {
    assert.equal(coachContact('whatsapp', GROUP).group, true);
  });

  it('never gives WhatsApp without a WhatsApp link', () => {
    assert.deepEqual(coachContact('whatsapp', null), IN_APP);
    assert.deepEqual(coachContact('whatsapp', 'https://evil.example/?u=https://wa.me/1'), IN_APP);
  });

  it('reads a row from before the channel existed the way the migration did', () => {
    assert.equal(coachContact(undefined, CHAT).channel, 'whatsapp');
    assert.deepEqual(coachContact(undefined, ''), IN_APP);
  });
});

describe('whatsAppHref', () => {
  it('types a message in for her on a chat link', () => {
    assert.equal(
      whatsAppHref(coachContact('whatsapp', CHAT), 'About Monday: sore calf'),
      `${CHAT}?text=About%20Monday%3A%20sore%20calf`,
    );
  });

  it('types nothing into a group, or over a text the coach set', () => {
    assert.equal(whatsAppHref(coachContact('whatsapp', GROUP), 'my week'), GROUP);
    const preset = 'https://wa.me/6591234567?text=Hi';
    assert.equal(whatsAppHref(coachContact('whatsapp', preset), 'my week'), preset);
  });

  it('is null when her coach is on messages', () => {
    assert.equal(whatsAppHref(IN_APP, 'hi'), null);
  });
});

describe('contactLabel', () => {
  it('names the channel on the button', () => {
    assert.equal(contactLabel(IN_APP, 'Sam'), 'Message Sam');
    assert.equal(contactLabel(coachContact('whatsapp', CHAT), 'Sam'), 'WhatsApp Sam');
    assert.equal(contactLabel(coachContact('whatsapp', GROUP), 'Sam'), 'Open the WhatsApp group');
  });
});
