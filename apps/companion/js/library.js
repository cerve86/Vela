/* ============ LIBRARY — Routes and Learn, from her coach ============
   initLibrary(el) renders the whole tab into #library. Called by the shell once per
   signed-in user. Each part has its own anchor (#library-routes, #library-learn) so a link
   elsewhere can open the tab at that part. Progress lives in the Vela app now; the old
   #library-progress anchor lands on the Library's note saying so. */

function libMarkup() {
  const coach = esc(coachName());
  return `
  <h2 class="section-h tab-h" tabindex="-1">Library</h2>
  <p class="section-s">Routes to run and short reads, from ${coach}.</p>
  <nav class="jump" aria-label="Parts of the Library">
    <a class="btn-secondary" href="#library-routes">Routes</a>
    <a class="btn-secondary" href="#library-learn">Learn</a>
  </nav>
  <section id="library-routes" class="libsec" aria-labelledby="lib-routes-h">
    <h3 class="section-h3" id="lib-routes-h">Routes</h3>
    <p class="section-s">Routes ${coach} has run and trusts, with where to start.</p>
    <div id="routesout"></div>
    <p class="rexplore"><a class="btn-secondary" href="${esc(STRAVA_RUN_MAPS)}" target="_blank" rel="noopener noreferrer"><span>Explore running maps on Strava<span class="sr-only"> (opens in a new tab)</span></span></a></p>
  </section>
  <section id="library-learn" class="libsec" aria-labelledby="lib-learn-h">
    <h3 class="section-h3" id="lib-learn-h">Learn</h3>
    <p class="section-s">Short reads on the why behind your training.</p>
    <div id="learnout"></div>
  </section>
  <section id="library-progress" class="libsec" aria-labelledby="lib-progress-h">
    <h3 class="section-h3" id="lib-progress-h">Your progress</h3>
    <p class="section-s">Your weekly running, long run and training load are in the Vela app now, beside the sessions you've kept.</p>
    <p><a class="btn-secondary" href="${VELA_APP.progress}">See your progress in the Vela app<span class="sr-only"> (opens the Vela app)</span></a></p>
  </section>`;
}

async function initLibrary(el) {
  el.innerHTML = libMarkup();
  const parts = [libRoutes, libLearn];
  const metas = await Promise.all(parts.map(f => f()));
  // Back online after showing the phone's copy or an error: refresh just those parts.
  onReconnect("library", async () => {
    if (!el.contains($("routesout"))) return;
    for (let i = 0; i < parts.length; i++) if (!metas[i] || metas[i].stale) metas[i] = await parts[i]();
  });
}

/* ---- ROUTES — her coach's list ---- */
function libRoutes() {
  const box = $("routesout"); if (!box) return;
  const card = r => {
    const dist = (r.distance_km != null) ? (Number(r.distance_km) + " km") : "";
    const bits = [dist, r.terrain ? esc(r.terrain) : ""].filter(Boolean).join(" · ");
    const maps = safeUrl(r.map_url, true), strava = safeUrl(r.strava_url, true);
    // The route's name rides along for a screen reader, so ten "Open in Maps" links differ.
    const name = `<span class="sr-only"> ${esc(r.name)}</span>`;
    // A loop with its own link keeps it. One with neither gets Strava's run-map explorer
    // (popular lines, photos, points of interest): not this route, so it says so.
    const links = [
      maps ? `<a class="btn-secondary" href="${esc(maps)}" target="_blank" rel="noopener noreferrer"><span>Open${name} in Maps</span></a>` : "",
      strava ? `<a class="btn-secondary" href="${esc(strava)}" target="_blank" rel="noopener noreferrer"><span>Open${name} in Strava</span></a>` : "",
      !maps && !strava ? `<a class="btn-secondary" href="${esc(STRAVA_RUN_MAPS)}" target="_blank" rel="noopener noreferrer"><span>See running maps on Strava<span class="sr-only"> (Strava's general run-map explorer, not this route; opens in a new tab)</span></span></a>` : ""
    ].filter(Boolean).join("");
    return `<li class="routecard">
      <div class="rhead"><h4 class="rname">${esc(r.name)}</h4>${bits ? `<span class="rmeta">${bits}</span>` : ""}</div>
      ${r.start_point ? `<p class="rstart"><span class="rk">Start</span> ${esc(r.start_point)}</p>` : ""}
      ${r.description ? `<p class="rdesc">${esc(r.description)}</p>` : ""}
      ${links ? `<div class="rlinks">${links}</div>` : ""}
    </li>`;
  };
  return loadInto(box, {
    key: "routes", load: myRoutes, loading: "Loading routes…",
    empty: `No routes yet. ${coachName({ start: true })} adds them here, each with its distance, surface and a map.`,
    render: (routes) => { box.innerHTML = `<ul class="routelist">${routes.map(card).join("")}</ul>`; }
  });
}

/* ---- LEARN — the coach's tiles, with a brand cover when there's no picture ---- */
// A tile has no topic field, so the cover's icon is picked from its words.
const LIB_TOPICS = [
  [/fuel|eat|food|carb|protein|iron|nutri|hydrat|drink|vitamin/i,
    '<path d="M9 2h6"/><path d="M10 2v2.5c0 .8-.4 1.5-1 2-1.3 1-2 2.3-2 3.9V20a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2v-9.6c0-1.6-.7-2.9-2-3.9-.6-.5-1-1.2-1-2V2"/><path d="M7 13h10"/>'],
  [/hrv|recover|sleep|rest\b|stress|heart/i,
    '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z"/>'],
  [/strength|tendon|muscle|gym|lift|core|bone/i,
    '<path d="M6.5 6.5v11"/><path d="M17.5 6.5v11"/><path d="M3.5 9v6"/><path d="M20.5 9v6"/><path d="M6.5 12h11"/>'],
  [/cycle|period|hormon|menstru|pregnan|postpartum|menopaus/i,
    '<path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4v4h-4"/>'],
  [/race|pace|taper|marathon|half|10k|5k|run|route/i,
    '<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>']
];
const LIB_BOOK = '<path d="M4 19.5V5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2Z"/><path d="M19 17v4H6"/><path d="M9 7h6"/>';
function libCover(t) {
  const words = (t.title || "") + " " + (t.blurb || "");
  const hit = LIB_TOPICS.find(x => x[0].test(words));
  return `<div class="ltcover" aria-hidden="true">
    <svg class="ltsail" viewBox="15 15 66 66"><path d="M42 30 L42 81 L15 81 Q25 52 42 30 Z" class="jib"/><path d="M48 15 L48 81 L81 81 Q73 46 48 15 Z" class="main"/></svg>
    <span class="lticon"><svg viewBox="0 0 24 24">${hit ? hit[1] : LIB_BOOK}</svg></span>
  </div>`;
}

function libLearn() {
  const box = $("learnout"); if (!box) return;
  const tile = t => {
    const link = safeUrl(t.link_url, true);
    const img = safeUrl(t.image_url, true);
    // The cover sits under the picture, so a picture that fails to load leaves the cover.
    const inner = `
      <div class="ltimg">${libCover(t)}${img ? `<img loading="lazy" alt="" src="${esc(img)}" onerror="this.remove()">` : ""}</div>
      <div class="ltbody"><h4 class="lttitle">${esc(t.title)}</h4>${t.blurb ? `<p class="ltblurb">${esc(t.blurb)}</p>` : ""}${link ? '<span class="sr-only"> (opens in a new tab)</span>' : ""}</div>`;
    return `<li>${link
      ? `<a class="ltile" href="${esc(link)}" target="_blank" rel="noopener noreferrer">${inner}</a>`
      : `<div class="ltile">${inner}</div>`}</li>`;
  };
  return loadInto(box, {
    key: "resources", load: myResources, loading: "Loading your reads…",
    empty: `Nothing here yet. Short reads from ${coachName()} will appear here.`,
    render: (tiles) => { box.innerHTML = '<ul class="lgrid">' + tiles.map(tile).join("") + "</ul>"; }
  });
}
