'use strict';
/* The welcome screen's state outside React: whether it was shown since the
   plugin loaded (onboarding asks welcomeWasShown(), so the questions do not
   open with a second introduction), and the timers of the screen on show.
   The screen itself is src/ui/Welcome.jsx; its picture is
   src/ui/WelcomeArt.jsx. Pure: no DOM.

   stopWelcome() (view.js, on close) clears the timers, as before. The
   component also clears its own when it unmounts, and each timer does
   nothing once the screen has left the page. */

const { NOTICE_LINE, noticeMore } = require('./notice');

/* the not-affiliated notice (src/notice.js), shown on the welcome screen,
   on the Overview and in the footer of every tab */

const timers = new Set();
function later(fn, ms) {
  const id = setTimeout(() => { timers.delete(id); fn(); }, ms);
  timers.add(id);
  return id;
}
function cancelLater(id) {
  clearTimeout(id);
  timers.delete(id);
}
function stopWelcome() {
  for (const id of timers) clearTimeout(id);
  timers.clear();
}

/* was the welcome screen drawn since the plugin loaded? */
let shown = false;
const welcomeWasShown = () => shown;
const markWelcomeShown = () => { shown = true; };

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

module.exports = { stopWelcome, welcomeWasShown, markWelcomeShown, later, cancelLater, reduced, NOTICE_LINE, noticeMore };
