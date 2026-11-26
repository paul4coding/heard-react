import Logo from './Logo.jsx';
import { PartnerLockup, XidianLogo } from './Xidian.jsx';

const YEAR = new Date().getFullYear();

export const LegalLinks = () => (
  <>
    <a href="#/privacy">Privacy policy</a>
    <a href="#/terms">Terms of use</a>
  </>
);

// Compact line shown inside the signed-in app and on the sign-in page.
export function AppFooter() {
  return (
    <footer className="app-foot">
      <span className="app-foot-l"><XidianLogo size={34} />&copy; {YEAR} Heard. All rights reserved.</span>
      <nav aria-label="Legal"><LegalLinks /></nav>
    </footer>
  );
}

// Full footer of the home page.
export default function SiteFooter({ onSignIn }) {
  return (
    <footer className="site-foot">
      <div className="sf-top">
        <div className="sf-brand">
          <PartnerLockup><Logo /></PartnerLockup>
          <p>Student complaint management. Report it once, watch it get fixed. A school project of Xidian University.</p>
        </div>
        <nav className="sf-col" aria-label="Platform">
          <h4>Platform</h4>
          <a href="#track">Follow a complaint</a>
          <a href="#how">How it works</a>
          <button type="button" className="linklike" onClick={onSignIn}>Sign in</button>
        </nav>
        <nav className="sf-col" aria-label="Legal">
          <h4>Legal</h4>
          <LegalLinks />
        </nav>
      </div>
      <div className="sf-bottom">
        <span>&copy; {YEAR} Heard. All rights reserved.</span>
        <span>Your data is used only to handle your complaint. <a href="#/privacy">Read how</a>.</span>
      </div>
    </footer>
  );
}
