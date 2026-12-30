export const collections = {
  Lifestyle: ['Real estate', 'Automotive', 'Fashion', 'Interior design', 'Restaurants', 'Pet adoption'],
  Entertainment: ['Gaming', 'Cinema', 'Books', 'Sports', 'Art gallery', 'Typography'],
  Technology: ['Developer tools', 'Cloud storage', 'Recruitment', 'Project management', 'Smart home', 'AI tools'],
  Business: ['Banking', 'Investments', 'Invoicing', 'Crowdfunding', 'Loyalty rewards', 'Analytics'],
  Discovery: ['Astronomy', 'Education', 'Wellness', 'Wildlife', 'Architecture', 'Geography'],
  Originals: ['Travel', 'Commerce', 'Media', 'Social', 'Utility'],
} as const

export type Category = typeof collections[keyof typeof collections][number]
export const shapes = ['Portrait', 'Landscape', 'Square', 'Round', 'Asymmetric'] as const
export type Shape = typeof shapes[number]

export const additions = [
  {
    id: 'coupe', category: 'Automotive', name: 'Sport coupe', effect: 'Paint configurator',
    layout: 'Paint swatches sit below the car, with an independent switch for the lights.',
    motion: 'Pick a paint color, then switch on the headlights. Both beams stay attached as the car moves.',
  },
  {
    id: 'hero', category: 'Gaming', name: 'Holo character', effect: 'Foil tilt',
    layout: 'A raised character breaks the border of a foil frame. The nameplate doubles as the stats control.',
    motion: 'Move across the foil to steer the reflection. Open the stats to compare three abilities.',
  },
  {
    id: 'tower', category: 'Architecture', name: 'Exploded view', effect: 'Floor separation',
    layout: 'Parallel floor plates share a common axis, so the building still reads as one structure when separated.',
    motion: 'Hover or tap to separate the floors. Select a level to bring its rooms into focus.',
  },
  {
    id: 'look', category: 'Fashion', name: 'Shop the look', effect: 'Product hotspots',
    layout: 'Tags anchor to the clothes. Product details share a single spot below the photo.',
    motion: 'Hover, focus or tap a hotspot to see the item. The other tags stay in place.',
  },
  {
    id: 'saturn', category: 'Astronomy', name: 'Planet explorer', effect: 'Orbital rotation', shape: 'Landscape',
    layout: 'Split rings pass behind and in front of the planet. The fact panel sits outside the orbit.',
    motion: 'Drag the planet to rotate its surface. Select a fact or use the rotation slider for a precise angle.',
  },
  {
    id: 'stamp', category: 'Loyalty rewards', name: 'Coffee club', effect: 'Ink stamp', shape: 'Asymmetric',
    layout: 'Six empty stamp positions show exactly how many coffees unlock the reward.',
    motion: 'Add a stamp to press ink into the paper. Fill the last spot to unlock a free coffee and redeem to start again.',
  },
  {
    id: 'pet', category: 'Pet adoption', name: 'Pet profile', effect: 'Trait reveal',
    layout: 'The portrait fills the card. A short biography lives in a curved sheet beneath the name.',
    motion: 'Lift the sheet for personality traits. The heart marks this pet as a favorite in the example.',
  },
  {
    id: 'movie', category: 'Cinema', name: 'Film poster', effect: 'Foldout synopsis',
    layout: 'Large title lettering and a landscape establish the mood. Details and cast share the lower panel.',
    motion: 'Unfold the bottom edge, then switch from the synopsis to the cast list.',
  },
  {
    id: 'repo', category: 'Developer tools', name: 'Repository', effect: 'Branch menu',
    layout: 'Each column of the contribution grid represents one week. Darker squares show more commits.',
    motion: 'Choose a branch to redraw the grid. Inspect a day with the pointer or the arrow keys.',
  },
  {
    id: 'villa', category: 'Real estate', name: 'Villa tour', effect: 'Interactive floor plan', shape: 'Landscape',
    layout: 'The floor plan stays beside the photograph, preserving the relationship between each room and its preview.',
    motion: 'Point to a room or select it to switch photographs. Return to the exterior using the house button.',
  },
  {
    id: 'type', category: 'Typography', name: 'Type specimen', effect: 'Variable font', shape: 'Square',
    layout: 'A short word leaves space to demonstrate the widest tracking and heaviest weight.',
    motion: 'Drag the sliders to adjust weight and letter spacing separately. Reset to compare with the original.',
  },
  {
    id: 'breath', category: 'Wellness', name: 'Breathing guide', effect: 'Petal rhythm', shape: 'Round',
    layout: 'A circular frame keeps the breathing cue centered as the petals expand around it.',
    motion: 'Start a cycle with a four-second inhale and six-second exhale. Pause or resume at any point.',
  },
  {
    id: 'globe', category: 'Analytics', name: 'Visitor globe', effect: 'Region focus', shape: 'Square',
    layout: 'A dotted globe shows the selected region. The same position above it always holds the visitor count.',
    motion: 'Choose a region to bring its sample traffic into view. The marker travels with the land.',
  },
  {
    id: 'study', category: 'Education', name: 'Flashcard', effect: 'Spring flip', shape: 'Square',
    layout: 'The question and answer occupy opposite sides of the same surface. Ratings stay below them.',
    motion: 'Flip to reveal the answer. A confidence rating moves you through the deck and counts the terms to review.',
  },
  {
    id: 'stock', category: 'Investments', name: 'Market chart', effect: 'Candlestick scrub', shape: 'Landscape',
    layout: 'One candle represents a day. The thin wick shows the range and the body spans opening to closing price.',
    motion: 'Drag over the sample series or use arrow keys to inspect a day. The price and range follow the cursor.',
  },
  {
    id: 'tables', category: 'Restaurants', name: 'Table reservation', effect: 'Seat selection',
    layout: 'Seats surround each table on a miniature floor plan. Occupied tables stay visible but unavailable.',
    motion: 'Select an available table, then confirm or cancel your sample reservation.',
  },
  {
    id: 'novel', category: 'Books', name: 'Book preview', effect: 'Hinged cover',
    layout: 'A visible spine sets up the turning edge. Both pages fit inside the open cover.',
    motion: 'Open the cover to read a short excerpt. Close it to reverse the turn.',
  },
  {
    id: 'interior', category: 'Interior design', name: 'Room lighting', effect: 'Day to evening',
    layout: 'The furniture stays fixed, giving you a reference for changes in warmth and shadow.',
    motion: 'Select a time of day to blend sunlight, shade and ambient light in the same room.',
  },
  {
    id: 'folder', category: 'Cloud storage', name: 'Project folder', effect: 'File fan',
    layout: 'Overlapping sheets establish depth. The tab identifies the collection even when it opens.',
    motion: 'Hover or tap to fan the files apart. Pick a sheet to inspect its preview.',
  },
  {
    id: 'bank', category: 'Banking', name: 'Metal card', effect: 'Magnetic flip', shape: 'Landscape',
    layout: 'A metallic face and a magnetic stripe share the same outline. The freeze control stays outside the flip.',
    motion: 'Move the pointer to shift the reflection. Flip the card or freeze it to hide the sample details.',
  },
  {
    id: 'score', category: 'Sports', name: 'Match center', effect: 'Highlights timeline', shape: 'Landscape',
    layout: 'Team scores flank the game clock. A separate row keeps highlights aligned with game time.',
    motion: 'Expand the timeline and choose a play. The sample scoreboard advances through the last quarter.',
  },
  {
    id: 'job', category: 'Recruitment', name: 'Job opening', effect: 'Details accordion',
    layout: 'The company and job title stay visible above a small stack of job details.',
    motion: 'Expand pay, benefits or requirements. Each row makes room by closing the previous one.',
  },
  {
    id: 'bill', category: 'Invoicing', name: 'Paper receipt', effect: 'Accordion fold', shape: 'Asymmetric',
    layout: 'A perforated paper edge and aligned amounts make the bill easy to scan.',
    motion: 'Unfold the receipt to inspect the expenses. The total stays visible in both states.',
  },
  {
    id: 'route', category: 'Geography', name: 'Route planner', effect: 'Animated map pins', shape: 'Landscape',
    layout: 'The route and numbered stops share a map. A fixed legend keeps captions away from the roads.',
    motion: 'Choose a pin to draw the route to that stop and read its walking distance.',
  },
  {
    id: 'lamp', category: 'Smart home', name: 'Light dimmer', effect: 'Light intensity',
    layout: 'The lamp head anchors the beam. Its power switch and brightness slider remain easy to see in the dark.',
    motion: 'Dim the lamp or switch it off. Turning it back on restores your last brightness setting.',
  },
  {
    id: 'frame', category: 'Art gallery', name: 'Still life', effect: 'Frame swap', shape: 'Asymmetric',
    layout: 'An arched gallery wall surrounds the artwork. Matting, frame and cast shadow create depth.',
    motion: 'Choose a frame finish and switch the spotlight on or off to compare materials.',
  },
  {
    id: 'prompt', category: 'AI tools', name: 'Prompt studio', effect: 'Streaming reply',
    layout: 'The request and example reply appear in separate areas with the model picker nearby.',
    motion: 'Select a sample model and prompt. Run the demo to reveal a prepared response one word at a time.',
  },
  {
    id: 'kanban', category: 'Project management', name: 'Kanban task', effect: 'Drag priority',
    layout: 'Task context stays above a three-stop priority track. Secondary actions live in a compact hover menu.',
    motion: 'Drag the marker or use arrow keys to change priority. Open the menu to assign the task or mark it done.',
  },
  {
    id: 'fox', category: 'Wildlife', name: 'Field guide', effect: 'Habitat layers',
    layout: 'An illustrated foreground frames the animal. Fact tabs leave the fox in view.',
    motion: 'Hover to separate the layers. Choose a topic to read about habitat, diet or behavior.',
  },
  {
    id: 'fund', category: 'Crowdfunding', name: 'Camera campaign', effect: 'Liquid progress',
    layout: 'A product photograph sits above a funding meter. A contribution preview shows how the total would change.',
    motion: 'Choose a pledge to raise the liquid level. Confirm or undo the simulated pledge.',
  },
] as const satisfies readonly {
  id: string
  category: Category
  name: string
  shape?: Shape
  effect: string
  layout: string
  motion: string
}[]

