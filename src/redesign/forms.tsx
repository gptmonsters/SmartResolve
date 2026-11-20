import { readComplaintFields } from './complaintFields'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Icon } from './components'
import { categories } from './model'

type Values = Record<string, string>
const institutionTypes = ['Primary school','Secondary school','College','Polytechnic','University']

function Field({ label, children, help }: { label: string; children: ReactNode; help?: string }) {
  return <label className="sr-field"><span>{label}</span>{children}{help && <small>{help}</small>}</label>
}

function FileThumbnail({ file }: { file: File }) {
  const image = file.type.startsWith('image/')
  const [url, setUrl] = useState('')
  useEffect(() => {
    if (!image) return
    const objectUrl = URL.createObjectURL(file)
    setUrl(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [file, image])
  return image && url ? <img className="sr-thumbnail" alt="" src={url} /> : <Icon name="file" />
}

export function Upload({ files, onChange, single = false }: { files: File[]; onChange: (files: File[]) => void; single?: boolean }) {
  const [error, setError] = useState('')
  const [progress, setProgress] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  async function add(incoming: FileList | null) {
    if (!incoming?.length) return
    const selected = Array.from(incoming)
    const combined = single ? selected : [...files, ...selected]
    if (combined.length > (single ? 1 : 5)) {
      setError(single ? 'Choose one evidence file.' : 'Choose up to five files in this demo.')
      return
    }
    if (selected.some(file => !['image/jpeg','image/png','image/webp','application/pdf'].includes(file.type) || file.size > 5 * 1024 * 1024)) {
      setError('Choose JPEG, PNG, WebP or PDF files up to 5 MB each in this demo.')
      return
    }
    setError('')
    setProgress(1)
    try {
      for (const [index, file] of selected.entries()) {
        await file.slice(0, 16).arrayBuffer()
        setProgress(Math.round((index + 1) / selected.length * 100))
      }
      onChange(combined)
    } catch {
      setError('One of these files could not be read.')
    } finally {
      setProgress(0)
    }
  }
  return <>
    <div className="sr-drop" onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); void add(event.dataTransfer.files) }}>
      <Icon name="upload" size={27} /><strong>Drop files here or browse</strong><p>JPEG, PNG, WebP, PDF · Preview limit 5 MB per file</p>
      <input ref={input} type="file" aria-label="Choose attachments" accept="image/jpeg,image/png,image/webp,application/pdf" multiple={!single}
        onChange={event => { void add(event.currentTarget.files); event.currentTarget.value = '' }} />
    </div>
    {progress > 0 && <progress aria-label="Reading files locally" max={100} value={progress} />}
    {error && <p className="sr-error" role="alert">{error}</p>}
    {files.map(file => <div className="sr-file" key={file.name + file.lastModified}>
      <FileThumbnail file={file} /><div><strong>{file.name}</strong><small>{Math.max(1, Math.round(file.size / 1024))} KB · Local preview</small></div>
      <button type="button" className="sr-icon" aria-label={'Remove ' + file.name} onClick={() => onChange(files.filter(item => item !== file))}><Icon name="close" size={17} /></button>
    </div>)}
  </>
}

export function Wizard({ kind, submitApplication, connectedComplaint, submitting = false }: { kind: 'complaint' | 'institution' | 'csv'; submitApplication?: (form: FormData) => Promise<void>; connectedComplaint?: { categories: { id: string; name: string }[]; submit: (form: FormData) => Promise<string> }; submitting?: boolean }) {
  const complaint = kind === 'complaint'
  const csv = kind === 'csv'
  const [customFields] = useState(() => complaint && !connectedComplaint ? readComplaintFields() : [])
  const steps = complaint ? (connectedComplaint ? ['Category','Details','Review'] : ['Category','Details','Attachments','Review']) : csv ? ['Select file','Validate','Review'] : submitApplication ? ['Institution','Evidence','Review'] : ['Institution','Representative','Evidence','Review']
  const [step, setStep] = useState(0)
  const [values, setValues] = useState<Values>({ priority: 'Normal', privacy: 'Identified' })
  const [files, setFiles] = useState<File[]>([])
  const [csvRows, setCsvRows] = useState<string[][]>([])
  const [error, setError] = useState('')
  const [complete, setComplete] = useState(false)
  const [trackingId, setTrackingId] = useState('')
  const [sendingComplaint, setSendingComplaint] = useState(false)
  const choices = connectedComplaint?.categories ?? categories.map(name => ({ id: name, name }))
  const [categoryQuery, setCategoryQuery] = useState('')
  const title = complaint ? 'Submit a complaint' : csv ? 'Import students' : 'Register an institution'
  const set = (name: string, value: string) => setValues(current => ({ ...current, [name]: value }))
  const current = steps[step]
  async function readCsv(file?: File) {
    setError('')
    setCsvRows([])
    if (!file) return
    if (!file.name.toLowerCase().endsWith('.csv') || file.size > 131072) {
      setError('Choose a CSV file up to 128 KB.')
      return
    }
    const [header, ...lines] = (await file.text()).replace(/^\uFEFF/, '').trim().split(/\r?\n/)
    if (header?.toLowerCase() !== 'full_name,email,matric') {
      setError('Use the header full_name,email,matric.')
      return
    }
    const rows = lines.filter(Boolean).map(line => line.split(',').map(value => value.trim()))
    const invalid = rows.findIndex(row => row.length !== 3 || !row[0] || !/^\S+@\S+\.\S+$/.test(row[1]) || !row[2])
    if (invalid >= 0 || !rows.length || new Set(rows.map(row => row[2]?.toLowerCase())).size !== rows.length) {
      setError(invalid >= 0 ? 'Check required fields on line ' + (invalid + 2) + '.' : 'Add student records with unique matric numbers.')
      return
    }
    setCsvRows(rows)
  }
  async function next(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (sendingComplaint || submitting) return
    if (complaint && step === 0 && !values.category) return setError('Choose a complaint category.')
    if (current === 'Institution' && (values.name.trim().length < 2 || values.location.trim().length < 2)) return setError('Enter an institution name and location with at least two characters each.')
    if (current === 'Evidence' && (!files.length || (submitApplication && !['application/pdf', 'image/png', 'image/jpeg'].includes(files[0].type)))) return setError('Choose your proof of authority.')
    if (csv && step === 0 && !csvRows.length) return setError('Upload and validate a CSV first.')
    setError('')
    if (connectedComplaint && current === 'Details' && (values.title.trim().length < 5 || values.description.trim().length < 20)) {
      setError('Add a title of at least five characters and a description of at least twenty characters.')
      return
    }
    if (connectedComplaint && current === 'Review') {
      const form = new FormData()
      form.set('categoryId', values.category)
      form.set('title', values.title.trim())
      form.set('description', values.description.trim())
      form.set('privacy', values.privacy.toLowerCase())
      setSendingComplaint(true)
      try { setTrackingId(await connectedComplaint.submit(form)) }
      catch { setError('Submission could not be confirmed. Contact your institution before sending the same complaint again.') }
      finally { setSendingComplaint(false) }
      return
    }
    if (submitApplication && step === steps.length - 1) {
      const form = new FormData()
      form.set('name', values.name.trim())
      form.set('location', values.location.trim())
      form.set('type', values.type.split(' ')[0].toLowerCase())
      form.set('evidence', files[0])
      void submitApplication(form)
    } else if (step === steps.length - 1) setComplete(true)
    else setStep(step + 1)
  }
  if (trackingId) return <section className="sr-panel sr-wizard sr-result">
    <span className="sr-feature-icon"><Icon name="check" /></span><h2>Complaint submitted</h2>
    <p role="status">Tracking ID <strong>{trackingId}</strong></p>
    <button type="button" className="sr-button sr-secondary" onClick={() => {
      setTrackingId(''); setValues({ priority: 'Normal', privacy: 'Identified' }); setCategoryQuery(''); setStep(0)
    }}>Submit another complaint</button>
  </section>
  if (complete) return <section className="sr-panel sr-wizard sr-result">
    <span className="sr-feature-icon"><Icon name="check" /></span><h2>Preview complete</h2>
    <p>{complaint ? 'Example tracking ID: SR-NBU-2026-000129. ' : ''}This demonstration did not create a real record or send any files.</p>
    <button className="sr-button sr-secondary" onClick={() => setComplete(false)}>Back to review</button>
  </section>
  return <section className="sr-panel sr-wizard">
    <div className="sr-panel-head"><div><h2>{title}</h2><p>Step {step + 1} of {steps.length}</p></div>{!connectedComplaint && !submitApplication && <span className="sr-demo-chip">UI demonstration</span>}</div>
    <ol className="sr-steps">{steps.map((name, index) => <li key={name} aria-current={step === index ? 'step' : undefined} data-done={index < step}>
      <span>{index < step ? <Icon name="check" size={14} /> : index + 1}</span>{name}</li>)}</ol>
    <form key={current} className="sr-form" onSubmit={next}>
      {current === 'Category' && <>
        <Field label="Find a category"><input type="search" placeholder="Search categories" value={categoryQuery} onChange={e => setCategoryQuery(e.target.value)} /></Field>
        <fieldset><legend>Complaint category</legend><div className="sr-choice-grid">{choices.filter(category => category.name.toLowerCase().includes(categoryQuery.toLowerCase())).map(category =>
          <label className="sr-choice" key={category.id}><input type="radio" name="category" checked={values.category === category.id} onChange={() => set('category', category.id)} />{category.name}</label>)}</div></fieldset>
      </>}
      {current === 'Details' && <>
        <Field label="Complaint title"><input required minLength={5} maxLength={150} value={values.title ?? ''} onChange={e => set('title', e.target.value)} /></Field>
        <Field label="Detailed description"><textarea required minLength={20} maxLength={5000} rows={5} value={values.description ?? ''} onChange={e => set('description', e.target.value)} /></Field>
        {!connectedComplaint && <div className="sr-form-grid">
          <Field label="Related unit"><select value={values.unit ?? ''} onChange={e => set('unit', e.target.value)}><option value="">Select a unit</option><option>Computer Science</option><option>Student Affairs</option><option>Facilities</option></select></Field>
          <Field label="Suggested priority"><select value={values.priority} onChange={e => set('priority', e.target.value)}><option>Normal</option><option>Urgent</option></select></Field>
        </div>}
        {customFields.map(field => <Field key={field.id} label={field.label}>
          {field.type === 'textarea'
            ? <textarea required={field.required} rows={3} maxLength={1000} value={values['custom-' + field.id] ?? ''} onChange={e => set('custom-' + field.id, e.target.value)} />
            : <input required={field.required} maxLength={200} value={values['custom-' + field.id] ?? ''} onChange={e => set('custom-' + field.id, e.target.value)} />}
        </Field>)}
        <fieldset><legend>Identity visibility</legend><div className="sr-choice-grid">{['Identified','Confidential'].map(privacy =>
          <label className="sr-choice" key={privacy}><input type="radio" name="privacy" checked={values.privacy === privacy} onChange={() => set('privacy', privacy)} />{privacy}</label>)}</div>
          <p className="sr-muted">Confidential complaints restrict identity access to specifically authorized reviewers.</p></fieldset>
      </>}
      {current === 'Institution' && <>
        <Field label="Institution name"><input required value={values.name ?? ''} onChange={e => set('name', e.target.value)} /></Field>
        <Field label="Institution type"><select required value={values.type ?? ''} onChange={e => set('type', e.target.value)}><option value="">Select institution type</option>{institutionTypes.map(type => <option key={type}>{type}</option>)}</select></Field>
        <Field label="Location"><input required value={values.location ?? ''} onChange={e => set('location', e.target.value)} /></Field>
      </>}
      {current === 'Representative' && <>
        <Field label="Representative name"><input required value={values.representative ?? ''} onChange={e => set('representative', e.target.value)} /></Field>
        <Field label="Position"><input required value={values.position ?? ''} onChange={e => set('position', e.target.value)} /></Field>
        <Field label="Official contact email"><input type="email" required value={values.email ?? ''} onChange={e => set('email', e.target.value)} /></Field>
        <Field label="Contact phone"><input type="tel" value={values.phone ?? ''} onChange={e => set('phone', e.target.value)} /></Field>
      </>}
      {(current === 'Evidence' || current === 'Attachments') && <>
        <p className="sr-muted">{complaint ? 'Optional evidence is held in this tab for preview.' : 'Attach proof that you are authorized to represent this institution.'}</p>
        <Upload files={files} onChange={setFiles} single={!complaint} />
      </>}
      {current === 'Select file' && <Field label="Student CSV" help="Use the columns full_name,email,matric."><input type="file" accept=".csv,text/csv" onChange={e => void readCsv(e.target.files?.[0])} /></Field>}
      {current === 'Validate' && <><p>{csvRows.length} valid student records</p><ul>{csvRows.slice(0, 10).map((row,index) => <li key={index}>{row[0]} · {row[2]}</li>)}</ul></>}
      {current === 'Review' && <>
        {csv ? <p>{csvRows.length} student records ready to review.</p> : <dl className="sr-review">{Object.entries(values).filter(([name,value]) => value && (connectedComplaint ? name !== 'priority' : (complaint || !['priority','privacy'].includes(name)))).map(([key,value]) => <div key={key}><dt>{customFields.find(field => 'custom-' + field.id === key)?.label ?? key}</dt><dd>{connectedComplaint && key === 'category' ? choices.find(category => category.id === value)?.name : value}</dd></div>)}</dl>}
        {files.length > 0 && <p>Local files: {files.map(file => file.name).join(', ')}</p>}
        <p className="sr-notice">{submitApplication || connectedComplaint ? 'Review your entries before sending them to SmartResolve.' : 'Review your entries. This preview does not submit information to SmartResolve.'}</p>
      </>}
      {error && <p role="alert" className="sr-error">{error}</p>}
      <div className="sr-form-actions">
        {step > 0 && <button type="button" className="sr-button sr-secondary" disabled={sendingComplaint} onClick={() => { setStep(step - 1); setError('') }}><Icon name="back" size={17} />Back</button>}
        <button type="submit" className="sr-button sr-primary" disabled={submitting || sendingComplaint}>{step === steps.length - 1 ? (connectedComplaint ? 'Submit complaint' : submitApplication ? 'Submit application' : 'Finish demo review') : 'Continue'}<Icon name={step === steps.length - 1 ? 'check' : 'arrow'} size={17} /></button>
      </div>
    </form>
  </section>
}

const fieldOptions: Record<string, string[]> = {
  Role: ['Complaints Officer', 'Institution Admin'],
  'Unit type': ['Faculty', 'Department', 'Programme', 'Level', 'School', 'Section', 'Class', 'Other'],
  'Sensitive routing': ['Standard routing', 'Restricted routing'],
  Status: ['In progress', 'Awaiting information'],
  'Rating (1–5)': ['1', '2', '3', '4', '5'],
}

export function DemoForm({ fields, button = 'Review changes', onReview }: { fields: string[]; button?: string; onReview: () => void }) {
  const [error, setError] = useState('')
  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    if (values.has('Confirm password') && values.get('New password') !== values.get('Confirm password')) {
      setError('The passwords must match.')
      return
    }
    setError('')
    onReview()
  }
  return <form className="sr-form" onSubmit={review}>
    {fields.map(label => <Field label={label} key={label}>{fieldOptions[label]
      ? <select name={label} required defaultValue=""><option value="">Select an option</option>{fieldOptions[label].map(value => <option key={value}>{value}</option>)}</select>
      : /reason|description|message|note|feedback/i.test(label)
        ? <textarea name={label} rows={4} required />
        : <input name={label} required minLength={/new password|confirm password/i.test(label) ? 8 : undefined} type={/email/i.test(label) ? 'email' : /password/i.test(label) ? 'password' : /date/i.test(label) ? 'date' : 'text'} />}</Field>)}
    {error && <p role="alert" className="sr-error">{error}</p>}
    <button className="sr-button sr-primary">{button}</button>
  </form>
}
