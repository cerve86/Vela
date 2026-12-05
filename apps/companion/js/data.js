// Per-athlete reads against the Vela backend. Row-Level Security scopes every table to
// the signed-in client, but a coach's session sees all her clients' rows, so reads still
// filter on the client id resolved once below — the same rule the Vela app follows.
//
// Errors are thrown (VelaError, from core.js), never swallowed into null or []: an empty
// answer must mean "there is nothing", so a view can say "Couldn't reach Vela" instead of
// "your coach is putting your plan together" after a network blip. Dates are her local
// dates (ymdLocal/today/daysAgo in core.js), never UTC.
//
// Tab-specific reads go in js/data-fuel.js and data-strength.js; this file keeps who she
// is and the reads several pages share. Her day, check-in and progress are the Vela app's
// now, and their reads went with them.

// Unwraps a Supabase result, with a time limit so a hung request becomes an error + retry.
async function q(query, ms) {
  const res = await withTimeout(query, ms || 10000, "Vela");
  if (res.error) throw new VelaError(res.error.message, res.error, "db");
  return res.data;
}

// The Vela client row that IS the signed-in user, or null for a coach / unlinked account.
// Remembered per user, and only once Vela has answered: a failed lookup throws and is
// asked again next time, instead of being remembered as "not an athlete".
let _me, _meFor;
async function myClient() {
  const user = await currentUser();
  if (!user) return null;
  if (_meFor === user.id) return _me;
  const data = await q(window.db.from("clients")
    .select("id, coach_id, goal, calorie_tracking, restrictive_pattern, first_name_hint")
    .eq("profile_id", user.id).maybeSingle());
  _me = data || null; _meFor = user.id;
  return _me;
}
async function myClientId() { const c = await myClient(); return c ? c.id : null; }

// Who she is, for the shell: {client, firstName, coachFirstName, coachWhatsApp,
// coachChannel}. Her coach's first name, channel and WhatsApp link are read the way the Vela
// app reads her coach (profiles, under profiles_client_reads_own_coach); all are niceties,
// so a failed read falls back to "" rather than failing.
async function myIdentity() {
  const none = { client: null, firstName: "", coachFirstName: "", coachWhatsApp: "", coachChannel: "" };
  const user = await currentUser();
  if (!user) return none;
  const client = await myClient();
  if (!client) return none;
  let names = {}, wa = "", channel = "";
  try {
    const read = (cols) => q(window.db.from("profiles").select(cols).in("id", [user.id, client.coach_id]), 6000);
    // A Vela a release or two behind (no channel, no WhatsApp column) must still give her
    // the names.
    const rows = await read("id, first_name, whatsapp_url, contact_channel")
      .catch(() => read("id, first_name, whatsapp_url"))
      .catch(() => read("id, first_name"));
    (rows || []).forEach((p) => {
      names[p.id] = (p.first_name || "").trim();
      if (p.id === client.coach_id) {
        wa = (p.whatsapp_url || "").trim();
        channel = p.contact_channel === "messages" || p.contact_channel === "whatsapp" ? p.contact_channel : "";
      }
    });
  } catch (e) { console.warn("[companion] names", e); }
  return {
    client,
    firstName: names[user.id] || (client.first_name_hint || "").trim(),
    coachFirstName: names[client.coach_id] || "",
    coachWhatsApp: wa,
    coachChannel: channel
  };
}

async function latestMovement() {
  const id = await myClientId(); if (!id) return null;
  return q(window.db.from("companion_movement_profiles")
    .select("*").eq("client_id", id)
    .order("assessed_at", { ascending: false }).limit(1).maybeSingle());
}
// The movements her coach marked for her in the Vela library (see companion_my_strength).
async function myStrength() {
  return (await q(window.db.rpc("companion_my_strength"))) || [];
}
// Curated routes (her coach's list; RLS lets her read the active ones).
async function myRoutes() {
  const c = await myClient(); if (!c) return [];
  return (await q(window.db.from("companion_routes")
    .select("*").eq("coach_id", c.coach_id).eq("active", true).order("sort"))) || [];
}
// Learn shelf tiles (her coach's; client + public).
async function myResources() {
  const c = await myClient(); if (!c) return [];
  return (await q(window.db.from("companion_resources")
    .select("*").eq("coach_id", c.coach_id).eq("active", true).order("sort"))) || [];
}

// The nutrition check's one write (nutrition.html): only the three results and whether her
// periods raised the energy flag; the date is the row's created_at. Never the answers.
// Returns {error} so the tap can say "Not shared".
async function shareNutritionResults(results) {
  try {
    const id = await myClientId();
    if (!id) return { error: "not-client" };
    const res = await withTimeout(window.db.from("companion_nutrition_shares").insert({
      client_id: id,
      energy: results.energy,
      iron: results.iron,
      vitamin_d: results.vitamin_d,
      periods_flag: !!results.periods_flag
    }), 10000, "Vela");
    return { error: res.error || null };
  } catch (e) {
    return { error: e };
  }
}

// --- intervals.icu via the server proxy (apps/web: /api/companion/intervals) ---
// Returns [] when intervals.icu is not connected for her (no coach key, no id on file), is
// slow (4 s) or fails, so each caller falls back to what Vela already holds rather than
// waiting on a third party. `ahead` (events only, 0–14) reaches that many days past
// tomorrow, for the fuel plan's look at tomorrow's session.
async function intervals(metric, days, ahead) {
  try {
    const { data: s } = await window.db.auth.getSession();
    const token = s && s.session ? s.session.access_token : "";
    const more = ahead ? `&ahead=${Math.max(0, Math.min(14, Math.round(Number(ahead) || 0)))}` : "";
    const r = await withTimeout(fetch(`/api/companion/intervals?metric=${metric}&days=${days}${more}`, {
      headers: { Authorization: "Bearer " + token }
    }), 4000, "intervals.icu");
    if (!r.ok) return [];
    const data = await withTimeout(r.json(), 4000, "intervals.icu");
    return Array.isArray(data) ? data : [];
  } catch (e) { return []; }
}

// Is her watch reaching Vela through intervals.icu? The setup guide's live answer:
// {state: "signed-out" | "no-key" | "no-athlete-id" | "denied" | "bad-key" | "error" |
//  "connected", conn?} with conn as packages/shared intervalsConnection.ts reads it (HRV
// days, activities by device, anything Strava keeps back). Never throws.
async function intervalsStatus() {
  try {
    const { data: s } = await window.db.auth.getSession();
    if (!s || !s.session) return { state: "signed-out" };
    // Three reads on intervals.icu behind this one: slower than the others, so more time.
    const r = await withTimeout(fetch("/api/companion/intervals?metric=status", {
      headers: { Authorization: "Bearer " + s.session.access_token }
    }), 15000, "intervals.icu");
    if (!r.ok) return { state: "error" };
    const data = await withTimeout(r.json(), 4000, "intervals.icu");
    return data && typeof data.state === "string" ? data : { state: "error" };
  } catch (e) { return { state: "error" }; }
}
