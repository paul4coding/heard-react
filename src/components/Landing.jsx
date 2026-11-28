import { useEffect, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import Logo from './Logo.jsx';
import { Pill, Tracker } from './Status.jsx';
import SiteFooter from './Footer.jsx';
import TrackBox from './TrackBox.jsx';
import { PartnerLockup, XidianLogo } from './Xidian.jsx';
import { useCountUp } from './charts.jsx';

const FEATURES = [
  ['bubble', 'One place for everything', 'Classroom, facilities, sanitation and admin issues all go through the same simple form, with ideas of common problems to pick from.'],
  ['users', 'The right person on it', 'Each complaint goes straight to the coordinator of its category, who posts updates until it is resolved.'],
  ['chart', 'Clear status, always', 'Five visible stages from Submitted to Closed. Follow any complaint with its reference, even without an account.'],
  ['bell', 'Screens that update by themselves', 'Notifications, statuses and invoices appear as they happen. No reload, no waiting for an email.'],
  ['lock', 'Emails with secure links', 'Every update is also sent by email. The link is signed, it expires, and it only opens for the account it was sent to.'],
  ['shield', 'Fair, from the facts to the receipt', 'A named student can always answer. Invoices are validated by an administrator, paid by Alipay, WeChat Pay or bank transfer, with a receipt.'],
];

const STEPS = [
  ['Lodge it', 'Describe the problem and pick a category.'],
  ['We route it', 'It goes to the coordinator of that category, who takes it in charge.'],
  ['Follow along', 'Every update shows up on your dashboard, in your email and on the tracking page.'],
  ['Close the loop', 'Once resolved, you say if it is solved and an administrator closes it.'],
];

// The demo card replays the life of a complaint, one stage after the other.
const STORY = [
  ['Heard', 'Your complaint was received and sent to the right coordinator.'],
  ['Heard', 'Dr. Naidoo has taken your complaint.'],
  ['Dr. Naidoo', 'A replacement lamp is on order. Technicians will fit it on Thursday.'],
  ['Dr. Naidoo', 'The lamp is replaced. Please tell us if it is solved.'],
  ['Heard', 'Closed after your answer. Thank you!'],
];

function useReveal() {
  useEffect(() => {
    const els = [...document.querySelectorAll('.landing .reveal')];
    if (!('IntersectionObserver' in window)) { els.forEach((e) => e.classList.add('in')); return undefined; }
    const io = new IntersectionObserver((entries) => entries.forEach((en) => {
      if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
    }), { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, []);
}

function useScrolled() {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 12);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  return scrolled;
}

function HeroCard() {
  const [stage, setStage] = useState(2);
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
    const id = setInterval(() => setStage((s) => (s + 1) % STORY.length), 2800);
    return () => clearInterval(id);
  }, []);
  const [who, msg] = STORY[stage];
  return (
    <div className="l-card-wrap">
      <div className="panel l-card" aria-hidden="true">
        <div className="hd"><span>CMP-2026-0048</span><Pill stage={stage} /></div>
        <h3>Projector in Room B204 keeps flickering</h3>
        <Tracker stage={stage} />
        <p className="l-note" key={stage}><b>{who}:</b> {msg}</p>
      </div>
      <div className="float-chip c1" aria-hidden="true"><Icon name="bell" />Notification sent</div>
      <div className="float-chip c2" aria-hidden="true"><Icon name="check" />Receipt issued</div>
    </div>
  );
}

// A figure that counts up the first time it is on screen.
function Stat({ to, text, label }) {
  const ref = useRef(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (!('IntersectionObserver' in window)) { setSeen(true); return undefined; }
    const io = new IntersectionObserver(([en]) => { if (en.isIntersecting) { setSeen(true); io.disconnect(); } }, { threshold: 0.4 });
    io.observe(ref.current);
    return () => io.disconnect();
  }, []);
  const n = useCountUp(seen ? to : 0, 900);
  return <div className="stat" ref={ref}><b>{to == null ? text : n}</b><span>{label}</span></div>;
}

export default function Landing({ onSignIn, dark, onTheme }) {
  const scrolled = useScrolled();
  useReveal();
  const delay = (i) => ({ '--d': `${i * 90}ms` });

  return (
    <div className="landing">
      <div className="l-orbs" aria-hidden="true"><i className="o1" /><i className="o2" /><i className="o3" /></div>

      <header className={`l-nav${scrolled ? ' scrolled' : ''}`}>
        <PartnerLockup><Logo /></PartnerLockup>
        <nav className="l-nav-links" aria-label="Sections">
          <a href="#track">Track a complaint</a>
          <a href="#features">Features</a>
          <a href="#how">How it works</a>
        </nav>
        <div className="tools">
          <button className="icon-btn" onClick={onTheme} aria-label={`Switch to ${dark ? 'light' : 'dark'} mode`}>
            <Icon name={dark ? 'sun' : 'moon'} />
          </button>
          <button className="btn" onClick={onSignIn}>Sign in</button>
        </div>
      </header>

      <section className="l-hero">
        <div className="l-hero-text">
          <span className="l-eyebrow"><i className="live-dot" />Student complaint management</span>
          <h1>Report it once.<br /><span className="grad">Watch it get fixed.</span></h1>
          <p className="l-lede">One place for every classroom, facilities and admin complaint on campus, with a clear status from the moment you send it.</p>
          <div className="l-cta">
            <button className="btn primary lg" onClick={onSignIn}>Lodge a complaint</button>
            <button className="btn lg" onClick={onSignIn}>Sign in</button>
            <a className="btn lg" href="#track">Track a complaint</a>
          </div>
          <XidianLogo size={64} label className="xd-hero" />
        </div>
        <HeroCard />
      </section>

      <section className="l-stats reveal">
        <div className="panel strip">
          <Stat to={5} label="Visible stages per complaint" />
          <Stat to={3} label="Roles: student, coordinator, admin" />
          <Stat to={3} label="Ways to pay: Alipay, WeChat Pay, bank" />
          <Stat text="24/7" label="Follow progress online" />
        </div>
      </section>

      <div className="reveal"><TrackBox /></div>

      <section id="features" className="l-section">
        <h2 className="reveal">Built so nothing gets lost</h2>
        <div className="l-grid">
          {FEATURES.map(([icon, t, d], i) => (
            <div className="panel pad l-feature reveal" style={delay(i)} key={t}>
              <span className="l-ic"><Icon name={icon} /></span>
              <h3>{t}</h3>
              <p>{d}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="how" className="l-section">
        <h2 className="reveal">How it works</h2>
        <ol className="l-steps">
          {STEPS.map(([t, d], i) => (
            <li className="panel pad reveal" style={delay(i)} key={t}><b>{t}</b><p>{d}</p></li>
          ))}
        </ol>
      </section>

      <section className="l-section reveal">
        <div className="panel welcome l-final">
          <i className="orb a" aria-hidden="true" /><i className="orb b" aria-hidden="true" />
          <div><h2>Something wrong on campus?</h2><p>It takes a minute to lodge a complaint and you can follow it every step of the way.</p></div>
          <button className="btn lg" onClick={onSignIn}>Get started</button>
        </div>
      </section>

      <SiteFooter onSignIn={onSignIn} />
    </div>
  );
}
