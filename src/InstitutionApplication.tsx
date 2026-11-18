import { useState } from 'react'
import type { FormEvent } from 'react'

const env = (import.meta as ImportMeta & { env: Record<string, string | undefined> }).env
const endpoint = env.VITE_SUPABASE_URL?.replace(/\/$/, '')
const key = env.VITE_SUPABASE_PUBLISHABLE_KEY

type Application = { id: string; name: string; status: 'pending' | 'approved' | 'rejected' }
const types = [['primary','Primary school'],['secondary','Secondary school'],['college','College'],['polytechnic','Polytechnic'],['university','University']]

async function request(path: string, body: BodyInit, token?: string) {
  const headers = new Headers({ apikey: key ?? '' })
  if (token) headers.set('authorization', 'Bearer ' + token)
  if (typeof body === 'string') headers.set('content-type', 'application/json')
  const response = await fetch(endpoint + path, { method: 'POST', headers, body })
  if (!response.ok) throw new Error('Request failed')
  return response.json()
}

async function applicationRequest(action: string, token: string, form = new FormData()) {
  form.set('action', action)
  return request('/functions/v1/institution-onboarding', form, token)
}

export function InstitutionApplication() {
  const [token, setToken] = useState('')
  const [applications, setApplications] = useState<Application[]>([])
  const [creatingAccount, setCreatingAccount] = useState(false)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')

  async function authenticate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setBusy(true)
    setStatus('')
    try {
      const login = { email: String(form.get('email')).trim(), password: String(form.get('password')) }
      if (creatingAccount) {
        await request('/auth/v1/signup?redirect_to=' + encodeURIComponent(window.location.origin + '/#institutions'), JSON.stringify(login))
        setStatus('Check your email for a confirmation link, then return here to sign in.')
        setCreatingAccount(false)
        return
      }
      const session = await request('/auth/v1/token?grant_type=password', JSON.stringify(login))
      setToken(session.access_token)
      try {
        const data = await applicationRequest('status', session.access_token)
        setApplications(data.applications)
      } catch {
        setStatus('Signed in, but application status could not be loaded. Try signing in again.')
      }
    } catch {
      setStatus(creatingAccount ? 'Account creation could not be completed.' : 'Sign-in could not be completed. Check your email verification and password.')
    } finally {
      setBusy(false)
    }
  }

  async function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const target = event.currentTarget
    const form = new FormData(target)
    setBusy(true)
    setStatus('')
    try {
      const result = await applicationRequest('apply', token, form)
      setApplications(items => [{ id: result.id, name: String(form.get('name')).trim(), status: 'pending' }, ...items])
      target.reset()
      setStatus('Application received.')
    } catch {
      setStatus('The application could not be submitted. Check your sign-in and evidence file.')
    } finally {
      setBusy(false)
    }
  }

  if (!endpoint || !key) return <p className="public-state">Applications are unavailable in this environment.</p>

  return <div className="application-flow">
    {status && <p className="public-state" role="status">{status}</p>}
    {!token ? <>
      <h2>{creatingAccount ? 'Create an applicant account' : 'Sign in as an applicant'}</h2>
      <form onSubmit={authenticate} key={String(creatingAccount)}>
        <label>Official contact email<input name="email" type="email" autoComplete="email" required /></label>
        <label>Password<input name="password" type="password" autoComplete={creatingAccount ? 'new-password' : 'current-password'} minLength={8} required /></label>
        <button className="public-button" disabled={busy}>{creatingAccount ? 'Create account' : 'Sign in'}</button>
      </form>
      <button type="button" className="link" disabled={busy} onClick={() => {
        setStatus('')
        setCreatingAccount(value => !value)
      }}>{creatingAccount ? 'I already have an applicant account' : 'Create an applicant account'}</button>
    </> : <>
      <button type="button" className="link" disabled={busy} onClick={() => {
        setToken('')
        setApplications([])
        setStatus('')
      }}>Clear local session</button>
      {applications.length > 0 && <section>
        <h2>Your applications</h2>
        <ul>{applications.map(item => <li key={item.id}>{item.name} · {item.status}</li>)}</ul>
      </section>}
      {!applications.some(item => item.status === 'pending') && <form onSubmit={apply}>
        <label>Institution name<input name="name" minLength={2} maxLength={200} required /></label>
        <label>Institution type<select name="type" required>{types.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <label>Location<input name="location" minLength={2} maxLength={300} required /></label>
        <label>Proof of authority<input name="evidence" type="file" accept="application/pdf,image/png,image/jpeg" required /></label>
        <small>PDF, PNG, or JPEG, up to 5 MB.</small>
        <button className="public-button" disabled={busy}>Submit application</button>
      </form>}
    </>}
  </div>
}
