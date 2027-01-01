<script lang="ts">
  import YouTube from 'simple-icons/icons/youtube.svg?inline'
  import Instagram from 'simple-icons/icons/instagram.svg?inline'
  import GitHub from 'simple-icons/icons/github.svg?inline'
  import Notion from 'simple-icons/icons/notion.svg?inline'
  import Medium from 'simple-icons/icons/medium.svg?inline'
  import X from 'simple-icons/icons/x.svg?inline'
  import Bluesky from 'simple-icons/icons/bluesky.svg?inline'
  import Reddit from 'simple-icons/icons/reddit.svg?inline'
  import HackerNews from 'simple-icons/icons/ycombinator.svg?inline'
  import Substack from 'simple-icons/icons/substack.svg?inline'
  import Spotify from 'simple-icons/icons/spotify.svg?inline'
  import Figma from 'simple-icons/icons/figma.svg?inline'
  import Dribbble from 'simple-icons/icons/dribbble.svg?inline'
  import Pinterest from 'simple-icons/icons/pinterest.svg?inline'
  import Letterboxd from 'simple-icons/icons/letterboxd.svg?inline'
  import Goodreads from 'simple-icons/icons/goodreads.svg?inline'
  import arXiv from 'simple-icons/icons/arxiv.svg?inline'
  import npm from 'simple-icons/icons/npm.svg?inline'
  import Discord from 'simple-icons/icons/discord.svg?inline'
  import { Globe } from './icons.ts'
  import type { SourceName } from './types.ts'

  const icons: Record<Exclude<SourceName, 'Web'>, string> = {
    YouTube,
    Instagram,
    GitHub,
    Notion,
    Medium,
    X,
    Bluesky,
    Reddit,
    'Hacker News': HackerNews,
    Substack,
    Spotify,
    Figma,
    Dribbble,
    Pinterest,
    Letterboxd,
    Goodreads,
    arXiv,
    npm,
    Discord,
  }
  let { source, size = 16 }: { source: SourceName; size?: number | string } = $props()
  let dimension = $derived(typeof size === 'number' ? `${size}px` : size)
</script>

{#if source === 'Web'}
  <span class="source-icon web-icon" aria-hidden="true" style:width={dimension} style:height={dimension}>
    <Globe size={typeof size === 'number' ? size : undefined} />
  </span>
{:else}
  <i class="source-icon" aria-hidden="true" style:width={dimension} style:height={dimension}
    style:mask-image={`url("${icons[source]}")`}></i>
{/if}

<style>
  i { display: inline-block; flex: none; mask-size: contain; mask-repeat: no-repeat; mask-position: center; background: currentColor }
  .web-icon { display: inline-flex; align-items: center; justify-content: center; flex: none }
  .web-icon :global(svg) { width: 100%; height: 100%; display: block }
</style>
