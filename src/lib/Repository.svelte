<script lang="ts">
  import { githubInfo } from './github.ts'
  import { Star, GitFork } from './icons.ts'
  import Source from './Source.svelte'
  import type { Pin } from './types.ts'

  let { pin, full, eager, hidden }: { pin: Pin; full?: boolean; eager?: boolean; hidden?: boolean } = $props()
  let project = $derived(githubInfo(pin))
  let failed = $state('')
  const colors = ['#ffb05f', '#c4bcff', '#72d6ff', '#bbef81', '#ff9690', '#ffd85c']
  const brands: Record<string, string> = {
    motiondivision: '#ffef36',
    sveltejs: '#ff8a57',
    ThePrimeagen: '#94e7bd',
    vercel: '#c3bcff',
  }
  let accent = $derived(
    brands[project.owner] ||
      colors[Array.from(project.name).reduce((n, c) => n + (c.codePointAt(0) || 0), 0) % colors.length],
  )
  const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })
</script>

<span class={['repo', { full }]} style:--accent={accent} role="img" aria-label={pin.title}>
  <span class="overview">
    <span class="identity">
      {#if !hidden && project.avatar && failed !== project.avatar}
        <img alt="" src={project.avatar} draggable="false" referrerpolicy="no-referrer"
          loading={eager || full ? 'eager' : 'lazy'} onerror={e => failed = e.currentTarget.getAttribute('src') || ''} />
      {:else}
        <span class="initial">{project.name[0]?.toUpperCase()}</span>
      {/if}
      <span class="name"><small>{project.owner || 'GitHub'}</small><strong>{project.name}</strong></span>
    </span>
    <span class="description">{pin.description || (pin.type === 'Repository' ? pin.url.slice(8) : pin.title)}</span>
    <span class="stats">
      {#if pin.repository}
        {#if pin.repository.language}<span class="lang"><i></i>{pin.repository.language}</span>{/if}
        <Star size="1em" />{compact.format(pin.repository.stars)}
        <span class="forks"><GitFork size="1em" />{compact.format(pin.repository.forks)}</span>
      {:else}
        <span class="lang"><i></i>{pin.type}</span>
      {/if}
      <Source source="GitHub" size="1.2em" />
    </span>
  </span>
</span>

<style>
  .repo { display: block; width: 100%; height: 100%; container-type: size; container-name: repo; text-align: left; overflow: hidden }
  .repo.full { width: min(80vw, 105dvh, 900px); height: min(57.6vw, 75.6dvh, 648px) }
  .overview { display: flex; position: relative; flex-direction: column; justify-content: space-between;
    padding: max(10px, 7cqw); height: 100%; overflow: hidden; line-height: 1.2;
    background: radial-gradient(ellipse at 110% -25%, color-mix(in srgb, var(--accent) 30%, transparent), transparent 72%),
      var(--repo-bg, #191b20); color: #fff }
  .identity, .stats, .lang, .forks { display: flex; align-items: center }
  .lang, .forks { display: inline-flex; gap: inherit }
  .identity { gap: max(7px, 5cqw) }
  img, .initial { width: max(26px, 19cqw); height: max(26px, 19cqw); border-radius: max(6px, 4.5cqw); flex: none; background: white; object-fit: cover }
  .initial { display: grid; place-items: center; font-size: max(13px, 10cqw); font-weight: 700; color: #14151a; background: var(--accent) }
  .name { display: grid; min-width: 0; gap: 1cqw }
  small, strong { text-overflow: ellipsis; overflow: hidden; white-space: nowrap }
  small { font-size: max(10px, 5.3cqw); color: #fffB }
  strong { font-size: max(13.5px, 9cqw); line-height: 1.1; font-weight: 650; letter-spacing: -.04em }
  .description { font-size: max(11px, 5.3cqw); line-height: 1.32; color: #fffd; overflow-wrap: anywhere; display: -webkit-box;
    -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden }
  .stats { font-size: max(10px, 5cqw); gap: max(3px, 1.6cqw); color: #fffd; white-space: nowrap }
  .stats :global(svg) { margin-left: max(3px, 2cqw) }
  .stats :global(.source-icon) { margin-left: auto }
  i { border-radius: 50%; width: max(5.5px, 3.5cqw); height: max(5.5px, 3.5cqw); background: var(--accent) }
  @container repo (aspect-ratio > 1.7) {
    .description { -webkit-line-clamp: 1; line-clamp: 1 }
  }
  @container repo (aspect-ratio < 0.9) {
    .description { -webkit-line-clamp: 4; line-clamp: 4 }
  }
  @container repo (width < 165px) {
    .forks { display: none }
  }
  @container repo (width < 125px) {
    .lang { display: none }
  }
</style>
