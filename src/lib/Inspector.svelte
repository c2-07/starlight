<script lang="ts">
  import { tick } from 'svelte'
  import {
    X, ArrowUpRight, Copy, Star, Pencil, Trash2, Maximize2, Undo2, FolderPlus, Download, ChevronLeft, Plus, RotateCcw, Play,
  } from './icons.ts'
  import { isPinUnavailable, parseTags, relatedPins } from './library.ts'
  import { thumbnailImage, thumbnailRatio } from './github.ts'
  import { panelIn, panelOut, pop } from './motion.ts'
  import type { RectSnapshot } from './motion.ts'
  import Artwork from './Artwork.svelte'
  import Source from './Source.svelte'
  import type { CaptureSource, EditorTask, Library, Pin } from './types.ts'

  let {
    pin,
    library,
    overlay = false,
    previewing = '',
    inspect,
    close,
    preview,
    edit,
    change,
    remove,
    modal,
    download,
    notify,
    navigate,
    filterTag,
    pending,
    refresh,
  }: {
    pin: Pin
    library: Library
    overlay?: boolean
    previewing?: string
    inspect: (pin: Pin) => void
    close: () => void
    preview: (pin: Pin, origin?: RectSnapshot | null) => void
    edit: (pin?: Pin) => void
    change: (ids: string[], patch: Partial<Pin>) => void
    remove: (ids: string[]) => void
    modal: (next: EditorTask) => void
    download: (data: Library | Pin[]) => void
    notify: (text: string) => void
    navigate: (next: string) => void
    filterTag: (tag: string) => void
    pending: boolean
    refresh?: (pin: Pin) => Promise<void> | void
  } = $props()

  const captureLabels: Record<CaptureSource, string> = {
    'instagram-dm': 'DM',
    telegram: 'Telegram',
    discord: 'Discord',
    extension: 'Extension',
    shortcut: 'Shortcut',
    'github-stars': 'GitHub Stars',
    'reddit-saved': 'Reddit Saved',
    'youtube-sync': 'YouTube Sync',
    api: 'API',
  }
  const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })

  let related = $derived(relatedPins(library, pin))
  let unavailable = $derived(isPinUnavailable(pin))
  let expanded = $state(false)
  let showSpotify = $state(false)
  let palette = $state<string[]>([])
  let coverRatio = $state<number | undefined>(undefined)
  let content = $state<HTMLDivElement | undefined>()
  let coverEl = $state<HTMLButtonElement | undefined>()
  let titleEl = $state<HTMLTextAreaElement | undefined>()
  let noteEl = $state<HTMLTextAreaElement | undefined>()
  let tagInputEl = $state<HTMLInputElement | undefined>()
  let titleDraft = $state('')
  let noteDraft = $state('')
  let addingTag = $state(false)
  let tagDraft = $state('')
  let groups = $derived(library.collections.filter((group) => pin.collections.includes(group.id)))
  let spotifyEmbed = $derived(
    pin.source === 'Spotify' && pin.meta?.embedUrl?.startsWith('https://open.spotify.com/embed/')
      ? pin.meta.embedUrl
      : '',
  )
  let profile = $derived(pin.type === 'Profile' ? pin.meta?.discord : undefined)
  let metaChips = $derived.by(() => {
    const m = pin.meta
    if (!m) return []
    const items: string[] = []
    if (m.handle) items.push(profile || m.handle.startsWith('@') ? m.handle : `@${m.handle}`)
    else if (m.author) items.push(m.author)
    if (m.subreddit) items.push(m.subreddit.startsWith('r/') ? m.subreddit : `r/${m.subreddit}`)
    if (typeof m.points === 'number') items.push(`▲ ${compact.format(m.points)}`)
    if (typeof m.comments === 'number') items.push(`${compact.format(m.comments)} comments`)
    if (typeof m.likes === 'number') items.push(`${compact.format(m.likes)} likes`)
    if (typeof m.reposts === 'number') items.push(`${compact.format(m.reposts)} reposts`)
    if (m.version) items.push(`v${m.version}`)
    if (typeof m.downloads === 'number') items.push(`${compact.format(m.downloads)}/wk`)
    if (m.license) items.push(m.license)
    if (m.year) items.push(m.year)
    if (m.category) items.push(m.category)
    if (typeof m.online === 'number') items.push(`${compact.format(m.online)} online`)
    if (typeof m.members === 'number') items.push(`${compact.format(m.members)} members`)
    if (profile) {
      if (m.author && m.author !== pin.title && m.author !== m.handle) items.push(m.author)
      if (profile.bot) items.push('Bot')
      if (profile.system) items.push('Discord System')
      items.push(...profile.badges)
      if (profile.nameplate || profile.palette) items.push(`Nameplate · ${profile.nameplate || profile.palette}`)
    } else if (m.domain) items.push(m.domain)
    return items
  })

  function autosize(el: HTMLTextAreaElement | undefined): void {
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }

  $effect(() => {
    pin.id
    pin.image
    coverRatio = undefined
  })

  $effect(() => {
    pin.id
    titleDraft = pin.title
    noteDraft = pin.note
    addingTag = false
    tagDraft = ''
    showSpotify = false
    tick().then(() => {
      autosize(titleEl)
      autosize(noteEl)
    })
  })

  $effect(() => {
    titleDraft
    autosize(titleEl)
  })

  $effect(() => {
    noteDraft
    autosize(noteEl)
  })

  function commitTitle(): void {
    const next = titleDraft.trim()
    if (!next) {
      titleDraft = pin.title
      return
    }
    if (next !== pin.title) {
      change([pin.id], { title: next })
    }
  }

  function commitNote(): void {
    const next = noteDraft.trim()
    if (next !== (pin.note || '')) {
      change([pin.id], { note: next })
    }
  }

  function commitTags(closeAfter = true): void {
    const parsed = parseTags(tagDraft)
    if (parsed.length) {
      const merged = [...new Set([...pin.tags, ...parsed])]
      if (merged.length !== pin.tags.length) change([pin.id], { tags: merged })
    }
    tagDraft = ''
    if (closeAfter) addingTag = false
  }

  function removeTag(tag: string): void {
    change([pin.id], { tags: pin.tags.filter((t) => t !== tag) })
  }

  async function startAddTag(): Promise<void> {
    addingTag = true
    await tick()
    tagInputEl?.focus()
  }

  function openPreview(): void {
    const rect = coverEl?.getBoundingClientRect()
    const radius = coverEl ? parseFloat(getComputedStyle(coverEl).borderRadius) || 9 : 9
    preview(
      pin,
      rect && rect.width > 0 && rect.height > 0
        ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height, radius }
        : null,
    )
  }

  $effect(() => {
    const image = thumbnailImage(pin)
    palette = []
    if (!image?.startsWith('/')) return
    const img = new Image()
    img.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = 24
      canvas.height = 24
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      ctx.drawImage(img, 0, 0, 24, 24)
      const pixels = ctx.getImageData(0, 0, 24, 24).data
      const colors: [number, number, number][] = []
      for (let i = 0; i < pixels.length; i += 4) colors.push([pixels[i], pixels[i + 1], pixels[i + 2]])
      const brightness = ([r, g, b]: [number, number, number]): number => r * 0.299 + g * 0.587 + b * 0.114
      colors.sort((a, b) => brightness(a) - brightness(b))
      palette = [0.06, 0.28, 0.5, 0.72, 0.94].map(
        (t) =>
          '#' +
          colors[Math.floor(t * colors.length)].map((channel) => channel.toString(16).padStart(2, '0')).join(''),
      )
    }
    img.src = image
    return () => {
      img.onload = null
    }
  })

  async function copy(text: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text)
      notify(text.startsWith('#') ? `Copied ${text}` : 'Link copied')
    } catch {
      notify('Clipboard access is unavailable')
    }
  }

  function openRelated(item: Pin): void {
    expanded = false
    if (content) content.scrollTop = 0
    inspect(item)
  }
</script>

<div class="inspector-shell" in:panelIn|global={{ side: 'right', overlay }} out:panelOut|global={{ side: 'right', overlay }}>
<aside aria-label="Pin details">
  <header>
    {#if expanded}
      <button class="icon" data-tip="Back" aria-label="Back to info" onclick={() => expanded = false}><ChevronLeft size={16} /></button>
      Related pins
    {:else}Info{/if}
    <button class="icon close" data-tip="Close" aria-label="Close inspector" onclick={close}><X size={16} /></button>
  </header>
  <div class="details" bind:this={content}>
    {#if expanded}
      <p>Shared tags or collections with “{pin.title}”</p>
      <div class="related">
        {#each related as item}
          <button onclick={() => openRelated(item)} data-tip={item.title} aria-label={item.title} style:aspect-ratio={1 / thumbnailRatio(item)}><Artwork pin={item} /></button>
        {/each}
      </div>
    {:else}
      {#if profile?.banner || profile?.accent}
        <div class="discord-banner" style:background-color={profile.accent}>
          {#if profile.banner}<img src={profile.banner} alt="Discord profile banner" />{/if}
        </div>
      {/if}
      <button class={['cover', { avatar: !!profile, 'previewing-source': previewing === pin.id }]} bind:this={coverEl} data-pin-cover={pin.id} aria-label="Expand preview"
        onclick={openPreview}
        style:aspect-ratio={profile ? 1 : 1 / (coverRatio || thumbnailRatio(pin))}>
        <Artwork {pin} eager onRatio={r => coverRatio = r} />
        {#if profile?.decoration}<img class="decoration" src={profile.decoration} alt="Avatar decoration" />{/if}
      </button>
      {#if palette.length}
        <div class="palette">
          {#each palette as color}
            <button style:background={color} data-tip={color} aria-label={`Copy ${color}`} onclick={() => copy(color)}></button>
          {/each}
        </div>
      {/if}
      {#if !pin.deleted && !pin.sample && !pending && refresh}
        <button class="link thumbnail" onclick={() => refresh(pin)}><RotateCcw size={13} />Refresh preview</button>
      {/if}
      {#if related.length && !pin.deleted}
        <h3>Related pins <button class="link" onclick={() => expanded = true}>See all</button></h3>
        <div class="strip">
          {#each related.slice(0,5) as item}
            <button onclick={() => openRelated(item)} data-tip={item.title} aria-label={item.title}><Artwork pin={item} /></button>
          {/each}
        </div>
      {/if}
      <h3>{pin.sample ? 'Example pin' : pin.capturedFrom ? `${pin.type} · ${captureLabels[pin.capturedFrom]}${pin.sender ? ` (${pin.sender})` : ''}` : pin.type} <span>{new Date(pin.date).toLocaleDateString()}</span></h3>
      {#if pin.deleted}
        <h2>{pin.title}</h2>
      {:else}
        <textarea class="inline-title" bind:this={titleEl} bind:value={titleDraft}
          rows="1" maxlength="250" aria-label="Pin title"
          onblur={commitTitle}
          onkeydown={e => {
            if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() }
            else if (e.key === 'Escape') { e.stopPropagation(); titleDraft = pin.title; e.currentTarget.blur() }
          }}></textarea>
      {/if}
      {#if !pin.deleted}
        <textarea class="inline-note" bind:this={noteEl} bind:value={noteDraft}
          rows="1" maxlength="5000" aria-label="Note" placeholder="Add a note…"
          onblur={commitNote}
          onkeydown={e => {
            if (e.key === 'Escape') { e.stopPropagation(); noteDraft = pin.note; e.currentTarget.blur() }
          }}></textarea>
      {:else if pin.note}
        <p class="note">{pin.note}</p>
      {/if}
      {#if pending}<p>Fetching preview…</p>
      {:else if pin.limited || unavailable}<p>This link appears expired or unavailable. Try refreshing or open the original link.</p>
      {:else if pin.description}<p>{pin.description}</p>{/if}
      {#if metaChips.length}
        <div class="meta-row" aria-label="Metadata">
          {#each metaChips as item}
            <span class="meta-chip">{item}</span>
          {/each}
        </div>
      {/if}
      {#if profile}
        <div class="discord-info">
          {#if profile.tag}
            <span>{#if profile.guildBadge}<img src={profile.guildBadge} alt="" />{/if}{profile.tag}</span>
          {/if}
          <span>Joined Discord {new Date(profile.created).toLocaleDateString(undefined, { dateStyle: 'medium' })}</span>
          <button class="link" onclick={() => copy(profile!.id)}>Copy ID · {profile.id}</button>
          {#if profile.accent}
            <button class="link" onclick={() => copy(profile!.accent!)}>Copy accent · {profile.accent}</button>
          {/if}
        </div>
      {/if}
      {#if spotifyEmbed}
        <div class="spotify-wrap">
          <button type="button" class="secondary spotify-toggle" aria-expanded={showSpotify}
            onclick={() => (showSpotify = !showSpotify)}>
            <Play size={13} />{showSpotify ? 'Hide preview' : 'Preview track'}
          </button>
          {#if showSpotify}
            <iframe class="spotify-embed" src={spotifyEmbed} height="152" allow="encrypted-media"
              loading="lazy" title={pin.title}></iframe>
          {/if}
        </div>
      {/if}
      <h3>Source</h3>
      <div class="source">
        <a href={pin.url} target="_blank" rel="noreferrer" data-tip="Open link">
          <Source source={pin.source} size={18} /><span>{pin.source}<small>{pin.url.slice(8)}</small></span>
          <ArrowUpRight size={16} />
        </a>
        <button class="icon" aria-label="Copy link" data-tip="Copy link" onclick={() => copy(pin.url)}><Copy size={15} /></button>
      </div>
      <h3>Tags</h3>
      <div class="chips">
        {#each pin.tags as tag (tag)}
          {#if !pin.deleted}
            <span class="tag-pill">
              <button class="tag-filter" onclick={() => filterTag(tag)}>#{tag}</button>
              <button class="tag-remove" aria-label={`Remove tag ${tag}`} onclick={() => removeTag(tag)}><X size={11} /></button>
            </span>
          {:else}
            <button onclick={() => filterTag(tag)}>#{tag}</button>
          {/if}
        {/each}
        {#if !pin.deleted}
          {#if addingTag}
            <input class="tag-input" bind:this={tagInputEl} bind:value={tagDraft}
              placeholder="Add tag…" aria-label="Add tag" maxlength="120"
              onblur={() => commitTags(true)}
              onkeydown={e => {
                if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); commitTags(false) }
                else if (e.key === 'Escape') { e.stopPropagation(); tagDraft = ''; addingTag = false }
              }} />
          {:else}
            <button class="chip-add" onclick={startAddTag}><Plus size={13} />Add</button>
          {/if}
        {/if}
      </div>
      <h3>Collections</h3>
      <div class="chips">
        {#each groups as group}
          <button onclick={() => navigate(group.id)}>{group.name}</button>
        {/each}
        {#if !pin.deleted}<button class="chip-add" onclick={() => modal({ kind: 'groups', ids: [pin.id] })}><Plus size={13} />Add</button>{/if}
      </div>
    {/if}
  </div>
  <footer>
    <button class="icon" aria-label="Expand" data-tip="Expand" onclick={openPreview}><Maximize2 size={16} /></button>
    {#if !pin.deleted}
      <button class="icon" aria-label="Edit pin" data-tip="Edit" onclick={() => edit(pin)}><Pencil size={16} /></button>
      <button class="icon" aria-label="Add to collections" data-tip="Collections" onclick={() => modal({kind:'groups', ids: [pin.id]})}><FolderPlus size={17} /></button>
      <button class="icon" aria-label="Export pin" data-tip="Export" onclick={() => download([pin])}><Download size={17} /></button>
      <button class="icon" aria-label="Toggle favorite" data-tip={pin.favorite ? 'Unfavorite' : 'Favorite'} aria-pressed={pin.favorite}
        onclick={e => { pop(e.currentTarget); change([pin.id], { favorite: !pin.favorite }) }}>
        <Star size={18} fill={pin.favorite ? '#ffce39' : 'none'} />
      </button>
    {:else}
      <button class="secondary" onclick={() => change([pin.id], { deleted: false })}><Undo2 size={15} />Restore</button>
    {/if}
    <button class="icon delete-btn" data-tip={pin.deleted ? 'Delete forever' : 'Delete'} aria-label={pin.deleted ? 'Delete permanently' : 'Move to trash'}
      onclick={() => remove([pin.id])}><Trash2 size={17} /></button>
  </footer>
</aside>
</div>

<style>
  .inspector-shell { width: calc(clamp(278px, 21vw, 360px) + 8px); padding-left: 8px; flex: none; height: 100%; z-index: 3 }
  aside { width: clamp(278px, 21vw, 360px); height: 100%; min-width: 0; display: flex; flex-direction: column; background: var(--canvas);
    color: var(--ink); flex: none; border-radius: var(--radius); box-shadow: var(--surface);
    transition: background-color .18s ease, color .18s ease }
  header, footer, .source, .source a, h3, .chips, .chips button, .link, .palette { display: flex; align-items: center }
  header { padding: 0 12px 0 16px; min-height: 51px; font-weight: var(--weight-semibold); gap: 6px; font-size: var(--text-md) }
  .close { margin-left: auto; background: var(--panel); color: var(--ink-soft) }
  .details { overflow-y: auto; flex: 1; padding: 0 15px 25px; scrollbar-width: thin; overflow-wrap: anywhere }
  .cover, .strip button, .related button { border-radius: 9px; display: block; width: 100%; overflow: hidden }
  .cover { max-height: 39dvh; box-shadow: 0 4px 13px #0002, 0 0 0 1px var(--tile-ring); cursor: zoom-in }
  .discord-banner { border-radius: 10px; overflow: hidden; aspect-ratio: 2.5 }
  .discord-banner img { width: 100%; height: 100%; object-fit: cover }
  .cover.avatar { width: 96px; position: relative; border-radius: 50%; margin: 8px auto 22px; box-shadow: 0 0 0 4px var(--panel) }
  .discord-banner + .avatar { margin-top: -42px }
  .decoration { position: absolute; inset: -10%; width: 120%; pointer-events: none }
  .discord-info { display: grid; justify-items: start; gap: 6px; font-size: var(--text-sm); color: var(--ink-soft) }
  .discord-info span { display: flex; align-items: center; gap: 5px }
  .discord-info img { width: 18px }
  .cover.previewing-source { opacity: 0 }
  .palette { position: relative; width: fit-content; padding: 7px 15px; margin: -16px auto 0; gap: 8px;
    background: var(--popover); border: 1px solid var(--popover-border); border-radius: 12px; backdrop-filter: blur(16px); box-shadow: var(--shadow) }
  .palette button { width: 18px; height: 18px; border-radius: 6px; box-shadow: inset 0 0 0 1px var(--line-strong) }
  .palette button:hover { scale: 1.17 }
  .strip { display: grid; grid-template-columns: repeat(5,1fr); gap: 6px }
  .strip button { aspect-ratio: 1; box-shadow: 0 0 0 1px var(--tile-ring) }
  .related { columns: 2; column-gap: 7px }
  .related button { margin-bottom: 7px; break-inside: avoid; box-shadow: 0 0 0 1px var(--tile-ring) }
  h3 { text-transform: uppercase; font-size: var(--text-xs); letter-spacing: var(--track-caps); color: var(--muted);
    font-weight: var(--weight-semibold); justify-content: space-between; margin: 20px 0 8px }
  h3 span { font-size: var(--text-xs); font-weight: var(--weight-regular); text-transform: none; letter-spacing: 0 }
  .link { color: var(--muted); font-size: var(--text-sm); gap: 3px; text-transform: none; letter-spacing: 0 }
  .link:hover { color: var(--ink) }
  .thumbnail { margin: 13px auto 0; gap: 6px }
  h2 { font-size: var(--text-xl); line-height: 1.24; font-weight: var(--weight-semibold); margin: 0 0 6px; letter-spacing: var(--track-heading) }
  .inline-title, .inline-note { display: block; width: 100%; border: 1px solid transparent; background: transparent;
    border-radius: 7px; padding: 3px 6px; margin-inline: -6px; resize: none; overflow: hidden; color: var(--ink);
    transition: background-color .14s, border-color .14s }
  .inline-title { font-size: var(--text-xl); line-height: 1.24; font-weight: var(--weight-semibold);
    letter-spacing: var(--track-heading); margin-bottom: 4px }
  .inline-note { font-size: var(--text-base); line-height: 1.48; color: var(--ink-soft); margin-bottom: 6px }
  .inline-note::placeholder { color: var(--muted) }
  .inline-title:hover, .inline-note:hover { background: var(--panel-subtle) }
  .inline-title:focus, .inline-note:focus { background: var(--elevated); border-color: var(--accent);
    outline: 2px solid var(--accent-ring); outline-offset: 0 }
  .source { padding: 8px 6px 8px 11px; gap: 3px; border-radius: 10px; border: 1px solid var(--line); background: var(--panel-subtle) }
  .source a { flex: 1; min-width: 0; gap: 10px; font-size: var(--text-base); font-weight: var(--weight-semibold) }
  .source a:hover { color: var(--accent) }
  .source span { flex: 1; min-width: 0 }
  small { display: block; margin-top: 3px; text-overflow: ellipsis; white-space: nowrap; overflow: hidden;
    color: var(--muted); font-family: var(--font-mono); font-size: var(--text-xs); font-weight: var(--weight-regular) }
  p { color: var(--muted); font-size: var(--text-base); line-height: 1.5; margin: 6px 0 }
  p.note { white-space: pre-wrap; color: var(--ink-soft) }
  .meta-row { display: flex; flex-wrap: wrap; gap: 5px; margin: 8px 0 4px }
  .meta-chip { font-size: var(--text-xs); font-weight: var(--weight-medium); color: var(--ink-soft);
    background: var(--panel-subtle); border: 1px solid var(--line); border-radius: 6px; padding: 2px 7px;
    font-variant-numeric: tabular-nums; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap }
  .spotify-wrap { display: flex; flex-direction: column; gap: 8px; margin-top: 10px }
  .spotify-toggle { width: fit-content; min-height: 30px; padding: 0 11px; font-size: var(--text-sm) }
  .spotify-embed { width: 100%; border: 0; border-radius: 12px; background: var(--panel) }
  .chips { flex-wrap: wrap; gap: 6px }
  .chips > button { background: var(--panel); color: var(--ink-soft); padding: 5px 8px; border-radius: 7px;
    font-size: var(--text-sm); font-weight: var(--weight-medium); gap: 3px; max-width: 100% }
  .chips > button:hover { background: var(--panel-hover); color: var(--ink) }
  .tag-pill { display: inline-flex; align-items: center; background: var(--panel); border-radius: 7px; max-width: 100%; overflow: hidden }
  .tag-filter { padding: 5px 4px 5px 8px; font-size: var(--text-sm); font-weight: var(--weight-medium); color: var(--ink-soft) }
  .tag-filter:hover { color: var(--ink) }
  .tag-remove { display: grid; place-items: center; width: 20px; height: 22px; padding-right: 4px; color: var(--muted) }
  .tag-remove:hover { color: var(--danger-ink) }
  .tag-input { width: 108px; font-size: var(--text-sm); padding: 4px 8px; border-radius: 7px;
    border: 1px solid var(--accent); background: var(--elevated); color: var(--ink);
    outline: 2px solid var(--accent-ring); outline-offset: 0 }
  footer { justify-content: space-between; gap: 5px; padding: 10px 13px; border-top: 1px solid var(--line); color: var(--muted) }
  @media (max-width: 980px) {
    .inspector-shell { position: absolute; inset: 6px 6px 6px auto; width: min(360px, calc(100% - 12px)); padding-left: 0; z-index: 6 }
    aside { width: 100%; box-shadow: var(--shadow) }
    :global(.picking) .details { padding-bottom: 175px }
  }
</style>
