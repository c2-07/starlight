<script lang="ts">
  import YouTube from 'simple-icons/icons/youtube.svg?inline'
  import Instagram from 'simple-icons/icons/instagram.svg?inline'
  import GitHub from 'simple-icons/icons/github.svg?inline'
  import Notion from 'simple-icons/icons/notion.svg?inline'
  import Medium from 'simple-icons/icons/medium.svg?inline'
  import type { SourceName } from './types.ts'

  const icons: Record<SourceName, string> = { YouTube, Instagram, GitHub, Notion, Medium }
  let { source, size = 16 }: { source: SourceName; size?: number | string } = $props()
  let dimension = $derived(typeof size === 'number' ? `${size}px` : size)
</script>

<i class="source-icon" aria-hidden="true" style:width={dimension} style:height={dimension}
  style:mask-image={`url("${icons[source]}")`}></i>

<style>
  i { display: inline-block; flex: none; mask-size: contain; background: currentColor }
</style>
