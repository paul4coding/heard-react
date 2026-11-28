import Icon from './Icon.jsx';
import Logo from './Logo.jsx';
import { AppFooter } from './Footer.jsx';
import { PartnerLockup } from './Xidian.jsx';

const UPDATED = '26 November 2026';

const PRIVACY = [
  ['Who runs Heard', [
    'Heard is a student complaint management platform. It is run by the administrators of your university, who decide why and how your data is used. This notice explains what the platform does with it.',
  ]],
  ['The data we handle', [
    'Account: your name, university email address, student number and role (student, coordinator or administrator). Accounts are created by an administrator.',
    'Complaints: the title, description and category you write, the photos you attach, the messages exchanged, the priority, and the history of every status change.',
    'Investigations: when a complaint is investigated, the staff member writes private findings and, if a student is named, a report with optional photo or video evidence. The named student can answer in writing and attach evidence.',
    'Invoices and payments: the amount, the payment method chosen, the receipt number and, for a bank transfer, the picture of the transfer receipt. In this version payments are simulated: no card number, bank account or payment password is ever asked or stored.',
    'Notifications and emails: the notices shown in the app and the emails sent to your university address about your complaints, investigations and invoices.',
    'Technical: a sign-in token kept in your browser so that you stay signed in. Heard uses no advertising cookies and no third-party trackers.',
  ]],
  ['Why we use it', [
    'To receive your complaint, send it to the right coordinator and keep you informed. To let staff investigate fairly and give the named student the right to answer. To issue, validate and record invoices. To produce summary reports that count complaints, not people. To keep the platform secure.',
  ]],
  ['Who can see what', [
    'Students see their own complaints and the investigation files in which they are named. Coordinators see the complaints of their own category. Administrators see all complaints and the invoices.',
    'A student named in an investigation reads the report and the evidence about them, but not the identity of the person who made the complaint.',
    'Anyone who knows the reference of a complaint can see its progress (status, category and dates) on the home page, without signing in. Nothing else is shown: no title, description, name or message.',
    'Your data is not sold and is not shared with advertisers.',
  ]],
  ['Automatic check of photos', [
    'When you attach a photo to a complaint, an automatic check can look at it to tell whether it shows violence, blood, a dead or injured person, sexual or other disturbing content. Only the picture is analysed, shrunk and without its metadata. Your name, number, email address and the text of your complaint are not sent with it.',
    'If the check flags a photo, the complaint is marked and staff see the photo blurred, with a short, cautious description of what it may show. They must confirm before opening it, and each confirmation is recorded. You always see your own photo. A staff member can clear a wrong flag. The check can be wrong, and it is only an aid: it decides nothing about your complaint.',
  ]],
  ['Emails and links', [
    'The emails of Heard contain a link that opens the platform. The link is signed, expires, and is meant for the account that received it; you still have to sign in, and nothing is paid by opening it. Heard never asks for your password or a card number by email.',
  ]],
  ['Security', [
    'Passwords are stored in a hashed form. Access is limited by role and checked on the server for every request. Files are checked before they are stored. No system is perfectly secure, so please keep your password private and sign out on shared computers.',
  ]],
  ['How long we keep it', [
    'Complaints, investigations and invoices are kept as long as the university needs them to handle the matter and keep its records. The administrators decide the exact periods.',
  ]],
  ['Your rights', [
    'You can ask an administrator for a copy of your data, to correct it, or to delete it, unless it must be kept for the university’s records or for a case that is still open. If you think your data is mishandled, you can also contact the data protection authority that applies to you.',
  ]],
  ['Changes and contact', [
    'We may update this notice when the platform changes; the date above always shows the last update. For any question, contact the administrators of your university.',
  ]],
];

const TERMS = [
  ['Using Heard', [
    'Heard lets students lodge complaints and follow them, and lets staff handle them. Accounts are personal and are created by an administrator. Keep your password private: what is done with your account is considered done by you.',
  ]],
  ['Be truthful and respectful', [
    'Write complaints in good faith, with facts. Do not use Heard to insult, threaten or harass anyone, to give false information, or to upload unlawful content. Complaints and evidence may be read by the staff who handle them.',
  ]],
  ['Investigations are not a verdict', [
    'When a student is named in an investigation, it is not a decision. The student can read the report and evidence, acknowledge the facts or contest them with a written explanation, and be put out of cause. No guilt is recorded automatically.',
  ]],
  ['Invoices and payments', [
    'An invoice proposed by a coordinator is checked and validated by an administrator before the student sees it. A student confirms a payment explicitly. In this version of Heard payments are simulated for demonstration: no real money is moved.',
  ]],
  ['Availability', [
    'Heard is provided as it is. We try to keep it available and accurate, but we cannot promise it will always work without interruption or error.',
  ]],
  ['Content and rights', [
    'You keep the rights on what you write and upload. You allow Heard to store it and show it to the people who need it to handle your complaint. The software, design and name of Heard belong to its authors; all rights reserved.',
  ]],
  ['Changes and contact', [
    'These terms may change when the platform changes; the date above shows the last update. Continuing to use Heard after a change means you accept it. For any question, contact the administrators of your university.',
  ]],
];

const PAGES = {
  privacy: { title: 'Privacy policy', intro: 'What Heard does with your personal data, in plain words.', body: PRIVACY },
  terms: { title: 'Terms of use', intro: 'The simple rules for using Heard.', body: TERMS },
};

export default function LegalPage({ page, dark, onTheme, onBack }) {
  const p = PAGES[page];
  return (
    <div className="legal-page">
      <header className="l-nav">
        <PartnerLockup><Logo /></PartnerLockup>
        <div className="tools">
          <button className="icon-btn" onClick={onTheme} aria-label={`Switch to ${dark ? 'light' : 'dark'} mode`}>
            <Icon name={dark ? 'sun' : 'moon'} />
          </button>
          <button className="btn" onClick={onBack}>&larr; Back</button>
        </div>
      </header>
      <main className="legal">
        <h1>{p.title}</h1>
        <p className="legal-intro">{p.intro}</p>
        <p className="legal-date">Last updated {UPDATED}</p>
        {p.body.map(([h, paras], i) => (
          <section key={h}>
            <h2>{i + 1}. {h}</h2>
            {paras.map((t) => <p key={t}>{t}</p>)}
          </section>
        ))}
        <p className="legal-other">
          {page === 'privacy' ? <a href="#/terms">Read the terms of use</a> : <a href="#/privacy">Read the privacy policy</a>}
        </p>
      </main>
      <AppFooter />
    </div>
  );
}
