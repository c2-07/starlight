<script>
  import Artwork from './Artwork.svelte'
  import Source from './Source.svelte'
  import { Check, X } from './icons.js'
  import { githubInfo, githubStyles } from './github.js'
  import { appear } from './motion.js'

  let { pin, all, active, choose, close } = $props()
  let project = $derived(githubInfo(pin))
  let name = $derived(pin.type === 'Repository' ? `${project.owner}/${project.name}` : pin.title)
  let failedImages = $state([])
  const descriptions = {
    Overview: 'Owner, repository and available stats',
    Social: 'GitHub social preview',
    Avatar: 'Owner’s profile picture',
    Poster: 'Color poster with the project name',
  }
</script>

<div class="dock">
  <section aria-label="GitHub thumbnails" {@attach appear('toolbar')}>
    <header>
      <Source source="GitHub" size={16} />
      <strong title={all ? 'Sets the default for current and future GitHub pins' : name}>
        {all ? 'All GitHub thumbnails' : name}
      </strong>
      {#if !all}
        <button class="apply" title="Use this style for current and future GitHub pins"
          onclick={() => choose(active, true)}>Apply to all</button>
      {/if}
      <button class="icon" aria-label="Close thumbnail picker" onclick={close}><X size={16} /></button>
    </header>
    <div class="options">
      {#each githubStyles as style}
        {const src = $derived(style === 'Social' ? project.social : style === 'Avatar' ? project.avatar : null)}
        {const unavailable = $derived(src !== null && (!src || failedImages.includes(src)))}
        <button class="choice" aria-label={style} aria-pressed={active === style} disabled={unavailable}
          title={unavailable ? 'Unavailable for this link' : descriptions[style]} onclick={() => choose(style, all)}>
          <span class="swatch" aria-hidden="true">
            {#if unavailable}
              Unavailable
            {:else if src}
              <img src={src} alt="" referrerpolicy="no-referrer" onerror={e => failedImages.push(e.currentTarget.getAttribute('src'))} />
            {:else}
              <Artwork pin={{ ...pin, githubStyle: style }} eager />
            {/if}
          </span>
          {style}
          {#if active === style}<span class="check"><Check size={11} strokeWidth={3} /></span>{/if}
        </button>
      {/each}
    </div>
  </section>
</div>

<style>
  .dock { position: absolute; left: 50%; transform: translateX(-50%); bottom: max(18px, env(safe-area-inset-bottom));
    width: min(422px, calc(100% - 22px)); z-index: 2 }
  section { padding: 8px 11px 11px; color: var(--ink); background: #ffffffed;
    border: 1px solid #fff; backdrop-filter: blur(22px) saturate(1.25); border-radius: 20px;
    box-shadow: 0 0 0 1px #17181c10, 0 12px 38px #1617192b, 0 2px 8px #16171912 }
  header { display: flex; align-items: center; gap: 8px; padding: 0 0 7px 4px }
  strong { flex: 1; font-size: 13px; font-weight: 630; text-overflow: ellipsis; overflow: hidden; white-space: nowrap }
  .apply { font-size: 12px; font-weight: 560; color: #1268ce; padding: 6px; border-radius: 7px }
  .apply:hover { background: #167bee0e }
  .icon { border-radius: 50%; background: #00000009; width: 26px; height: 26px }
  .icon:hover { background: #0001 }
  .options { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 5px }
  .choice { position: relative; display: grid; gap: 6px; padding: 5px 5px 6px; font-size: 12px; font-weight: 550;
    border-radius: 11px; color: #545458; transition: background .16s }
  .choice:hover { background: #1413180b }
  .choice[aria-pressed=true] { background: #e3efff; box-shadow: inset 0 0 0 1.5px var(--blue); color: #075ebd }
  .swatch { display: grid; place-items: center; width: 100%; aspect-ratio: 1.65; overflow: hidden; background: #eee; border-radius: 7px;
    font-size: 10px;
    box-shadow: 0 0 0 1px #1413180a; min-width: 0 }
  img { display: block; width: 100%; height: 100%; min-height: 0; object-fit: cover }
  .check { position: absolute; top: 8px; right: 8px; border-radius: 50%; display: grid; place-items: center;
    width: 16px; height: 16px; color: white; background: var(--blue); box-shadow: 0 0 0 1.5px white }
  @media (max-width: 980px) {
    :global(.inspecting) .dock { position: fixed; z-index: 7; bottom: 68px; width: min(340px, calc(100vw - 32px));
      left: auto; right: 16px; transform: none }
  }
  @media (max-width: 400px) {
    .choice { font-size: 11px; padding-inline: 4px }
    .options { gap: 3px }
    section { padding: 8px }
  }
</style>
