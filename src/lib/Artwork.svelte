<script>
  import Source from './Source.svelte'
  import Repository from './Repository.svelte'
  import { thumbnailImage } from './github.js'
  let { pin, full = false, hidden = false, eager = false } = $props()
  let failed = $state('')
  let image = $derived(thumbnailImage(pin))
</script>

{#if !hidden && image && failed !== image}
  <img class={{ full }} src={image} alt={pin.title} loading={eager || full ? 'eager' : 'lazy'}
    draggable="false" referrerpolicy="no-referrer" onerror={e => failed = e.currentTarget.getAttribute('src')} />
{:else if pin.source === 'GitHub'}
  <Repository {pin} {full} {eager} {hidden} />
{:else}
  <span class={['fallback', { full }]} data-source={pin.source}>
    <Source source={pin.source} size={30} />
    <strong>{pin.title}</strong>
  </span>
{/if}

<style>
  img, .fallback { display: block; width: 100%; height: 100%; object-fit: cover }
  img.full { width: auto; height: auto; max-width: min(88vw, 1350px); max-height: 78dvh; object-fit: contain;
    min-height: min(60dvh, 55vw); min-width: min(28vw, 45dvh) }
  .fallback { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px;
    text-align: center; background: #f1eee8; color: #262522; padding: 8%; container-type: inline-size }
  .fallback[data-source="Instagram"] { background: #f8dfda; color: #873044 }
  .fallback[data-source="YouTube"] { background: #fae9e6; color: #a7261d }
  .fallback[data-source="Medium"] { background: #e2ecdc; color: #1d422f }
  strong { font-size: clamp(14px, 7cqw, 24px); line-height: 1.16; letter-spacing: -.02em;
    overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 3; line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden }
  .fallback.full { width: min(80vw, 650px); height: 45dvh }
  @container (width < 80px) { strong { display: none } }
</style>
