import { StudentComplaintForm } from './ConnectedComplaints'
import { InstitutionWorkspace } from './InstitutionWorkspace'
import { ReviewerWorkspace } from './ReviewerWorkspace'
import { InstitutionApplication, ReviewerRecovery, StaffInvitation } from '../InstitutionApplication'
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Brand, Dialog, Icon } from './components'
import { Dashboard } from './Dashboard'
import { DemoForm } from './forms'
import { roles } from './model'
import type { Role, Theme } from './model'
import './design.css'

const faq = [
  ['Who can use SmartResolve?','Students, school representatives and authorized staff at participating institutions.'],
  ['Who can see a confidential complaint?','The institution can work on the complaint while access to the student’s identity is restricted to specifically authorized reviewers.'],
  ['What happens after I submit a case?','Your institution reviews the report, assigns it to the appropriate officer and records any progress and resolution.'],
  ['How do I get an account?','Use the institution code and the account details provided by your school. Staff receive an invitation from their institution.'],
]

const publicRoutes: Record<string, { title: string; copy: string; fields?: string[]; next?: string; action?: string }> = {
  'verify-email': { title:'Verify your email',copy:'Open the link sent to the email your institution registered for you. This preview does not send email.' },
  mfa: { title:'Verify your sign-in',copy:'Enter the current six-digit code shown in your authenticator app.' },
  expired: { title:'Your session has expired',copy:'Sign in again to continue in your institution workspace.' },
  unauthorized: { title:'Access restricted',copy:'Your current account does not have access to this workspace.' },
  suspended: { title:'Institution access suspended',copy:'Contact your institution administrator for details. Authorized representatives can submit an appeal.' },
  appeal: { title:'Submit a suspension appeal',copy:'Explain the steps your institution has taken to resolve the issue.',fields:['Institution code','Appeal reason'],action:'Review appeal' },
  support: { title:'Help and support',copy:'For help with access or a complaint, contact your institution’s student services or designated support team.',fields:['Contact email','Support topic','Message'],action:'Review support request' },
}

function RouteLink({ to, children, primary = false }: { to: string; children: string; primary?: boolean }) {
  return <a className={'sr-button ' + (primary ? 'sr-primary' : 'sr-secondary')} href={'#/' + to}>{children}<Icon name="arrow" size={16} /></a>
}

function Landing() {
  return <>
    <section className="sr-landing-hero">
      <div><p className="sr-eyebrow">FOR SCHOOLS AND HIGHER EDUCATION</p><h1>From concerns<br />to clear resolutions.</h1><p>Give students a trusted place to raise concerns and help your institution follow every issue through to resolution.</p>
      <div className="sr-inline"><RouteLink to="account-sign-in" primary>Sign in to your institution</RouteLink><RouteLink to="register">Register an institution</RouteLink></div></div>
      <div className="sr-product-card" aria-label="Example complaint tracking card">
        <div className="sr-product-head"><span className="sr-feature-icon"><Icon name="file" /></span><div><strong>Complaint tracking</strong><small>Demonstration record</small></div></div>
        <div className="sr-product-case"><small>SR-NBU-2026-000128</small><h3>Water shortage in Hostel B</h3><span>Hostel & accommodation</span></div>
        <ol className="sr-timeline"><li><i /><div><strong>Report received</strong><p>Your institution was notified.</p></div></li><li><i /><div><strong>Assigned to facilities</strong><p>Work is in progress.</p></div></li></ol>
      </div>
    </section>
    <section className="sr-public-section" id="how-it-works"><h2>How SmartResolve works</h2><div className="sr-three">
      {[['plus','Report an issue','Describe the concern, choose a category and attach supporting evidence.'],['file','Track progress','Follow the status, assignment and updates in one place.'],['shield','Review and resolve','Authorized teams review each issue and record the outcome.']].map(([icon,title,text]) =>
        <article className="sr-panel sr-section" key={title}><span className="sr-feature-icon"><Icon name={icon as 'plus' | 'file' | 'shield'} /></span><h3>{title}</h3><p>{text}</p></article>)}
    </div></section>
    <section className="sr-public-section sr-chart-grid">
      <article className="sr-panel sr-section"><h2>For students</h2><p>Report concerns, keep track of your case and see updates when your institution responds.</p><RouteLink to="account-activation">Activate an account</RouteLink></article>
      <article className="sr-panel sr-section"><h2>For institutions</h2><p>Review complaints, assign officers, monitor progress and keep a record of decisions.</p><RouteLink to="register">Register an institution</RouteLink></article>
    </section>
    <section className="sr-public-section sr-panel sr-section"><h2>Confidentiality and institutional privacy</h2><p>School accounts and records are scoped to their institution. A confidential submission restricts access to the student’s identity to authorized reviewers.</p><h3>Supported institutions</h3><div className="sr-chip-list">{['Primary schools','Secondary schools','Colleges','Polytechnics','Universities'].map(item => <span key={item}>{item}</span>)}</div></section>
    <section className="sr-public-section"><h2>Frequently asked questions</h2><div className="sr-panel sr-section">{faq.map(([question,answer]) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}</div></section>
    <section className="sr-public-section sr-panel sr-section"><h2>Contact and support</h2><p>Get help with account access, complaint tracking and institution registration.</p><RouteLink to="support">Find support</RouteLink></section>
  </>
}

function ConnectedAccount({ activation, themeControl }: { activation: boolean; themeControl: ReactNode }) {
  const [account, setAccount] = useState<'student' | 'staff'>('student')
  return <section className="sr-panel sr-section sr-public-form sr-connected-account">
    <h1>{activation ? 'Activate your institution account' : 'Sign in to SmartResolve'}</h1>
    <p>Use the account details provided by your institution.</p>
    {activation ? <InstitutionApplication enrollment /> : <>
      <fieldset><legend>Account type</legend><div className="sr-choice-grid">
        <label className="sr-choice"><input type="radio" name="connected-account-type" checked={account === 'student'} onChange={() => setAccount('student')} />Student</label>
        <label className="sr-choice"><input type="radio" name="connected-account-type" checked={account === 'staff'} onChange={() => setAccount('staff')} />Staff or admin</label>
      </div></fieldset>
      <InstitutionApplication key={account} memberKind={account} renderStudentComplaint={request => <StudentComplaintForm request={request} />} renderInstitutionWorkspace={(load, change, session) => <InstitutionWorkspace load={load} change={change} session={session} themeControl={themeControl} />} />
    </>}
    <div className="sr-inline">{activation
      ? <RouteLink to="account-sign-in">Back to sign in</RouteLink>
      : <><RouteLink to="account-activation">Activate an account</RouteLink><RouteLink to="recovery">Forgot password?</RouteLink></>}</div>
  </section>
}

function PublicPage({ page, themeControl }: { page: string; themeControl: ReactNode }) {
  const item = publicRoutes[page]
  const [reviewed, setReviewed] = useState(false)
  if (page === 'account-sign-in' || page === 'account-activation') return <ConnectedAccount activation={page === 'account-activation'} themeControl={themeControl} />
  if (page === 'staff-invite') return <section className="sr-panel sr-section sr-public-form sr-connected-account">
    <h1>Accept your staff invitation</h1>
    <StaffInvitation activationHref="#/account-activation" />
  </section>
  if (page === 'reviewer-forgot' || page === 'reviewer-reset') return <section className="sr-panel sr-section sr-public-form sr-connected-account">
    <h1>{page === 'reviewer-reset' ? 'Choose a new password' : 'Reset your reviewer password'}</h1>
    <ReviewerRecovery key={page} reset={page === 'reviewer-reset'} />
  </section>
  if (page === 'recovery' || page === 'reset') return <section className="sr-panel sr-section sr-public-form sr-connected-account">
    <h1>{page === 'reset' ? 'Choose a new password' : 'Recover account access'}</h1>
    {page === 'recovery' && <p>Use the verified email your institution registered for you.</p>}
    <ReviewerRecovery key={page} reset={page === 'reset'} member />
  </section>
  if (['register', 'status', 'first-admin', 'platform-review'].includes(page)) {
    const reviewer = page === 'platform-review'
    const registration = page === 'register'
    return <section className="sr-panel sr-section sr-public-form sr-connected-account">
      <h1>{reviewer ? 'Platform review' : registration ? 'Register your institution' : page === 'first-admin' ? 'Activate the First Admin account' : 'Institution application status'}</h1>
      {!reviewer && <p>Sign in with the official contact email linked to your institution application.</p>}
      <InstitutionApplication reviewer={reviewer} applicationWizard={registration} statusOnly={!registration}
        renderInstitutionWorkspace={!reviewer ? (load, change, session) => <InstitutionWorkspace load={load} change={change} session={session} themeControl={themeControl} /> : undefined}
        renderReviewerWorkspace={reviewer ? (content, data, session) => <ReviewerWorkspace data={data} themeControl={themeControl} session={session}>{content}</ReviewerWorkspace> : undefined} />
      {!reviewer && <RouteLink to={registration ? 'status' : 'register'}>{registration ? 'Check application status' : 'Register an institution'}</RouteLink>}
    </section>
  }
  if (page === 'home') return <Landing />
  if (!item) return <section className="sr-panel sr-section sr-public-form"><h1>Page unavailable</h1><RouteLink to="">Return to home</RouteLink></section>
  return <section className="sr-panel sr-section sr-public-form">
    <h1>{item.title}</h1><p>{item.copy}</p>
    {page === 'mfa' && <form className="sr-form" onSubmit={event => { event.preventDefault(); setReviewed(true) }}>
      <label className="sr-field">Authenticator code<input required inputMode="numeric" pattern="[0-9]{6}" autoComplete="one-time-code" /></label><button className="sr-button sr-primary">Review verification</button>
    </form>}
    {item.fields && <DemoForm fields={item.fields} button={item.action} onReview={() => setReviewed(true)} />}
    {reviewed && <p className="sr-notice" role="status">Preview reviewed. No credentials or messages were sent.</p>}
    {reviewed && item.next && <RouteLink to={item.next}>Preview next step</RouteLink>}
    {page === 'suspended' && <RouteLink to="appeal">Review appeal form</RouteLink>}
    {['expired','unauthorized','verify-email','reset','staff-invite'].includes(page) && <RouteLink to="sign-in">Back to sign in</RouteLink>}
  </section>
}

function readRoute() {
  const hash = window.location.hash.replace(/^#\/|^#/, '')
  const [part, key = 'overview'] = hash.split('/')
  if (Object.hasOwn(roles, part)) return { role: part as Role, key }
  const aliases: Record<string, string> = { 'sign-in': 'account-sign-in', activation: 'account-activation', activate: 'account-activation', enrollment: 'account-activation', institutions: 'register', recover: 'recovery' }
  return { role: null, key: aliases[part] || part || 'home' }
}

export function DesignApp({ reviewMode = true }: { reviewMode?: boolean }) {
  const [route, setRoute] = useState(readRoute)
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      const previous = window.localStorage.getItem('smartresolve-redesign-theme')
      return previous === 'light' || previous === 'dark' ? previous : 'system'
    } catch { return 'system' }
  })
  const [drawer, setDrawer] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const [search, setSearch] = useState(false)
  const [query, setQuery] = useState('')
  useEffect(() => {
    function navigate() {
      setRoute(readRoute())
      setDrawer(false)
      setSearch(false)
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', navigate)
    return () => window.removeEventListener('hashchange', navigate)
  }, [])
  useEffect(() => {
    try { window.localStorage.setItem('smartresolve-redesign-theme', theme) } catch { /* Optional preference storage. */ }
  }, [theme])
  const { role, key } = !reviewMode && route.role ? { role: null, key: 'home' } : route
  const config = role ? roles[role] : null
  const screen = config?.screens.find(item => item.key === key)
  const options = config?.screens ?? Object.entries(publicRoutes).map(([key,item]) => ({ key,title:item.title }))
  const matching = options.filter(item => item.title.toLowerCase().includes(query.toLowerCase()))
  const themeControl = <label className="sr-theme"><Icon name={theme === 'system' ? 'monitor' : theme === 'dark' ? 'moon' : 'sun'} size={18} /><select aria-label="Theme" value={theme} onChange={event => setTheme(event.target.value as Theme)}><option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option></select></label>
  const workspaces = <label className="sr-workspace-picker"><span className="sr-only">Demo workspace</span><select aria-label="Demo workspace" value={role ?? 'public'} onChange={event => {
    window.location.hash = event.target.value === 'public' ? '#/' : '#/' + event.target.value + '/overview'
  }}><option value="public">Public website</option>{Object.entries(roles).map(([key,value]) => <option key={key} value={key}>{value.label}</option>)}</select></label>
  return <div className="sr" data-theme={theme} data-route={role ? role + '/' + key : key}>
    <a className="sr-skip" href="#sr-content" onClick={event => { event.preventDefault(); document.getElementById('sr-content')?.focus() }}>Skip to content</a>
    {role && config ? <div className="sr-shell" data-collapsed={collapsed}>
      {drawer && <button className="sr-drawer-backdrop" aria-label="Close navigation" onClick={() => setDrawer(false)} />}
      <aside className="sr-sidebar" data-open={drawer}>
        <div className="sr-sidebar-brand"><Brand /><button className="sr-icon sr-mobile-only" aria-label="Close navigation" onClick={() => setDrawer(false)}><Icon name="close" /></button></div>
        <div className="sr-school"><span><Icon name="building" size={18} /></span><div><strong>{role === 'platform' ? 'Platform administration' : 'Northbridge University'}</strong><small>{config.label}</small></div></div>
        <p className="sr-nav-label">WORKSPACE</p>
        <nav aria-label={config.label + ' navigation'}>{config.screens.map(item => <a href={'#/' + role + '/' + item.key} key={item.key} aria-current={screen?.key === item.key ? 'page' : undefined} aria-label={item.title} title={collapsed ? item.title : undefined} onClick={() => setDrawer(false)}>
          <Icon name={item.icon} size={18} /><span>{item.title}</span></a>)}</nav>
        <div className="sr-sidebar-foot"><a href="#/support" aria-label="Help and support"><Icon name="help" size={18} /><span>Help and support</span></a><span className="sr-demo-chip">Demo data</span></div>
      </aside>
      <div className="sr-workarea">
        <header className="sr-header">
          <button className="sr-icon sr-desktop-only" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} onClick={() => setCollapsed(!collapsed)}><Icon name="menu" /></button>
          <button className="sr-icon sr-mobile-only" aria-label="Open navigation" aria-expanded={drawer} onClick={() => setDrawer(true)}><Icon name="menu" /></button>
          <div className="sr-breadcrumb"><span>{config.label}</span><Icon name="chevron" size={13} /><strong>{screen?.title ?? 'Page unavailable'}</strong></div>
          <div className="sr-header-actions">
            <button className="sr-icon" aria-label="Find a page" onClick={() => { setQuery(''); setSearch(true) }}><Icon name="search" /></button>
            {role !== 'platform' && <a className="sr-icon" aria-label="Notifications" href={'#/' + role + '/notifications'}><Icon name="bell" /></a>}
            {themeControl}{reviewMode && workspaces}
            <details className="sr-profile-menu"><summary className="sr-avatar" aria-label="Profile menu">{config.user.split(' ').map(name => name[0]).join('')}</summary><div>
              <strong>{config.user}</strong><small>{config.label}</small><a href={role === 'platform' ? '#/platform/security' : role === 'admin' ? '#/admin/settings' : '#/' + role + '/profile'}>Account settings</a><a href="#/">Public website</a>
            </div></details>
          </div>
        </header>
        <main id="sr-content" tabIndex={-1} className="sr-dashboard">
          <div className="sr-workspace-note"><span className="sr-demo-chip">UI demonstration</span><span>Sample data only</span></div>
          {screen ? <Dashboard key={role + '/' + key} role={role} screen={screen} /> : <section className="sr-panel sr-section"><h1>Page unavailable</h1><a href={'#/' + role + '/overview'}>Return to overview</a></section>}
        </main>
        {(role === 'student' || role === 'officer') && <nav className="sr-bottom-nav" aria-label="Mobile shortcuts">{config.screens.slice(0,4).map(item =>
          <a href={'#/' + role + '/' + item.key} key={item.key} aria-current={key === item.key ? 'page' : undefined}><Icon name={item.key === 'overview' ? 'home' : item.icon} size={18} /><span>{item.key === 'submit' ? 'New' : item.key === 'assigned' || item.key === 'complaints' ? 'Cases' : item.title}</span></a>)}</nav>}
      </div>
    </div> : <>
      <header className="sr-public-header"><div><Brand /><nav aria-label="Public navigation"><a href="#/register">For institutions</a><a href="#/support">Support</a><a className="sr-button sr-primary" href="#/account-sign-in">Sign in</a></nav><div className="sr-inline">{themeControl}{workspaces}</div></div></header>
      <main id="sr-content" tabIndex={-1} className="sr-public-main">{reviewMode && !['account-sign-in', 'account-activation', 'recovery', 'reset', 'register', 'status', 'first-admin', 'platform-review', 'staff-invite'].includes(key) && <div className="sr-workspace-note"><span className="sr-demo-chip">UI demonstration</span><span>Use the workspace menu to review each role.</span></div>}<PublicPage key={key} page={key} themeControl={themeControl} /></main>
      <footer className="sr-public-footer"><Brand /><a href="#/status">Application status</a><a href="#/support">Contact and support</a><a href="#/account-sign-in">Sign in</a></footer>
    </>}
    {search && <Dialog title="Find a workspace page" onClose={() => setSearch(false)}>
      <label className="sr-field">Search pages<input type="search" value={query} onChange={event => setQuery(event.target.value)} /></label>
      <ul className="sr-search-results">{matching.map(item => <li key={item.key}><a href={'#/' + (role ? role + '/' : '') + item.key} onClick={() => setSearch(false)}>{item.title}<Icon name="arrow" size={16} /></a></li>)}</ul>
      {!matching.length && <p>No matching pages.</p>}
    </Dialog>}
  </div>
}
