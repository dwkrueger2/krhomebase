'use client'
// file: apps/web/features/communications/components/WorkstreamComments.client.tsx
/**
 * An entry's comments: the replies to it (web patch 598, API patch 63, the requester, Nov 30, 2026: "Lets just make
 * the reply to be a comment. And change the 'next things to do' to 'Comments'"). Drawn in the entry's full view
 * (`WorkstreamEntryDialog`, in place and as the pop-up), where "Next things to do" was.
 *
 * - The list: each comment with its writer and time, oldest first, read from `workstream_activity_comment` when the
 *   view opens (`fetchWorkstreamComments`; not asked at all when the entry's count says there are none).
 * - The box under it: "Add comment" (or Ctrl+Enter) saves it as the signed-in person (`addWorkstreamComment`); the
 *   parent is told the new count, so the rows and the feed show it (the comment signifier).
 * - A typed comment not yet added counts as unsaved work (`onDirtyChange`), so leaving asks "Leave without saving?".
 * - `focusOnOpen` (Reply) puts the cursor in the box when the view opens.
 *
 * Changed Nov 30, 2026 (web patch 599, API patch 64, the requester: "edit and delete for own comments. Also indent the
 * comments so that it looks different than the main message block"):
 * - The person who wrote a comment (`byViewer`) has a pencil and a wastebasket on it. The pencil turns the comment
 *   into a box with Cancel and Save Changes (Signal Orange, its place kept, shown only while the text differs: the
 *   Unsaved Changes Standard); a changed comment says "edited". The wastebasket asks "Delete comment?" first
 *   (`U6ConfirmationDialog`). Nobody else sees either tool (the API refuses them too).
 * - A comment being changed counts as unsaved work, as a typed new comment does.
 * - The whole Comments block is indented under the note, with a thin guide line on its left, and each comment sits
 *   on the raised surface, so the replies read as nested under the entry and not as part of its note.
 *
 * Communication Colors, Density Contract sizes (12px text, 20px icon buttons, 24px buttons, 3px corners).
 */

import type { WorkstreamComment } from '@krhomebase/contracts'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { U6ConfirmationDialog } from '@/components/dialogs/U6ConfirmationDialog.client'
import KRCodeText from '@/components/ui/KRCodeText.client'
import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import { L } from '@/lib/KRUtilities'
import { addWorkstreamComment, deleteWorkstreamComment, fetchWorkstreamComments, updateWorkstreamComment } from '../api.client'
import { communicationDateLabel } from '../communicationTypes'

export interface WorkstreamCommentsProps {
  wsid: string
  /** How many comments the entry has (the list is not read when there are none). */
  commentCount: number
  /** The list when the caller already has it; it is then not read again (also how the tests draw a list). */
  initialComments?: readonly WorkstreamComment[]
  /** Puts the cursor in the comment box when drawn (Reply). */
  focusOnOpen?: boolean
  /** Told the entry's count after a comment is added or deleted. */
  onCountChange?: (count: number) => void
  /** Told while a typed comment has not been added, or a comment being changed differs from its saved text. */
  onDirtyChange?: (dirty: boolean) => void
}

/** Color, type, border, and general-esthetic utilities (Communication Colors). */
const STYLES = {
  // Web patch 599: the guide line on the left of the indented block.
  shell: 'border-l-2 border-l-(--kr-theme-communication-line)',
  eyebrow: 'm-0 text-[10px] font-[900] uppercase tracking-[0.07em] text-(color:--kr-theme-communication-text-muted)',
  helper: 'm-0 text-[11px] text-(color:--kr-theme-communication-text-muted)',
  item: 'rounded-[3px] bg-(--kr-theme-communication-surface-raised) text-[12px] leading-[1.3]',
  author: 'text-[11px] font-[800] text-(color:--kr-theme-communication-text)',
  time: 'text-[10px] text-(color:--kr-theme-communication-text-subtle)',
  body: 'm-0 whitespace-pre-line [overflow-wrap:anywhere] text-(color:--kr-theme-communication-text)',
  box: 'rounded-[3px] border border-(--kr-theme-communication-line) bg-(--kr-theme-communication-surface) text-[12px] leading-[1.3] text-(color:--kr-theme-communication-text) outline-none focus:border-(--kr-theme-communication-accent-strong) disabled:opacity-60',
  error: 'm-0 text-[11px] font-[700] text-(color:--kr-theme-danger)',
  add: 'cursor-pointer rounded-[3px] border border-(--kr-theme-communication-accent-strong) bg-(--kr-theme-communication-accent-strong) text-[11px] font-[800] text-(color:--kr-theme-communication-surface-elevated) hover:bg-(--kr-theme-communication-accent) disabled:cursor-not-allowed disabled:opacity-50',
  tool: 'cursor-pointer rounded-[3px] border border-transparent bg-transparent text-(color:--kr-theme-communication-text-subtle) hover:border-(--kr-theme-communication-line) hover:text-(color:--kr-theme-communication-text) disabled:cursor-not-allowed disabled:opacity-50',
  toolDanger: 'cursor-pointer rounded-[3px] border border-transparent bg-transparent text-(color:--kr-theme-communication-text-subtle) hover:border-(--kr-theme-danger) hover:text-(color:--kr-theme-danger) disabled:cursor-not-allowed disabled:opacity-50',
  cancel: 'cursor-pointer rounded-[3px] border border-(--kr-theme-communication-line) bg-transparent text-[11px] font-[800] text-(color:--kr-theme-communication-text-muted) hover:border-(--kr-theme-communication-accent-strong) hover:text-(color:--kr-theme-communication-text) disabled:cursor-not-allowed disabled:opacity-50',
  // The Unsaved Changes Standard: Save Changes in Signal Orange with white text, the brightest button while dirty.
  saveChanges: 'cursor-pointer rounded-[3px] border border-(--kr-theme-orange) bg-(--kr-theme-orange) text-[11px] font-[800] text-white disabled:cursor-not-allowed disabled:opacity-50',
} as const

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  // Web patch 599: indented under the note (16px), its guide line 8px from the comments.
  shell: 'mt-[2px] ml-[16px] pl-[8px] gap-[3px] grid',
  list: 'm-0 p-0 gap-[3px] grid list-none',
  item: 'px-[6px] py-[3px]',
  byline: 'gap-x-[6px] flex flex-wrap items-center',
  tools: 'ml-auto gap-[2px] flex items-center',
  tool: 'size-[20px] p-0 inline-flex items-center justify-center',
  toolIcon: 'size-[12px]',
  composer: 'gap-[4px] grid grid-cols-[minmax(0,1fr)_auto] items-end max-[767px]:grid-cols-1',
  box: 'min-h-[40px] w-full px-[6px] py-[3px] resize-y',
  add: 'min-h-[24px] px-[8px] py-[2px] gap-[4px] inline-flex items-center justify-self-end',
  editActions: 'mt-[3px] gap-[6px] flex flex-wrap items-center justify-end',
  button: 'min-h-[24px] px-[8px] py-[2px] gap-[4px] inline-flex items-center',
} as const

/** "2 comments", "1 comment". */
export function commentCountLabel(count: number): string {
  return `${count} comment${count === 1 ? '' : 's'}`
}

/** "Nov 30 2:05 PM", with " · edited Nov 30 2:09 PM" when its writer changed it. */
export function commentTimeLabel(comment: Pick<WorkstreamComment, 'createdAt' | 'updatedAt'>): string {
  const written = communicationDateLabel(comment.createdAt)
  return comment.updatedAt && comment.updatedAt !== comment.createdAt ? `${written} · edited ${communicationDateLabel(comment.updatedAt)}` : written
}

/** Draws an entry's comments and the box that adds one. */
export default function WorkstreamComments({ commentCount, focusOnOpen = false, initialComments, onCountChange, onDirtyChange, wsid }: WorkstreamCommentsProps) {
  const [comments, setComments] = useState<WorkstreamComment[] | null>(initialComments ? [...initialComments] : commentCount > 0 ? null : [])
  const [loadError, setLoadError] = useState('')
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState('')
  // Web patch 599: the one comment being changed, its text, and the comment waiting for "Delete comment?".
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null)
  const [editBusy, setEditBusy] = useState(false)
  const [editError, setEditError] = useState('')
  const [deleting, setDeleting] = useState<WorkstreamComment | null>(null)
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const boxRef = useRef<HTMLTextAreaElement | null>(null)
  const hasComments = commentCount > 0
  const knownAtStart = Boolean(initialComments)

  // The list, read once when the view opens (none to read when the count is 0, or when the caller gave it).
  useEffect(() => {
    if (!hasComments || knownAtStart) return
    let cancelled = false
    fetchWorkstreamComments(wsid)
      .then((data) => {
        if (!cancelled) setComments(data.comments)
      })
      .catch((error: unknown) => {
        if (cancelled) return
        L(`[WORKSTREAM_COMMENTS:118] list failed wsid=${wsid}`)
        setComments([])
        setLoadError(error instanceof Error ? error.message : 'The comments could not be read.')
      })
    return () => {
      cancelled = true
    }
    // The count changes when a comment is added here; the list is kept then, not read again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wsid])

  useEffect(() => {
    if (focusOnOpen) boxRef.current?.focus()
  }, [focusOnOpen])

  const editedComment = editing ? (comments ?? []).find((comment) => comment.id === editing.id) ?? null : null
  const editChanged = Boolean(editing && editedComment && editing.text.trim() !== editedComment.body)
  const dirty = draft.trim() !== '' || editChanged
  const onDirtyChangeRef = useRef(onDirtyChange)
  onDirtyChangeRef.current = onDirtyChange
  useEffect(() => {
    onDirtyChangeRef.current?.(dirty)
  }, [dirty])

  /** Adds the typed comment; a refusal keeps the text and says why. */
  async function add(): Promise<void> {
    const body = draft.trim()
    if (!body || sending) return
    setSending(true)
    setSendError('')
    try {
      const saved = await addWorkstreamComment(wsid, body)
      setComments((current) => [...(current ?? []), saved.comment])
      setDraft('')
      onCountChange?.(saved.commentCount)
      L(`[WORKSTREAM_COMMENTS:151] added wsid=${wsid} count=${saved.commentCount}`)
    } catch (error) {
      setSendError(error instanceof Error ? error.message : 'The comment was not added.')
    } finally {
      setSending(false)
    }
  }

  /** Saves the changed text of one's own comment; a refusal keeps the box open and says why (web patch 599). */
  async function saveEdit(): Promise<void> {
    if (!editing || !editChanged || editBusy) return
    const body = editing.text.trim()
    if (!body) {
      setEditError('Write the comment, or delete it.')
      return
    }
    setEditBusy(true)
    setEditError('')
    try {
      const saved = await updateWorkstreamComment(wsid, editing.id, body)
      setComments((current) => (current ?? []).map((comment) => (comment.id === saved.comment.id ? saved.comment : comment)))
      setEditing(null)
      L(`[WORKSTREAM_COMMENTS:173] changed wsid=${wsid} comment=${saved.comment.id}`)
    } catch (error) {
      setEditError(error instanceof Error ? error.message : 'The comment was not changed.')
    } finally {
      setEditBusy(false)
    }
  }

  /** Deletes one's own comment after "Delete comment?" (web patch 599). */
  async function confirmDelete(): Promise<void> {
    if (!deleting) return
    setDeleteBusy(true)
    setDeleteError('')
    try {
      const result = await deleteWorkstreamComment(wsid, deleting.id)
      setComments((current) => (current ?? []).filter((comment) => comment.id !== result.commentId))
      if (editing?.id === result.commentId) setEditing(null)
      setDeleting(null)
      onCountChange?.(result.commentCount)
      L(`[WORKSTREAM_COMMENTS:192] deleted wsid=${wsid} count=${result.commentCount}`)
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : 'The comment was not deleted.')
    } finally {
      setDeleteBusy(false)
    }
  }

  const shown = comments ?? []
  return (
    <section aria-label="Comments" className={`${LAYOUT_STYLES.shell} ${STYLES.shell}`} data-kr-element="workstream-comments">
      <p className={STYLES.eyebrow}>Comments{shown.length || hasComments ? ` (${comments === null ? commentCount : shown.length})` : ''}</p>
      {comments === null ? <RainbowBusySpinner busy label="Loading comments..." size={12} /> : null}
      {loadError ? (
        <p className={STYLES.error} role="alert">
          {loadError}
        </p>
      ) : null}
      {shown.length ? (
        <ol className={LAYOUT_STYLES.list} data-kr-element="workstream-comment-list">
          {shown.map((comment) => {
            const isEditing = editing?.id === comment.id
            return (
              <li key={comment.id} className={`${LAYOUT_STYLES.item} ${STYLES.item}`} data-kr-element="workstream-comment" data-kr-record-id={comment.id}>
                <div className={LAYOUT_STYLES.byline}>
                  <strong className={STYLES.author}>{comment.authorLabel}</strong>
                  <time className={STYLES.time} dateTime={comment.updatedAt ?? comment.createdAt}>
                    {commentTimeLabel(comment)}
                  </time>
                  {/* Only the writer may change or delete a comment (web patch 599). */}
                  {comment.byViewer && !isEditing ? (
                    <span className={LAYOUT_STYLES.tools}>
                      <button
                        aria-label="Edit your comment"
                        className={`${LAYOUT_STYLES.tool} ${STYLES.tool}`}
                        data-kr-element="workstream-comment-edit"
                        disabled={Boolean(editing && editChanged)}
                        title="Edit your comment"
                        type="button"
                        onClick={() => {
                          setEditError('')
                          setEditing({ id: comment.id, text: comment.body })
                        }}
                      >
                        <KRHomebaseIcon className={LAYOUT_STYLES.toolIcon} name="pencil" />
                      </button>
                      <button
                        aria-label="Delete your comment"
                        className={`${LAYOUT_STYLES.tool} ${STYLES.toolDanger}`}
                        data-kr-element="workstream-comment-delete"
                        title="Delete your comment"
                        type="button"
                        onClick={() => {
                          setDeleteError('')
                          setDeleting(comment)
                        }}
                      >
                        <KRHomebaseIcon className={LAYOUT_STYLES.toolIcon} name="trash" />
                      </button>
                    </span>
                  ) : null}
                </div>
                {isEditing && editing ? (
                  <>
                    <textarea
                      aria-label="Change your comment"
                      autoFocus
                      className={`${LAYOUT_STYLES.box} ${STYLES.box}`}
                      data-kr-element="workstream-comment-edit-box"
                      disabled={editBusy}
                      maxLength={5000}
                      rows={2}
                      value={editing.text}
                      onChange={(event) => setEditing({ id: comment.id, text: event.target.value })}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
                          event.preventDefault()
                          void saveEdit()
                        }
                      }}
                    />
                    <div className={LAYOUT_STYLES.editActions}>
                      <button className={`${LAYOUT_STYLES.button} ${STYLES.cancel}`} data-kr-element="workstream-comment-edit-cancel" disabled={editBusy} type="button" onClick={() => setEditing(null)}>
                        Cancel
                      </button>
                      {/* Its place is kept; it shows only while the text differs (Unsaved Changes Standard). */}
                      <button className={`${LAYOUT_STYLES.button} ${STYLES.saveChanges} ${editChanged ? '' : 'invisible'}`} data-kr-element="workstream-comment-edit-save" disabled={!editChanged || editBusy} type="button" onClick={() => void saveEdit()}>
                        {editBusy ? <RainbowBusySpinner ariaLabel="Saving the comment" busy size={12} /> : null}
                        {editBusy ? 'Saving...' : 'Save Changes'}
                      </button>
                    </div>
                    {editError ? (
                      <p className={STYLES.error} role="alert">
                        {editError}
                      </p>
                    ) : null}
                  </>
                ) : (
                  <p className={STYLES.body}><KRCodeText text={comment.body} tone="dark" /></p>
                )}
              </li>
            )
          })}
        </ol>
      ) : comments !== null && !loadError ? (
        <p className={STYLES.helper}>No comments yet.</p>
      ) : null}
      {/* The reply: a comment saved as the signed-in person. */}
      <div className={LAYOUT_STYLES.composer} data-kr-element="workstream-comment-composer">
        <textarea
          ref={boxRef}
          aria-label="Write a comment"
          className={`${LAYOUT_STYLES.box} ${STYLES.box}`}
          disabled={sending}
          maxLength={5000}
          placeholder="Reply with a comment... (Ctrl+Enter adds it)"
          rows={2}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
              event.preventDefault()
              void add()
            }
          }}
        />
        <button className={`${LAYOUT_STYLES.add} ${STYLES.add}`} data-kr-element="workstream-comment-add" disabled={draft.trim() === '' || sending} type="button" onClick={() => void add()}>
          {sending ? <RainbowBusySpinner ariaLabel="Adding the comment" busy size={12} /> : null}
          {sending ? 'Adding...' : 'Add comment'}
        </button>
      </div>
      {sendError ? (
        <p className={STYLES.error} role="alert">
          {sendError}
        </p>
      ) : null}
      {/* "Delete comment?" (web patch 599), drawn into the body above the page and any pop-up. */}
      {deleting && typeof document !== 'undefined'
        ? createPortal(
            <div data-kr-theme-scope="krhomebase">
              <U6ConfirmationDialog
                busy={deleteBusy}
                confirmLabel="Delete comment"
                description="This permanently deletes your comment from the entry."
                error={deleteError}
                open
                title="Delete comment?"
                onCancel={() => {
                  if (!deleteBusy) setDeleting(null)
                }}
                onConfirm={() => void confirmDelete()}
              />
            </div>,
            document.body,
          )
        : null}
    </section>
  )
}
