// file: apps/web/features/communications/trainer/WorkstreamTourPictures.tsx
/**
 * The pictures of the Workstream help tours (web patch 650): the editor, the feed, Entry Context and New contact. Put
 * together from the shared pieces (`components/trainer/TrainerPictureParts.tsx`; the rules for pictures are there).
 * Names and numbers are made up.
 */

import {
  PictureAvatar,
  PictureButton,
  PictureChip,
  PictureCode,
  PictureCursor,
  PictureHeading,
  PictureMark,
  PicturePointer,
  PictureRow,
  PictureText,
  PictureToggle,
  PictureWords,
  TrainerPictureFrame,
  TrainerPicturePair,
} from '@/components/trainer/TrainerPictureParts'

/* ------------------------------------------------------------------ */
/* The editor                                                          */
/* ------------------------------------------------------------------ */

/** Writing the note, with the formatting row above it. */
export function NoteWritePicture() {
  return (
    <TrainerPictureFrame>
      <PictureToggle label="B" on={false} width={12} x={9} y={8} />
      <PictureToggle label="I" on={false} width={12} x={24} y={8} />
      <PictureToggle label="U" on={false} width={12} x={39} y={8} />
      <PictureText muted text="When: Now" x={98} y={17} />
      <PictureWords width={120} x={9} y={32} />
      <PictureWords width={128} x={9} y={42} />
      <PictureWords width={70} x={9} y={52} />
      <PictureCursor x={82} y={49} />
    </TrainerPictureFrame>
  )
}

/** Dictation (web patch 683): the microphone is on; finished words are in the note, words still being heard under it. */
export function DictatePicture() {
  return (
    <TrainerPictureFrame>
      <PictureToggle label="B" on={false} width={12} x={9} y={8} />
      <PictureToggle label="Mic" on width={22} x={24} y={8} />
      <PictureText text="Called the bank." x={9} y={34} />
      <PictureCursor x={80} y={26} />
      <PictureText muted text="left a message..." x={9} y={54} />
    </TrainerPictureFrame>
  )
}

/** Tidy with AI (web patch 685, drawn since 707): the wand is pressed; its result is under the note, to accept or not. */
export function TidyPicture() {
  return (
    <TrainerPictureFrame>
      <PictureToggle label="B" on={false} width={12} x={9} y={8} />
      <PictureToggle label="Wand" on width={30} x={24} y={8} />
      <PictureText muted text="called bank re loan" x={9} y={32} />
      <PictureText text="Called the bank about the loan." x={9} y={50} />
      <PictureButton label="Accept" width={44} x={9} y={62} />
      <PictureText muted text="Keep mine" x={62} y={73} />
    </TrainerPictureFrame>
  )
}

/** A client tag: two at signs and a name list the clients; the pick becomes a link. */
export function ClientTagPicture() {
  return (
    <TrainerPicturePair
      before={
        <TrainerPictureFrame>
          <PictureText text="Called @@Best" x={9} y={20} />
          <PictureCursor x={66} y={12} />
          <PictureRow chosen text="090 Best In Class LLC" width={132} x={9} y={30} />
          <PictureRow text="214 Bestway Farms" width={132} x={9} y={42} />
        </TrainerPictureFrame>
      }
      after={
        <TrainerPictureFrame>
          <PictureText text="Called" x={9} y={20} />
          <PictureChip text="Client 090" width={48} x={37} y={11} />
          <PictureWords width={120} x={9} y={36} />
          <PictureWords width={84} x={9} y={46} />
        </TrainerPictureFrame>
      }
    />
  )
}

/** The usual tags, one a line. */
export function TagListPicture() {
  return (
    <TrainerPictureFrame>
      <PictureCode text="@@" width={22} x={9} y={6} />
      <PictureText text="a client" x={38} y={17} />
      <PictureCode text="##" width={22} x={9} y={27} />
      <PictureText text="a matter (## 090.1)" x={38} y={38} />
      <PictureCode text="!!" width={22} x={9} y={48} />
      <PictureText text="a lead or person" x={38} y={59} />
      <PictureCode text="$$" width={22} x={9} y={69} />
      <PictureText text="a business" x={38} y={80} />
    </TrainerPictureFrame>
  )
}

/** Three plus signs open the New contact box beside the note. */
export function NewContactTagPicture() {
  return (
    <TrainerPicturePair
      before={
        <TrainerPictureFrame>
          <PictureText text="Met with +++" x={9} y={20} />
          <PictureCursor x={60} y={12} />
          <PictureWords width={110} x={9} y={36} />
        </TrainerPictureFrame>
      }
      after={<NewContactBoxPicture />}
    />
  )
}

/* ------------------------------------------------------------------ */
/* The feed                                                            */
/* ------------------------------------------------------------------ */

/** The type buttons above the list: two lit, so only those types show. */
export function FilterPicture() {
  return (
    <TrainerPictureFrame>
      <PictureToggle label="All" on={false} width={20} x={6} y={8} />
      <PictureToggle label="Phone" on width={28} x={29} y={8} />
      <PictureToggle label="Note" on width={24} x={60} y={8} />
      <PictureToggle label="Task" on={false} width={24} x={87} y={8} />
      <PictureToggle label="More" on={false} width={30} x={114} y={8} />
      <PictureHeading text="Phone Call" x={9} y={38} />
      <PictureWords width={110} x={9} y={44} />
      <PictureHeading text="Note" x={9} y={66} />
      <PictureWords width={92} x={9} y={72} />
    </TrainerPictureFrame>
  )
}

/** One entry: the writer's picture, its type, the note, and its tools. */
export function EntryPicture() {
  return (
    <TrainerPictureFrame>
      <PictureAvatar text="AE" x={17} y={18} />
      <PictureHeading text="Ann Example" x={30} y={16} />
      <PictureText muted text="Phone Call · 10:42 AM" x={30} y={26} />
      <PictureWords width={124} x={9} y={40} />
      <PictureWords width={100} x={9} y={50} />
      <PictureToggle label="Open" on={false} width={28} x={9} y={66} />
      <PictureToggle label="Edit" on={false} width={24} x={40} y={66} />
      <PictureToggle label="Reply" on={false} width={28} x={67} y={66} />
      <PictureMark height={60} width={146} x={2} y={4} />
    </TrainerPictureFrame>
  )
}

/** Comments under an entry, and its tasks on a thin line. */
export function CommentsPicture() {
  return (
    <TrainerPictureFrame>
      <PictureHeading text="Comments" x={9} y={14} />
      <PictureAvatar text="JD" x={22} y={30} />
      <PictureWords width={100} x={34} y={28} />
      <PictureAvatar text="AE" x={22} y={50} />
      <PictureWords width={80} x={34} y={48} />
      <PictureCode text="Add a comment..." width={132} x={9} y={64} />
    </TrainerPictureFrame>
  )
}

/** The task line under an entry. */
export function EntryTasksPicture() {
  return (
    <TrainerPictureFrame>
      <PictureWords width={124} x={9} y={12} />
      <PictureWords width={90} x={9} y={22} />
      <PictureToggle label="" on width={12} x={9} y={40} />
      <PictureText text="Send the draft · Dec 8" x={25} y={49} />
      <PictureToggle label="" on={false} width={12} x={9} y={56} />
      <PictureText text="Call back · Dec 9" x={25} y={65} />
      <PictureText muted text="+ Task" x={9} y={84} />
    </TrainerPictureFrame>
  )
}

/** A writer's picture opens their card. */
export function PersonCardPicture() {
  return (
    <TrainerPicturePair
      before={
        <TrainerPictureFrame>
          <PictureAvatar text="AE" x={22} y={22} />
          <PicturePointer x={24} y={24} />
          <PictureWords width={90} x={40} y={20} />
          <PictureWords width={110} x={9} y={50} />
        </TrainerPictureFrame>
      }
      after={
        <TrainerPictureFrame>
          <PictureAvatar text="AE" x={20} y={18} />
          <PictureHeading text="Ann Example" x={33} y={21} />
          <PictureText muted text="Open tasks" x={9} y={42} />
          <PictureWords width={110} x={9} y={48} />
          <PictureText muted text="Entries" x={9} y={68} />
          <PictureWords width={96} x={9} y={74} />
        </TrainerPictureFrame>
      }
    />
  )
}

/* ------------------------------------------------------------------ */
/* Entry Context                                                       */
/* ------------------------------------------------------------------ */

/** A client and its matters, each with Copy and Insert. */
export function ContextClientPicture() {
  return (
    <TrainerPictureFrame>
      <PictureChip text="Client 090" width={48} x={6} y={8} />
      <PictureText text="Best In Class LLC" x={58} y={17} />
      <PictureChip text="090.0" width={30} x={6} y={28} />
      <PictureText text="General Matter" x={40} y={37} />
      <PictureChip text="090.1" width={30} x={6} y={46} />
      <PictureText text="Lease review" x={40} y={55} />
      <PictureToggle label="Copy" on={false} width={26} x={86} y={70} />
      <PictureToggle label="Insert" on width={30} x={115} y={70} />
    </TrainerPictureFrame>
  )
}

/** Resting the pointer on a person opens their details. */
export function ContextPersonPicture() {
  return (
    <TrainerPictureFrame>
      <PictureText text="Ann Example" x={9} y={16} />
      <PicturePointer x={56} y={10} />
      <PictureMark height={14} width={140} x={5} y={6} />
      <PictureText muted text="(555) 010-0199" x={14} y={36} />
      <PictureText muted text="ann@example.com" x={14} y={50} />
      <PictureText muted text="100 Main St, Austin TX" x={14} y={64} />
      <PictureToggle label="Insert" on width={30} x={114} y={74} />
    </TrainerPictureFrame>
  )
}

/** Insert puts the detail into the note at the cursor. */
export function ContextInsertPicture() {
  return (
    <TrainerPicturePair
      before={
        <TrainerPictureFrame>
          <PictureText muted text="ann@example.com" x={9} y={22} />
          <PictureToggle label="Insert" on width={30} x={110} y={14} />
          <PicturePointer x={122} y={22} />
        </TrainerPictureFrame>
      }
      after={
        <TrainerPictureFrame>
          <PictureText text="Emailed ann@example.com" x={9} y={22} />
          <PictureCursor x={113} y={14} />
          <PictureWords width={100} x={9} y={38} />
        </TrainerPictureFrame>
      }
    />
  )
}

/** The billing note: Suggest, then a description and hours to check. */
export function BillingNotePicture() {
  return (
    <TrainerPicturePair
      before={
        <TrainerPictureFrame>
          <PictureHeading text="Billing entry" x={9} y={16} />
          <PictureButton label="Create Billing Entry" width={96} x={9} y={30} />
        </TrainerPictureFrame>
      }
      after={
        <TrainerPictureFrame>
          <PictureWords width={128} x={9} y={12} />
          <PictureWords width={96} x={9} y={22} />
          <PictureCode text="0.3 h" width={34} x={9} y={34} />
          <PictureButton label="Save Changes" width={70} x={9} y={64} />
        </TrainerPictureFrame>
      }
    />
  )
}

/* ------------------------------------------------------------------ */
/* New contact                                                         */
/* ------------------------------------------------------------------ */

/**
 * The New contact box as it is laid out (requester's review, Dec 4, 2026, asked to see it): title, the four kinds,
 * the paste box, name and email filled in, Create. A drawing, never a screenshot (decision of Dec 2, 2026).
 */
export function NewContactBoxPicture() {
  return (
    <TrainerPictureFrame>
      <PictureHeading text="New contact" x={6} y={11} />
      <PictureToggle label="Non-client" on={false} width={41} x={5} y={15} />
      <PictureToggle label="Lead" on width={22} x={48} y={15} />
      <PictureToggle label="Business" on={false} width={34} x={72} y={15} />
      <PictureToggle label="Client" on={false} width={28} x={108} y={15} />
      <PictureCode text="Paste a signature" width={138} x={6} y={30} />
      <PictureText muted text="First" x={6} y={61} />
      <PictureCode text="Ann" width={36} x={30} y={50} />
      <PictureText muted text="Last" x={72} y={61} />
      <PictureCode text="Example" width={52} x={92} y={50} />
      <PictureText muted text="Email" x={6} y={82} />
      <PictureCode text="ann@example.com" width={82} x={30} y={71} />
      <PictureButton label="Create" width={30} x={115} y={73} />
    </TrainerPictureFrame>
  )
}

/** A pasted signature fills the fields. */
export function PasteFillPicture() {
  return (
    <TrainerPicturePair
      before={
        <TrainerPictureFrame>
          <PictureText text="Ann Example" x={9} y={18} />
          <PictureText text="Example Farms LLC" x={9} y={30} />
          <PictureText text="(555) 010-0199" x={9} y={42} />
          <PictureText text="ann@example.com" x={9} y={54} />
        </TrainerPictureFrame>
      }
      after={
        <TrainerPictureFrame>
          <PictureText muted text="First" x={6} y={18} />
          <PictureCode text="Ann" width={44} x={34} y={9} />
          <PictureText muted text="Phone" x={6} y={40} />
          <PictureCode text="(555) 010-0199" width={84} x={34} y={31} />
          <PictureText muted text="Email" x={6} y={62} />
          <PictureCode text="ann@example.com" width={92} x={34} y={53} />
        </TrainerPictureFrame>
      }
    />
  )
}

/** A guessed field is marked Check until it is looked at. */
export function CheckFieldPicture() {
  return (
    <TrainerPictureFrame>
      <PictureText muted text="Last" x={6} y={20} />
      <PictureCode text="Example" width={60} x={30} y={11} />
      <PictureMark height={17} width={60} x={30} y={11} />
      <PictureToggle label="Check" on={false} width={30} x={96} y={13} />
      <PictureText muted text="City" x={6} y={48} />
      <PictureCode text="Austin" width={60} x={30} y={39} />
    </TrainerPictureFrame>
  )
}

/** Create puts the new contact into the note as a link. */
export function CreatedChipPicture() {
  return (
    <TrainerPicturePair
      before={
        <TrainerPictureFrame>
          <PictureButton label="Create" width={40} x={96} y={70} />
          <PicturePointer x={114} y={78} />
          <PictureWords width={110} x={9} y={20} />
          <PictureWords width={80} x={9} y={30} />
        </TrainerPictureFrame>
      }
      after={
        <TrainerPictureFrame>
          <PictureText text="Met with" x={9} y={22} />
          <PictureChip text="Ann Example" width={56} x={48} y={13} />
          <PictureWords width={110} x={9} y={40} />
        </TrainerPictureFrame>
      }
    />
  )
}
