'use client'
// file: apps/web/features/gpt/components/GptDenseEditorParts.client.tsx
/**
 * The pieces of the denser GPT connection editors (the requester, Dec 1, 2026: lay the OpenAI Direct and Cloudflare AI
 * Gateway editor out like the Gemini editor `_v2`). Moved out of `GptGeminiEditor_v2.client.tsx`, unchanged, so both
 * editors draw the same way: the style maps, the ruled label with its info tip (`FieldLabel`), a rate with its $ box
 * (`Rate`), a short number with its name on one line (`InlineNumber`, new), the key box with hold-to-show and
 * Upload .txt (`SecretField`) and the action row (`DenseEditorActions`).
 *
 * Density: the Density Contract in `DESIGN.md` (Operate mode, density 0.7): fields 22px, buttons 24px, 8px card
 * padding, 3px label-to-field gap, 6px between groups, labels beside their fields in a ruled column, two pairs a row from
 * 1024px, help as `GptInfoTip` tooltips instead of lines of their own.
 *
 * Kept at the requester's direction: the 4px Signal Orange left bar and the orange "Selected connection" line (the
 * Impeccable craft floor lists both as defaults to refuse; `DESIGN.md` marks the eyebrow as intended and this feature's
 * look as a stated exception, and the AGENTS files and `DESIGN.md` outrank Impeccable).
 */

import { useRef, useState, type ChangeEvent } from 'react'
import { KRHomebaseIcons } from '@/components/ui/KRHomebaseIcon.client'
import type { GptEditorProps } from '@/features/gpt/components/GptEditorParts.client'
import GptInfoTip from '@/features/gpt/components/GptInfoTip.client'
import { numericInput } from '@/features/gpt/gptGatewayRows'

export const DENSE_LAYOUT_STYLES = {
  /** The editor card: 8px padding, 6px between its groups. */
  section: 'p-[8px] gap-[6px] grid',
  /** Field pairs: label column and field column, twice from 1024px. */
  fieldGrid:
    'gap-x-[3px] gap-y-[3px] grid grid-cols-[max-content_minmax(0,1fr)] lg:grid-cols-[max-content_minmax(0,1fr)_max-content_minmax(0,1fr)] items-center',
  /** A field pair spanning the whole grid width (label plus a field across the rest). */
  pairWide: 'lg:col-span-3',
  /** A field's cell in the grid (the field fills it). */
  pairField: 'min-w-0 grid',
  /** The second pair's label gets a little room after the first pair's field. */
  secondLabel: 'lg:pl-[10px]',
  label: 'pr-[4px] gap-[3px] inline-flex items-center',
  /** Key box, eye and Upload .txt on one line. */
  secretRow: 'gap-[3px] flex items-center',
  /** The three rates (or the sampling numbers) on one line. */
  ratesRow: 'gap-x-[10px] gap-y-[3px] flex flex-wrap items-center',
  rate: 'gap-[3px] inline-flex items-center',
  currency: 'relative inline-flex w-[76px] items-center',
  currencySign: 'absolute left-[5px]',
  /** A short number box in a row of them (Temperature, Top P, Top K). */
  inlineNumber: 'w-[64px]',
  /** Advanced settings: one line closed; endpoint and link when open. */
  advanced: 'pt-[4px]',
  advancedBody: 'mt-[4px] gap-x-[3px] gap-y-[3px] grid grid-cols-[max-content_minmax(0,1fr)] items-center',
  actions: 'gap-[4px] flex flex-wrap items-center',
  eye: 'size-[14px]',
  /** The storage switch row: the tick box beside its words. */
  checkRow: 'gap-[4px] inline-flex items-center',
  /** The key switch and Remove Saved Key on one line (web patch 606). */
  ownKeyRow: 'gap-x-[8px] gap-y-[2px] flex flex-wrap items-center',
  /** The header's top right (web patch 608): the Close button, at the right above Enabled. */
  closeRow: 'flex justify-end',
  closeButton: 'px-[6px] gap-[3px] inline-flex items-center',
  /** The header's right side (web patch 605): Enabled, and INFO under it at the right. */
  headerSide: 'gap-[4px] flex flex-col items-end',
  /** The INFO button (web patch 605; the word only since web patch 606). */
  infoButton: 'px-[8px] inline-flex items-center',
} as const

export const DENSE_STYLES = {
  /** The bar on the left (kept), as the original's section. */
  section: 'border border-[var(--kr-theme-line,#d7dee5)] border-l-4 border-l-[var(--kr-theme-orange,#e45e25)] bg-[var(--kr-theme-card-surface,#fff)] text-[var(--kr-theme-text,#1f3040)]',
  /** The ruled label column (rows of a register), 12px labels. */
  label: 'min-h-[22px] border-b border-[var(--kr-theme-line,#d7dee5)] text-[11px] font-[800] leading-[14px] whitespace-nowrap text-[var(--kr-theme-brand-primary,#21394f)]',
  input:
    'py-[2px] px-[4px] h-[22px] w-full min-w-0 rounded-[2px] border border-[var(--kr-theme-line,#d7dee5)] bg-[var(--kr-theme-card-surface,#fff)] font-[inherit] text-[12px] leading-[16px] text-[var(--kr-theme-text,#1f3040)] focus:border-[var(--kr-theme-orange,#e45e25)] focus:outline-2 focus:outline-solid focus:outline-[color-mix(in_srgb,var(--kr-theme-orange,#e45e25)_18%,transparent)] disabled:cursor-not-allowed disabled:bg-[var(--kr-theme-muted-surface,#eef3f7)] disabled:text-[var(--kr-theme-text-muted,#526172)] disabled:opacity-70',
  /** A text area: the field look at two lines' height (System instruction). */
  textarea: 'h-auto min-h-[22px] resize-y',
  currencySign: 'pointer-events-none z-[1] text-[12px] text-[var(--kr-theme-text-muted,#526172)]',
  currencyInput: 'pl-[14px] tabular-nums text-right',
  revealButton:
    'h-[22px] w-[24px] p-0 inline-flex shrink-0 cursor-pointer items-center justify-center rounded-[2px] border border-[var(--kr-theme-line,#d7dee5)] bg-[var(--kr-theme-muted-surface,#eef3f7)] text-[var(--kr-theme-brand-primary,#21394f)] hover:border-[var(--kr-theme-orange,#e45e25)] focus-visible:border-[var(--kr-theme-orange,#e45e25)] focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-[color-mix(in_srgb,var(--kr-theme-orange,#e45e25)_18%,transparent)]',
  fileButton:
    'h-[22px] px-[6px] shrink-0 cursor-pointer whitespace-nowrap rounded-[2px] border border-[var(--kr-theme-line,#d7dee5)] bg-[var(--kr-theme-muted-surface,#eef3f7)] text-[11px] font-extrabold text-[var(--kr-theme-brand-primary,#21394f)] hover:border-[var(--kr-theme-orange,#e45e25)]',
  /** A rate's short name: the label look without the ruled line. */
  rateLabel: 'gap-[3px] inline-flex items-center text-[11px] font-[800] leading-[14px] whitespace-nowrap text-[var(--kr-theme-brand-primary,#21394f)]',
  /** Figures right-aligned with even-width digits (DESIGN.md D4). */
  number: 'tabular-nums text-right',
  rateUnit: 'text-[10px] text-[var(--kr-theme-text-muted,#526172)]',
  advanced: 'border-t border-[var(--kr-theme-line,#d7dee5)]',
  summary: 'cursor-pointer text-[11px] font-[800] leading-[16px] text-[var(--kr-theme-brand-primary,#21394f)]',
  link: 'text-[11px] text-[var(--kr-theme-brand-primary-active,#0a4f9c)] underline underline-offset-2',
  /** The storage switch's words: small print beside the tick box. */
  checkText: 'text-[11px] leading-[14px] text-[var(--kr-theme-text,#1f3040)]',
  check: 'size-[13px] accent-[var(--kr-theme-orange,#e45e25)]',
  /** 24px buttons; the same colors as the original's (orange primary, navy secondary, outlined ghost). */
  button:
    'py-[3px] px-[8px] h-[24px] cursor-pointer rounded-[2px] border font-[inherit] text-[11px] font-[800] leading-[16px] whitespace-nowrap hover:shadow-[0_0_0_2px_color-mix(in_srgb,var(--kr-theme-orange,#e45e25)_22%,transparent)] focus-visible:shadow-[0_0_0_2px_color-mix(in_srgb,var(--kr-theme-orange,#e45e25)_22%,transparent)] focus-visible:outline-none disabled:cursor-wait disabled:opacity-[.55]',
  primary: 'border-[var(--kr-theme-orange,#e45e25)] bg-[var(--kr-theme-orange,#e45e25)] text-[var(--kr-theme-text-inverse,#fff)]',
  secondary: 'border-[var(--kr-theme-brand-primary,#21394f)] bg-[var(--kr-theme-brand-primary,#21394f)] text-[var(--kr-theme-text-inverse,#fff)]',
  saved: 'cursor-default border-[var(--kr-theme-line,#d7dee5)] bg-[var(--kr-theme-muted-surface,#eef3f7)] text-[var(--kr-theme-text-muted,#526172)] hover:shadow-none disabled:cursor-default disabled:opacity-100',
  ghost: 'border-[var(--kr-theme-line,#d7dee5)] bg-[var(--kr-theme-card-surface,#fff)] text-[var(--kr-theme-brand-primary,#21394f)]',
  /**
   * The INFO button: dark orange with white text (the requester, web patch 606): Signal Orange mixed with 22% black,
   * lighter on hover.
   */
  infoButton:
    'h-[22px] cursor-pointer rounded-[2px] border border-[color-mix(in_srgb,var(--kr-theme-orange,#e45e25)_78%,black)] bg-[color-mix(in_srgb,var(--kr-theme-orange,#e45e25)_78%,black)] text-[11px] font-[800] tracking-[0.06em] text-[var(--kr-theme-text-inverse,#fff)] hover:bg-[var(--kr-theme-orange,#e45e25)] focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-[color-mix(in_srgb,var(--kr-theme-orange,#e45e25)_40%,transparent)]',
  /** Remove Saved Key: an outlined small button in the danger color, beside the key switch (web patch 606). */
  removeKeyButton:
    'h-[20px] px-[6px] shrink-0 cursor-pointer whitespace-nowrap rounded-[2px] border border-[var(--kr-theme-danger,#b42318)] bg-[var(--kr-theme-card-surface,#fff)] text-[11px] font-extrabold text-[var(--kr-theme-danger,#b42318)] hover:bg-[color-mix(in_srgb,var(--kr-theme-danger,#b42318)_8%,transparent)] disabled:cursor-wait disabled:opacity-50',
  /** Close (web patch 608): a small outlined button that hides the editor. */
  closeButton:
    'h-[20px] cursor-pointer rounded-[2px] border border-[var(--kr-theme-line,#d7dee5)] bg-[var(--kr-theme-card-surface,#fff)] text-[11px] font-[800] text-[var(--kr-theme-brand-primary,#21394f)] hover:border-[var(--kr-theme-orange,#e45e25)] focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-[color-mix(in_srgb,var(--kr-theme-orange,#e45e25)_40%,transparent)]',
  /** Greyed buttons beside a greyed key box. */
  buttonDisabled: 'disabled:cursor-not-allowed disabled:opacity-50',
} as const

/** One label of the ruled label column, with an optional info tooltip. */
export function FieldLabel({ htmlFor, text, info, className = '' }: { htmlFor?: string; text: string; info?: string; className?: string }) {
  return (
    <label className={`${DENSE_LAYOUT_STYLES.label} ${className} ${DENSE_STYLES.label}`} htmlFor={htmlFor}>
      {text}
      {info ? <GptInfoTip label={info} panel /> : null}
    </label>
  )
}

/** One rate: its short name, the $ box and "/ 1M". */
export function Rate({ id, label, value, onChange }: { id: string; label: string; value: number; onChange: (value: number) => void }) {
  return (
    <span className={DENSE_LAYOUT_STYLES.rate}>
      <label className={DENSE_STYLES.rateLabel} htmlFor={id}>{label}</label>
      <span className={DENSE_LAYOUT_STYLES.currency}>
        <span aria-hidden="true" className={`${DENSE_LAYOUT_STYLES.currencySign} ${DENSE_STYLES.currencySign}`}>$</span>
        <input className={`${DENSE_STYLES.input} ${DENSE_STYLES.currencyInput}`} id={id} min={0} onChange={(event) => onChange(Number(event.target.value) || 0)} step={0.001} type="number" value={numericInput(value)} />
      </span>
      <span className={DENSE_STYLES.rateUnit}>/ 1M tokens</span>
    </span>
  )
}

/** A short number with its name (and optional info tip) on one line, for a row of them (Temperature, Top P, Top K). */
export function InlineNumber({ id, label, info, value, onChange, min, max, step, disabled = false }: { id: string; label: string; info?: string; value: number; onChange: (value: number) => void; min: number; max: number; step: number; disabled?: boolean }) {
  return (
    <span className={DENSE_LAYOUT_STYLES.rate}>
      <label className={DENSE_STYLES.rateLabel} htmlFor={id}>
        {label}
        {info ? <GptInfoTip label={info} panel /> : null}
      </label>
      <input className={`${DENSE_STYLES.input} ${DENSE_STYLES.number} ${DENSE_LAYOUT_STYLES.inlineNumber}`} disabled={disabled} id={id} max={max} min={min} onChange={(event) => onChange(Number(event.target.value) || 0)} step={step} type="number" value={numericInput(value)} />
    </span>
  )
}

/**
 * The key box with hold-to-show and Upload .txt (the Gemini editor's, now shared). The key is read in the browser and
 * sent only by the credential save; it is never returned.
 */
export function SecretField({ id, label, note, value, hasKey, element, onChange, disabled = false, disabledPlaceholder }: { id: string; label: string; note: string; value: string; hasKey: boolean; element: string; onChange: (value: string) => void; disabled?: boolean; disabledPlaceholder?: string }) {
  const [show, setShow] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)

  /** Reads a .txt file in the browser and puts its text in the key field (never sent until the credential save). */
  function handleFile(event: ChangeEvent<HTMLInputElement>): void {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    void file.text().then((text) => onChange(text.trim()))
  }

  return (
    <span className={DENSE_LAYOUT_STYLES.secretRow} data-kr-element={element}>
      <input
        autoComplete="new-password"
        className={DENSE_STYLES.input}
        disabled={disabled}
        id={id}
        onChange={(event) => onChange(event.target.value)}
        placeholder={disabled && disabledPlaceholder ? disabledPlaceholder : hasKey ? 'Enter a replacement key to change it' : 'Enter or upload an API key'}
        title={note}
        type={show ? 'text' : 'password'}
        value={value}
      />
      <button
        aria-label={`Hold to show ${label}`}
        className={`${DENSE_STYLES.revealButton} ${DENSE_STYLES.buttonDisabled}`}
        disabled={disabled}
        onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') setShow(true) }}
        onKeyUp={(event) => { if (event.key === 'Enter' || event.key === ' ') setShow(false) }}
        onPointerCancel={() => setShow(false)}
        onPointerDown={() => setShow(true)}
        onPointerLeave={() => setShow(false)}
        onPointerUp={() => setShow(false)}
        title="Hold to show API key"
        type="button"
      >
        <KRHomebaseIcons.Eye className={DENSE_LAYOUT_STYLES.eye} />
      </button>
      {/* The file box is hidden; this button opens it. */}
      <button className={`${DENSE_STYLES.fileButton} ${DENSE_STYLES.buttonDisabled}`} disabled={disabled} onClick={() => fileInput.current?.click()} title={note} type="button">Upload .txt</button>
      <input accept=".txt,text/plain" className="hidden" onChange={handleFile} ref={fileInput} type="file" />
    </span>
  )
}

/** Close (web patch 608): hides the editor; the page asks "Leave without saving?" first when there is unsaved work. */
export function EditorCloseButton({ onClose }: { onClose: () => void }) {
  return (
    <span className={DENSE_LAYOUT_STYLES.closeRow}>
      <button aria-label="Close the editor" className={`${DENSE_LAYOUT_STYLES.closeButton} ${DENSE_STYLES.closeButton}`} data-kr-action="gpt-editor-close" onClick={onClose} title="Close the editor" type="button">
        <KRHomebaseIcons.Close className="h-[9px] w-[9px]" />
        Close
      </button>
    </span>
  )
}

/** The words of the action row: the Gemini editor's, or the OpenAI / Cloudflare editor's (as the original `GptEditorActions`). */
const ACTION_WORDS = {
  gemini: {
    element: 'gemini-model-actions',
    save: 'Update Settings',
    saving: 'Updating...',
    saveTitle: 'Save non-secret Gemini settings such as key name, project metadata, token limit, endpoint, and usage rates.',
    credential: 'Update API Credential',
    credentialBusy: 'Updating Credential...',
    credentialTitle: 'Encrypt and save the Gemini API credential separately from model settings.',
  },
  shared: {
    element: 'gpt-model-actions',
    save: 'Save Settings',
    saving: 'Saving...',
    saveTitle: 'Save the model settings and the non-secret connection values (key name, account, gateway, rates).',
    credential: 'Save Credential',
    credentialBusy: 'Saving Credential...',
    credentialTitle: 'Encrypt and save the credential separately from model settings.',
  },
} as const

/**
 * The actions, 24px tall: Check GPT Readiness, save settings, Discard Changes (web patch 606), the credential, the
 * usage report, Delete. Save is greyed while the form equals what was saved and turns Signal Orange with white text
 * once it differs (the Unsaved Changes Standard, rule 2; its words stay the editor's own, the requester, Dec 1, 2026);
 * Discard Changes is live while there is anything to discard.
 */
export function DenseEditorActions(props: GptEditorProps & { variant: 'gemini' | 'shared'; credentialDisabled?: boolean }) {
  const { busy, settingsSaved, credential } = props
  const words = ACTION_WORDS[props.variant]
  const settingsLabel = busy === 'save' ? words.saving : words.save
  const canDiscard = Boolean(props.discardChanges) && (props.hasUnsavedWork ?? !settingsSaved)
  return (
    <div className={DENSE_LAYOUT_STYLES.actions} data-kr-element={words.element}>
      <button className={`${DENSE_STYLES.button} ${DENSE_STYLES.primary}`} disabled={busy !== null} onClick={props.checkReadiness} title={`Sends the fixed readiness prompt to this connection.
Model: ${props.model.displayName} (${props.model.model}${props.model.gptCode ? `, ${props.model.gptCode}` : ''})${props.model.isDefault ? ', the firm default' : ''}.`} type="button">{busy === 'readiness' ? 'Checking...' : 'Check GPT Readiness'}</button>
      <button
        className={`${DENSE_STYLES.button} ${settingsSaved ? DENSE_STYLES.saved : DENSE_STYLES.primary}`}
        data-kr-action="gpt-save-settings"
        disabled={busy !== null || settingsSaved}
        onClick={props.saveSettings}
        title={settingsSaved ? 'Nothing has changed since the last save.' : words.saveTitle}
        type="button"
      >
        {settingsLabel}
      </button>
      {props.discardChanges ? (
        <button
          className={`${DENSE_STYLES.button} ${canDiscard ? DENSE_STYLES.ghost : DENSE_STYLES.saved}`}
          data-kr-action="gpt-discard-changes"
          disabled={busy !== null || !canDiscard}
          onClick={props.discardChanges}
          title="Put every field back to what was saved, and clear a typed key."
          type="button"
        >
          Discard Changes
        </button>
      ) : null}
      <button className={`${DENSE_STYLES.button} ${DENSE_STYLES.secondary}`} disabled={busy !== null || !credential.key || props.credentialDisabled === true} onClick={props.saveCredential} title={words.credentialTitle} type="button">
        {busy === 'credential' ? words.credentialBusy : words.credential}
      </button>
      <button className={`${DENSE_STYLES.button} ${DENSE_STYLES.ghost}`} disabled={busy !== null} onClick={props.loadUsageReport} type="button">{busy === 'report' ? 'Refreshing...' : 'Refresh Usage Report'}</button>
      <button className={`${DENSE_STYLES.button} ${DENSE_STYLES.ghost}`} data-kr-action="delete-gpt-connection" disabled={busy !== null} onClick={props.onDelete} type="button">{busy === 'delete' ? 'Deleting...' : 'Delete Connection'}</button>
    </div>
  )
}
