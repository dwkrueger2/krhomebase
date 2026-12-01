'use client'
// file: apps/web/features/gpt/components/GptGatewayInfoDialog.client.tsx
/**
 * INFO for a Cloudflare AI Gateway connection (the requester, Dec 1, 2026, web patch 605): opened by the INFO button
 * under "Enabled for application modules" in `GptConnectionEditor_v2`. It explains how the GPT Worker reaches the
 * model (the Workers AI binding, or the gateway address with a stored key), which one this connection uses now, and
 * each field that is the gateway's own. The documentation links come first: the model's page and the provider's model
 * docs, then Cloudflare's AI Gateway and Workers AI pages.
 *
 * The routes are the GPT Worker's (`workers/gpt-workers/gpt-models-worker.ts`, `callCloudflareGateway`, repository
 * patch 82): a key saved for the connection under its Credential type means the gateway address; no saved key means
 * the binding. A key typed into the box and not saved is never used.
 *
 * Read-only: the dialog shows text and closes with Close, Escape or a press on the backdrop (the pattern of
 * `TrustInstructionsDialog`). Styles: the Density Contract (12px text, 8px padding, 24px Close). It is drawn into
 * `document.body` (`createPortal`) with `data-kr-theme-scope="krhomebase"`, so the top bar never covers it (drawn in
 * place, the working panel held it under the top bar).
 */

import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'

export interface GptGatewayInfoDialogProps {
  open: boolean
  onClose: () => void
  /** The connection's model id (`openai/gpt-6.2-sol`, `@cf/meta/...`). */
  model: string
  /** True when a key is saved for the connection: the Worker then uses the gateway address. */
  hasKey: boolean
}

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  backdrop: 'bg-(--kr-theme-brand-secondary)/40',
  dialog: 'rounded-[4px] border border-(--kr-theme-line) border-t-[3px] border-t-(--kr-theme-orange) bg-(--kr-theme-card-surface) shadow-[0_18px_50px_rgba(16,42,58,0.22)]',
  header: 'border-b border-(--kr-theme-line) bg-(--kr-theme-muted-surface)',
  title: 'm-0 text-[13px] font-bold text-(color:--kr-theme-text)',
  body: 'text-[12px] leading-[1.3] text-(color:--kr-theme-text)',
  heading: 'm-0 text-[11px] font-bold uppercase tracking-[0.08em] text-(color:--kr-theme-text-muted)',
  text: 'm-0',
  strong: 'font-semibold',
  code: 'font-mono text-[11px]',
  link: 'text-[11px] font-semibold text-(color:--kr-theme-brand-primary-active) underline underline-offset-2',
  docsBox: 'rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-muted-surface)',
  nowBox: 'rounded-[2px] border border-(--kr-theme-orange) bg-[color-mix(in_srgb,var(--kr-theme-orange)_8%,var(--kr-theme-card-surface))]',
  term: 'font-semibold whitespace-nowrap text-(color:--kr-theme-brand-primary)',
  closeButton: 'cursor-pointer rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[12px] font-semibold text-(color:--kr-theme-text)',
} as const

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  backdrop: 'p-[10px] fixed inset-0 z-[1250] flex items-center justify-center',
  dialog: 'w-full max-w-[640px] max-h-[calc(100vh-20px)] flex flex-col overflow-hidden',
  header: 'px-[8px] py-[4px] gap-[6px] flex shrink-0 items-center justify-between',
  body: 'p-[8px] gap-[6px] grid overflow-y-auto',
  docsBox: 'px-[6px] py-[4px] gap-y-[2px] gap-x-[8px] grid grid-cols-[max-content_minmax(0,1fr)] items-baseline',
  docsLinks: 'gap-x-[10px] gap-y-[2px] flex flex-wrap',
  nowBox: 'px-[6px] py-[4px]',
  list: 'm-0 pl-[18px] gap-[3px] grid',
  /** The field list: the field's name beside what it does. */
  terms: 'm-0 gap-x-[8px] gap-y-[3px] grid grid-cols-[max-content_minmax(0,1fr)]',
  closeButton: 'px-[8px] py-[2px] min-h-[24px]',
} as const

/** One documentation link. */
interface DocLink {
  label: string
  href: string
}

/**
 * The model's documentation: its page in Cloudflare's catalog and, for an OpenAI model, OpenAI's model docs. A Workers
 * AI model (`@cf/<author>/<name>`) has its page under `workers-ai/models/<name>`; any other model under `ai/models/<id>`
 * (Cloudflare's page for `openai/gpt-6.2-sol`, read Dec 1, 2026).
 */
export function modelDocLinks(model: string): DocLink[] {
  const id = model.trim()
  if (!id) return []
  const cfId = id.startsWith('workers-ai/') ? id.slice('workers-ai/'.length) : id
  if (cfId.startsWith('@cf/')) {
    const name = cfId.split('/').pop() || cfId
    return [{ label: `${name} (Workers AI model page)`, href: `https://developers.cloudflare.com/workers-ai/models/${encodeURIComponent(name)}/` }]
  }
  const links: DocLink[] = [{ label: `${id} (Cloudflare model page)`, href: `https://developers.cloudflare.com/ai/models/${id.split('/').map(encodeURIComponent).join('/')}/` }]
  if (id.startsWith('openai/')) links.push({ label: 'OpenAI models', href: 'https://platform.openai.com/docs/models' })
  return links
}

/** Cloudflare's pages for the gateway and the binding (each read Dec 1, 2026, except the Workers AI start page). */
const CLOUDFLARE_DOCS: DocLink[] = [
  { label: 'AI Gateway', href: 'https://developers.cloudflare.com/ai-gateway/get-started/' },
  { label: 'Workers AI binding with AI Gateway', href: 'https://developers.cloudflare.com/ai-gateway/integrations/aig-workers-ai-binding/' },
  { label: 'Unified Billing', href: 'https://developers.cloudflare.com/ai-gateway/features/unified-billing/' },
  { label: 'Provider keys (BYOK)', href: 'https://developers.cloudflare.com/ai-gateway/configuration/bring-your-own-keys/' },
  { label: 'Gateway authentication', href: 'https://developers.cloudflare.com/ai-gateway/configuration/authentication/' },
  { label: 'Workers AI', href: 'https://developers.cloudflare.com/workers-ai/' },
]

/** Draws one row of documentation links. */
function DocLinks({ links }: { links: DocLink[] }) {
  return (
    <span className={LAYOUT_STYLES.docsLinks}>
      {links.map((link) => (
        <a className={STYLES.link} href={link.href} key={link.href} rel="noreferrer" target="_blank">{link.label}</a>
      ))}
    </span>
  )
}

/** Renders the INFO dialog for a Cloudflare AI Gateway connection. */
export default function GptGatewayInfoDialog({ hasKey, model, onClose, open }: GptGatewayInfoDialogProps) {
  const closeRef = useRef<HTMLButtonElement>(null)

  // Focus Close and let Escape close the dialog.
  useEffect(() => {
    if (!open) return
    closeRef.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null
  const outsideModel = !model.startsWith('@cf/') && !model.startsWith('workers-ai/')

  const dialog = (
    <div
      className={`${LAYOUT_STYLES.backdrop} ${STYLES.backdrop}`}
      data-kr-id="gpt-gateway-info-backdrop"
      data-kr-theme-scope="krhomebase"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section aria-label="Cloudflare AI Gateway connection: INFO" aria-modal="true" className={`${LAYOUT_STYLES.dialog} ${STYLES.dialog}`} data-kr-id="gpt-gateway-info-dialog" role="dialog">
        <header className={`${LAYOUT_STYLES.header} ${STYLES.header}`}>
          <h2 className={STYLES.title}>Cloudflare AI Gateway connection</h2>
          <button className={`${LAYOUT_STYLES.closeButton} ${STYLES.closeButton}`} data-kr-action="gpt-gateway-info-close" ref={closeRef} type="button" onClick={onClose}>
            Close
          </button>
        </header>
        <div className={`${LAYOUT_STYLES.body} ${STYLES.body}`}>
          {/* Documentation first: the model's docs, then Cloudflare's. */}
          <div className={`${LAYOUT_STYLES.docsBox} ${STYLES.docsBox}`} data-kr-element="gpt-gateway-info-docs">
            <span className={STYLES.term}>GPT docs</span>
            <DocLinks links={modelDocLinks(model)} />
            <span className={STYLES.term}>Cloudflare docs</span>
            <DocLinks links={CLOUDFLARE_DOCS} />
          </div>

          {/* Which route this connection uses now. */}
          <p className={`${LAYOUT_STYLES.nowBox} ${STYLES.nowBox} ${STYLES.text}`} data-kr-element="gpt-gateway-info-route">
            <span className={STYLES.strong}>This connection uses {hasKey ? 'the gateway address with its saved key' : 'the Workers AI binding'}.</span>{' '}
            {hasKey
              ? 'A key is saved for it, so the GPT Worker sends each request to the gateway address with that key.'
              : 'No key is saved for it, so the GPT Worker calls Cloudflare directly through its AI binding and sends no key of ours.'}
          </p>

          <p className={STYLES.heading}>How the GPT Worker reaches the model</p>
          <ul className={LAYOUT_STYLES.list}>
            <li>
              <span className={STYLES.strong}>Workers AI binding (no key saved).</span> The GPT Worker is itself a Cloudflare Worker, so it calls the model through its <code className={STYLES.code}>AI</code> binding, inside Cloudflare. It needs no API key and no Cloudflare account ID. With a Gateway ID the call goes through that gateway (its logs, caching and rate limits).{' '}
              {outsideModel
                ? 'This model is run by an outside provider, so the Gateway ID is required, and the gateway pays for it with Unified Billing credits or a key stored in the gateway (Provider Keys, the default key).'
                : 'A Workers AI model (@cf/...) is billed to the Cloudflare account; the Gateway ID is optional.'}
            </li>
            <li>
              <span className={STYLES.strong}>Gateway address (a key saved here).</span> When a key is saved under the Credential type, the Worker sends the request to <code className={STYLES.code}>gateway.ai.cloudflare.com/v1/&lt;account&gt;/&lt;gateway&gt;/compat/chat/completions</code> with that key as the provider&apos;s key (for <code className={STYLES.code}>openai/...</code>, an OpenAI key). It needs the Cloudflare account ID and the Gateway ID. Turn on <span className={STYLES.strong}>Use a saved provider key</span> to enter one.
            </li>
            <li>
              A key typed into the box is not used until <span className={STYLES.strong}>Save Credential</span> stores it. A saved key cannot be removed on this page yet: once saved, every call uses the gateway address.
            </li>
          </ul>

          <p className={STYLES.heading}>The fields</p>
          <dl className={LAYOUT_STYLES.terms}>
            <dt className={STYLES.term}>Model</dt>
            <dd className={STYLES.text}>Exactly the model id Cloudflare lists, with its prefix: <code className={STYLES.code}>openai/gpt-6.2-sol</code>, <code className={STYLES.code}>@cf/meta/llama-3.3-70b-instruct-fp8-fast</code>. Change it with the pencil, then Save Settings.</dd>
            <dt className={STYLES.term}>Gateway ID</dt>
            <dd className={STYLES.text}>The gateway&apos;s name in the Cloudflare dashboard (AI → AI Gateway), for example <code className={STYLES.code}>krhomebase</code>. Required for an outside provider&apos;s model; optional for a Workers AI model.</dd>
            <dt className={STYLES.term}>Use a saved provider key</dt>
            <dd className={STYLES.text}>Off: the binding, and the key fields below are greyed. On: you may enter and save a key, which switches the connection to the gateway address. It stays on while a key is saved.</dd>
            <dt className={STYLES.term}>Cloudflare account ID</dt>
            <dd className={STYLES.text}>Only for the gateway address: the account the gateway belongs to (the dashboard shows it on the account&apos;s home page). The binding does not use it.</dd>
            <dt className={STYLES.term}>Credential type</dt>
            <dd className={STYLES.text}>
              The name a key is saved under. The Worker keeps keys by provider, model and this name, and on each call reads the key saved under the name shown here, so leave it as <code className={STYLES.code}>api-key</code>. The one other name the Worker reads is <code className={STYLES.code}>gateway-auth-token</code>: the gateway&apos;s own token, sent as <code className={STYLES.code}>cf-aig-authorization</code> on the gateway address when the gateway&apos;s Authentication is on. To save it, set Credential type to <code className={STYLES.code}>gateway-auth-token</code>, enter the token, Save Credential, then set it back to <code className={STYLES.code}>api-key</code> and Save Settings. The binding needs neither.
            </dd>
            <dt className={STYLES.term}>Credential key or value</dt>
            <dd className={STYLES.text}>The provider&apos;s key, for the gateway address only. Encrypted by the Worker before it is stored and never shown again.</dd>
            <dt className={STYLES.term}>Approved API key reference</dt>
            <dd className={STYLES.text}>A label saved with the settings, for your own note of which key this connection relies on. Nothing reads it to choose a key.</dd>
            <dt className={STYLES.term}>Thinking level</dt>
            <dd className={STYLES.text}>Shown for an outside provider&apos;s model; sent as its reasoning effort (Minimal goes as Low). More thinking costs more output tokens.</dd>
            <dt className={STYLES.term}>Sampling</dt>
            <dd className={STYLES.text}>Temperature and Top P are sent to Workers AI models only; outside providers&apos; reasoning models use their own. Top K is kept for Gemini.</dd>
            <dt className={STYLES.term}>Rates</dt>
            <dd className={STYLES.text}>Dollars per million tokens, used only to work out the cost in the usage report. Copy them from the model page. Thinking tokens are billed as output.</dd>
          </dl>
        </div>
      </section>
    </div>
  )
  // In the browser the dialog goes to the page body; a server render (the tests) draws it in place.
  return typeof document === 'undefined' ? dialog : createPortal(dialog, document.body)
}
