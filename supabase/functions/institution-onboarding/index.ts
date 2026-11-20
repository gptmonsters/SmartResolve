const supabaseUrl = Deno.env.get('SUPABASE_URL')
const publicKey = Deno.env.get('SUPABASE_ANON_KEY')
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
const allowedOrigins = new Set((Deno.env.get('SMARTRESOLVE_WEB_ORIGINS') ?? '').split(',').map(origin => origin.trim()).filter(Boolean))

// Development preview only. Additional origins require explicit environment configuration.
allowedOrigins.add('https://smart-resolve-git-w4-institution-on-dff671-uknow-users-projects.vercel.app')

allowedOrigins.add('https://smart-resolve-git-w5-institution-ma-8ce91f-uknow-users-projects.vercel.app')

allowedOrigins.add('https://smart-resolve-git-phase-a-ui-redesign-uknow-users-projects.vercel.app')

// Existing public URL for this development project.
allowedOrigins.add('https://smart-resolve-omega.vercel.app')

const maxEvidenceBytes = 5 * 1024 * 1024
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const contentLimits = { name: 200, type: 30, location: 300, reason: 4000 } as const

class RequestError extends Error {
  constructor(readonly status: number, message: string) { super(message) }
}

function field(form: FormData, name: keyof typeof contentLimits): string {
  const value = form.get(name)
  if (typeof value !== 'string' || !value.trim() || value.trim().length > contentLimits[name]) {
    throw new RequestError(400, 'Check the application or decision fields.')
  }
  return value.trim()
}

function id(form: FormData, name: string): string {
  const value = form.get(name)
  if (typeof value !== 'string' || !uuid.test(value)) throw new RequestError(400, 'Invalid reference.')
  return value
}

async function boundedForm(request: Request, limit = maxEvidenceBytes + 64 * 1024): Promise<FormData> {
  if (!request.body) throw new RequestError(400, 'Request body required.')
  const reader = request.body.getReader()
  const chunks: Uint8Array<ArrayBuffer>[] = []
  let size = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > limit) {
        await reader.cancel()
        throw new RequestError(413, 'The request is too large.')
      }
      chunks.push(new Uint8Array(value))
    }
    return await new Response(new Blob(chunks), {
      headers: { 'content-type': request.headers.get('content-type') ?? '' },
    }).formData()
  } catch (error) {
    if (error instanceof RequestError) throw error
    throw new RequestError(400, 'Invalid form data.')
  } finally {
    reader.releaseLock()
  }
}

async function uploadEvidence(form: FormData, userId: string): Promise<string> {
  const file = form.get('evidence')
  if (!(file instanceof File) || file.size < 8 || file.size > maxEvidenceBytes) {
    throw new RequestError(400, 'Attach evidence up to 5 MB.')
  }
  const bytes = new Uint8Array(await file.slice(0, 8).arrayBuffer())
  const matches = (magic: number[]) => magic.every((byte, index) => bytes[index] === byte)
  const type = matches([0x25,0x50,0x44,0x46,0x2d]) ? { mime: 'application/pdf', ext: 'pdf' }
    : matches([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]) ? { mime: 'image/png', ext: 'png' }
    : matches([0xff,0xd8,0xff]) ? { mime: 'image/jpeg', ext: 'jpg' } : null
  if (!type) throw new RequestError(400, 'Attach a PDF, JPEG, or PNG file.')
  const path = userId + '/' + crypto.randomUUID() + '.' + type.ext
  const response = await service('/storage/v1/object/institution-evidence/' + path, {
    method: 'POST',
    headers: { 'content-type': type.mime },
    body: file,
  })
  if (!response.ok) throw new RequestError(502, 'Unable to store evidence.')
  return path
}

function service(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers)
  headers.set('apikey', serviceKey!)
  headers.set('authorization', 'Bearer ' + serviceKey)
  return fetch(supabaseUrl + path, { ...init, headers })
}

async function rows(table: string, parameters: Record<string, string>) {
  const response = await service('/rest/v1/' + table + '?' + new URLSearchParams(parameters))
  if (!response.ok) throw new RequestError(502, 'Unable to load records.')
  return response.json()
}

async function requireActiveReviewer(userId: string) {
  const reviewers = await rows('platform_reviewers', { select: 'auth_user_id', auth_user_id: 'eq.' + userId, active: 'eq.true' })
  if (reviewers.length !== 1) throw new RequestError(403, 'Platform reviewer access is required.')
}

async function requireReviewer(userId: string, token: string) {
  requireMfa(token)
  await requireActiveReviewer(userId)
}

async function rpc(name: string, body: Record<string, unknown>) {
  const response = await service('/rest/v1/rpc/' + name, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!response.ok) {
    const error = await response.json().catch(() => ({}))
    if (error.code === '42501') throw new RequestError(403, 'This operation is unavailable for your account.')
    if (error.code === '23505') throw new RequestError(409, 'This application, appeal, or institution code is already in use.')
    if (['23514', '23502', '22023'].includes(error.code)) throw new RequestError(400, 'The request is invalid for the current status.')
    throw new RequestError(502, 'Unable to complete the operation.')
  }
  return response.status === 204 ? null : response.json()
}

function requireMfa(token: string) {
  try {
    const payload = token.split('.')[1].replaceAll('-', '+').replaceAll('_', '/')
    if (JSON.parse(atob(payload)).aal === 'aal2') return
  } catch { /* Only a validated Auth bearer reaches this check. */ }
  throw new RequestError(403, 'Complete multi-factor authentication first.')
}

async function signInInstitution(form: FormData) {
  const code = form.get('schoolCode')
  const identifier = form.get('identifier')
  const password = form.get('password')
  const role = form.get('kind')
  const rejected = () => new RequestError(401, 'Check your school code, credentials and account activation.')
  if (typeof code !== 'string' || !/^[A-Za-z0-9]{2,16}$/.test(code.trim()) ||
      typeof identifier !== 'string' || !identifier.trim() || identifier.length > 254 ||
      typeof password !== 'string' || !password || password.length > 1024 ||
      (role !== 'student' && role !== 'staff')) throw rejected()

  const account = await rpc('resolve_institution_login', {
    p_school_code: code, p_identifier: identifier, p_student: role === 'student',
  })
  const match = account.length === 1 ? account[0] : null
  if (!match) throw rejected()

  const login = await fetch(supabaseUrl + '/auth/v1/token?grant_type=password', {
    method: 'POST',
    headers: { apikey: publicKey!, 'content-type': 'application/json' },
    body: JSON.stringify({ email: match.email, password }),
  })
  if (!login.ok) throw rejected()
  const session = await login.json()
  if (session.user?.id !== match.auth_user_id || !session.access_token) throw rejected()
  return { access_token: session.access_token, role: match.role }
}

Deno.serve(async request => {
  const origin = request.headers.get('origin')
  const headers = new Headers({ vary: 'Origin', 'cache-control': 'no-store' })
  if (origin && allowedOrigins.has(origin)) {
    headers.set('access-control-allow-origin', origin)
    headers.set('access-control-allow-methods', 'POST, OPTIONS')
    headers.set('access-control-allow-headers', 'authorization, apikey, content-type, x-client-info')
  }
  const result = (body: unknown, status = 200) => Response.json(body, { status, headers })
  if (origin && !allowedOrigins.has(origin)) return result({ error: 'Origin not allowed.' }, 403)
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers })
  if (request.method !== 'POST') return result({ error: 'Use POST.' }, 405)
  if (!supabaseUrl || !publicKey || !serviceKey) return result({ error: 'Onboarding is unavailable.' }, 503)

  try {
    const token = request.headers.get('authorization')?.match(/^Bearer ([^ ]+)$/i)?.[1]
    if (!token) {
      if (request.headers.get('content-type')?.startsWith('multipart/form-data')) {
        const form = await boundedForm(request, 8192)
        if (form.get('action') === 'institution-sign-in') return result(await signInInstitution(form))
      }
      throw new RequestError(401, 'Sign in first.')
    }
    const auth = await fetch(supabaseUrl + '/auth/v1/user', {
      headers: { apikey: publicKey, authorization: 'Bearer ' + token },
    })
    if (!auth.ok) throw new RequestError(401, 'Sign in again.')
    const user = await auth.json()
    if (!uuid.test(user.id) || !user.email_confirmed_at) throw new RequestError(403, 'Verify your email first.')
    const form = await boundedForm(request)
    switch (form.get('action')) {
      case 'student-complaints':
      case 'student-complaint-categories':
      case 'submit-complaint':
      case 'institution-complaints': {
        const action = form.get('action')
        const review = action === 'institution-complaints'
        if (review) requireMfa(token)
        const accounts = await rows('institution_accounts', {
          select: 'id,institution_id,institutions!inner(active)',
          auth_user_id: 'eq.' + user.id,
          active: 'eq.true',
          role: review ? 'in.(admin,first_admin)' : 'eq.student',
          'institutions.active': 'eq.true',
          limit: '2',
        })
        if (accounts.length !== 1) throw new RequestError(403, 'Complaint access is unavailable.')
        const actor = accounts[0]
        const scope = { institution_id: 'eq.' + actor.institution_id }
        if (review) {
          const permissions = await rows('institution_account_permissions', {
            ...scope, select: 'permission_code', account_id: 'eq.' + actor.id,
            permission_code: 'eq.review_complaints', limit: '1',
          })
          if (permissions.length !== 1) throw new RequestError(403, 'Complaint review access is required.')
          return result({ complaints: await rows('complaints', {
            ...scope, select: 'id,tracking_id,title,status,confidential,created_at,complaint_categories(name)',
            order: 'created_at.desc,id.desc', limit: '50',
          }) })
        }
        if (action === 'student-complaints') {
          const query = new URLSearchParams({
            ...scope, select: 'id,tracking_id,title,status,confidential,created_at,complaint_categories(name)',
            order: 'created_at.desc,id.desc', limit: '50',
          })
          const response = await fetch(supabaseUrl + '/rest/v1/complaints?' + query, {
            headers: { apikey: publicKey!, authorization: 'Bearer ' + token },
          })
          if (!response.ok) throw new RequestError(502, 'Could not load complaints.')
          return result({ complaints: await response.json() })
        }
        if (action === 'student-complaint-categories') {
          return result({ categories: await rows('complaint_categories', {
            ...scope, select: 'id,name', active: 'eq.true', order: 'name.asc',
          }) })
        }
        const title = form.get('title')
        const description = form.get('description')
        const privacy = form.get('privacy')
        if (typeof title !== 'string' || title.trim().length < 5 || title.trim().length > 150 ||
            typeof description !== 'string' || description.trim().length < 20 || description.trim().length > 5000 ||
            (privacy !== 'identified' && privacy !== 'confidential')) {
          throw new RequestError(400, 'Check the complaint title, description and privacy setting.')
        }
        const complaint = await rpc('create_complaint_foundation', {
          p_actor_account_id: actor.id, p_institution_id: actor.institution_id,
          p_category_id: id(form, 'categoryId'), p_title: title, p_description: description,
          p_confidential: privacy === 'confidential',
        })
        const saved = Array.isArray(complaint) ? complaint[0] : complaint
        if (typeof saved?.tracking_id !== 'string') throw new RequestError(502, 'Missing complaint reference.')
        return result({ trackingId: saved.tracking_id }, 201)
      }
      case 'management': {
        requireMfa(token)
        const actor = await rpc('institution_account_manager', { p_user_id: user.id })
        const scope = { institution_id: 'eq.' + actor.institution_id, limit: '100' }
        const [enrollments, units, categories, permissions] = await Promise.all([
          rows('institution_enrollments', { ...scope, select: 'id,full_name,email,matric,role,account_id,activated_at,expires_at', order: 'created_at.desc' }),
          rows('organization_units', { ...scope, select: 'id,name,unit_type', archived_at: 'is.null', order: 'name.asc' }),
          rows('complaint_categories', { ...scope, select: 'id,name', active: 'eq.true', order: 'name.asc' }),
          actor.role === 'first_admin'
            ? rows('institution_account_permissions', { ...scope, select: 'account_id,permission_code' })
            : [],
        ])
        return result({ role: actor.role, enrollments, units, categories, permissions })
      }
      case 'provision': {
        requireMfa(token)
        const entries = form.get('entries')
        if (typeof entries !== 'string' || entries.length > 120000) throw new RequestError(400, 'Invalid enrollment batch.')
        let parsed: unknown
        try { parsed = JSON.parse(entries) } catch { throw new RequestError(400, 'Invalid enrollment batch.') }
        if (!Array.isArray(parsed) || parsed.length < 1 || parsed.length > 100) throw new RequestError(400, 'Provide between 1 and 100 records.')
        return result({ count: await rpc('provision_institution_enrollments', { p_user_id: user.id, p_entries: parsed }) }, 201)
      }
      case 'update-enrollment':
      case 'renew-enrollment': {
        requireMfa(token)
        const update = form.get('action') === 'update-enrollment'
        const name = update ? field(form, 'name') : null
        const email = update ? form.get('email') : null
        if (update && (typeof email !== 'string' || email.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim()))) {
          throw new RequestError(400, 'Provide a valid account email.')
        }
        return result({ updated: await rpc('update_pending_institution_enrollment', {
          p_user_id: user.id, p_enrollment_id: id(form, 'enrollmentId'),
          p_full_name: name, p_email: email, p_renew: !update,
        }) })
      }
      case 'invite-staff': {
        requireMfa(token)
        const email = await rpc('prepare_staff_invitation', {
          p_user_id: user.id, p_enrollment_id: id(form, 'enrollmentId'),
        })
        const inviteRedirect = 'https://smart-resolve-omega.vercel.app/?staff-invite=1'
        const invitation = await service('/auth/v1/invite?redirect_to=' + encodeURIComponent(inviteRedirect), {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ email }),
        })
        if (!invitation.ok) {
          const failure = await invitation.json().catch(() => ({}))
          if (failure.error_code === 'email_exists' || failure.error_code === 'user_already_exists') {
            throw new RequestError(409, 'This email already has an account. Ask the recipient to sign in on the activation page.')
          }
          if (invitation.status === 429) throw new RequestError(429, 'Email sending is temporarily limited.')
          throw new RequestError(502, 'The invitation could not be sent.')
        }
        return result({ sent: true })
      }
      case 'activate-enrollment': {
        const matric = form.get('matric')
        const schoolCode = form.get('schoolCode')
        if (typeof schoolCode !== 'string' || !/^[A-Za-z0-9]{2,16}$/.test(schoolCode.trim()) ||
            (matric !== null && typeof matric !== 'string')) throw new RequestError(400, 'Check your school code and matric number.')
        let verified = false
        try { requireMfa(token); verified = true } catch (error) { if (!(error instanceof RequestError)) throw error }
        return result({ id: await rpc('activate_institution_enrollment', {
          p_user_id: user.id, p_school_code: schoolCode, p_matric: matric, p_mfa_verified: verified,
        }) })
      }
      case 'create-unit': {
        requireMfa(token)
        const parent = form.get('parentId')
        return result({ id: await rpc('create_institution_unit', {
          p_user_id: user.id, p_parent_id: parent ? id(form, 'parentId') : null, p_name: field(form, 'name'), p_type: field(form, 'type'),
        }) }, 201)
      }
      case 'create-category':
        requireMfa(token)
        return result({ id: await rpc('create_institution_category', {
          p_user_id: user.id, p_name: field(form, 'name'),
        }) }, 201)
      case 'remove-category': {
        requireMfa(token)
        const actor = await rpc('institution_account_manager', { p_user_id: user.id })
        const filters = new URLSearchParams({
          id: 'eq.' + id(form, 'categoryId'),
          institution_id: 'eq.' + actor.institution_id,
          active: 'eq.true',
          select: 'id',
        })
        const response = await service('/rest/v1/complaint_categories?' + filters, {
          method: 'PATCH',
          headers: { 'content-type': 'application/json', prefer: 'return=representation' },
          body: JSON.stringify({ active: false }),
        })
        if (!response.ok) throw new RequestError(502, 'Unable to remove the category.')
        const changed = await response.json()
        if (changed.length !== 1) throw new RequestError(404, 'Active category unavailable.')
        return result({ removed: true })
      }
      case 'account-permission': {
        requireMfa(token)
        const permission = form.get('permission')
        const enabled = form.get('enabled')
        if (typeof permission !== 'string' || !['true','false'].includes(String(enabled))) throw new RequestError(400, 'Check the permission change.')
        return result({ updated: await rpc('set_institution_account_permission', {
          p_user_id: user.id, p_target_account_id: id(form, 'accountId'), p_permission_code: permission, p_enabled: enabled === 'true',
        }) })
      }
      case 'status':
        return result({ applications: await rows('institution_applications', {
          select: 'id,name,status,institution_id,created_at,institutions(code,active,institution_suspension_notices(id,reason,effective_at,applied_at,cancelled_at)),institution_admin_activations(consumed_at)', applicant_id: 'eq.' + user.id,
          order: 'created_at.desc', limit: '50',
        }) })
      case 'reviewer-access':
        await requireActiveReviewer(user.id)
        return result({ allowed: true })
      case 'applications':
        await requireReviewer(user.id, token)
        return result({ applications: await rows('institution_applications', {
          select: 'id,name,institution_type,location,contact_email,status,institution_id,created_at',
          order: 'created_at.desc', limit: '50',
        }) })
      case 'directory':
        await requireReviewer(user.id, token)
        return result({ institutions: await rows('institutions', {
          select: 'id,code,name,active,created_at,institution_suspension_notices(id,reason,effective_at,applied_at,cancelled_at),institution_appeals(id,reason,created_at)', order: 'created_at.desc', limit: '50',
        }) })
      case 'evidence': {
        await requireReviewer(user.id, token)
        const applications = await rows('institution_applications', {
          select: 'evidence_path', id: 'eq.' + id(form, 'applicationId'),
        })
        if (applications.length !== 1) throw new RequestError(404, 'Application unavailable.')
        const path = String(applications[0].evidence_path).split('/').map(encodeURIComponent).join('/')
        const signed = await service('/storage/v1/object/sign/institution-evidence/' + path, {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ expiresIn: 60 }),
        })
        if (!signed.ok) throw new RequestError(502, 'Unable to load evidence.')
        const { signedURL } = await signed.json()
        return result({ url: supabaseUrl + '/storage/v1' + signedURL })
      }
      case 'apply': {
        const name = field(form, 'name')
        const type = field(form, 'type')
        const location = field(form, 'location')
        if (!['primary', 'secondary', 'college', 'polytechnic', 'university'].includes(type) || name.length < 2 || location.length < 2) {
          throw new RequestError(400, 'Check the institution name, type and location.')
        }
        const pending = await rows('institution_applications', {
          select: 'id', applicant_id: 'eq.' + user.id, status: 'eq.pending', limit: '1',
        })
        if (pending.length) throw new RequestError(409, 'A pending application already exists.')
        const path = await uploadEvidence(form, user.id)
        return result({ id: await rpc('submit_institution_application', {
          p_applicant_id: user.id, p_name: name, p_type: type, p_location: location, p_evidence_path: path,
        }) }, 201)
      }
      case 'activate':
        requireMfa(token)
        return result({ id: await rpc('activate_first_institution_admin', {
          p_applicant_id: user.id, p_application_id: id(form, 'applicationId'),
        }) })
      case 'review': {
        requireMfa(token)
        const decision = form.get('decision')
        if (decision !== 'approve' && decision !== 'reject') throw new RequestError(400, 'Select a review decision.')
        return result({ id: await rpc('review_institution_application', {
          p_reviewer_id: user.id, p_application_id: id(form, 'applicationId'), p_approve: decision === 'approve',
          p_reason: field(form, 'reason'),
        }) })
      }
      case 'schedule-suspension': {
        requireMfa(token)
        const when = form.get('effectiveAt')
        if (typeof when !== 'string' || !Number.isFinite(Date.parse(when))) throw new RequestError(400, 'Choose an effective time.')
        return result({ id: await rpc('plan_institution_suspension', {
          p_reviewer_id: user.id, p_institution_id: id(form, 'institutionId'),
          p_reason: field(form, 'reason'), p_effective_at: when,
        }) })
      }
      case 'cancel-suspension':
        requireMfa(token)
        return result({ id: await rpc('cancel_institution_suspension', {
          p_reviewer_id: user.id, p_institution_id: id(form, 'institutionId'),
        }) })
      case 'suspend':
      case 'reactivate':
        requireMfa(token)
        return result({ id: await rpc('set_institution_suspension', {
          p_reviewer_id: user.id, p_institution_id: id(form, 'institutionId'),
          p_suspend: form.get('action') === 'suspend', p_reason: field(form, 'reason'),
        }) })
      case 'appeal':
        requireMfa(token)
        return result({ id: await rpc('submit_institution_appeal', {
          p_applicant_id: user.id, p_institution_id: id(form, 'institutionId'), p_reason: field(form, 'reason'),
        }) })
      default:
        return result({ error: 'Unknown onboarding action.' }, 400)
    }
  } catch (error) {
    if (error instanceof RequestError) return result({ error: error.message }, error.status)
    return result({ error: 'Onboarding is temporarily unavailable.' }, 502)
  }
})
