// file: apps/test/note-chips/flagChipStyles.ts
/**
 * Development only (the requester, Dec 8, 2026): the proposed look of a probable chip, a name Tidy with AI noticed
 * that is not tagged yet. "Lets just make it like the flag part of our tour flag but put the flag tails on the left
 * instead of right. Make the outline yellow including the left tags."
 *
 * The tour flag's pennant (`tourFlagBody` in `KRHomebaseIcon`) is a band with a V cut into its free end. Here the cut is
 * on the left (the "tails"), 5px deep, and the right end is square, as the flag's pole side is. One `clip-path` cannot
 * draw a border along the cut, so the chip draws two layers behind its words with Tailwind pseudo-element classes: the
 * whole shape in the yellow line color (`before:`), then the same shape 1px smaller in the fill (`after:`), which leaves
 * a 1px yellow outline all round, along both tails too. The chip itself has no background or border.
 *
 * Today's chip (`PROBABLE_CHIP_STYLES` in `apps/web/features/communications/probableChips.ts`) is a jagged saw edge on
 * the left with no outline there. On approval these strings replace those two, and the note's own HTML does not change
 * (the same `data-ws-probable` span).
 *
 * The shape, `polygon(0 0, 100% 0, 100% 100%, 0 100%, 5px 50%)`, is written out in each class, because Tailwind finds
 * only class names written in full.
 */

/** On the dark Communication Colors (the feed, the composer). */
export const FLAG_CHIP_STYLES = [
  '[&_[data-ws-probable]]:relative [&_[data-ws-probable]]:isolate [&_[data-ws-probable]]:pl-[8px] [&_[data-ws-probable]]:pr-[4px] [&_[data-ws-probable]]:py-[1px]',
  '[&_[data-ws-probable]]:font-semibold [&_[data-ws-probable]]:text-(color:--kr-theme-workstream-tag-probable-text) [&_[data-ws-probable]]:whitespace-nowrap [&_[data-ws-probable]]:cursor-pointer',
  "[&_[data-ws-probable]]:before:absolute [&_[data-ws-probable]]:before:inset-0 [&_[data-ws-probable]]:before:-z-10 [&_[data-ws-probable]]:before:content-['']",
  '[&_[data-ws-probable]]:before:bg-(--kr-theme-workstream-tag-probable-line) [&_[data-ws-probable]]:before:[clip-path:polygon(0_0,100%_0,100%_100%,0_100%,5px_50%)]',
  "[&_[data-ws-probable]]:after:absolute [&_[data-ws-probable]]:after:inset-[1px] [&_[data-ws-probable]]:after:-z-10 [&_[data-ws-probable]]:after:content-['']",
  '[&_[data-ws-probable]]:after:bg-(--kr-theme-workstream-tag-probable-fill) [&_[data-ws-probable]]:after:[clip-path:polygon(0_0,100%_0,100%_100%,0_100%,5px_50%)]',
].join(' ')

/** On a light page (the task card): the fill and words mixed from the line color, as today's page chip does. */
export const FLAG_CHIP_PAGE_STYLES = [
  '[&_[data-ws-probable]]:relative [&_[data-ws-probable]]:isolate [&_[data-ws-probable]]:pl-[8px] [&_[data-ws-probable]]:pr-[4px] [&_[data-ws-probable]]:py-[1px]',
  '[&_[data-ws-probable]]:font-semibold [&_[data-ws-probable]]:text-[color-mix(in_srgb,var(--kr-theme-workstream-tag-probable-line)_35%,var(--kr-theme-text))] [&_[data-ws-probable]]:whitespace-nowrap [&_[data-ws-probable]]:cursor-pointer',
  "[&_[data-ws-probable]]:before:absolute [&_[data-ws-probable]]:before:inset-0 [&_[data-ws-probable]]:before:-z-10 [&_[data-ws-probable]]:before:content-['']",
  '[&_[data-ws-probable]]:before:bg-(--kr-theme-workstream-tag-probable-line) [&_[data-ws-probable]]:before:[clip-path:polygon(0_0,100%_0,100%_100%,0_100%,5px_50%)]',
  "[&_[data-ws-probable]]:after:absolute [&_[data-ws-probable]]:after:inset-[1px] [&_[data-ws-probable]]:after:-z-10 [&_[data-ws-probable]]:after:content-['']",
  '[&_[data-ws-probable]]:after:bg-[color-mix(in_srgb,var(--kr-theme-workstream-tag-probable-line)_28%,var(--kr-theme-card-surface))] [&_[data-ws-probable]]:after:[clip-path:polygon(0_0,100%_0,100%_100%,0_100%,5px_50%)]',
].join(' ')
