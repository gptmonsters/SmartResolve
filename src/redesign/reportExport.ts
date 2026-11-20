import type { RecordItem } from './model'

export type ReportFormat = 'CSV' | 'PDF'

const columns = ['Reference', 'Title', 'Category', 'Status', 'Updated']
const recordValues = (row: RecordItem) => [row.id, row.title, row.category, row.status, row.date]

function csvCell(value: string) {
  const safe = /^[\s]*[=+@-]|^[\t\r\n]/.test(value) ? "'" + value : value
  return '"' + safe.replaceAll('"', '""') + '"'
}

function buildCsv(rows: RecordItem[], scope: string) {
  return [columns.concat('Data source', 'Filters'), ...rows.map(row => recordValues(row).concat('SmartResolve demo', scope))]
    .map(values => values.map(csvCell).join(',')).join('\r\n') + '\r\n'
}

function pdfText(value: string) {
  return value.normalize('NFKD').replace(/[^\x20-\x7e]/g, '?').replace(/[\\()]/g, '\\$&')
}

function buildPdf(rows: RecordItem[], scope: string) {
  const detailLines = rows.flatMap(row => [
    row.id + ' | ' + row.date + ' | ' + row.status,
    ...('  ' + row.title + ' | ' + row.category).match(/.{1,78}/g) ?? [],
    '',
  ])
  const pages: string[][] = []
  for (let i = 0; i < detailLines.length; i += 37) pages.push(detailLines.slice(i, i + 37))
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Count ' + pages.length + ' /Kids [' + pages.map((_, i) => (4 + i * 2) + ' 0 R').join(' ') + '] >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]
  pages.forEach((lines, i) => {
    const stream = 'BT /F1 11 Tf 46 790 Td 17 TL\n' +
      ['SmartResolve | Demo report', ...scope.match(/.{1,78}/g) ?? [], 'Records: ' + rows.length + ' | Page ' + (i + 1) + ' of ' + pages.length, '', ...lines]
        .map(line => '(' + pdfText(line) + ') Tj T*').join('\n') + '\nET\n'
    objects.push(
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ' + (5 + i * 2) + ' 0 R >>',
      '<< /Length ' + stream.length + ' >>\nstream\n' + stream + 'endstream',
    )
  })
  let pdf = '%PDF-1.4\n'
  const offsets = objects.map((object, index) => {
    const offset = pdf.length
    pdf += (index + 1) + ' 0 obj\n' + object + '\nendobj\n'
    return offset
  })
  const start = pdf.length
  pdf += 'xref\n0 ' + (objects.length + 1) + '\n0000000000 65535 f \n'
  pdf += offsets.map(offset => String(offset).padStart(10, '0') + ' 00000 n \n').join('')
  return pdf + 'trailer\n<< /Size ' + (objects.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + start + '\n%%EOF\n'
}

export function downloadDemoReport(format: ReportFormat, rows: RecordItem[], scope: string) {
  if (!rows.length) return
  const csv = format === 'CSV'
  const blob = new Blob([csv ? buildCsv(rows, scope) : buildPdf(rows, scope)], { type: csv ? 'text/csv;charset=utf-8' : 'application/pdf' })
  const href = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = href
  link.download = 'smartresolve-demo-report.' + format.toLowerCase()
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(href), 1000)
}
