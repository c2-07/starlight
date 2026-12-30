<script lang="ts">
  import { onDestroy } from 'svelte'
  import { shapeOf, type Card } from './catalog'
  import Featured from './Featured.svelte'
  import Widgets from './Widgets.svelte'
  import Travel from './Travel.svelte'
  import Commerce from './Commerce.svelte'
  import Social from './Social.svelte'
  import Utility from './Utility.svelte'
  import Media from './Media.svelte'

  import Showcase from './Showcase.svelte'
  import Lifestyle from './Lifestyle.svelte'
  import Horizons from './Horizons.svelte'
  import Studio from './Studio.svelte'
  import Space from './Space.svelte'
  import Work from './Work.svelte'
  import Spaces from './Spaces.svelte'
  import Field from './Field.svelte'

  let { card, force }: { card: Card; force: boolean } = $props()
  const examples = {
    place: Featured, shoe: Featured, record: Featured, profile: Featured,
    balance: Widgets, stack: Widgets, ticket: Widgets, weather: Widgets,
    flight: Travel, clock: Travel, trip: Travel,
    plant: Commerce, plan: Commerce, watch: Commerce, order: Commerce,
    quote: Social, poll: Social, invite: Social,
    timer: Utility, tasks: Utility, rings: Utility,
    recipe: Media, palette: Media, grade: Media,
    coupe: Showcase, hero: Showcase, tower: Showcase, look: Showcase,
    stamp: Lifestyle, pet: Lifestyle, movie: Lifestyle, repo: Lifestyle,
    villa: Horizons, bank: Horizons, score: Horizons, route: Horizons,
    type: Studio, breath: Studio, study: Studio, novel: Studio,
    saturn: Space, globe: Space,
    job: Work, bill: Work, prompt: Work, kanban: Work,
    lamp: Spaces, frame: Spaces, interior: Spaces, folder: Spaces, tables: Spaces,
    fox: Field, fund: Field, stock: Field,
  }
  let Example = $derived(examples[card.id])
  let box: HTMLDivElement
  let hovered = $state(false)
  let pinned = $state(false)
  let dismissed = $state(false)
  let open = $derived(!dismissed && (force || hovered || pinned))
  let leave: ReturnType<typeof setTimeout>

  function enter(e: PointerEvent) {
    if (e.pointerType === 'touch') return
    clearTimeout(leave)
    hovered = true
    dismissed = false
  }

  function tilt(e: PointerEvent) {
    if ((card.id !== 'hero' && card.id !== 'bank') || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const rect = box.getBoundingClientRect()
    box.style.setProperty('--mx', String((e.clientX - rect.left) / rect.width - .5))
    box.style.setProperty('--my', String((e.clientY - rect.top) / rect.height - .5))
  }

  function exit(e: PointerEvent) {
    if (e.pointerType === 'touch') return
    leave = setTimeout(() => {
      hovered = false
      if (!box.querySelector(':focus-visible')) pinned = false
    }, 90)
  }

  function toggle() {
    dismissed = open
    pinned = !dismissed
  }

  function close() {
    if (box.querySelector('.reveal:focus-within')) {
      box.querySelector<HTMLButtonElement>('.preview-trigger')?.focus({ preventScroll: true })
    }
    pinned = false
    dismissed = true
  }

  function away(event: Event) {
    if (!box?.contains(event.target as Node)) {
      pinned = false
      dismissed = false
    } else if (event.type === 'focusin' && open && (event.target as HTMLElement).matches(':focus-visible')) {
      pinned = true
    }
  }

  onDestroy(() => clearTimeout(leave))
</script>

<svelte:window onpointerdown={away} onfocusin={away}
  onkeydown={e => { if (e.key === 'Escape' && open && (hovered || pinned || box.matches(':focus-within'))) close() }} />
<div class={["sample", shapeOf(card).toLowerCase(), { open }]} role="group" aria-label={card.name + ' example'} data-demo={card.id}
  bind:this={box} onpointermove={tilt} onpointerenter={enter} onpointerleave={exit}>
  <button class="preview-trigger" aria-label={'Preview ' + card.name} aria-pressed={open} onclick={toggle}></button>
  <Example id={card.id} {open} {toggle} />
</div>

<style>
  .sample {
    position: relative;
    container-type: inline-size;
    aspect-ratio: 1 / 1.16;
    border-radius: clamp(20px, 1.7vw, 28px);
    overflow: hidden;
    isolation: isolate;
    color-scheme: light;
    color: #18181a;
    background: #fff;
    font-weight: 500;
    box-shadow: inset 0 0 0 1px #17172013, 0 2px 4px #16162604;
    --fast: .22s var(--ease);
    --move: .38s var(--ease);
    --slow: .6s var(--ease);
  }
  .sample.square, .sample.round { aspect-ratio: 1; }
  .sample.round { border-radius: 50%; }
  .sample.landscape { aspect-ratio:1.79; }
  .sample[data-demo=hero] { transition: transform .22s ease-out; }
  .sample[data-demo=hero].open { transform: perspective(800px) rotateY(calc(var(--mx, .28)*19deg)) rotateX(calc(var(--my, -.25)*-19deg)); }
  @media (prefers-reduced-motion:reduce) { .sample[data-demo=hero].open { transform:none; } }
  .sample[data-demo="frame"] { border-radius: 50% 50% 6% 6% / 39% 39% 6% 6%; }
  .sample[data-demo="stamp"] { border-radius: 21% 6% 21% 6%; }
  .sample[data-demo="bill"] { clip-path: polygon(0 0,100% 0,100% 97%,91% 100%,83% 97%,75% 100%,67% 97%,58% 100%,50% 97%,42% 100%,33% 97%,25% 100%,17% 97%,9% 100%,0 97%); }
  @media (max-width:610px) { .sample.landscape { aspect-ratio: 1 / 1.16; } }
  :global(.inspector) .sample.landscape { aspect-ratio:1.79; }
  @media (max-width:765px) { :global(.inspector) .sample.landscape { aspect-ratio:1 / 1.16; } }
  .sample::after { position: absolute; content: ''; inset: 0; box-shadow: inset 0 0 0 1px #1515180d; border-radius: inherit; pointer-events: none; z-index: 6; }
  .sample .preview-trigger { position: absolute; inset: 0; width: 100%; height: 100%; z-index: 0; border-radius: inherit; }
  .sample :global(:is(button,input,a):not(.preview-trigger)) { pointer-events: auto; }
  .sample :global(:focus-visible) { outline-offset: -3px; }
  .sample :global(.scene) { position: absolute; inset: 0; pointer-events: none; font-size: clamp(14px, 4.55cqw, 18px); }
  .sample :global(.photo) { width: 100%; height: 100%; object-fit: cover; }
  .sample :global(.line) { display: flex; align-items: center; justify-content: space-between; }
  .sample :global(.round) { border-radius: 50%; height: 12.5cqw; width: 12.5cqw; flex-shrink: 0; }
  .sample :global(.solid) { background: #18181a; color: white; }
  .sample :global(.light) { background: white; color: #19191a; }
  .sample :global(.pill) { font-size: 1em; font-weight: 600; padding: 0 6cqw; height: 13cqw; border-radius: 30px; }
  .sample :global(.reveal) {
    opacity: 0; transform: translateY(7cqw); visibility: hidden;
    transition: opacity var(--fast), transform var(--move), visibility .38s;
  }
  .open :global(.reveal) { opacity: 1; visibility: visible; transform: none; }
  .sample :global(.reveal:not(:where(.open *))) { pointer-events: none; }
  .sample :global(.heading) { font-size: 6.7cqw; line-height: 1.13; font-weight: 660; letter-spacing: -.035em; }
  .sample :global(.sub) { color: #69696e; font-size: .93em; font-weight: 450; }
  .sample :global(button:hover) { filter: brightness(.94); }
  .sample :global(.liked) { color: #eb375b; }
  .sample :global(.liked svg) { fill: currentColor; }
</style>
