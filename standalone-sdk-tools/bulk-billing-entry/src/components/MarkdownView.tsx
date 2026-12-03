// file: src/components/MarkdownView.tsx
/**
 * Draws one of this tool's own text files (headings, lists, tables, code, bold) so a person can read it. Everything is
 * built as React elements, never as HTML.
 */
import type { ReactNode } from 'react'

const LAYOUT_STYLES = {
  stack: 'gap-[4px] flex flex-col',
  code: 'p-[6px] m-0',
  cell: 'px-[4px] py-[1px]',
  item: 'gap-[6px] grid grid-cols-[auto_minmax(0,1fr)]',
  nested: 'ml-[18px]',
  heading: 'mt-[6px] mb-0',
} as const

const STYLES = {
  heading: 'text-[14px] font-semibold leading-tight',
  code: 'overflow-x-auto rounded-[3px] border border-(--kr-theme-line) bg-(--kr-theme-muted-surface) font-mono text-[11px] leading-tight whitespace-pre',
  inlineCode: 'rounded-[2px] bg-(--kr-theme-muted-surface) px-[2px] font-mono text-[11px]',
  tableBox: 'overflow-x-auto rounded-[3px] border border-(--kr-theme-line)',
  table: 'w-full border-collapse text-[12px] leading-tight',
  head: 'bg-(--kr-theme-table-heading-dark) text-white text-left font-semibold',
  bodyRow: 'border-t border-(--kr-theme-line) align-top',
  muted: 'text-(color:--kr-theme-text-muted)',
} as const

/** Bold and code inside a line. */
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/).map((part, index) => {
    if (part.startsWith('**')) return <strong key={index}>{inline(part.slice(2, -2))}</strong>
    if (part.startsWith('`') && part.length > 1) return <code key={index} className={STYLES.inlineCode}>{part.slice(1, -1)}</code>
    return part
  })
}

const cells = (line: string): string[] => line.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((item) => item.trim().replace(/\\\|/g, '|'))

export default function MarkdownView({ text }: { text: string }) {
  const lines = text.replace(/\r\n/g, '\n').split('\n')
  const blocks: ReactNode[] = []
  for (let at = 0; at < lines.length; at += 1) {
    const line = lines[at]!
    const key = blocks.length
    if (line.startsWith('```')) {
      const body: string[] = []
      for (at += 1; at < lines.length && !lines[at]!.startsWith('```'); at += 1) body.push(lines[at]!)
      blocks.push(<pre key={key} className={`${LAYOUT_STYLES.code} ${STYLES.code}`}>{body.join('\n')}</pre>)
    } else if (line.startsWith('|')) {
      const rows: string[][] = []
      for (; at < lines.length && lines[at]!.startsWith('|'); at += 1) if (!/^\|[\s:|-]+\|$/.test(lines[at]!)) rows.push(cells(lines[at]!))
      at -= 1
      blocks.push(
        <div key={key} className={STYLES.tableBox}>
          <table className={STYLES.table}>
            <thead className={STYLES.head}><tr>{rows[0]?.map((cell, index) => <th key={index} className={LAYOUT_STYLES.cell} scope="col">{inline(cell)}</th>)}</tr></thead>
            <tbody>{rows.slice(1).map((row, index) => <tr key={index} className={STYLES.bodyRow}>{row.map((cell, place) => <td key={place} className={LAYOUT_STYLES.cell}>{inline(cell)}</td>)}</tr>)}</tbody>
          </table>
        </div>,
      )
    } else if (/^#{1,4} /.test(line)) {
      blocks.push(<h3 key={key} className={`${LAYOUT_STYLES.heading} ${STYLES.heading}`}>{inline(line.replace(/^#+ /, ''))}</h3>)
    } else if (/^\s*(\d+\.|-) /.test(line)) {
      const match = /^(\s*)(\d+\.|-) (.*)$/.exec(line)!
      blocks.push(
        <div key={key} className={`${LAYOUT_STYLES.item} ${match[1] ? LAYOUT_STYLES.nested : ''}`}>
          <span>{match[2] === '-' ? '•' : match[2]}</span>
          <span>{inline(match[3]!)}</span>
        </div>,
      )
    } else if (line.startsWith('<small>')) {
      blocks.push(<div key={key} className={STYLES.muted}>{line.replace(/<[^>]+>/g, '')}</div>)
    } else if (line.trim() && !/^-{3,}$/.test(line.trim())) {
      blocks.push(<div key={key}>{inline(line)}</div>)
    }
  }
  return <div className={LAYOUT_STYLES.stack}>{blocks}</div>
}
