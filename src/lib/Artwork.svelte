<script lang="ts">
  import Source from './Source.svelte'
  import Repository from './Repository.svelte'
  import RichCard from './RichCard.svelte'
  import { thumbnailImage } from './github.ts'
  import { frameMode } from './layout.ts'
  import { isYoutubePlaceholder } from './library.ts'
  import type { Pin, SourceName } from './types.ts'

  const richSources = new Set<SourceName>([
    'Hacker News',
    'X',
    'Bluesky',
    'arXiv',
    'npm',
    'Reddit',
    'Discord',
  ])

  let {
    pin,
    full = false,
    hidden = false,
    eager = false,
    boxRatio,
    onRatio,
    onUnavailable,
  }: {
    pin: Pin
    full?: boolean
    hidden?: boolean
    eager?: boolean
    boxRatio?: number
    onRatio?: (ratio: number) => void
    onUnavailable?: () => void
  } = $props()
  let failed = $state('')
  let measuredSrc = $state('')
  let measuredRatio = $state<number | undefined>(undefined)
  let imgEl = $state<HTMLImageElement | undefined>()
  let image = $derived(thumbnailImage(pin))
  let naturalRatio = $derived(
    measuredSrc === image && measuredRatio
      ? measuredRatio
      : pin.ratio || (pin.source === 'YouTube' ? 9 / 16 : undefined),
  )
  let mode = $derived(!full && boxRatio ? frameMode(naturalRatio, boxRatio) : 'cover')
  let framed = $derived(mode !== 'cover')

  function record(el: EventTarget | null): void {
    if (!(el instanceof HTMLImageElement)) return
    const src = el.getAttribute('src') || ''
    if (!src || !el.naturalWidth || !el.naturalHeight) return
    if (isYoutubePlaceholder(src, el.naturalWidth, el.naturalHeight)) {
      failed = src
      onUnavailable?.()
      return
    }
    const ratio = el.naturalHeight / el.naturalWidth
    if (measuredSrc !== src || Math.abs((measuredRatio || 0) - ratio) > 0.01) {
      measuredSrc = src
      measuredRatio = ratio
    }
    onRatio?.(ratio)
  }

  function handleError(el: EventTarget | null): void {
    if (!(el instanceof HTMLImageElement)) return
    const src = el.getAttribute('src') || ''
    if (src) failed = src
    if (typeof navigator === 'undefined' || navigator.onLine !== false) onUnavailable?.()
  }

  $effect(() => {
    const current = image
    if (imgEl && imgEl.getAttribute('src') === current && imgEl.complete && imgEl.naturalWidth > 0) {
      record(imgEl)
    }
  })
</script>

{#if !hidden && image && failed !== image}
  {#if full}
    <img class="full" bind:this={imgEl} src={image} alt={pin.title} loading="eager"
      draggable="false" referrerpolicy="no-referrer" onload={e => record(e.currentTarget)}
      onerror={e => handleError(e.currentTarget)} />
  {:else}
    <span class={['media', { framed, wide: mode === 'wide', tall: mode === 'tall' }]}>
      {#if framed}
        <img class="ambient" src={image} alt="" aria-hidden="true" loading={eager ? 'eager' : 'lazy'}
          decoding="async" draggable="false" referrerpolicy="no-referrer" />
      {/if}
      <img class="subject" bind:this={imgEl} src={image} alt={pin.title} loading={eager ? 'eager' : 'lazy'}
        draggable="false" referrerpolicy="no-referrer" onload={e => record(e.currentTarget)}
        onerror={e => handleError(e.currentTarget)} />
    </span>
  {/if}
{:else if pin.source === 'GitHub'}
  <Repository {pin} {full} {eager} {hidden} />
{:else if richSources.has(pin.source)}
  <RichCard {pin} {full} {eager} {hidden} />
{:else}
  <span class={['fallback', { full }]} data-source={pin.source}>
    <Source source={pin.source} size={30} />
    <strong>{pin.title}</strong>
  </span>
{/if}

<style>
  .media { display: block; position: relative; width: 100%; height: 100%; overflow: hidden; isolation: isolate }
  .subject { display: block; width: 100%; height: 100%; object-fit: cover }
  .media.framed { display: grid; place-items: center; background: var(--framed-bg) }
  .media.framed::after { content: ''; position: absolute; inset: 0; pointer-events: none; z-index: 0;
    background: linear-gradient(180deg, #00000028, #0000000e 35%, #0000000e 65%, #00000038) }
  .ambient { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover;
    filter: blur(22px) saturate(1.28) brightness(.78); transform: scale(1.28); pointer-events: none; user-select: none }
  .media.framed .subject { position: relative; z-index: 1; object-fit: contain;
    box-shadow: 0 8px 24px #0000004a, 0 0 0 .5px #ffffff1f }
  .media.framed.wide .subject { width: 100%; height: auto; max-height: 100% }
  .media.framed.tall .subject { height: 100%; width: auto; max-width: 100% }
  img.full { display: block; width: auto; height: auto; max-width: min(88vw, 1350px); max-height: 78dvh; object-fit: contain;
    min-height: min(60dvh, 55vw); min-width: min(28vw, 45dvh) }
  .fallback { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px;
    width: 100%; height: 100%; text-align: center; background: var(--fallback-bg); color: var(--fallback-ink); padding: 10%; container-type: inline-size }
  .fallback[data-source="Instagram"] { background: var(--fallback-ig-bg); color: var(--fallback-ig-ink) }
  .fallback[data-source="YouTube"] { background: var(--fallback-yt-bg); color: var(--fallback-yt-ink) }
  .fallback[data-source="Medium"] { background: var(--fallback-md-bg); color: var(--fallback-md-ink) }
  .fallback[data-source="Spotify"] { background: var(--fallback-sp-bg); color: var(--fallback-sp-ink) }
  .fallback[data-source="Figma"] { background: var(--fallback-fg-bg); color: var(--fallback-fg-ink) }
  .fallback[data-source="Dribbble"] { background: var(--fallback-dr-bg); color: var(--fallback-dr-ink) }
  .fallback[data-source="Pinterest"] { background: var(--fallback-pt-bg); color: var(--fallback-pt-ink) }
  .fallback[data-source="Substack"] { background: var(--fallback-ss-bg); color: var(--fallback-ss-ink) }
  .fallback[data-source="Letterboxd"] { background: var(--fallback-lb-bg); color: var(--fallback-lb-ink) }
  .fallback[data-source="Goodreads"] { background: var(--fallback-gr-bg); color: var(--fallback-gr-ink) }
  .fallback[data-source="Web"] { background: var(--fallback-web-bg); color: var(--fallback-web-ink) }
  strong { font-size: clamp(12px, 8.5cqw, 22px); line-height: 1.16; letter-spacing: -.02em;
    overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 3; line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden }
  .fallback.full { width: min(80vw, 650px); height: 45dvh }
  @container (width < 80px) { strong { display: none } }
</style>
