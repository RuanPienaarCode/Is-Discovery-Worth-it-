/* The welcome screen: shown when the page opens, before the numbers. The
   page behind it keeps loading; "Let's find out" (or "Do not show this
   again") reveals it. It also says what the first questions are for, so the
   questions do not open with a second introduction (Onboarding asks
   welcomeWasShown(), src/welcome.js). The picture is the plugin's own
   drawing (WelcomeArt.jsx): a scale weighing what you pay against what
   comes back. Motion is CSS only (src/css/art.css) and switches itself off
   for anyone who asked their device for less (prefers-reduced-motion).

   <Welcome onEnter onSkip onReady />: onEnter() reveals the page; onSkip()
   reveals it and stops showing this; onReady() runs once, after the
   picture is drawn, to settle the layout before the animation starts. The
   controller renders it once and leaves it alone until it is dismissed (a
   redraw would restart the animation). */
import React, { useEffect, useRef, useState } from 'react';
import { Icon, Mark, Btn, cx } from './kit.jsx';
import { WelcomeArt } from './WelcomeArt.jsx';

const { markWelcomeShown, later, cancelLater, reduced, NOTICE_LINE, noticeMore } = require('../welcome');

export function Welcome({ onEnter, onSkip, onReady }) {
  markWelcomeShown();
  const sec = useRef(null);
  const [ready, setReady] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [open, setOpen] = useState(false);
  const cbs = useRef({});
  cbs.current = { onEnter, onSkip, onReady };
  /* the Enter timer, so unmounting clears it */
  const enterTimer = useRef(null);

  /* the CSS holds every animation on its first frame until .is-ready, so it
     starts once the layout has settled; the timer covers a pane where
     animation frames are paused */
  useEffect(() => {
    let done = false;
    let frame = null;
    const go = () => {
      if (done) return;
      done = true;
      if (cbs.current.onReady) cbs.current.onReady();
      setReady(true);
    };
    if (typeof requestAnimationFrame === 'function') frame = requestAnimationFrame(go);
    const t = later(go, 120);
    return () => {
      done = true;
      if (frame !== null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frame);
      cancelLater(t);
      if (enterTimer.current !== null) cancelLater(enterTimer.current);
    };
  }, []);

  const enter = () => {
    setLeaving(true);
    /* let the fade finish; straight away when motion is off */
    enterTimer.current = later(() => {
      enterTimer.current = null;
      const n = sec.current;
      if (n && n.isConnected !== false) cbs.current.onEnter();
    }, reduced() ? 0 : 280);
  };

  return (
    <section ref={sec} className={cx('dc-welcome dc-hello', ready && 'is-ready', leaving && 'is-leaving')} aria-labelledby="dc-hello-h1">
      <div className="dc-hello-copy">
        <p className="dc-hello-eyebrow">
          <Mark name="app" className="dc-hello-mark" size={18} />
          <span>Is Discovery Worth It?</span>
        </p>
        <h1 className="dc-hello-h1" id="dc-hello-h1" aria-label="Welcome">
          {[...'Welcome'].map((ch, i) => <span key={i} className="dc-hello-ch" aria-hidden="true" style={{ '--i': String(i) }}>{ch}</span>)}
        </h1>
        <p className="dc-hello-sub">Is Discovery worth what you pay? Worked out from your own bank statements, counting only the benefits you actually use. It starts with a minute of questions, and nothing leaves your vault.</p>
        <Btn className="dc-hello-go" label={'Let\'s find out'} icon="arrow-right" onClick={enter} />
        <Btn className="dc-hello-skip" label="Do not show this again" onClick={() => cbs.current.onSkip()} />
        {/* the notice: one line, and a button for the rest */}
        <div className="dc-hello-notice">
          <p className="dc-hello-notice-line">
            <Icon name="info" />
            <span>{NOTICE_LINE}</span>
          </p>
          <button type="button" className="dc-more dc-hello-notice-btn" aria-controls="dc-hello-notice-more" aria-expanded={String(open)} onClick={e => { e.preventDefault(); setOpen(!open); }}>
            <span>{open ? 'Hide the disclaimer' : 'Disclaimer and sources'}</span>
            <Icon name={open ? 'chevron-up' : 'chevron-down'} className="dc-more-chev" />
          </button>
          <div className="dc-hello-notice-more" id="dc-hello-notice-more" hidden={!open}>
            {noticeMore().map((t, i) => <p key={i}>{t}</p>)}
          </div>
        </div>
      </div>
      {/* the picture holds its space from the first frame (a fixed viewBox and
          aspect ratio), so nothing moves when it starts */}
      <figure className="dc-hello-figure" aria-hidden="true">
        <WelcomeArt />
      </figure>
    </section>
  );
}

export { stopWelcome } from '../welcome';
