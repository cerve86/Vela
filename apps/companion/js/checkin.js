// GENERATED from packages/shared/src/checkin.ts by apps/web/scripts/copy-companion.mjs.
// Do not edit: change the source, then run the script (npm run dev and build run it).
const VelaCheckin = (() => {
  const CHECKIN_QUESTIONS = [
      { key: 'sleep', name: 'Sleep', options: ['Rough', 'OK', 'Good'] },
      { key: 'legs', name: 'Legs', options: ['Heavy', 'Normal', 'Fresh'] },
      { key: 'energy', name: 'Energy', options: ['Low', 'Meh', 'Good'] },
      {
          key: 'last_session',
          name: 'Last session felt',
          short: 'Last session',
          options: ['Hard', 'Moderate', 'Easy'],
      },
  ];
  /** A rest day keeps it short: legs and the last session only matter for training. */
  const CHECKIN_REST_DAY_KEYS = ['sleep', 'energy'];
  const CHECKIN_PILL = {
      go: 'Good to go',
      ease: 'Ease in',
      easy: 'Keep it easy',
  };
  const BANDS = ['easy', 'ease', 'go'];
  /** The questions asked today. */
  function checkinKeys(restDay) {
      return restDay ? [...CHECKIN_REST_DAY_KEYS] : CHECKIN_QUESTIONS.map((q) => q.key);
  }
  /** An answer as saved, or null for one not given (the companion uses -1). */
  function given(answers, key) {
      const v = answers[key];
      return v === 0 || v === 1 || v === 2 ? v : null;
  }
  /** Every question asked today has an answer. */
  function checkinAnswered(answers, keys) {
      return keys.every((k) => given(answers, k) !== null);
  }
  /**
   * How she feels, from her answers alone: 2 Good to go, 1 Ease in, 0 Keep it easy, and why.
   *
   * Any low answer eases the day. Three lows, or two on a morning that is low overall, make
   * it Keep it easy. A hard last session the day after a planned hard one (`prevHard`) is
   * what was meant to happen, so it doesn't count as a warning sign.
   */
  function checkinFeel(answers, keys, opts = {}) {
      const asked = (k) => keys.includes(k);
      const reasons = [];
      if (given(answers, 'sleep') === 0)
          reasons.push('sleep was short');
      if (asked('legs') && given(answers, 'legs') === 0)
          reasons.push('your legs feel heavy');
      if (given(answers, 'energy') === 0)
          reasons.push("energy's low");
      if (asked('last_session') && given(answers, 'last_session') === 0 && !opts.prevHard)
          reasons.push('your last session felt hard');
      const lows = reasons.length;
      const max = keys.length * 2;
      const feel = keys.reduce((s, k) => { var _a; return s + ((_a = given(answers, k)) !== null && _a !== void 0 ? _a : 0); }, 0);
      const level = lows === 0 ? 2 : lows >= 3 || (lows >= 2 && feel <= max * 0.375) ? 0 : 1;
      return { level, reasons };
  }
  /**
   * Her HRV week on top of how she feels. Only a firm read moves it (a week of four readings
   * is a hint), and only towards gentler: a rest stance makes any day Keep it easy, an ease
   * stance makes Good to go Ease in.
   */
  function checkinWithHrv(level, hrv) {
      if (!hrv || !hrv.firm)
          return { level, reason: null };
      if (hrv.stance === 'rest' && level > 0)
          return { level: 0, reason: 'your HRV trend points to real fatigue' };
      if (hrv.stance === 'ease' && level === 2)
          return { level: 1, reason: 'your HRV trend is asking for a little less' };
      return { level, reason: null };
  }
  /** The suggestion from her answers, made gentler by her HRV week when it asks for that. */
  function checkinRead(answers, keys, opts = {}) {
      const feel = checkinFeel(answers, keys, opts);
      const withHrv = checkinWithHrv(feel.level, opts.hrv);
      return {
          band: BANDS[withHrv.level],
          felt: BANDS[feel.level],
          reasons: withHrv.reason ? [...feel.reasons, withHrv.reason] : feel.reasons,
      };
  }
  /**
   * Her answers as the app's readiness, 0 depleted to 4 strong, never brighter than the
   * suggestion she saw: Keep it easy is at most 1, Ease in at most 2.
   */
  function checkinReadiness(answers, keys, band) {
      const feel = keys.reduce((s, k) => { var _a; return s + ((_a = given(answers, k)) !== null && _a !== void 0 ? _a : 0); }, 0);
      const r = Math.round((feel / (keys.length * 2)) * 4);
      return Math.min(r, band === 'easy' ? 1 : band === 'ease' ? 2 : 4);
  }
  /**
   * The effort she logged after her last session (RPE 1–10) as a "Last session felt"
   * answer: 7 and up is Hard, 4 to 6 Moderate, 3 and under Easy.
   */
  function lastSessionFromRpe(rpe) {
      return rpe >= 7 ? 0 : rpe >= 4 ? 1 : 2;
  }
  /**
   * Where the session screen's "how fresh do you feel" (0–10) starts, from today's check-in.
   *
   * Inside the tier that matches the suggestion (planCore readinessGate: 7 and up as
   * planned, 3 to 6 reduced, under 3 held), so the session she is shown is the one the
   * check-in described. Never in the held tier: that is hers to choose. She can change it.
   */
  function freshnessFromCheckin(band, readiness) {
      if (band === 'easy')
          return 3;
      if (band === 'ease')
          return 5;
      return readiness === 4 ? 9 : readiness === 3 ? 8 : 7;
  }
  /** The weekly questions a day's check-in answers, and the answer that speaks for each. */
  const WEEKLY_FROM_DAILY = { sleep: 'sleep', fatigue: 'energy', soreness: 'legs' };
  /**
   * The weekly wellness answers (1 good to 5 poor) her check-ins already give, to fill in
   * the weekly questions for her to confirm or change. Only stress is left to ask.
   *
   * From the average of the week's answers, with at least two days behind it: all Good is
   * 1, all OK is 2 (an ordinary week is "Good", not "OK"), all Rough is 4. 5 is left for
   * her to choose: a week of rough mornings is not by itself "Very poor".
   */
  function wellnessFromCheckins(days) {
      const out = {};
      for (const [weekly, daily] of Object.entries(WEEKLY_FROM_DAILY)) {
          const values = days.map((d) => given(d, daily)).filter((v) => v !== null);
          if (values.length < 2)
              continue;
          const a = values.reduce((s, v) => s + v, 0) / values.length;
          out[weekly] = Math.round(a >= 1 ? 3 - a : 4 - 2 * a);
      }
      return out;
  }
  return { CHECKIN_QUESTIONS, CHECKIN_REST_DAY_KEYS, CHECKIN_PILL, checkinKeys, checkinAnswered, checkinFeel, checkinWithHrv, checkinRead, checkinReadiness, lastSessionFromRpe, freshnessFromCheckin, wellnessFromCheckins };
})();
