/* ============ TODAY — her day is in the Vela app ============
   The Vela app is the athlete's home: today's session, the daily check-in, the week and her
   progress all live there, beside Apple Health and her watch, where her coach sees them.
   The companion keeps what her coach curates and what has no place in the app (Strength,
   Fuel, Routes and Learn, the nutrition check, the watch guide), so its Today says where
   the rest went and opens it.

   initToday(el) renders the tab into #today. Called by the shell once per signed-in user;
   the greeting follows the clock each time the tab is shown. */

function tdMarkup() {
  const hr = new Date().getHours();
  const hello = hr < 12 ? "Buongiorno" : hr < 18 ? "Buon pomeriggio" : "Buonasera";
  const name = firstName(), coach = coachName(), wa = coachWhatsApp();
  const contact = wa
    ? `<p><a class="btn-secondary" href="${esc(wa)}" target="_blank" rel="noopener">${esc(VelaContact.contactLabel(_coachContact(), coach))}<span class="sr-only"> (opens WhatsApp)</span></a></p>`
    : coachInApp() ? `<p>${coachAppLink(coach)}</p>` : "";
  return `
    <h2 class="section-h tab-h" tabindex="-1"><span lang="it">${hello}</span>${name ? ", " + esc(name) : ""}</h2>
    <section class="card tdapp" aria-labelledby="tdAppH">
      <h3 class="section-h3" id="tdAppH">Your day is in the Vela app</h3>
      <p>Today's session, your check-in, your week and your progress are all in the Vela app now: one place, and the one ${esc(coach)} sees.</p>
      <p><a class="btn-primary" href="${VELA_APP.today}">Open the Vela app<span class="sr-only"> (opens the Vela app)</span></a></p>
      <ul class="tdapplinks">
        <li><a href="${VELA_APP.checkin}">Check in for today</a></li>
        <li><a href="${VELA_APP.progress}">See your progress</a></li>
      </ul>
      <p class="hintline">No Vela app on this phone yet? Ask ${esc(coach)} how to get it.</p>
    </section>
    ${contact ? `<section class="card tdcoach" aria-label="Reach ${esc(coach)}">${contact}</section>` : ""}`;
}

function initToday(el) {
  const render = () => { el.innerHTML = tdMarkup(); };
  render();
  // Buongiorno in the morning, Buonasera after six: the greeting is right whenever she looks.
  onTabShown("today", () => { if (!el.hidden) render(); });
  onTodayChanged("today", render);
}
