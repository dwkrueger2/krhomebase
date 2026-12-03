// file: src/lib/report.ts
/** The files this tool gives the person: the results report, the client package for the GPT, and a download. */
import { USUAL_CATEGORIES, type Finding } from './format.ts'
import type { ClientRecord, ReadyEntry } from './homebase.ts'
import type { RowResult } from './run.ts'

const cell = (text: string) => text.replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim()

export const STATE_WORDS: Record<RowResult['state'], string> = {
  waiting: 'Not sent',
  saving: 'Saving...',
  saved: 'Saved',
  already_saved: 'Already saved',
  failed: 'Failed',
  deleted: 'Deleted',
}

/** Success and failure of every entry, as Markdown. */
export function resultsReport(facts: { environment: string; clientNumber: string; clientName: string; fileName: string; fileSha256: string; when: Date }, entries: readonly ReadyEntry[], results: ReadonlyMap<number, RowResult>, leftOut: readonly Finding[] = []): string {
  const count = (state: RowResult['state']) => entries.filter((entry) => (results.get(entry.row)?.state ?? 'waiting') === state).length
  return [
    '# Bulk Billing Entry: results',
    '',
    ...(facts.environment === 'sandbox' ? ['**SANDBOX: made-up data. Nothing was saved in KR Homebase.**', ''] : []),
    `- Client: ${facts.clientNumber} ${facts.clientName}`,
    `- File: ${facts.fileName}`,
    `- File fingerprint (SHA-256): ${facts.fileSha256}`,
    `- Report made: ${facts.when.toLocaleString()}`,
    `- Saved: ${count('saved')}. Already saved: ${count('already_saved')}. Failed: ${count('failed')}. Not sent: ${count('waiting')}. Deleted: ${count('deleted')}.`,
    '',
    '| Entry | Result | Code | Date | Matter | Staff | Hours | Amount | Status | Description | Reason |',
    '|---|---|---|---|---|---|---:|---:|---|---|---|',
    ...entries.map((entry) => {
      const result = results.get(entry.row)
      return `| ${entry.row} | ${STATE_WORDS[result?.state ?? 'waiting']} | ${result?.bcid ?? ''} | ${entry.date} | ${entry.matterNumber} | ${cell(entry.staffCode)} | ${entry.hours.toFixed(2)} | ${entry.amount.toFixed(2)} | ${entry.billingStatus} | ${cell(entry.description)} | ${cell(result?.message ?? '')} |`
    }),
    '',
    ...(leftOut.length ? ['## Left out by the check', '', ...leftOut.map((item) => `- ${item.row ? `Entry ${item.row}` : 'File'}, ${cell(item.field)}: ${cell(item.message)}`), ''] : []),
  ].join('\n')
}

/** Every finding of the compatibility check, as Markdown. */
export function checkReport(fileName: string, findings: readonly Finding[], total: number, readyCount: number): string {
  return [
    '# Bulk Billing Entry: compatibility check',
    '',
    `- File: ${fileName}`,
    `- Entries: ${total}. Ready: ${readyCount}. With errors: ${total - readyCount}.`,
    '',
    '| Entry | Kind | Field | What |',
    '|---|---|---|---|',
    ...findings.map((item) => `| ${item.row || 'File'} | ${item.level === 'error' ? 'Error' : 'Warning'} | ${cell(item.field)} | ${cell(item.message)} |`),
    '',
  ].join('\n')
}

/** What the GPT needs to know about one client, as Markdown: matter numbers, staff codes, rates and categories. */
export function referenceSheet(record: ClientRecord): string {
  const rateOf = (id: string | null | undefined) => record.rateClasses?.find((item) => item.id === id)
  return [
    `# Client package: client ${record.client.clientNumber} ${cell(record.client.displayName)}`,
    '',
    'Use only these values in the JSON file.',
    '',
    `- Client number: ${record.client.clientNumber}`,
    `- Client name: ${record.client.displayName}`,
    '',
    '## Matters',
    '',
    '| Matter number | Title |',
    '|---|---|',
    ...record.matters.map((item) => `| ${item.matterNumber} | ${cell(item.title)} |`),
    '',
    '## Staff codes and usual rates',
    '',
    '| Staff code | Person | Usual rate |',
    '|---|---|---|',
    ...record.staffOptions.filter((item) => item.staffCode).map((item) => {
      const rate = rateOf(item.defaultRateClassId)
      return `| ${item.staffCode} | ${cell(item.label.replace(/^.* - /, ''))} | ${rate ? `${rate.rate.toFixed(2)} (${cell(rate.label)})` : 'none set'} |`
    }),
    '',
    '## Activity categories',
    '',
    USUAL_CATEGORIES.join(', '),
    '',
  ].join('\n')
}

/** "1 entry", "2 entries". */
export const entriesText = (count: number): string => `${count} ${count === 1 ? 'entry' : 'entries'}`

/**
 * Copies text. The older way is tried first: a tool in a frame is not always given the newer one.
 *
 * @returns True when it was copied.
 */
export async function copyText(text: string): Promise<boolean> {
  const box = document.createElement('textarea')
  box.value = text
  box.style.position = 'fixed'
  box.style.opacity = '0'
  document.body.append(box)
  box.select()
  const done = document.execCommand('copy')
  box.remove()
  if (done) return true
  return navigator.clipboard.writeText(text).then(() => true, () => false)
}

/** Gives the person a file to keep. */
export function download(fileName: string, text: string, type = 'text/markdown'): void {
  const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }))
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
