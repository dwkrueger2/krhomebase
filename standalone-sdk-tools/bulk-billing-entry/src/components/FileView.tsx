// file: src/components/FileView.tsx
/** The pop-up that shows what is inside a file: what it is for, its contents, Copy and Download. */
import { useEffect, useState, type ReactNode } from 'react'
import { copyText, download } from '../lib/report.ts'
import MarkdownView from './MarkdownView.tsx'
import { Button, Dialog, Notice } from './parts.tsx'

const LAYOUT_STYLES = {
  body: 'p-[8px]',
  code: 'm-0',
} as const

const STYLES = {
  body: 'min-h-0 grow overflow-auto rounded-[3px] border border-(--kr-theme-line) text-[12px]',
  code: 'font-mono text-[11px] leading-snug whitespace-pre',
} as const

export interface ShownFile {
  /** The pop-up's title. */
  title: string
  fileName: string
  /** Where the tool serves it; left out when the text is given. */
  address?: string
  text?: string
  /** What the file is, in plain words, shown above its contents. */
  about: ReactNode
  /** False: for reading only. */
  canDownload?: boolean
}

export default function FileView({ file, onClose }: { file: ShownFile; onClose: () => void }) {
  const [text, setText] = useState<string | null>(file.text ?? null)
  const [problem, setProblem] = useState('')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!file.address) return
    let live = true
    fetch(file.address)
      .then((reply) => (reply.ok ? reply.text() : Promise.reject(new Error())))
      .then((found) => live && setText(found), () => live && setProblem('The file could not be read. Try again.'))
    return () => {
      live = false
    }
  }, [file.address])

  return (
    <Dialog
      title={file.title}
      marker="bulk-billing-file-view"
      wide
      onClose={onClose}
      actions={
        <>
          <Button disabled={text === null} marker="bulk-billing-file-copy" onClick={() => void copyText(text ?? '').then(setCopied)}>{copied ? 'Copied' : 'Copy'}</Button>
          {file.canDownload !== false && <Button disabled={text === null} marker="bulk-billing-file-download" onClick={() => download(file.fileName, text ?? '', file.fileName.endsWith('.json') ? 'application/json' : 'text/markdown')}>Download {file.fileName}</Button>}
          <Button tone="primary" marker="bulk-billing-file-close" onClick={onClose}>Close</Button>
        </>
      }
    >
      <Notice tone="info">{file.about}</Notice>
      {problem && <Notice tone="error">{problem}</Notice>}
      {text === null && !problem && <div>Reading...</div>}
      {text !== null && (
        <div className={`${LAYOUT_STYLES.body} ${STYLES.body}`} tabIndex={0} aria-label={`Contents of ${file.fileName}`}>
          {file.fileName.endsWith('.json') ? <pre className={`${LAYOUT_STYLES.code} ${STYLES.code}`}>{text}</pre> : <MarkdownView text={text} />}
        </div>
      )}
    </Dialog>
  )
}
