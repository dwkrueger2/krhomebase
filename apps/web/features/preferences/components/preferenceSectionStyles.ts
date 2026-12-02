// file: apps/web/features/preferences/components/preferenceSectionStyles.ts
/**
 * The left bar that marks each section of Settings → User Settings → Preferences (the requester, Dec 2, 2026, web patch
 * 617: "the different sections are difficult to see"). It is the 3px bar of Entry Context's groups
 * (`CommunicationAttributionPanel`), in Identifier Blue, which reads on the light and the dark theme.
 *
 * Shared by the nine sections, so they always match: Preferences, WorkStream view, WorkStream tags, Task Settings,
 * AI model, Help tours, Theme, Theme in action and My colors. The firm theme editor draws the same theme parts without it.
 */
export const PREFERENCE_SECTION_BAR = 'border-l-[3px] border-l-(--kr-theme-accent2)'
