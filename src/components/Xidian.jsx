import xidian from '../assets/xidian-logo.png';

// Logo of Xidian University, shown next to Heard (it is a school project).
export function XidianLogo({ size = 40, label = false, className = '' }) {
  return (
    <span className={`xd ${className}`}>
      <img className="xd-img" src={xidian} alt="Xidian University" style={{ height: size }} />
      {label && <span className="xd-label">A school project<b>Xidian University</b></span>}
    </span>
  );
}

// Heard and Xidian side by side, separated by a thin line.
export function PartnerLockup({ children, size = 54 }) {
  return (
    <div className="lockup">
      {children}
      <i className="xd-sep" aria-hidden="true" />
      <XidianLogo size={size} />
    </div>
  );
}
