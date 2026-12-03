// file: src/components/InstructionsTab.tsx
/** Instructions: the files to give the GPT, and a client's reference sheet (matters, staff codes, rates). */
import type { ToolHost } from '@krhomebase/tool-sdk/frame'
import { useState } from 'react'
import { loadClient } from '../lib/homebase.ts'
import { download, referenceSheet } from '../lib/report.ts'
import { Button, Card, Notice } from './parts.tsx'

const LAYOUT_STYLES = {
  stack: 'gap-[6px] flex flex-col',
  row: 'gap-[6px] flex flex-wrap items-center',
  list: 'm-0 pl-[18px] gap-[3px] flex flex-col',
} as const

const STYLES = {
  link: 'font-semibold text-(color:--kr-theme-teal)',
  field: 'h-[26px] w-[110px] px-[6px] rounded-[3px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-(color:--kr-theme-text)',
} as const

export default function InstructionsTab({ host, environment }: { host: ToolHost; environment: string }) {
  const [clientNumber, setClientNumber] = useState('')
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)

  async function makeSheet(): Promise<void> {
    setBusy(true)
    setProblem('')
    const result = await loadClient(host, clientNumber.trim())
    setBusy(false)
    if (!result.ok) setProblem(result.message)
    else download(`billing-reference-${result.record.client.clientNumber}.md`, referenceSheet(result.record))
  }

  return (
    <div className={LAYOUT_STYLES.stack}>
      <Card title="How to make the JSON file" marker="BulkBillingInstructions">
        <ol className={LAYOUT_STYLES.list}>
          <li>Download <a className={STYLES.link} href="/instructions/billing-instructions.md" download>billing-instructions.md</a>. It tells the GPT how to write the JSON file and the compliance report.</li>
          <li>Download the client's reference sheet below. It lists the matter numbers, staff codes and rates the GPT may use.</li>
          <li>Download the firm's billing-note.md: in KR Homebase, Firm Settings, Billing Rates, AI billing note, Download .md. It decides the wording, the hours and the categories.</li>
          <li>Give all three files and your billing notes to the GPT.</li>
          <li>Read the compliance report in its answer. Correct anything it marks, and ask it for the files again.</li>
          <li>Save the JSON file, and choose it on the Import tab.</li>
        </ol>
        <div className={LAYOUT_STYLES.row}>
          <a className={STYLES.link} href="/instructions/example-entries.json" download>Example JSON file{environment === 'sandbox' ? ' (works in the sandbox)' : ''}</a>
        </div>
        <Notice tone="warning">Billing notes and the reference sheet hold client information. Use only a GPT the firm has approved for it.</Notice>
      </Card>

      <Card title="Client reference sheet" marker="BulkBillingReference">
        <div className={LAYOUT_STYLES.row}>
          <label htmlFor="client-number">Client number</label>
          <input id="client-number" className={STYLES.field} value={clientNumber} maxLength={12} placeholder={environment === 'sandbox' ? '901' : ''} onChange={(event) => setClientNumber(event.target.value)} data-kr-element="bulk-billing-reference-number" />
          <Button marker="bulk-billing-reference" disabled={busy || !clientNumber.trim()} onClick={() => void makeSheet()}>{busy ? 'Reading...' : 'Download reference sheet'}</Button>
        </div>
        {problem && <Notice tone="error">{problem}</Notice>}
      </Card>
    </div>
  )
}
