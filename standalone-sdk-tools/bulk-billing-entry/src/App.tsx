// file: src/App.tsx
/**
 * The tool's page. It connects to the KR Homebase page around it, asks where it is (live, development or sandbox) and
 * what it may do, shows that plainly at the top, and draws the wizard and the history.
 */
import { connectToHost, type ToolHost } from '@krhomebase/tool-sdk/frame'
import type { ToolContext } from '@krhomebase/tool-sdk/types'
import { useCallback, useEffect, useState } from 'react'
import HistoryTab from './components/HistoryTab.tsx'
import { Notice } from './components/parts.tsx'
import Wizard from './components/Wizard.tsx'
import { refusalWords } from './lib/homebase.ts'
import { practiceHost } from './lib/practice.ts'
import { CALLS, HOST_ORIGINS } from './tool.ts'

declare const __TOOL_MODE__: 'sandbox' | 'live'
declare const __TOOL_VERSION__: string

const LAYOUT_STYLES = {
  page: 'p-[8px] gap-[6px] flex flex-col',
  head: 'gap-[6px] flex flex-wrap items-center',
  spacer: 'grow',
  tabs: 'gap-[3px] flex flex-wrap',
  tab: 'px-[10px] min-h-[26px]',
  banner: 'px-[10px] py-[6px]',
} as const

const STYLES = {
  logo: 'size-[34px] rounded-[4px] bg-[#0e2b2d]',
  title: 'm-0 text-[17px] font-semibold leading-tight',
  muted: 'text-[11px] text-(color:--kr-theme-text-muted)',
  tab: 'rounded-[3px] border border-(--kr-theme-line) cursor-pointer text-[12px] font-semibold',
  tabOpen: 'bg-(--kr-theme-button-primary-background) text-white',
  tabClosed: 'bg-(--kr-theme-card-surface) text-(color:--kr-theme-text)',
  // The sandbox banner is loud on purpose: nobody may take sample data for real billing, or the reverse.
  sandbox: 'rounded-[4px] border-2 border-dashed border-black bg-[#ffd54a] text-[14px] font-bold text-black',
  development: 'rounded-[4px] border-2 border-(--kr-theme-danger) bg-transparent text-[13px] font-bold text-(color:--kr-theme-danger)',
  live: 'rounded-[3px] border border-(--kr-theme-success) px-[6px] text-[11px] font-bold text-(color:--kr-theme-success)',
  hidden: 'hidden',
} as const

const TABS = [
  { id: 'wizard', label: 'Wizard' },
  { id: 'history', label: 'History' },
] as const
type TabId = (typeof TABS)[number]['id']

const NEEDED = ['matters:read', 'billing:read', 'billing:write'] as const

export default function App() {
  const [host, setHost] = useState<ToolHost | null>(null)
  const [context, setContext] = useState<ToolContext | null>(null)
  const [problem, setProblem] = useState('')
  const [tab, setTab] = useState<TabId>('wizard')
  const [savedVersion, setSavedVersion] = useState(0)

  // React runs an effect twice while developing; the first connection is closed when the second one starts.
  useEffect(() => {
    let live = true
    let connected: ToolHost | null = null
    connectToHost({ hostOrigins: HOST_ORIGINS[__TOOL_MODE__], calls: CALLS }).then(
      async (found) => {
        connected = found
        if (!live) return found.disconnect()
        found.setTitle('Bulk Billing Entry')
        const reply = await found.api.get<ToolContext>('/v1/tools/context')
        if (!live) return
        if (!reply.ok) return setProblem(refusalWords(reply))
        setContext(reply.data)
        // The sandbox keeps nothing itself, so the page remembers what was practiced. Never in live KR Homebase.
        const practice = __TOOL_MODE__ === 'sandbox' && reply.data.environment === 'sandbox'
        setHost(practice ? practiceHost(found, reply.data.user?.displayName ?? 'You') : found)
      },
      (error: unknown) => live && setProblem(error instanceof Error ? error.message : 'Not connected to KR Homebase.'),
    )
    return () => {
      live = false
      connected?.disconnect()
    }
  }, [])

  const onDirty = useCallback((dirty: boolean) => host?.setDirty(dirty), [host])
  const onSaved = useCallback(() => setSavedVersion((value) => value + 1), [])
  const missing = context ? NEEDED.filter((scope) => !context.tool.scopes.includes(scope)) : []
  // A KR Homebase older than Dec 3, 2026 does not say where it is: treated as unknown, never as the sandbox.
  const environment: string = context?.environment ?? 'unknown'
  const wrongPlace = context !== null && (__TOOL_MODE__ === 'live') === (environment === 'sandbox')

  return (
    <main className={LAYOUT_STYLES.page} data-kr-id="BulkBillingEntry">
      <header className={LAYOUT_STYLES.head}>
        <img className={STYLES.logo} src="/hub-animated-logo.svg" alt="" />
        <h1 className={STYLES.title}>Bulk Billing Entry</h1>
        {environment === 'live' && <span className={STYLES.live} data-kr-element="bulk-billing-live">LIVE</span>}
        <span className={LAYOUT_STYLES.spacer} />
        <span className={STYLES.muted}>
          {context?.user ? `${context.user.displayName} · ` : ''}version {__TOOL_VERSION__} · {__TOOL_MODE__} build
        </span>
      </header>

      {environment === 'sandbox' && (
        <div className={`${LAYOUT_STYLES.banner} ${STYLES.sandbox}`} role="status" data-kr-element="bulk-billing-sandbox-banner">
          SANDBOX: made-up data. Practice freely. Nothing you save here reaches KR Homebase, and it is gone when you reload the page.
        </div>
      )}
      {environment === 'development' && (
        <div className={`${LAYOUT_STYLES.banner} ${STYLES.development}`} role="alert" data-kr-element="bulk-billing-development-banner">
          DEVELOPMENT COMPUTER, LIVE DATA: entries saved here are real billing entries.
        </div>
      )}
      {problem && <Notice tone="error" marker="bulk-billing-connect-problem">{problem}</Notice>}
      {!problem && !context && <Notice tone="info">Connecting to KR Homebase...</Notice>}
      {wrongPlace && <Notice tone="error">This is the {__TOOL_MODE__} build, but KR Homebase says this is {environment}. Nothing is shown. Tell the developer.</Notice>}
      {environment === 'unknown' && context && <Notice tone="error">KR Homebase did not say whether this is live or the sandbox. Nothing is shown. KR Homebase must be updated first.</Notice>}
      {missing.length > 0 && <Notice tone="error">This tool was not given: {missing.join(', ')}. Ask the super admin.</Notice>}

      {host && context && !wrongPlace && environment !== 'unknown' && missing.length === 0 && (
        <>
          <nav className={LAYOUT_STYLES.tabs} aria-label="Tool tabs">
            {TABS.map((item) => (
              <button key={item.id} type="button" className={`${LAYOUT_STYLES.tab} ${STYLES.tab} ${tab === item.id ? STYLES.tabOpen : STYLES.tabClosed}`} aria-current={tab === item.id ? 'page' : undefined} onClick={() => setTab(item.id)} data-kr-element={`bulk-billing-tab-${item.id}`}>
                {item.label}
              </button>
            ))}
          </nav>
          {/* Stays drawn while another tab is open, so a loaded file or a running save is never lost. */}
          <div className={tab === 'wizard' ? '' : STYLES.hidden}>
            <Wizard host={host} environment={environment} onDirty={onDirty} onSaved={onSaved} onFileArrived={() => setTab('wizard')} onGoToHistory={() => setTab('history')} />
          </div>
          {tab === 'history' && <HistoryTab host={host} environment={environment} version={savedVersion} />}
        </>
      )}
    </main>
  )
}
