<script lang="ts">
  import { ArrowUp, MessageSquare, Users } from './icons.ts'
  import Source from './Source.svelte'
  import type { Pin, SourceName } from './types.ts'

  let {
    pin,
    full,
  }: {
    pin: Pin
    full?: boolean
    eager?: boolean
    hidden?: boolean
  } = $props()

  const accents: Partial<Record<SourceName, string>> = {
    'Hacker News': '#ff6600',
    X: '#7dd3fc',
    Bluesky: '#38bdf8',
    arXiv: '#b31b1b',
    npm: '#cb3837',
    Reddit: '#ff4500',
    Discord: '#5865f2',
  }

  const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })
  let accent = $derived(accents[pin.source] || '#7dd3fc')
  let meta = $derived(pin.meta)

  function formatHandle(handle?: string): string {
    if (!handle) return ''
    return handle.startsWith('@') ? handle : `@${handle}`
  }

  function cleanHost(url: string): string {
    try {
      return new URL(url).hostname.replace(/^www\./, '')
    } catch {
      return ''
    }
  }

  let postAuthor = $derived(meta?.author || (meta?.handle ? '' : pin.title))
  let postHandle = $derived(formatHandle(meta?.handle))
  let postBody = $derived(pin.description || pin.title)
  let arxivAuthors = $derived.by(() => {
    const list = meta?.authors
    if (!list?.length) return ''
    const head = list.slice(0, 3).join(', ')
    return list.length > 3 ? `${head} +${list.length - 3}` : head
  })
  let hnDomain = $derived(meta?.domain || '')
</script>

<span class={['rich', { full }]} data-source={pin.source} style:--accent={accent} role="img" aria-label={pin.title}>
  <span class="overview">
    {#if pin.source === 'Hacker News'}
      <span class="top-row">
        <span class="pill accent-pill">HN</span>
        {#if hnDomain}<span class="pill subtle-pill">{hnDomain}</span>{/if}
      </span>
      <span class="body-stack">
        <strong class="headline">{pin.title}</strong>
        {#if pin.description && pin.description !== pin.title}
          <span class="excerpt">{pin.description}</span>
        {/if}
      </span>
      <span class="stats">
        {#if typeof meta?.points === 'number'}
          <span class="metric"><ArrowUp size="1em" />{compact.format(meta.points)}</span>
        {/if}
        {#if typeof meta?.comments === 'number'}
          <span class="metric secondary-metric"><MessageSquare size="0.95em" />{compact.format(meta.comments)}</span>
        {/if}
        {#if typeof meta?.points !== 'number' && typeof meta?.comments !== 'number'}
          <span class="metric"><i></i>{pin.type}</span>
        {/if}
        <Source source="Hacker News" size="1.2em" />
      </span>

    {:else if pin.source === 'X' || pin.source === 'Bluesky'}
      <span class="author-row">
        <span class="avatar-dot" aria-hidden="true">
          {(postAuthor || postHandle.replace(/^@/, '') || pin.source)[0]?.toUpperCase()}
        </span>
        <span class="author-text">
          {#if postAuthor}<strong class="author-name">{postAuthor}</strong>{/if}
          {#if postHandle}<small class="handle">{postHandle}</small>{/if}
        </span>
      </span>
      <span class="quote-body">{postBody}</span>
      <span class="stats">
        {#if typeof meta?.likes === 'number'}
          <span class="metric">{compact.format(meta.likes)} likes</span>
        {/if}
        {#if typeof meta?.reposts === 'number'}
          <span class="metric secondary-metric">{compact.format(meta.reposts)} reposts</span>
        {/if}
        {#if typeof meta?.likes !== 'number' && typeof meta?.reposts !== 'number'}
          <span class="metric"><i></i>{pin.type}</span>
        {/if}
        <Source source={pin.source} size="1.2em" />
      </span>

    {:else if pin.source === 'arXiv'}
      <span class="top-row">
        <span class="pill accent-pill">arXiv</span>
        {#if meta?.year}<span class="pill subtle-pill">{meta.year}</span>{/if}
        {#if meta?.category}<span class="pill subtle-pill secondary-metric">{meta.category}</span>{/if}
      </span>
      <span class="body-stack">
        <strong class="headline paper-title">{pin.title}</strong>
        {#if arxivAuthors}<small class="authors">{arxivAuthors}</small>{/if}
        {#if pin.description}<span class="excerpt">{pin.description}</span>{/if}
      </span>
      <span class="stats">
        <span class="metric"><i></i>{meta?.category || pin.type}</span>
        <Source source="arXiv" size="1.2em" />
      </span>

    {:else if pin.source === 'npm'}
      <span class="top-row">
        <strong class="pkg-name">{pin.title}</strong>
        {#if meta?.version}<span class="pill accent-pill">v{meta.version}</span>{/if}
      </span>
      <span class="excerpt pkg-desc">{pin.description || cleanHost(pin.url) || pin.url.slice(8)}</span>
      <span class="stats">
        {#if typeof meta?.downloads === 'number'}
          <span class="metric"><i></i>{compact.format(meta.downloads)}/wk</span>
        {:else}
          <span class="metric"><i></i>{pin.type}</span>
        {/if}
        {#if meta?.license}
          <span class="metric secondary-metric">{meta.license}</span>
        {/if}
        <Source source="npm" size="1.2em" />
      </span>

    {:else if pin.source === 'Reddit'}
      <span class="top-row">
        <span class="pill accent-pill">{meta?.subreddit ? `r/${meta.subreddit}` : 'Reddit'}</span>
      </span>
      <span class="body-stack">
        <strong class="headline">{pin.title}</strong>
        {#if pin.description && pin.description !== pin.title}
          <span class="excerpt">{pin.description}</span>
        {/if}
      </span>
      <span class="stats">
        {#if typeof meta?.points === 'number'}
          <span class="metric"><ArrowUp size="1em" />{compact.format(meta.points)}</span>
        {/if}
        {#if typeof meta?.comments === 'number'}
          <span class="metric secondary-metric"><MessageSquare size="0.95em" />{compact.format(meta.comments)}</span>
        {/if}
        {#if typeof meta?.points !== 'number' && typeof meta?.comments !== 'number'}
          <span class="metric"><i></i>{pin.type}</span>
        {/if}
        <Source source="Reddit" size="1.2em" />
      </span>

    {:else}
      <!-- Discord -->
      <span class="top-row">
        <span class="pill accent-pill">{pin.type}</span>
      </span>
      <span class="body-stack">
        <strong class="headline">{pin.title}</strong>
        {#if pin.description}
          <span class="excerpt">{pin.description}</span>
        {/if}
      </span>
      <span class="stats">
        {#if pin.type === 'Profile' && meta?.handle}
          <span class="metric">{meta.handle}</span>
        {:else if typeof meta?.online === 'number'}
          <span class="metric"><i class="online-dot"></i>{compact.format(meta.online)} online</span>
        {/if}
        {#if typeof meta?.members === 'number'}
          <span class="metric secondary-metric"><Users size="0.95em" />{compact.format(meta.members)}</span>
        {/if}
        {#if !meta?.handle && typeof meta?.online !== 'number' && typeof meta?.members !== 'number'}
          <span class="metric"><i></i>{pin.type}</span>
        {/if}
        <Source source="Discord" size="1.2em" />
      </span>
    {/if}
  </span>
</span>

<style>
  .rich { display: block; width: 100%; height: 100%; container-type: size; container-name: rich; text-align: left; overflow: hidden }
  .rich.full { width: min(80vw, 105dvh, 900px); height: min(57.6vw, 75.6dvh, 648px) }
  .overview {
    display: flex; position: relative; flex-direction: column; justify-content: space-between; gap: max(6px, 4cqw);
    padding: max(10px, 7cqw); height: 100%; overflow: hidden; line-height: 1.24;
    background: radial-gradient(ellipse at 110% -25%, color-mix(in srgb, var(--accent) 32%, transparent), transparent 72%),
      var(--repo-bg, #191b20);
    color: #fff;
  }
  .top-row, .author-row, .stats, .metric { display: flex; align-items: center }
  .top-row { gap: max(5px, 2.5cqw); min-width: 0; flex-wrap: nowrap }
  .pill {
    display: inline-flex; align-items: center; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    font-size: max(9.5px, 4.6cqw); font-weight: 650; line-height: 1.1; letter-spacing: .01em;
    padding: max(2.5px, 1.5cqw) max(6px, 3cqw); border-radius: max(5px, 2.4cqw); flex-shrink: 1;
  }
  .accent-pill { background: color-mix(in srgb, var(--accent) 24%, transparent); color: color-mix(in srgb, var(--accent) 82%, #fff); border: 1px solid color-mix(in srgb, var(--accent) 42%, transparent); flex-shrink: 0 }
  .subtle-pill { background: rgb(255 255 255 / 0.1); color: #fffc }
  .body-stack { display: flex; flex-direction: column; gap: max(4px, 2.2cqw); min-height: 0; overflow: hidden }
  .headline {
    font-size: max(13px, 7.6cqw); line-height: 1.18; font-weight: 650; letter-spacing: -.03em; color: #fff;
    overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 3; line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden;
  }
  .paper-title { font-size: max(12.5px, 6.8cqw); -webkit-line-clamp: 3; line-clamp: 3 }
  .pkg-name {
    font-family: var(--font-mono); font-size: max(13px, 7.6cqw); line-height: 1.15; font-weight: 650; letter-spacing: -.03em;
    color: #fff; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; flex: 1;
  }
  .authors {
    font-size: max(10px, 4.7cqw); color: #fff9; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .excerpt, .quote-body {
    font-size: max(10.5px, 5.1cqw); line-height: 1.36; color: #fffc; overflow-wrap: anywhere;
    display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
  }
  .quote-body { font-size: max(11.5px, 5.8cqw); color: #fffe; -webkit-line-clamp: 4; line-clamp: 4 }
  .pkg-desc { -webkit-line-clamp: 3; line-clamp: 3 }
  .author-row { gap: max(7px, 4.2cqw); min-width: 0 }
  .avatar-dot {
    width: max(22px, 14cqw); height: max(22px, 14cqw); border-radius: 50%; flex: none;
    display: grid; place-items: center; font-size: max(11px, 7cqw); font-weight: 700;
    background: color-mix(in srgb, var(--accent) 85%, #fff); color: #12141a;
  }
  .author-text { display: grid; min-width: 0; gap: 0.6cqw }
  .author-name, .handle { overflow: hidden; text-overflow: ellipsis; white-space: nowrap }
  .author-name { font-size: max(12px, 6.4cqw); font-weight: 650; letter-spacing: -.02em; color: #fff }
  .handle { font-size: max(10px, 4.8cqw); color: #fff9 }
  .stats { font-size: max(10px, 4.8cqw); gap: max(6px, 3cqw); color: #fffc; white-space: nowrap }
  .metric { display: inline-flex; gap: max(3px, 1.4cqw); min-width: 0; overflow: hidden; text-overflow: ellipsis }
  .stats :global(.source-icon) { margin-left: auto; color: #fffd }
  i { border-radius: 50%; width: max(5.5px, 3.2cqw); height: max(5.5px, 3.2cqw); background: var(--accent); flex: none }
  i.online-dot { background: #3ba55d }
  @container rich (aspect-ratio > 1.65) {
    .headline { -webkit-line-clamp: 2; line-clamp: 2 }
    .excerpt { -webkit-line-clamp: 1; line-clamp: 1 }
    .quote-body { -webkit-line-clamp: 2; line-clamp: 2 }
  }
  @container rich (aspect-ratio < 0.9) {
    .headline { -webkit-line-clamp: 4; line-clamp: 4 }
    .excerpt { -webkit-line-clamp: 3; line-clamp: 3 }
    .quote-body { -webkit-line-clamp: 5; line-clamp: 5 }
  }
  @container rich (width < 165px) {
    .secondary-metric, .subtle-pill { display: none }
  }
  @container rich (width < 125px) {
    .excerpt, .authors { display: none }
    .avatar-dot { display: none }
  }
</style>
