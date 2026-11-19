import { useState } from 'react'
import { Dialog, Empty, Icon } from './components'

type Evidence = { title: string; path: string; type: 'Image' | 'PDF' }

const sampleEvidence: Record<string, Evidence[]> = {
  'APP-021': [
    { title: 'Authorization letter', path: '/demo-evidence/authorization-letter.svg', type: 'Image' },
    { title: 'Institutional verification record', path: '/demo-evidence/verification-record.pdf', type: 'PDF' },
  ],
}

export function EvidenceViewer({ applicationId }: { applicationId: string }) {
  const [active, setActive] = useState<Evidence | null>(null)
  const files = sampleEvidence[applicationId] ?? []
  return <section className="sr-panel sr-section">
    <h2>Verification evidence</h2>
    {files.length ? <ul className="sr-evidence-list">
      {files.map(file => <li key={file.path}>
        <Icon name="file" size={21} />
        <div><strong>{file.title}</strong><small>Sample {file.type}</small></div>
        <button type="button" className="sr-button sr-secondary" aria-label={'Preview ' + file.title} onClick={() => setActive(file)}>Preview</button>
      </li>)}
    </ul> : <Empty title="No evidence attached" text="This sample application has no documents to preview." />}
    {active && <Dialog title={active.title} onClose={() => setActive(null)}>
      <p>Fictional document for demonstration.</p>
      {active.type === 'Image'
        ? <img className="sr-evidence-preview" src={active.path} alt="Sample authorization letter from Westfield Polytechnic, reference APP-021" />
        : <object className="sr-evidence-preview sr-evidence-pdf" data={active.path} type="application/pdf" aria-label={active.title}>
          <p>Use the download link to open this PDF on your device.</p>
        </object>}
      <a className="sr-button sr-secondary" href={active.path} download><Icon name="download" size={16} />Download sample {active.type}</a>
    </Dialog>}
  </section>
}
