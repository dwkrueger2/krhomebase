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
 * **Built** in web patch 691 (the requester, Dec 9, 2026: "I really like those flags better than the previous one"):
 * the flag's classes are now `PROBABLE_CHIP_STYLES` and `PROBABLE_CHIP_PAGE_STYLES` in
 * `apps/web/features/communications/probableChips.ts`. The saw-tooth edge of web patch 687 is kept here only, as
 * `SAW_CHIP_STYLES` and `SAW_CHIP_PAGE_STYLES`, so the page can still show the two side by side.
 *
 * The shape, `polygon(0 0, 100% 0, 100% 100%, 0 100%, 5px 50%)`, is written out in each class, because Tailwind finds
 * only class names written in full.
 */

/** The saw-tooth chip of web patch 687, replaced by the flag in web patch 691: kept for the comparison only. */
export const SAW_CHIP_STYLES = `[&_[data-ws-probable]]:pl-[7px] [&_[data-ws-probable]]:pr-[3px] [&_[data-ws-probable]]:rounded-r-[3px] [&_[data-ws-probable]]:border-y [&_[data-ws-probable]]:border-r [&_[data-ws-probable]]:border-(--kr-theme-workstream-tag-probable-line) [&_[data-ws-probable]]:bg-(--kr-theme-workstream-tag-probable-fill) [&_[data-ws-probable]]:font-semibold [&_[data-ws-probable]]:text-(color:--kr-theme-workstream-tag-probable-text) [&_[data-ws-probable]]:whitespace-nowrap [&_[data-ws-probable]]:cursor-pointer [&_[data-ws-probable]]:[clip-path:polygon(4px_0,100%_0,100%_100%,4px_100%,0_87.5%,4px_75%,0_62.5%,4px_50%,0_37.5%,4px_25%,0_12.5%)]`

/** The saw-tooth chip on a light page (web patch 687). */
export const SAW_CHIP_PAGE_STYLES = `[&_[data-ws-probable]]:pl-[7px] [&_[data-ws-probable]]:pr-[3px] [&_[data-ws-probable]]:rounded-r-[3px] [&_[data-ws-probable]]:border-y [&_[data-ws-probable]]:border-r [&_[data-ws-probable]]:border-(--kr-theme-workstream-tag-probable-line) [&_[data-ws-probable]]:bg-[color-mix(in_srgb,var(--kr-theme-workstream-tag-probable-line)_28%,transparent)] [&_[data-ws-probable]]:font-semibold [&_[data-ws-probable]]:text-[color-mix(in_srgb,var(--kr-theme-workstream-tag-probable-line)_35%,var(--kr-theme-text))] [&_[data-ws-probable]]:whitespace-nowrap [&_[data-ws-probable]]:cursor-pointer [&_[data-ws-probable]]:[clip-path:polygon(4px_0,100%_0,100%_100%,4px_100%,0_87.5%,4px_75%,0_62.5%,4px_50%,0_37.5%,4px_25%,0_12.5%)]`
