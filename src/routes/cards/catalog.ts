import { additions, type Category, type Shape } from './additions.ts'
export type { Category, Shape }

// Each note describes a decision the visitor can test on the live example.
const originals = [
  {
    id: 'place', name: 'Destination', category: 'Travel', effect: 'Zoom & reveal',
    layout: 'White type sits over the dark foreground, leaving the peaks in full view.',
    motion: 'The landscape moves in slowly. The title makes room for trail details without moving the arrow.',
  },
  {
    id: 'shoe', name: 'Product', category: 'Commerce', effect: 'Quick add',
    layout: 'The shoe floats above its shadow. Price and size stay within reach of the same action.',
    motion: 'The shoe lifts as the sizes slide up. Pick a size, then add or remove the pair.',
  },
  {
    id: 'record', name: 'Music player', category: 'Media', effect: 'Vinyl slide',
    layout: 'The overlapping sleeve and record leave the lower half free for playback controls.',
    motion: 'The record slides out of its sleeve. Press play to spin it in time with playback.',
  },
  {
    id: 'profile', name: 'Creator profile', category: 'Social', effect: 'Action menu',
    layout: 'A portrait bridges the cover and the name. Follow stays visible alongside secondary actions.',
    motion: 'Hover over the three dots or press them to see profile options. The portrait lifts independently.',
  },
  {
    id: 'balance', name: 'Balance', category: 'Utility', effect: 'Chart scrub',
    layout: 'A large total sits above a line chart. The time range stays in a separate row.',
    motion: 'Move across the line or use the arrow keys to inspect a value. Change the range to redraw the curve.',
  },
  {
    id: 'stack', name: 'Photo stack', category: 'Media', effect: 'Fan out',
    layout: 'Offset prints suggest more photos behind the front one. Each print keeps its original proportions.',
    motion: 'The prints spread from their bottom edges. Use the arrows to bring another print forward.',
  },
  {
    id: 'ticket', name: 'Event ticket', category: 'Social', effect: 'Tear-off stub',
    layout: 'A perforation separates the poster from the admission details. The large date is easy to scan.',
    motion: 'The stub lifts at the seam. Open it to reveal the event time, venue and section.',
  },
  {
    id: 'weather', name: 'Weather', category: 'Travel', effect: 'Forecast drawer',
    layout: 'The current temperature gets the most space. The hourly forecast shares a single translucent strip.',
    motion: 'The forecast rises over the clouds. Switch units to update every temperature together.',
  },
  {
    id: 'flight', name: 'Boarding pass', category: 'Travel', effect: 'Flight path',
    layout: 'Airport codes anchor the two ends of the journey. The boarding information stays together below.',
    motion: 'The plane travels along the route. Open the pass to switch between flight details and a sample barcode.',
  },
  {
    id: 'plant', name: 'Plant shop', category: 'Commerce', effect: 'Care menu',
    layout: 'A leafy silhouette leaves one edge open for a compact care menu.',
    motion: 'Care controls arrive in sequence. Choose light or watering to read a tip without losing the photo.',
  },
  {
    id: 'timer', name: 'Focus timer', category: 'Utility', effect: 'Dial sweep',
    layout: 'A ring of minute marks surrounds a fixed-width clock, keeping the digits steady as they change.',
    motion: 'Hover to see session lengths. The outer arc tracks the remaining time once the timer starts.',
  },
  {
    id: 'quote', name: 'Testimonial', category: 'Social', effect: 'Reaction bar',
    layout: 'The quote leads. A compact attribution leaves room for feedback at the bottom.',
    motion: 'Hover or tap the reaction button to open a row of choices. Pick the same reaction again to undo it.',
  },
  {
    id: 'recipe', name: 'Recipe', category: 'Media', effect: 'Sliding sheet',
    layout: 'A close crop shows the dish. The title and prep time stay together on a separate sheet.',
    motion: 'The sheet travels up over the photo. Open the ingredients and change portions to scale the quantities.',
  },
  {
    id: 'plan', name: 'Pricing plan', category: 'Commerce', effect: 'Price swap',
    layout: 'The price, billing period and included features follow one reading order.',
    motion: 'Switch billing periods to slide the selected option into place and replace the price.',
  },
  {
    id: 'clock', name: 'World clock', category: 'Travel', effect: 'City picker',
    layout: 'A live local time overlays a city photograph. The time zone follows the city selection.',
    motion: 'The city menu comes into view over the skyline. Pick a different city to crossfade the scene.',
  },
  {
    id: 'tasks', name: 'Checklist', category: 'Utility', effect: 'Progress fill',
    layout: 'A short list keeps all items visible. Each row is a generous clickable target.',
    motion: 'Check off a task to draw a line through it and advance the progress bar.',
  },
  {
    id: 'poll', name: 'Community poll', category: 'Social', effect: 'Vote reveal',
    layout: 'The answers double as a bar chart, so results keep the same order as the choices.',
    motion: 'Pick a response to animate the share of votes. Undo your vote to see the question again.',
  },
  {
    id: 'watch', name: 'Product detail', category: 'Commerce', effect: 'Magnifying lens',
    layout: 'The photo fills most of the surface. A small magnifier marks the zoom control.',
    motion: 'Move across the watches to change the focal point. Use the zoom button for a fixed close-up.',
  },
  {
    id: 'palette', name: 'Color palette', category: 'Media', effect: 'Expanding strips',
    layout: 'The colors touch edge to edge, letting you judge their contrast side by side.',
    motion: 'Hover or focus to widen one strip. Press it to copy its hex code.',
  },
  {
    id: 'invite', name: 'Invitation', category: 'Social', effect: 'Avatar spread',
    layout: 'The date block stands apart from the meeting name. Overlapping portraits keep the guest list compact.',
    motion: 'The portraits spread out to show the guests. Respond to the invitation to update the attendance count.',
  },
  {
    id: 'grade', name: 'Photo comparison', category: 'Media', effect: 'Split slider',
    layout: 'Two versions of the same photo share a crop. A single seam makes the color difference easy to read.',
    motion: 'Drag the handle or use arrow keys to move the seam. Only the visible portion of the upper layer changes.',
  },
  {
    id: 'rings', name: 'Daily activity', category: 'Utility', effect: 'Ring focus',
    layout: 'Three concentric arcs share a center. Each label includes a value so color is never the only cue.',
    motion: 'Choose a metric to highlight its arc and replace the reading at the center.',
  },
  {
    id: 'order', name: 'Order tracking', category: 'Commerce', effect: 'Step expansion',
    layout: 'A vertical timeline connects each delivery milestone to its details.',
    motion: 'Open a step to read the update. The previous one closes to keep the card at a fixed height.',
  },
  {
    id: 'trip', name: 'Travel itinerary', category: 'Travel', effect: 'Image accordion',
    layout: 'Three destinations share a vertical stack. The open row gets the largest share of the space.',
    motion: 'Select a stop to expand its photograph and reveal an activity. The other two stay within reach.',
  },
] as const satisfies readonly {
  id: string
  name: string
  effect: string
  category: Category
  layout: string
  motion: string
}[]

export const cards = [...additions, ...originals]
export type Card = typeof cards[number]
export function shapeOf(card: Card): Shape {
  return 'shape' in card ? card.shape : 'Portrait'
}
export function isNew(card: Card) {
  return additions.some(entry => entry.id === card.id)
}
export type CardId = Card['id']
export type DemoProps = {
  id: CardId
  open: boolean
  toggle: () => void
}

export const principles = [
  ['Start with one focal point', 'Choose the image, number or sentence someone should notice first. Give it the most space, then place the next action nearby.'],
  ['Design the resting state first', 'Keep the title and primary action visible. Reserve hover menus for extras like sharing, reactions or product options.'],
  ['Give motion a job', 'A lift suggests something is clickable. A drawer creates room for detail. Move one group at a time and keep the target under the pointer.'],
  ['Tune both directions', 'Try 150–250 ms for small changes and 250–400 ms for a panel. Leave halfway through and check that the motion reverses smoothly.'],
  ['Keep the menu reachable', 'Avoid gaps between the trigger and menu. Try a tap, Tab and Escape. Give focus a visible outline and keep every option within reach.'],
  ['Test with motion off', 'Use transforms and opacity to keep adjacent cards still. Honor reduced motion by showing the end state immediately.'],
]
