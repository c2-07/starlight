<script>
  import { githubInfo } from './github.js'
  import { Star, GitFork } from './icons.js'
  import Source from './Source.svelte'

  let { pin, full, eager, hidden } = $props()
  let project = $derived(githubInfo(pin))
  let failed = $state('')
  const colors = ['#ffb05f', '#c4bcff', '#72d6ff', '#bbef81', '#ff9690', '#ffd85c']
  const brands = { motiondivision: '#ffef36', sveltejs: '#ff8a57', ThePrimeagen: '#94e7bd', vercel: '#c3bcff' }
  let accent = $derived(brands[project.owner] || colors[Array.from(project.name)
    .reduce((n, c) => n + c.codePointAt(0), 0) % colors.length])
  const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })
</script>

<span class={['repo', { full }]} style:--accent={accent} role="img" aria-label={pin.title}>
  {#if pin.githubStyle === 'Poster'}
    <span class="poster">
      <span class="by"><Source source="GitHub" size="1em" />{project.owner || 'GitHub'}</span>
      <strong style:font-size={`${Math.max(9, Math.min(22, 150 / project.name.length))}cqw`}>{project.name}</strong>
    </span>
  {:else}
    <span class="overview">
      <span class="identity">
        {#if !hidden && project.avatar && failed !== project.avatar}
          <img alt="" src={project.avatar} draggable="false" referrerpolicy="no-referrer"
            loading={eager || full ? 'eager' : 'lazy'} onerror={e => failed = e.currentTarget.getAttribute('src')} />
        {:else}
          <span class="initial">{project.name[0]?.toUpperCase()}</span>
        {/if}
        <span class="name"><small>{project.owner || 'GitHub'}</small><strong>{project.name}</strong></span>
      </span>
      <span class="description">{pin.description || (pin.type === 'Repository' ? pin.url.slice(8) : pin.title)}</span>
      <span class="stats">
        {#if pin.repository}
          {#if pin.repository.language}<i></i>{pin.repository.language}{/if}
          <Star size="1em" />{compact.format(pin.repository.stars)}
          <GitFork size="1em" />{compact.format(pin.repository.forks)}
        {:else}
          <i></i>{pin.type}
        {/if}
        <Source source="GitHub" size="1.2em" />
      </span>
    </span>
  {/if}
</span>

<style>
  .repo { display: block; width: 100%; height: 100%; container-type: size; text-align: left; overflow: hidden }
  .repo.full { width: min(80vw, 105dvh, 900px); height: min(57.6vw, 75.6dvh, 648px) }
  .overview, .poster { display: flex; position: relative; flex-direction: column; justify-content: space-between;
    padding: 7cqw; height: 100%; overflow: hidden; line-height: 1.2 }
  .overview { background: radial-gradient(ellipse at 110% -25%, color-mix(in srgb, var(--accent) 30%, transparent), transparent 72%),
    #191b20; color: #fff }
  .identity, .stats, .by { display: flex; align-items: center }
  .identity { gap: 5cqw }
  img, .initial { width: 19cqw; height: 19cqw; border-radius: 4.5cqw; flex: none; background: white; object-fit: cover }
  .initial { display: grid; place-items: center; font-size: 10cqw; font-weight: 700; color: #14151a; background: var(--accent) }
  .name { display: grid; min-width: 0; gap: 1cqw }
  small, strong { text-overflow: ellipsis; overflow: hidden; white-space: nowrap }
  small { font-size: 5.3cqw; color: #fffB }
  strong { font-size: 9cqw; line-height: 1.1; font-weight: 650; letter-spacing: -.04em }
  .description { font-size: 5.3cqw; line-height: 1.32; color: #fffd; overflow-wrap: anywhere; display: -webkit-box;
    -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden }
  .stats { font-size: 5cqw; gap: 1.6cqw; color: #fffd; white-space: nowrap }
  .stats :global(svg) { margin-left: 2cqw }
  .stats :global(.source-icon) { margin-left: auto }
  i { border-radius: 50%; width: 3.5cqw; height: 3.5cqw; background: var(--accent) }
  .poster { background: var(--accent); color: #15161b }
  .poster::before { content: ''; position: absolute; inset: 0 0 0 40%;
    background: radial-gradient(#15161b 20%, transparent 22%) 0 0 / 3.4cqw 3.4cqw;
    mask-image: radial-gradient(at 100% 0, black 4%, transparent 68%) }
  .by { gap: 2cqw; font-weight: 600; font-size: 6cqw }
  .poster strong { position: relative; font-weight: 740; line-height: 1; letter-spacing: -.065em; padding-bottom: .1em }
  @container (aspect-ratio > 1.7) {
    .description { -webkit-line-clamp: 1; line-clamp: 1 }
  }
</style>
