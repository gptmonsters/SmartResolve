import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { InstitutionApplication, ReviewerRecovery } from './InstitutionApplication'

type PublicRoute = 'home' | 'sign-in' | 'activate' | 'recover' | 'institutions' | 'platform-review' | 'reviewer-forgot' | 'reviewer-reset' | 'enrollment' | 'preview'

function currentRoute(): PublicRoute {
  switch (window.location.hash) {
    case '#sign-in': return 'sign-in'
    case '#activate': return 'activate'
    case '#recover': return 'recover'
    case '#enrollment': return 'enrollment'
    case '#reviewer-forgot': return 'reviewer-forgot'
    case '#reviewer-reset': return 'reviewer-reset'
    case '#platform-review': return 'platform-review'
    case '#institutions': return 'institutions'
    case '#preview': return 'preview'
    default: return 'home'
  }
}

export function PublicSite({ preview }: { preview: ReactNode }) {
  const [route, setRoute] = useState(currentRoute)
  const [account, setAccount] = useState<'student' | 'staff'>('student')

  useEffect(() => {
    function navigate() {
      setRoute(currentRoute())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', navigate)
    return () => window.removeEventListener('hashchange', navigate)
  }, [])

  if (route === 'preview') return <>
    <div className="preview-return"><a href="#home">← Back to SmartResolve</a></div>
    {preview}
  </>

  return <div className="public-site">
    <header className="public-header">
      <a className="public-brand" href="#home"><span aria-hidden="true">◆</span> SmartResolve</a>
      <nav aria-label="Public navigation">
        <a href="#institutions" aria-current={route === 'institutions' ? 'page' : undefined}>For institutions</a>
        <a className="public-button" href="#sign-in" aria-current={route === 'sign-in' ? 'page' : undefined}>Sign in</a>
      </nav>
    </header>
    <main className="public-main">
      {route === 'home' && <>
        <section className="public-hero">
          <p className="public-kicker">For schools and higher education</p>
          <h1>Report concerns.<br />Follow their resolution.</h1>
          <p>SmartResolve brings complaint reporting, tracking, and resolution into one place for students and educational institutions.</p>
          <div className="public-actions"><a className="public-button" href="#sign-in">Sign in</a><a className="public-button outline" href="#institutions">For institutions</a></div>
        </section>
        <section className="public-info" aria-label="How SmartResolve works">
          <article><h2>Report an issue</h2><p>Raise an academic, facilities, or student services concern with your institution.</p></article>
          <article><h2>Track progress</h2><p>Follow your complaint by tracking ID and see updates as your institution reviews it.</p></article>
          <article><h2>Manage resolution</h2><p>Institution teams can review concerns, assign cases, and record their outcomes.</p></article>
        </section>
      </>}
      {route === 'sign-in' && <section className="public-card">
        <h1>Sign in to SmartResolve</h1>
        <fieldset className="account-choice">
          <legend>Account type</legend>
          <label><input type="radio" name="account" checked={account === 'student'} onChange={() => setAccount('student')} /> Student</label>
          <label><input type="radio" name="account" checked={account === 'staff'} onChange={() => setAccount('staff')} /> Staff or admin</label>
        </fieldset>
        <p>{account === 'student' ? 'Use your institution code, matric number, and password.' : 'Use your institution code, verified email, and password. Administrators also complete multi-factor authentication.'}</p>
        <p className="public-state" role="status">Account sign-in is unavailable in this preview.</p>
        <div className="public-actions">
          <a href="#enrollment">Activate an institution account</a>
          <a href="#recover">Forgot password?</a>
        </div>
      </section>}
      {route === 'enrollment' && <section className="public-card"><h1>Activate your institution account</h1>
        <p>Use the email your institution registered for you. Students also need their matric number.</p>
        <InstitutionApplication key="enrollment" enrollment />
      </section>}
      {route === 'activate' && <section className="public-card">
        <h1>Activate your student account</h1>
        <p>Activation uses your institution code and matric number. Your institution sends an activation link to the email on your student record.</p>
        <p className="public-state">Account activation is unavailable in this preview.</p>
        <a href="#sign-in">Back to sign in</a>
      </section>}
      {route === 'recover' && <section className="public-card">
        <h1>Reset your password</h1>
        <p>Password recovery uses the verified email already linked to your institution account.</p>
        <p className="public-state">Password recovery is unavailable in this preview.</p>
        <a href="#sign-in">Back to sign in</a>
      </section>}
      {route === 'reviewer-forgot' && <section className="public-card"><h1>Reset your reviewer password</h1><ReviewerRecovery key="request" reset={false} /></section>}
      {route === 'reviewer-reset' && <section className="public-card"><h1>Choose a new password</h1><ReviewerRecovery key="reset" reset /></section>}
      {route === 'platform-review' && <section className="public-card"><h1>Platform review</h1><InstitutionApplication key="review" reviewer /></section>}
      {route === 'institutions' && <section className="public-card">
        <h1>SmartResolve for institutions</h1>
        <p>Schools, colleges, polytechnics, and universities can apply to manage complaints in their own institution workspace.</p>
        <h2>What an application requires</h2>
        <ul><li>Your institution’s name, type, and location</li><li>A verified contact email</li><li>Evidence that you are authorized to represent the institution</li></ul>
        <p>An application is reviewed before an institution code is issued and the first administrator can activate their account.</p>
        <InstitutionApplication key="applicant" />
      </section>}
    </main>
  </div>
}
