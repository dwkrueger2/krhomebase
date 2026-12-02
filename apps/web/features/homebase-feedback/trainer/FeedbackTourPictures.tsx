// file: apps/web/features/homebase-feedback/trainer/FeedbackTourPictures.tsx
/**
 * The pictures of the Feedback help tour, put together from the shared pieces
 * (`components/trainer/TrainerPictureParts.tsx`; the rules for pictures are there).
 */

import {
  PictureCode,
  PictureCursor,
  PictureHeading,
  PictureMark,
  PictureRedaction,
  PictureWords,
  TrainerPictureFrame,
  TrainerPicturePair,
  TrainerPictureScreen,
} from '@/components/trainer/TrainerPictureParts'

/** Writing the two headings of the request text. */
export function WritePicture() {
  return (
    <TrainerPictureFrame>
      <PictureHeading text="Problem Statement:" x={9} y={18} />
      <PictureWords width={118} x={9} y={25} />
      <PictureWords width={130} x={9} y={35} />
      <PictureWords width={82} x={9} y={45} />
      <PictureCursor x={94} y={42} />
      <PictureHeading text="Recommended Solution:" x={9} y={68} />
      <PictureWords width={96} x={9} y={75} />
    </TrainerPictureFrame>
  )
}

/** A marker inside the request text. */
export function MarkerPicture() {
  return (
    <TrainerPictureFrame>
      <PictureWords width={60} x={9} y={12} />
      <PictureCode text='data-kr-id="TopTitleBar"' width={131} x={9} y={24} />
      <PictureWords width={130} x={9} y={50} />
      <PictureWords width={104} x={9} y={60} />
      <PictureWords width={62} x={9} y={70} />
    </TrainerPictureFrame>
  )
}

/** A screenshot with a rectangle around the problem and a redaction. */
export function ScreenshotPicture() {
  return (
    <TrainerPictureScreen>
      <PictureRedaction height={9} width={46} x={40} y={57} />
      <PictureMark height={25} width={46} x={97} y={56} />
    </TrainerPictureScreen>
  )
}

/** Pick from page: a click on the title bar puts its marker in the text. */
export function PickExample() {
  return (
    <TrainerPicturePair
      after={<MarkerPicture />}
      before={
        <TrainerPictureScreen>
          <PictureMark height={12} width={148} x={1} y={1} />
        </TrainerPictureScreen>
      }
    />
  )
}
