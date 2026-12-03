// file: apps/web/components/shell/outsideTools.test.tsx
/**
 * Tests for outside tools in the frame: the menu helpers, the host side of the bridge (with stand-in
 * windows), the sealed frame's markup, and the shell drawing a tool row. Only made-up tools are used.
 * Run: `pnpm --dir apps/web run test`.
 */
import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { ToolMenuItem } from '@krhomebase/contracts'
import ApplicationShell from '@/components/shell/ApplicationShell.client'
import LeftPanelNavList from '@/components/shell/LeftPanelNavList.client'
import ExternalToolFrame, { TOOL_FRAME_SANDBOX } from '@/components/shell/ExternalToolFrame.client'
import { attachToolHost, FRAME_SENDER_NAME, makeFrameSender, MAX_IN_FLIGHT } from '@/components/shell/toolHost'
import type { ToolRelayReply } from '@/lib/toolRelay'
import { buildBreadcrumbTrail, buildBreadcrumbs, buildNavItems, findNavItem, isShellSectionId, isToolSectionId, SHELL_NAV_ITEMS, type ShellSectionId } from '@/components/shell/navigation'

const TOOL: ToolMenuItem = {
  iconSvg: null,
  clientId: 'krt_TestToolTestToolTest',
  label: 'Intake Helper',
  description: 'Checks intake forms.',
  icon: 'documents',
  menuOrder: 20,
  origin: 'https://intake.example.com',
  entryUrl: 'https://intake.example.com/app',
  scopes: ['contacts:read'],
}
const SECOND: ToolMenuItem = { ...TOOL, clientId: 'krt_SecondToolSecondTool', label: 'Another', menuOrder: 10 }

describe('menu with outside tools', () => {
  const items = buildNavItems([TOOL, SECOND])

  it('places the tools before Settings, in menu order', () => {
    const ids = items.map((item) => item.id)
    expect(ids.indexOf('tool:krt_SecondToolSecondTool')).toBeLessThan(ids.indexOf('tool:krt_TestToolTestToolTest'))
    expect(ids.indexOf('tool:krt_TestToolTestToolTest')).toBe(ids.indexOf('settings') - 1)
    expect(ids.indexOf('reports')).toBeLessThan(ids.indexOf('tool:krt_SecondToolSecondTool'))
    expect(items).toHaveLength(SHELL_NAV_ITEMS.length + 2)
  })

  it('knows tool ids only when the tool is in the menu', () => {
    expect(isShellSectionId('tool:krt_TestToolTestToolTest', items)).toBe(true)
    expect(isShellSectionId('tool:krt_TestToolTestToolTest')).toBe(false)
    expect(isToolSectionId('tool:x')).toBe(true)
    expect(isToolSectionId('billing')).toBe(false)
    expect(buildBreadcrumbs('tool:krt_TestToolTestToolTest', items)).toEqual(['Tools', 'Intake Helper'])
    expect(buildBreadcrumbTrail('tool:krt_TestToolTestToolTest', items)).toEqual([{ label: 'Tools' }, { label: 'Intake Helper', sectionId: 'tool:krt_TestToolTestToolTest' }])
    expect(findNavItem('tool:krt_TestToolTestToolTest', items).outsideTool?.origin).toBe('https://intake.example.com')
  })
})

/** Stand-in windows: the host window collects listeners; the frame window records what the host posts to it. */
function windows() {
  const listeners = new Set<(event: MessageEvent) => void>()
  const posted: { message: Record<string, unknown>; origin: string }[] = []
  const frame = { postMessage: (message: Record<string, unknown>, origin: string) => posted.push({ message, origin }) } as unknown as Window
  const host = {
    addEventListener: (_type: string, fn: (event: MessageEvent) => void) => listeners.add(fn),
    removeEventListener: (_type: string, fn: (event: MessageEvent) => void) => listeners.delete(fn),
  } as unknown as Window
  const send = (data: unknown, origin = TOOL.origin, source: unknown = frame) => {
    for (const fn of [...listeners]) fn({ data, origin, source } as MessageEvent)
  }
  return { frame, host, posted, listeners, send }
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('attachToolHost', () => {
  function start(relay: () => Promise<ToolRelayReply> = async () => ({ status: 200, body: { ok: true, data: { n: 1 }, requestId: 'q' } })) {
    const w = windows()
    const dirty: boolean[] = []
    const relayed: unknown[] = []
    const stop = attachToolHost({
      hostWindow: w.host,
      // The workspace: the frame is in this code's own window.
      ownWindow: w.host,
      frameWindow: () => w.frame,
      clientId: TOOL.clientId,
      origin: TOOL.origin,
      mode: 'popout',
      theme: () => ({ '--kr-theme-text': '#111' }),
      relay: async (request) => {
        relayed.push(request)
        return relay()
      },
      onDirty: (value) => dirty.push(value),
    })
    return { ...w, dirty, relayed, stop }
  }

  it('answers hello with init, sent only to the tool origin', () => {
    const t = start()
    t.send({ kind: 'krh:hello', protocol: 1 })
    expect(t.posted).toEqual([
      { message: { kind: 'krh:init', protocol: 1, clientId: TOOL.clientId, mode: 'popout', theme: { '--kr-theme-text': '#111' } }, origin: TOOL.origin },
    ])
  })

  it('ignores other origins, other windows and malformed messages', () => {
    const t = start()
    t.send({ kind: 'krh:hello', protocol: 1 }, 'https://evil.example')
    t.send({ kind: 'krh:hello', protocol: 1 }, TOOL.origin, {})
    t.send({ kind: 'krh:request', protocol: 1, id: 'r1', method: 'GET', path: '/auth/session' })
    expect(t.posted).toEqual([])
    expect(t.relayed).toEqual([])
  })

  it('relays a request with the tool id and returns the reply under the same id', async () => {
    const t = start()
    t.send({ kind: 'krh:request', protocol: 1, id: 'r7', method: 'POST', path: '/v1/things', body: { a: 1 } })
    await tick()
    expect(t.relayed).toEqual([{ clientId: TOOL.clientId, method: 'POST', path: '/v1/things', body: { a: 1 } }])
    expect(t.posted[0]).toEqual({ message: { kind: 'krh:response', protocol: 1, id: 'r7', status: 200, body: { ok: true, data: { n: 1 }, requestId: 'q' } }, origin: TOOL.origin })
  })

  it('refuses calls beyond the in-flight limit', async () => {
    let release: () => void = () => undefined
    const gate = new Promise<void>((resolve) => (release = resolve))
    const t = start(async () => (await gate, { status: 200, body: {} }))
    for (let i = 0; i <= MAX_IN_FLIGHT; i += 1) t.send({ kind: 'krh:request', protocol: 1, id: `r${i}`, method: 'GET', path: '/v1/x' })
    expect(t.posted).toHaveLength(1)
    expect(t.posted[0]!.message).toMatchObject({ status: 429 })
    release()
    await tick()
  })

  it('passes unsaved-work reports on and stops listening when detached', () => {
    const t = start()
    t.send({ kind: 'krh:set-dirty', protocol: 1, dirty: true })
    expect(t.dirty).toEqual([true])
    t.stop()
    expect(t.listeners.size).toBe(0)
  })
})

/** A stand-in pop-out window: appending a script element "runs" it by placing a recording helper (web patch 568). */
function popoutWindow(placesHelper = true) {
  const viaHelper: { message: unknown; origin: string }[] = []
  const appended: { textContent: string }[] = []
  const popout: Record<string, unknown> = {}
  popout.document = {
    createElement: () => ({ textContent: '', remove: () => undefined }),
    head: {
      appendChild: (script: { textContent: string }) => {
        appended.push(script)
        if (placesHelper) popout[FRAME_SENDER_NAME] = (_target: Window, message: unknown, origin: string) => viaHelper.push({ message, origin })
      },
    },
  }
  return { popout: popout as unknown as Window, viaHelper, appended }
}

describe('makeFrameSender (pop-out replies)', () => {
  const message = { kind: 'krh:init', protocol: 1, clientId: TOOL.clientId, mode: 'popout', theme: {} } as const

  it('sends directly when the frame is in the window this code belongs to', () => {
    const w = windows()
    makeFrameSender(w.host, w.host)(w.frame, message, TOOL.origin)
    expect(w.posted).toEqual([{ message, origin: TOOL.origin }])
  })

  it('sends through a helper placed once in the pop-out window, so the tool sees its parent as the sender', () => {
    const w = windows()
    const p = popoutWindow()
    const send = makeFrameSender(p.popout, w.host)
    send(w.frame, message, TOOL.origin)
    makeFrameSender(p.popout, w.host)(w.frame, message, TOOL.origin)
    expect(p.appended).toHaveLength(1)
    expect(p.appended[0]!.textContent).toContain(`window.${FRAME_SENDER_NAME} = function`)
    expect(p.viaHelper).toEqual([
      { message, origin: TOOL.origin },
      { message, origin: TOOL.origin },
    ])
    expect(w.posted).toEqual([])
  })

  it('falls back to sending directly when the helper could not be placed', () => {
    const w = windows()
    const p = popoutWindow(false)
    makeFrameSender(p.popout, w.host)(w.frame, message, TOOL.origin)
    expect(w.posted).toEqual([{ message, origin: TOOL.origin }])
  })

  it('answers a hello from a popped-out tool through the helper', () => {
    const w = windows()
    const p = popoutWindow()
    const popoutHost = Object.assign(p.popout, { addEventListener: w.host.addEventListener, removeEventListener: w.host.removeEventListener })
    const stop = attachToolHost({ hostWindow: popoutHost, ownWindow: w.host, frameWindow: () => w.frame, clientId: TOOL.clientId, origin: TOOL.origin, mode: 'popout', theme: () => ({}), relay: async () => ({ status: 200, body: {} }) })
    w.send({ kind: 'krh:hello', protocol: 1 })
    expect(p.viaHelper).toEqual([{ message: { kind: 'krh:init', protocol: 1, clientId: TOOL.clientId, mode: 'popout', theme: {} }, origin: TOOL.origin }])
    expect(w.posted).toEqual([])
    stop()
  })
})

describe('ExternalToolFrame', () => {
  it('draws a sandboxed frame of the registered address with its origin named', () => {
    const html = renderToStaticMarkup(<ExternalToolFrame clientId={TOOL.clientId} label={TOOL.label} origin={TOOL.origin} entryUrl={TOOL.entryUrl} mode="workspace" />)
    expect(html).toContain('data-kr-id="ExternalToolFrame"')
    expect(html).toContain(`src="${TOOL.entryUrl}"`)
    expect(html).toContain(`sandbox="${TOOL_FRAME_SANDBOX}"`)
    expect(html).toContain('referrerPolicy="no-referrer"')
    expect(html).toContain(TOOL.origin)
    expect(TOOL_FRAME_SANDBOX).not.toContain('allow-top-navigation')
    expect(TOOL_FRAME_SANDBOX).not.toContain('allow-modals')
  })
})

describe('ApplicationShell with outside tools', () => {
  const panels = Object.fromEntries(SHELL_NAV_ITEMS.map((item) => [item.id, <p key={item.id}>panel-{item.id}</p>])) as Record<ShellSectionId, ReactNode>

  const menu = { items: buildNavItems([TOOL, SECOND]), onSelectSection: () => undefined, settingsExpanded: false }
  const toolRows = (html: string) => (html.match(/data-kr-element="left-nav-subitem"/g) ?? []).length

  it('lists the outside tools under a Tools heading that folds, one heading for all of them', () => {
    const folded = renderToStaticMarkup(<LeftPanelNavList {...menu} activeSectionId="dashboard" collapsed={false} toolsExpanded={false} />)
    expect((folded.match(/data-kr-element="left-nav-tools"/g) ?? []).length).toBe(1)
    expect(toolRows(folded)).toBe(0)
    const open = renderToStaticMarkup(<LeftPanelNavList {...menu} activeSectionId="dashboard" collapsed={false} toolsExpanded />)
    expect((open.match(/data-kr-element="left-nav-tools"/g) ?? []).length).toBe(1)
    expect(toolRows(open)).toBe(2)
  })

  it('shows the folded heading as the open row while a tool is open, and no heading without tools', () => {
    const id = 'tool:krt_TestToolTestToolTest' as const
    const heading = (html: string) => html.match(/<button[^>]*class="([^"]*)"[^>]*data-kr-element="left-nav-tools"/)?.[1] ?? ''
    expect(heading(renderToStaticMarkup(<LeftPanelNavList {...menu} activeSectionId={id} collapsed={false} toolsExpanded={false} />))).not.toContain('md:bg-transparent')
    expect(heading(renderToStaticMarkup(<LeftPanelNavList {...menu} activeSectionId={id} collapsed={false} toolsExpanded />))).toContain('md:bg-transparent')
    expect(renderToStaticMarkup(<LeftPanelNavList {...menu} items={SHELL_NAV_ITEMS} activeSectionId="dashboard" collapsed={false} toolsExpanded />)).not.toContain('left-nav-tools')
  })

  it('keeps the tools reachable in the narrow strip', () => {
    const html = renderToStaticMarkup(<LeftPanelNavList {...menu} activeSectionId="dashboard" collapsed toolsExpanded />)
    const wrappers = html.match(/<li[^>]*data-kr-element="left-nav-subitem-wrapper"[^>]*>/g) ?? []
    expect(wrappers).toHaveLength(2)
    for (const wrapper of wrappers) expect(wrapper).not.toContain('md:hidden')
  })

  it('puts the Tools heading in the frame when the person may use a tool', () => {
    const html = renderToStaticMarkup(<ApplicationShell user={{ displayName: 'T P', firmName: 'F', avatarInitials: 'TP' }} panels={panels} outsideTools={[TOOL]} versionLabel="v1" />)
    expect(html).toContain('data-kr-element="left-nav-tools"')
    // Folded at first: the Dashboard is open.
    expect(html).not.toContain('data-kr-section-id="tool:krt_TestToolTestToolTest"')
  })
})
