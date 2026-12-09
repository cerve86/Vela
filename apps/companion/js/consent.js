/* ============ CONSENT — the same ask as the Vela app, before anything else ============
   An athlete who only uses the companion records her check-in, symptoms and sessions here,
   and that is health data (GDPR Article 9): she agrees to each item separately, against the
   current privacy policy, exactly as the Vela app asks (apps/mobile/src/app/consent.tsx).
   The items, the policy version and the rule for whether her consent still covers it are
   the app's own code (VelaPrivacy, js/privacy.js, generated from packages/shared
   privacy.ts), and the grants go to the same table through the same function, so agreeing
   in either place covers both.

   consentGate(identity)  called by the shell (renderApp in core.js) once she is known to be
                          an athlete. Returns true when it took over the screen: her
                          consent is missing, withdrawn, or for an older policy.
   showYourData()         the account menu's "Your data": export it or delete the account,
                          rights that never wait on agreeing to anything. */

const CONSENT_SCREEN = "consent";

// Her grants as myIdentity read them. Unknown (an identity saved on this phone by an older
// companion, read offline) is not "never agreed": the gate waits until Vela can answer.
function consentGate(identity) {
  if (typeof VelaPrivacy === "undefined" || !Array.isArray(identity && identity.consents)) return false;
  const st = VelaPrivacy.consentState(identity.consents);
  if (st.state === "current") return false;
  renderConsent(st);
  return true;
}

function _cnBox() { return $(CONSENT_SCREEN); }

// Shown when she would rather not agree, and from the account menu.
function _cnDataMarkup() {
  const coach = esc(coachName());
  return `
    <section class="card cn-data" aria-labelledby="cnDataH">
      <h3 class="section-h3" id="cnDataH">Your data</h3>
      <p class="section-s">A copy of everything Vela holds about you, as one file. Or delete your account, and everything with it.</p>
      <p><button type="button" class="btn-secondary" id="cnExport">Download my data</button></p>
      <p class="cn-out" id="cnExportOut" role="status"></p>
      <details class="cn-del" id="cnDel">
        <summary>Delete my account</summary>
        <p>Your account, your training history, your check-ins and everything else you recorded are deleted. ${coach} will no longer be able to see any of it, and it cannot be undone.</p>
        <div class="field">
          <label for="cnDelText">Type DELETE to confirm</label>
          <input id="cnDelText" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false">
        </div>
        <p><button type="button" class="btn-primary cn-danger" id="cnDelGo" disabled>Delete my account permanently</button></p>
        <p class="cn-out" id="cnDelOut" role="status"></p>
      </details>
    </section>`;
}

function renderConsent(st) {
  const box = _cnBox(); if (!box) return;
  const P = VelaPrivacy, review = st.state === "outdated", since = review ? st.since : null;
  const changes = review ? P.changesSince(since) : [];
  box.innerHTML = `
    <div class="card cn">
      <h2 class="section-h" id="cnH" tabindex="-1">${review ? "Our privacy policy has changed" : "Before we begin"}</h2>
      <p class="section-s">${review
        ? "Here is what changed" + (since ? " since you last agreed, on " + esc(P.policyDate(since)) : "") + ". Your earlier agreement doesn't cover it, so please read it and agree again to carry on."
        : "Your health data is sensitive, so we ask permission for each thing separately."}</p>
      ${changes.length ? `<div class="inset cn-new"><p class="cn-newh">What's new</p><ul>${changes.map((c) => "<li>" + esc(c) + "</li>").join("")}</ul></div>` : ""}
      <p><a href="/privacy" target="_blank" rel="noopener">Read the privacy policy<span class="sr-only"> (opens in a new tab)</span></a></p>
      <form id="cnForm" novalidate>
        <fieldset class="cn-items">
          <legend class="sr-only">What you agree to</legend>
          ${P.CONSENT_ITEMS.map((it) => `
            <label class="cn-item">
              <input type="checkbox" name="cn" value="${esc(it.type)}">
              <span><b>${esc(it.title)}</b><span class="cn-body">${esc(it.body)}</span></span>
            </label>`).join("")}
        </fieldset>
        <p class="cn-err" id="cnErr" role="alert"></p>
        <button type="submit" class="btn-primary" id="cnGo" disabled>Agree and continue</button>
      </form>
      <p class="hintline cn-foot">Recorded against the policy of ${esc(P.policyDate(P.PRIVACY_POLICY_VERSION))}. You can download or delete everything we hold about you at any time, from your account menu.</p>
    </div>
    <div class="cn-rather">
      <h3 class="section-h3">If you'd rather not agree</h3>
      <p class="section-s">Vela can't keep your training going without it. You can take a copy of your data or delete your account here, or sign out and talk to ${esc(coachName())}.</p>
    </div>
    ${_cnDataMarkup()}
    <p><button type="button" class="btn-secondary" onclick="signOut()">Sign out</button></p>`;
  showScreen(CONSENT_SCREEN);

  const form = $("cnForm"), go = $("cnGo"), err = $("cnErr");
  const boxes = () => Array.from(form.querySelectorAll('input[name="cn"]'));
  form.addEventListener("change", () => { go.disabled = !boxes().every((b) => b.checked); });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const types = boxes().filter((b) => b.checked).map((b) => b.value);
    if (types.length !== P.CONSENT_ITEMS.length) return;
    go.disabled = true; go.textContent = "Saving…"; err.textContent = "";
    try {
      const res = await withTimeout(window.db.rpc("record_consent", { p_types: types, p_version: P.PRIVACY_POLICY_VERSION }), 10000, "Vela");
      if (res.error) throw res.error;
      // Ask Vela again rather than trusting this phone: the shell reads her grants afresh.
      renderApp({ force: true });
    } catch (e2) {
      console.warn("[companion] consent", e2);
      err.textContent = navigator.onLine === false
        ? "You're offline. Connect, then try again."
        : "Couldn't save that. Please try again.";
      go.disabled = false; go.textContent = "Agree and continue";
    }
  });
  _cnWireData();
  requestAnimationFrame(() => { const h = $("cnH"); if (h) h.focus({ preventScroll: true }); });
}

// The account menu's "Your data", for someone who has agreed: the same two rights, and back.
function showYourData() {
  const box = _cnBox(); if (!box) return;
  const acct = $("acct"); if (acct) acct.open = false;
  box.innerHTML = `
    <h2 class="section-h" id="cnH" tabindex="-1">Your data</h2>
    ${_cnDataMarkup()}
    <p><button type="button" class="btn-secondary" id="cnBack">Back</button></p>`;
  showScreen(CONSENT_SCREEN);
  $("cnBack").addEventListener("click", () => { showScreen("app"); showTab(currentTab() || "today", { focus: true }); });
  _cnWireData();
  requestAnimationFrame(() => { const h = $("cnH"); if (h) h.focus({ preventScroll: true }); });
}

function _cnWireData() {
  const ex = $("cnExport"), exOut = $("cnExportOut");
  ex.addEventListener("click", async () => {
    ex.disabled = true; exOut.textContent = "Preparing your file…";
    try {
      const res = await withTimeout(window.db.rpc("export_my_data"), 30000, "Vela");
      if (res.error) throw res.error;
      const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob), a = document.createElement("a");
      a.href = url; a.download = "vela-my-data-" + today() + ".json";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      exOut.textContent = "Downloaded: vela-my-data-" + today() + ".json";
    } catch (e) {
      console.warn("[companion] export", e);
      exOut.textContent = "Couldn't make the file. Check your signal and try again.";
    }
    ex.disabled = false;
  });

  const txt = $("cnDelText"), del = $("cnDelGo"), delOut = $("cnDelOut");
  txt.addEventListener("input", () => { del.disabled = txt.value.trim().toUpperCase() !== "DELETE"; });
  del.addEventListener("click", async () => {
    if (txt.value.trim().toUpperCase() !== "DELETE") return;
    del.disabled = true; del.textContent = "Deleting…"; delOut.textContent = "";
    try {
      const res = await withTimeout(window.db.rpc("delete_my_account"), 15000, "Vela");
      if (res.error) throw res.error;
      const box = _cnBox();
      box.innerHTML = `
        <div class="card">
          <h2 class="section-h" id="cnH" tabindex="-1">Your account is deleted</h2>
          <p class="section-s">Everything Vela held about you is gone.</p>
          <button type="button" class="btn-primary" onclick="signOut({fresh:true})">Done</button>
        </div>`;
      requestAnimationFrame(() => $("cnH").focus());
    } catch (e) {
      console.warn("[companion] delete", e);
      delOut.textContent = "Couldn't delete your account. Check your signal and try again.";
      del.disabled = false; del.textContent = "Delete my account permanently";
    }
  });
}
