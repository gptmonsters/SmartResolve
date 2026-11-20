import { Wizard } from './redesign/forms'
import { useCallback, useState } from 'react'
import { InstitutionManager } from './InstitutionManager'
import type { RecordItem } from './redesign/model'
import type { FormEvent, ReactNode } from 'react'

const env = (import.meta as ImportMeta & { env: Record<string, string | undefined> }).env
const redesignPreviewOrigin = 'https://smart-resolve-git-phase-a-ui-redesign-uknow-users-projects.vercel.app'
const developmentPreview = ["https://smart-resolve-omega.vercel.app", "https://smart-resolve-git-w5-institution-ma-8ce91f-uknow-users-projects.vercel.app", 'https://smart-resolve-git-w4-institution-on-dff671-uknow-users-projects.vercel.app', redesignPreviewOrigin].includes(window.location.origin)
const endpoint = (env.VITE_SUPABASE_URL ?? (developmentPreview ? 'https://tpwcopgahxfmrjohdifi.supabase.co' : undefined))?.replace(/\/$/, '')
const key = env.VITE_SUPABASE_PUBLISHABLE_KEY ?? (developmentPreview ? 'sb_publishable_QNVPMIFosy2U0oWipIqNoA_poRh51CR' : undefined)

type SuspensionNotice = { id: string; reason: string; effective_at: string; applied_at: string | null; cancelled_at: string | null }

function currentNotice(notices: SuspensionNotice[] = []) {
  return notices.find(notice => !notice.applied_at && !notice.cancelled_at)
}

type Application = {
  id: string; name: string; status: 'pending' | 'approved' | 'rejected'
  institution_type?: string; location?: string; created_at?: string
  institution_id?: string | null
  institutions?: { code: string; active: boolean; created_at?: string; institution_suspension_notices?: SuspensionNotice[] } | null
  institution_admin_activations?: { consumed_at: string | null } | null
}
type Institution = { created_at?: string; id: string; name: string; code: string; active: boolean; institution_suspension_notices?: SuspensionNotice[]; institution_appeals?: { id: string; reason: string }[] }
type MfaChallenge = { factorId: string; challengeId: string; secret?: string; pending: boolean }
type Factor = { id: string; status: string; factor_type: string; friendly_name?: string }
const types = [['primary','Primary school'],['secondary','Secondary school'],['college','College'],['polytechnic','Polytechnic'],['university','University']]

async function request(path: string, body: BodyInit | undefined, token?: string, method = 'POST') {
  const headers = new Headers({ apikey: key ?? '' })
  if (token) headers.set('authorization', 'Bearer ' + token)
  if (typeof body === 'string') headers.set('content-type', 'application/json')
  const response = await fetch(endpoint + path, { method, headers, body })
  if (!response.ok) throw new Error('Request failed', { cause: response.status })
  return response.status === 204 ? null : response.json()
}

async function applicationRequest(action: string, token: string, form = new FormData()) {
  form.set('action', action)
  return request('/functions/v1/institution-onboarding', form, token)
}

export function InstitutionApplication({ reviewer = false, enrollment = false, memberKind, applicationWizard = false, statusOnly = false, renderInstitutionWorkspace, renderStudentComplaint, renderReviewerWorkspace }: { reviewer?: boolean; enrollment?: boolean; memberKind?: 'student' | 'staff'; applicationWizard?: boolean; statusOnly?: boolean; renderStudentComplaint?: (request: (action: string, form?: FormData) => Promise<unknown>) => ReactNode; renderInstitutionWorkspace?: (load: Parameters<typeof InstitutionManager>[0]['load'], change: Parameters<typeof InstitutionManager>[0]['change'], session: { signOut: () => void; busy: boolean }) => ReactNode; renderReviewerWorkspace?: (content: ReactNode, data: { applications: RecordItem[]; institutions: RecordItem[] }, session: { signOut: () => void; busy: boolean }) => ReactNode }) {
  const [token, setToken] = useState('')
  const [applications, setApplications] = useState<Application[]>([])
  const [creatingAccount, setCreatingAccount] = useState(false)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [institutions, setInstitutions] = useState<Institution[]>([])
  const [challenge, setChallenge] = useState<MfaChallenge | null>(null)
  const [assured, setAssured] = useState(false)
  const [management, setManagement] = useState(false)
  const [activated, setActivated] = useState(false)
  const [enrollmentRole, setEnrollmentRole] = useState('student')
  const [signedInEmail, setSignedInEmail] = useState('')
  const [memberRole, setMemberRole] = useState('')
  const memberAdmin = ['admin', 'first_admin'].includes(memberRole)
  const loadManagement = useCallback(() => applicationRequest('management', token), [token])

  async function loadWorkspace(accessToken: string) {
    if (enrollment || memberKind) return
    const data = await applicationRequest(reviewer ? 'applications' : 'status', accessToken)
    setApplications(data.applications)
    if (reviewer) setInstitutions((await applicationRequest('directory', accessToken)).institutions)
  }

  async function startMfa(accessToken: string, restart = false) {
    const result = await fetch(endpoint + '/auth/v1/user', {
      headers: { apikey: key ?? '', authorization: 'Bearer ' + accessToken },
    })
    if (!result.ok) throw new Error('Could not load authenticator')
    const user: { factors?: Factor[] } = await result.json()
    const verified = user.factors?.find(item => item.factor_type === 'totp' && item.status === 'verified')
    let pending = user.factors?.find(item => item.factor_type === 'totp' && item.status === 'unverified' && item.friendly_name === 'SmartResolve')
    if (restart && !verified && pending) {
      await request('/auth/v1/factors/' + pending.id, undefined, accessToken, 'DELETE')
      pending = undefined
    }
    const factor = verified ?? pending
    const enrollment = factor ? null : await request('/auth/v1/factors', JSON.stringify({
      factor_type: 'totp', friendly_name: 'SmartResolve',
    }), accessToken)
    const factorId = factor?.id ?? enrollment.id
    const next = await request('/auth/v1/factors/' + factorId + '/challenge', '{}', accessToken)
    setChallenge({ factorId, challengeId: next.id, secret: enrollment?.totp?.secret, pending: !verified })
  }

  async function restartMfa() {
    setBusy(true)
    setStatus('')
    try {
      await startMfa(token, true)
    } catch {
      setStatus('Could not restart authenticator setup. Sign in again and retry.')
    } finally {
      setBusy(false)
    }
  }

  async function verifyMfa(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!challenge) return
    const code = String(new FormData(event.currentTarget).get('code')).trim()
    setBusy(true)
    setStatus('')
    try {
      const response = await request('/auth/v1/factors/' + challenge.factorId + '/verify', JSON.stringify({
        challenge_id: challenge.challengeId, code,
      }), token)
      setToken(response.access_token)
      setChallenge(null)
      try {
        await loadWorkspace(response.access_token)
        setAssured(true)
      } catch (error) {
        setAssured(false)
        setApplications([])
        setInstitutions([])
        setStatus(error instanceof Error && error.cause === 403 && reviewer
          ? 'Authenticator verified. This account does not have Platform Reviewer access.'
          : 'Authenticator verified, but the workspace could not be loaded. Sign in again to retry.')
      }
    } catch {
      setStatus('Could not verify the authenticator code. Use the current code from your app.')
    } finally {
      setBusy(false)
    }
  }

  async function handleAction(action: string, form: FormData) {
    setBusy(true)
    setStatus('')
    try {
      if (!assured && action !== 'activate-enrollment') {
        await startMfa(token)
        return
      }
      const data = await applicationRequest(action, token, form)
      if (action === 'activate-enrollment') {
        setActivated(true)
        setStatus('Your institution account is activated.')
        return
      }
      if (action === 'evidence') {
        const url = new URL(data.url)
        if (url.origin !== endpoint) throw new Error('Unexpected evidence origin')
        window.location.assign(url.href)
        return
      }
      await loadWorkspace(token)
      setStatus(action === 'activate' ? 'First Admin account activated.' : 'Change saved.')
    } catch (error) {
      if (action === 'activate-enrollment' && error instanceof Error) {
        setStatus(error.cause === 403
          ? 'Activation is unavailable. Sign in with the exact email your school registered, then check the school code and matric number.'
          : error.cause === 401
            ? 'Your session expired. Sign in again with the email your school registered.'
            : 'Could not activate your account. Check the school code and required fields.')
        return
      }
      setStatus(action === 'schedule-suspension' && error instanceof Error && error.cause === 400
        ? 'The schedule was rejected. Choose a future date and time and include a reason.'
        : 'This operation could not be completed for your account.')
    } finally {
      setBusy(false)
    }
  }

  async function authenticate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setBusy(true)
    setStatus('')
    try {
      if (memberKind) {
        form.set('kind', memberKind)
        const session = await applicationRequest('institution-sign-in', '', form)
        setToken(session.access_token)
        setMemberRole(session.role)
        if (['admin', 'first_admin'].includes(session.role)) {
          try { await startMfa(session.access_token) } catch {
            setStatus('Signed in. Start an authenticator challenge to continue.')
          }
        }
        return
      }
      const login = { email: String(form.get('email')).trim(), password: String(form.get('password')) }
      if (creatingAccount) {
        await request('/auth/v1/signup?redirect_to=' + encodeURIComponent(window.location.origin + (enrollment ? '/?enrollment-confirmed=1' : '/')), JSON.stringify(login))
        setStatus('Check your email for a confirmation link, then return here to sign in.')
        setCreatingAccount(false)
        return
      }
      const session = await request('/auth/v1/token?grant_type=password', JSON.stringify(login))
      if (reviewer) {
        try {
          const access = await applicationRequest('reviewer-access', session.access_token)
          if (access.allowed !== true) throw new Error('Reviewer access could not be confirmed.')
        } catch (error) {
          setStatus(error instanceof Error && error.cause === 403
            ? 'This account does not have Platform Reviewer access.'
            : 'Platform Reviewer access could not be checked. Try signing in again.')
          return
        }
      }
      setToken(session.access_token)
      setSignedInEmail(session.user?.email ?? '')
      try {
        if (reviewer) await startMfa(session.access_token)
        else await loadWorkspace(session.access_token)
      } catch {
        setStatus(reviewer ? 'Signed in, but the authenticator challenge could not start. Try starting it again.' : 'Signed in, but application status could not be loaded. Try signing in again.')
      }
    } catch {
      setStatus(memberKind ? 'Sign-in failed. Check your school code, credentials and account activation.' : creatingAccount ? 'Account creation could not be completed.' : 'Sign-in could not be completed. Check your email verification and password.')
    } finally {
      setBusy(false)
    }
  }

  async function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    await submitApplication(new FormData(event.currentTarget))
  }

  async function submitApplication(form: FormData) {
    setBusy(true)
    setStatus('')
    try {
      const result = await applicationRequest('apply', token, form)
      setApplications(items => [{ id: result.id, name: String(form.get('name')).trim(), status: 'pending' }, ...items])
      setStatus('Application received.')
    } catch {
      setStatus('The application could not be submitted. Check your sign-in and evidence file.')
    } finally {
      setBusy(false)
    }
  }

  if (!endpoint || !key) return <p className="public-state">Applications are unavailable in this environment.</p>

  function signOut() {
    setToken('')
    setApplications([])
    setInstitutions([])
    setManagement(false)
    setActivated(false)
    setSignedInEmail('')
    setMemberRole('')
    setEnrollmentRole('student')
    setAssured(false)
    setChallenge(null)
    setStatus('')
  }

  if (management && assured && renderInstitutionWorkspace) {
    return renderInstitutionWorkspace(loadManagement, (action, form) => applicationRequest(action, token, form), { signOut, busy })
  }

  const content = <div className="application-flow">
    {status && <p className="public-state" role="status">{status}</p>}
    {!token ? <>
      {!memberKind && <h2>{creatingAccount ? (enrollment ? 'Create your institution account' : 'Create an applicant account') : reviewer ? 'Platform reviewer sign-in' : enrollment ? 'Sign in to activate your account' : 'Sign in as an applicant'}</h2>}
      <form onSubmit={authenticate} key={String(creatingAccount)}>
        {memberKind ? <>
          <label>School code<input name="schoolCode" minLength={2} maxLength={16} required /></label>
          <label>{memberKind === 'student' ? 'Matric number' : 'Verified school email'}
            <input name="identifier" type={memberKind === 'student' ? 'text' : 'email'} autoComplete="username" maxLength={memberKind === 'student' ? 80 : 254} required />
          </label>
        </> : <label>Official contact email<input name="email" type="email" autoComplete="email" required /></label>}
        <label>Password<input name="password" type="password" autoComplete={creatingAccount ? 'new-password' : 'current-password'} minLength={8} required /></label>
        <button className="public-button" disabled={busy}>{creatingAccount ? 'Create account' : 'Sign in'}</button>
      </form>
      {reviewer && <a href="/#reviewer-forgot">Forgot password?</a>}
      {!reviewer && !memberKind && <button type="button" className="link" disabled={busy} onClick={() => {
        setStatus('')
        setCreatingAccount(value => !value)
      }}>{creatingAccount ? 'I already have an applicant account' : (enrollment ? 'Create your institution account' : 'Create an applicant account')}</button>}
    </> : <>
      {!(reviewer && assured && renderReviewerWorkspace) && <button type="button" className="link" disabled={busy} onClick={signOut}>Sign out</button>}
      {challenge && <form onSubmit={verifyMfa}>
        <h2>Verify your authenticator</h2>
        {challenge.secret && <p>Add this setup key to your authenticator app: <code>{challenge.secret}</code></p>}
        {!challenge.pending && <p>Open your authenticator app and enter the current six-digit code for this SmartResolve account.</p>}
        {challenge.pending && !challenge.secret && <p>Continue setup using the SmartResolve entry already in your authenticator app.</p>}
        <label>Authenticator code<input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" required /></label>
        <button className="public-button" disabled={busy}>Verify code</button>
        {challenge.pending && <button type="button" className="link" disabled={busy} onClick={() => void restartMfa()}>Set up a new authenticator key</button>}
      </form>}
      {reviewer && busy && !assured && !challenge && <p className="public-state" role="status">Checking reviewer access…</p>}
      {reviewer && !busy && !assured && !challenge && <button type="button" className="link" disabled={busy} onClick={() => void handleAction('mfa', new FormData())}>Start authenticator challenge</button>}
      {memberRole === 'student' && renderStudentComplaint?.((action, form) => applicationRequest(action, token, form))}
      {memberKind && (!memberAdmin || assured) && <p className="public-state" role="status">Signed in to your institution account.</p>}
      {memberKind && memberAdmin && !assured && !challenge && <button type="button" className="link" disabled={busy} onClick={() => void handleAction('mfa', new FormData())}>Verify with authenticator</button>}
      {enrollment && !activated && <form onSubmit={event => {
        event.preventDefault()
        void handleAction('activate-enrollment', new FormData(event.currentTarget))
      }}>
        {signedInEmail && <p>Signed in as <strong>{signedInEmail}</strong>. This email must match the one registered by your school.</p>}
        <label>Account type<select value={enrollmentRole} disabled={busy || challenge !== null} onChange={event => setEnrollmentRole(event.target.value)}>
          <option value="student">Student</option><option value="officer">Complaints Officer</option><option value="admin">Institution Admin</option>
        </select></label>
        <label>School code<input name="schoolCode" minLength={2} maxLength={16} required /></label>
        {enrollmentRole === 'student' && <label>Matric number<input name="matric" maxLength={80} required /></label>}
        {enrollmentRole === 'admin' && !assured && !challenge && <button type="button" className="link" disabled={busy} onClick={() => void handleAction('mfa', new FormData())}>Verify with authenticator</button>}
        <button className="public-button" disabled={busy || challenge !== null || (enrollmentRole === 'admin' && !assured)}>Activate account</button>
      </form>}
      {!reviewer && !enrollment && (!memberKind || memberAdmin) && !management && <button type="button" className="public-button" disabled={busy || challenge !== null}
        onClick={() => {
          if (assured) setManagement(true)
          else void handleAction('mfa', new FormData())
        }}>{assured ? 'Manage institution accounts' : 'Verify with authenticator to manage accounts'}</button>}
      {management && assured && <>
        <button type="button" className="link management-back" onClick={() => setManagement(false)}>← Back to institution account</button>
        <InstitutionManager load={loadManagement} change={(action, form) => applicationRequest(action, token, form)} />
      </>}
      {!management && !memberKind && !enrollment && (!reviewer || assured) && <section data-review-section={reviewer ? 'applications' : undefined}>
        <h2>{reviewer ? 'Institution applications' : 'Your applications'}</h2>
        {applications.length === 0 && <p>No applications yet.</p>}
        {applications.map(item => {
          const notice = currentNotice(item.institutions?.institution_suspension_notices)
          const signedUp = Boolean(item.institution_admin_activations?.consumed_at)
          return <article className="application-entry" key={item.id}>
          <h3>{item.name} · {item.status}</h3>
          {item.institutions?.code && <p>School code: <strong>{item.institutions.code}</strong></p>}
          {notice && <p className="public-state">Scheduled suspension on {new Date(notice.effective_at).toLocaleString()}. {notice.reason}</p>}
          {signedUp && item.institutions && !item.institutions.active && item.institution_id && <>
            <p className="public-state">This institution is suspended.</p>
            <form onSubmit={event => {
              event.preventDefault()
              const form = new FormData(event.currentTarget)
              form.set('institutionId', item.institution_id!)
              void handleAction('appeal', form)
            }}>
              <label>Appeal reason<textarea name="reason" maxLength={4000} required /></label>
              <button className="public-button" disabled={busy || challenge !== null}>{assured ? 'Submit appeal' : 'Verify with authenticator'}</button>
            </form>
          </>}
          {reviewer ? <>
            <p>{item.institution_type} · {item.location}</p>
            <button type="button" className="link" disabled={busy} onClick={() => {
              const form = new FormData()
              form.set('applicationId', item.id)
              void handleAction('evidence', form)
            }}>Open private evidence</button>
            {item.status === 'pending' && <form onSubmit={event => {
              event.preventDefault()
              const form = new FormData(event.currentTarget)
              form.set('applicationId', item.id)
              void handleAction('review', form)
            }}>
              <label>Decision<select name="decision"><option value="approve">Approve</option><option value="reject">Reject</option></select></label>
              <p>Approval generates a school code automatically.</p>
              <label>Reason<textarea name="reason" maxLength={2000} required /></label>
              <button className="public-button" disabled={busy}>Save decision</button>
            </form>}
          </> : item.status === 'approved' && !item.institution_admin_activations?.consumed_at &&
            <button type="button" className="public-button" disabled={busy || challenge !== null} onClick={() => {
              const form = new FormData()
              form.set('applicationId', item.id)
              void handleAction('activate', form)
            }}>{assured ? 'Activate First Admin' : 'Verify with authenticator'}</button>}
        </article>
        })}
      </section>}
      {reviewer && assured && <section data-review-section="institutions"><h2>Institution directory</h2>
        {institutions.map(item => {
          const notice = currentNotice(item.institution_suspension_notices)
          return <article className="application-entry" key={item.id}>
            <h3>{item.name} · {item.code} · {item.active ? 'Active' : 'Inactive'}</h3>
            {notice && <p className="public-state">Suspension scheduled for {new Date(notice.effective_at).toLocaleString()}. {notice.reason}</p>}
            {notice && <button type="button" className="link" disabled={busy} onClick={() => {
              const form = new FormData()
              form.set('institutionId', item.id)
              void handleAction('cancel-suspension', form)
            }}>Cancel scheduled suspension</button>}
            {item.institution_appeals?.map(appeal => <p key={appeal.id}>Appeal: {appeal.reason}</p>)}
            {item.active && !notice && <form onSubmit={event => {
              event.preventDefault()
              const form = new FormData(event.currentTarget)
              const effectiveAt = new Date(String(form.get('effectiveAt')))
              if (!Number.isFinite(effectiveAt.valueOf()) || effectiveAt.valueOf() <= Date.now()) {
                setStatus('Choose a date and time in the future. The form uses your device’s local time.')
                return
              }
              form.set('effectiveAt', effectiveAt.toISOString())
              form.set('institutionId', item.id)
              void handleAction('schedule-suspension', form)
            }}>
              <label>Suspension date and time (local)<input name="effectiveAt" type="datetime-local" required /></label>
              <label>Notice reason<textarea name="reason" maxLength={2000} required /></label>
              <button className="public-button" disabled={busy}>Schedule suspension</button>
            </form>}
            <form onSubmit={event => {
              event.preventDefault()
              const form = new FormData(event.currentTarget)
              const action = item.active ? 'suspend' : 'reactivate'
              if (item.active && !window.confirm('Suspend this institution immediately?')) return
              form.set('institutionId', item.id)
              void handleAction(action, form)
            }}>
              <label>{item.active ? 'Emergency suspension reason' : 'Reactivation reason'}<textarea name="reason" maxLength={2000} required /></label>
              <button className="public-button" disabled={busy}>{item.active ? 'Suspend immediately' : 'Reactivate institution'}</button>
            </form>
          </article>
        })}
      </section>}
      {!management && !memberKind && !reviewer && !enrollment && !statusOnly && !applications.some(item => item.status === 'pending' || item.status === 'approved') && (applicationWizard
        ? <Wizard kind="institution" submitApplication={submitApplication} submitting={busy} />
        : <form onSubmit={apply}>
        <label>Institution name<input name="name" minLength={2} maxLength={200} required /></label>
        <label>Institution type<select name="type" required>{types.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <label>Location<input name="location" minLength={2} maxLength={300} required /></label>
        <label>Proof of authority<input name="evidence" type="file" accept="application/pdf,image/png,image/jpeg" required /></label>
        <small>PDF, PNG, or JPEG, up to 5 MB.</small>
        <button className="public-button" disabled={busy}>Submit application</button>
      </form>)}
    </>}
  </div>
  if (reviewer && assured && renderReviewerWorkspace) {
    return renderReviewerWorkspace(content, {
      applications: applications.map(item => ({
        id: item.id, title: item.name, category: item.institution_type || 'Unspecified',
        date: item.created_at?.slice(0, 10) ?? '', detail: item.location ?? '',
        status: item.status[0].toUpperCase() + item.status.slice(1),
      })),
      institutions: institutions.map(item => ({
        id: item.id, title: item.name, status: item.active ? 'Active' : 'Suspended',
        category: applications.find(application => application.institution_id === item.id)?.institution_type || 'Unspecified',
        date: item.created_at?.slice(0, 10) ?? '', detail: item.code,
      })),
    }, { signOut, busy })
  }
  return content
}

const reviewerRecoveryKey = 'smartresolve-reviewer-recovery'
const memberRecoveryKey = 'smartresolve-member-recovery'
const publicDomain = window.location.origin === 'https://smart-resolve-omega.vercel.app'
const memberRecoveryPath = publicDomain ? '/?account-recovery=1' : '/?ui-review=1&account-recovery=1'
const memberResetPath = publicDomain ? '/#/reset' : '/?ui-review=1#/reset'
const recoveryQuery = new URLSearchParams(window.location.search)
const memberRecoveryCallback = (publicDomain || recoveryQuery.get('ui-review') === '1') && recoveryQuery.get('account-recovery') === '1'
const memberRecoveryCode = memberRecoveryCallback ? recoveryQuery.get('code') : null
const recoveryCallback = !memberRecoveryCallback && (recoveryQuery.get('reviewer-recovery') === '1' || (
  recoveryQuery.has('code') && localStorage.getItem(reviewerRecoveryKey) !== null
))
const recoveryCode = recoveryCallback ? recoveryQuery.get('code') : null

export function ReviewerRecovery({ reset, member = false }: { reset: boolean; member?: boolean }) {
  const recoveryStorageKey = member ? memberRecoveryKey : reviewerRecoveryKey
  const recoveryPage = window.location.origin + (member ? memberRecoveryPath : '/?reviewer-recovery=1')
  const code = member ? memberRecoveryCode : recoveryCode
  const resetPath = member ? memberResetPath : '/#reviewer-reset'
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [complete, setComplete] = useState(false)
  const [recoveryToken, setRecoveryToken] = useState('')
  const [retry, setRetry] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setBusy(true)
    setMessage('')
    try {
      if (!reset) {
        const verifier = [...crypto.getRandomValues(new Uint8Array(32))].map(byte => byte.toString(16).padStart(2, '0')).join('')
        const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)))
        const challenge = btoa(String.fromCharCode(...hash)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
        await request('/auth/v1/recover?redirect_to=' + encodeURIComponent(recoveryPage), JSON.stringify({
          email: String(form.get('email')).trim(), code_challenge: challenge, code_challenge_method: 's256',
        }))
        localStorage.setItem(recoveryStorageKey, JSON.stringify({ verifier, expires: Date.now() + 30 * 60 * 1000 }))
        setMessage(member ? 'If the email is registered, a reset link will arrive. Open it in this browser.' : 'If a reviewer account exists, a reset link will arrive by email. Open it in this browser.')
        setComplete(true)
        return
      }
      const password = String(form.get('password'))
      if (password !== String(form.get('confirm'))) {
        setMessage('The passwords do not match.')
        return
      }

      let accessToken = recoveryToken
      if (!accessToken) {
        const pending = JSON.parse(localStorage.getItem(recoveryStorageKey) ?? 'null')
        if (!code || typeof pending?.verifier !== 'string' || pending.expires <= Date.now()) {
          setRetry(true)
          setMessage('This link is unavailable or was opened in a different browser. Request a new reset link.')
          return
        }
        const session = await request('/auth/v1/token?grant_type=pkce', JSON.stringify({
          auth_code: code, code_verifier: pending.verifier,
        }))
        accessToken = session.access_token
        setRecoveryToken(accessToken)
        localStorage.removeItem(recoveryStorageKey)
        window.history.replaceState(null, '', resetPath)
      }
      await request('/auth/v1/user', JSON.stringify({ password }), accessToken, 'PUT')
      await fetch(endpoint + '/auth/v1/logout?scope=global', {
        method: 'POST', headers: { apikey: key ?? '', authorization: 'Bearer ' + accessToken },
      }).catch(() => undefined)
      setRecoveryToken('')
      setComplete(true)
      setMessage('Password updated. Sign in again with your new password.')
    } catch (error) {
      if (!reset && error instanceof Error && error.cause === 429) {
        setMessage('Supabase has reached its email sending limit. Wait before making another request. If a reset email already arrived, use that link.')
        return
      }
      setMessage(reset
        ? 'The password could not be updated. If the link expired, request a new one.'
        : 'The reset request could not be sent. Wait a moment, then try again.')
    } finally {
      setBusy(false)
    }
  }

  if (!endpoint || !key) return <p className="public-state">Password recovery is unavailable in this environment.</p>
  return <div className="application-flow">
    {message && <p className="public-state" role="status">{message}</p>}
    {!complete && !retry && <form onSubmit={submit}>
      {reset ? <>
        <label>New password<input name="password" type="password" minLength={8} autoComplete="new-password" required /></label>
        <label>Confirm new password<input name="confirm" type="password" minLength={8} autoComplete="new-password" required /></label>
      </> : <label>{member ? 'Verified school email' : 'Reviewer email'}<input name="email" type="email" autoComplete="email" required /></label>}
      <button className="public-button" disabled={busy}>{reset ? 'Update password' : 'Send reset link'}</button>
    </form>}
    {reset && !complete && <a href={member ? '#/recovery' : '/#reviewer-forgot'}>Request a new reset link</a>}
    <a href={member ? '#/account-sign-in' : '/#platform-review'}>{member ? 'Back to sign in' : 'Back to Platform Review'}</a>
  </div>
}

if (memberRecoveryCallback) window.history.replaceState(null, '', memberResetPath)
else if (recoveryCallback) window.history.replaceState(null, '', '/#reviewer-reset')
else if (recoveryQuery.get('enrollment-confirmed') === '1') {
  window.history.replaceState(null, '', '/#enrollment')
}

const invitationCallback = new URLSearchParams(window.location.search).get('staff-invite') === '1'
const invitationFragment = invitationCallback ? new URLSearchParams(window.location.hash.slice(1)) : null
let invitationToken = invitationFragment?.get('type') === 'invite' ? invitationFragment.get('access_token') : null
if (invitationCallback) {
  const redesigned = window.location.origin === redesignPreviewOrigin || recoveryQuery.get('ui-review') === '1'
  window.history.replaceState(null, '', redesigned ? '/?ui-review=1#/staff-invite' : '/#staff-invite')
}

export function StaffInvitation({ activationHref = '#enrollment' }: { activationHref?: string }) {
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [complete, setComplete] = useState(false)

  async function accept(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const password = String(form.get('password'))
    if (password !== form.get('confirm')) {
      setMessage('The passwords do not match.')
      return
    }
    if (!invitationToken) return
    setBusy(true)
    setMessage('')
    try {
      await request('/auth/v1/user', JSON.stringify({ password }), invitationToken, 'PUT')
      await request('/auth/v1/logout?scope=local', undefined, invitationToken).catch(() => undefined)
      invitationToken = null
      setComplete(true)
      setMessage('Password saved. Continue to activation using your invited email.')
    } catch {
      setMessage('Unable to set the password. Open the original invitation or contact your institution.')
    } finally {
      setBusy(false)
    }
  }

  return <div className="application-flow">
    {message && <p role="status">{message}</p>}
    {endpoint && key && invitationToken && !complete ? <form onSubmit={accept}>
      <label>New password<input name="password" type="password" minLength={8} autoComplete="new-password" required /></label>
      <label>Confirm password<input name="confirm" type="password" minLength={8} autoComplete="new-password" required /></label>
      <button className="public-button" disabled={busy}>Save password</button>
    </form> : <>
      {!complete && <p>Open the complete invitation link from your email to set your password.</p>}
      <a href={activationHref}>Continue to institution activation</a>
    </>}
  </div>
}
