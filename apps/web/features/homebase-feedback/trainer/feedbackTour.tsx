// file: apps/web/features/homebase-feedback/trainer/feedbackTour.tsx
/**
 * The help tour of the Feedback window (`docs/15_Trainer_Help_Tours_Plan.md`, section 4; the requester's words of
 * Dec 2, 2026, made clearer). Markers and Pick from page are for people with developer access only; everyone else
 * relies on screenshots. How to write a tour: `components/trainer/Readme-trainer.md`.
 */

import type { TrainerTour } from '@/components/trainer/trainerTypes'
import { MarkerPicture, PickExample, ScreenshotPicture, WritePicture } from './FeedbackTourPictures'

export const FEEDBACK_TOUR_ID = 'homebase-feedback'

export const feedbackTour: TrainerTour = {
  id: FEEDBACK_TOUR_ID,
  version: 1,
  name: 'Sending feedback',
  area: 'Feedback',
  // The Feedback window goes before the tours of the screen behind it (web patch 650).
  opensFirst: true,
  steps: [
    {
      id: 'kind',
      target: ['feedback-kind-label', 'feedback-kind-field'],
      title: 'What kind of request is it?',
      body: '**Bug:** something is broken or gives a wrong result. **Usability:** it works, but it is hard to find or confusing. **Feature request:** something new. **Question:** you need an answer.',
      summary: { text: 'Bug, usability, feature or question.', place: 'above' },
    },
    {
      id: 'title',
      target: ['feedback-title-label', 'feedback-title-field'],
      title: 'Give it a title',
      body: 'A title is required. It tells us what we are looking at. We fill in the area you are in. You can send that as it is, or add a few words.',
      summary: { text: 'Required. We fill in the area.', place: 'above' },
    },
    {
      id: 'markers',
      audience: 'developer',
      target: ['feedback-marker-chips'],
      title: 'Point to the exact spot',
      body: 'Each part of a screen has a name, called a marker. Markers in your text show up here. They tell the AI exactly where the problem or idea is.',
      summary: { text: 'Markers in your text show up here.', place: { inside: 'details' } },
    },
    {
      id: 'pick',
      audience: 'developer',
      target: ['feedback-pick-row'],
      title: 'Let us find the marker for you',
      body: 'Press Pick from page, then click a part of the main window. Its marker is added to your text at the cursor.',
      art: <PickExample />,
      summary: { text: 'Click a part; its marker is added.', place: { inside: 'details' } },
    },
    {
      id: 'details',
      target: ['feedback-request-text', 'feedback-screenshot-row'],
      title: 'Tell us, and show us',
      pictures: [
        { id: 'write', title: 'Write the details', text: 'Say what happened and what you expected. Detailed notes help us fix it sooner.', art: <WritePicture /> },
        { id: 'markers', audience: 'developer', title: 'Add markers here', text: 'They can sit anywhere in your text.', art: <MarkerPicture /> },
        { id: 'screenshot', title: 'Mark up a screenshot', text: 'Draw a rectangle around the problem. Cover client details with Redact.', art: <ScreenshotPicture /> },
      ],
      summary: { text: 'Write it, then show it.', place: 'below' },
    },
  ],
}
