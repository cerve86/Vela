-- One way to reach the coach (5 December 2026).
--
-- Until now the Vela app wrote to the in-app thread and the companion opened the coach's
-- WhatsApp: two channels for one coach, and an athlete with both had to guess which one
-- she reads. Each coach now picks one in portal Settings, and the app and the companion
-- both follow it:
--
--   messages  the thread in the Vela app, answered from the portal's Messages. The default.
--   whatsapp  her WhatsApp link (profiles.whatsapp_url), which must then be set.
--
-- Additive. A coach who has already set a WhatsApp link set it because WhatsApp is where her
-- athletes talk to her (the companion, round two), so she starts on WhatsApp; every other
-- coach starts on messages. The thread stays either way: her notes and the programme
-- notices still arrive in the app, and nothing already said is lost.

alter table public.profiles
add column contact_channel text not null default 'messages'
  check (contact_channel in ('messages', 'whatsapp'));

-- WhatsApp with no link would be a button to nowhere. whatsapp_url is a coach's alone
-- (profiles_whatsapp_url_coach_only), so this also keeps a client off WhatsApp.
alter table public.profiles
add constraint profiles_contact_channel_has_link
  check (contact_channel <> 'whatsapp' or whatsapp_url is not null);

update public.profiles
set contact_channel = 'whatsapp'
where role = 'coach' and whatsapp_url is not null;

comment on column public.profiles.contact_channel is 'How the coach''s athletes reach her: ''messages'' (the thread in the Vela app, answered in the portal) or ''whatsapp'' (whatsapp_url, which must be set). Set by the coach in portal Settings; the app''s and the companion''s contact buttons follow it. Her clients read it under profiles_client_reads_own_coach.';

-- Her own row, under profiles_self_update, alongside whatsapp_url.
grant update (contact_channel) on public.profiles to authenticated;
