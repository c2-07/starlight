<script lang="ts">
  import type { Component } from 'svelte'
  import {
    GalleryVerticalEnd, Rows2, List, LayoutDashboard, Check, ArrowUpDown, Type, Tags, Image,
    AlignLeft, Columns3, MoveHorizontal, RotateCcw, SlidersHorizontal, Link2Off,
  } from './icons.ts'
  import { coreSources, sources, viewDefaults } from './library.ts'
  import { themes } from './themes.ts'
  import { appear, exit } from './motion.ts'
  import type { CardShape, Filters, Pin, Settings, SortOrder, SourceName, ThemeId, ViewMode } from './types.ts'

  type IconComponent = Component<{ size?: number }>
  type SwitchKey = 'titles' | 'tags' | 'previews' | 'summary' | 'expired'
  type RangeKey = 'columns' | 'gap'
  type FilterKey = keyof Filters

  let {
    menu,
    settings,
    update,
    pins,
    filters = $bindable(),
    resetCanvas,
    scope,
    expiredCount = 0,
    previewTheme,
  }: {
    menu: string
    settings: Settings
    update: (patch: Partial<Settings>) => boolean
    pins: Pin[]
    filters: Filters
    resetCanvas: () => void
    scope: string
    expiredCount?: number
    previewTheme?: (theme: ThemeId | null) => void
  } = $props()

  $effect(() => () => previewTheme?.(null))

  const views: [ViewMode, IconComponent][] = [
    ['Cards', GalleryVerticalEnd],
    ['List', Rows2],
    ['Timeline', List],
    ['Canvas', LayoutDashboard],
  ]
  const shapes: CardShape[] = ['Portrait', 'Original', 'Square', 'Landscape']
  const switches: [SwitchKey, string, IconComponent][] = [
    ['titles', 'Title', Type],
    ['tags', 'Tags', Tags],
    ['previews', 'Link previews', Image],
    ['summary', 'Link summary', AlignLeft],
    ['expired', 'Expired links', Link2Off],
  ]
  const ranges: [RangeKey, string, IconComponent, number, number][] = [
    ['columns', 'Columns', Columns3, 1, 12],
    ['gap', 'Spacing', MoveHorizontal, 4, 30],
  ]
  const uniqueTypes = (): string[] => [...new Set(pins.map((p) => p.type))].sort()
  const uniqueTags = (): string[] => [...new Set(pins.flatMap((p) => p.tags))].sort()
  const visibleSources = $derived(
    sources.filter((s) => coreSources.includes(s) || pins.some((p) => !p.deleted && p.source === s)),
  )
  const filterFields = $derived<[FilterKey, string, readonly string[]][]>([
    ['source', 'Source', visibleSources],
    ['type', 'Type', uniqueTypes()],
    ['tag', 'Tag', uniqueTags()],
    ['date', 'Saved', ['Today', 'Last 7 days', 'Last 30 days']],
  ])
  const cards = $derived(['Cards', 'Canvas'].includes(settings.view))
</script>

<section class="popover" {@attach appear('popover')} out:exit|global={'popover'}
  aria-label={menu === 'filter' ? 'Filters' : 'View options'}>
  {#if menu === 'filter'}
    <div class="heading"><SlidersHorizontal size={15} />Filter pins</div>
    {#each filterFields as [key, label, values]}
      {#if key !== 'source' || !sources.includes(scope as SourceName)}
        <label>{label}
          <select aria-label={label} value={filters[key] || ''} onchange={e => filters = { ...filters, [key]: e.currentTarget.value }}>
            <option value="">{key === 'date' ? 'Any time' : 'All'}</option>
            {#each values as value}<option>{value}</option>{/each}
          </select>
        </label>
      {/if}
    {/each}
    <hr />
    <button onclick={() => filters = {}}><RotateCcw size={15} />Clear filters</button>
  {:else}
    <h3>View</h3>
    {#each views as [name, Icon]}
      <button aria-pressed={name === settings.view} onclick={() => update({ view: name })}>
        <Icon size={15} />{name}{#if name === settings.view}<span class="end"><Check size={15} /></span>{/if}
      </button>
    {/each}
    <hr />
    <h3>Arrange</h3>
    {#if cards}
      <div class="shapes" role="group" aria-label="Card shape">
        {#each shapes as shape (shape)}
          <button type="button" class={['shape-chip', { active: settings.shape === shape }]}
            aria-pressed={settings.shape === shape}
            onclick={() => update({ shape })}>
            <span class="shape-icon" aria-hidden="true">
              {#if shape === 'Portrait'}
                <i class="ratio-portrait"></i>
              {:else if shape === 'Original'}
                <span class="ratio-original"><i></i><i></i></span>
              {:else if shape === 'Square'}
                <i class="ratio-square"></i>
              {:else}
                <i class="ratio-landscape"></i>
              {/if}
            </span>
            <span>{shape}</span>
          </button>
        {/each}
      </div>
    {/if}
    <label><ArrowUpDown size={15} />Order
      <select value={settings.view === 'Timeline' && settings.order === 'Title A–Z' ? 'Newest first' : settings.order}
        onchange={e => update({ order: e.currentTarget.value as SortOrder })}>
        <option>Newest first</option><option>Oldest first</option>
        {#if settings.view !== 'Timeline'}<option>Title A–Z</option>{/if}
      </select>
    </label>
    {#if settings.view === 'Canvas'}
      <button onclick={resetCanvas}><RotateCcw size={15} />Reset positions</button>
    {/if}
    <hr />
    <h3>Show</h3>
    {#each switches as [key, name, Icon]}
      {#if cards || key === 'previews' || key === 'expired'}
        <label title={key === 'expired' ? 'Show expired or invalid links' : undefined}><Icon size={15} />{name}
          {#if key === 'expired' && expiredCount > 0}
            <small class="badge-count">{expiredCount}</small>
          {/if}
          <input type="checkbox" role="switch" checked={settings[key]} onchange={e => update({ [key]: e.currentTarget.checked })} />
        </label>
      {/if}
    {/each}
    {#if cards}
      <hr />
      <h3>Layout</h3>
      {#each ranges as [key, name, Icon, min, max]}
        <label class="slider-row" title={`${name}: ${settings[key]}`}><Icon size={15} />{name}
          <input type="range" {min} {max} value={settings[key]}
            style:--progress={`${((settings[key] - min) / (max - min)) * 100}%`}
            oninput={e => update({ [key]: e.currentTarget.valueAsNumber })} />
          <small>{settings[key]}</small>
        </label>
      {/each}
    {/if}
    <hr />
    <h3>Theme</h3>
    <div class="themes" role="group" aria-label="Theme"
      onpointerleave={() => previewTheme?.(null)}
      onfocusout={e => {
        if (!e.currentTarget.contains(e.relatedTarget instanceof Node ? e.relatedTarget : null)) {
          previewTheme?.(null)
        }
      }}>
      {#each themes as theme (theme.id)}
        <button type="button" class={['theme-card', { active: settings.theme === theme.id }]}
          aria-pressed={settings.theme === theme.id}
          onpointerenter={() => previewTheme?.(theme.id)}
          onfocus={() => previewTheme?.(theme.id)}
          onclick={() => { previewTheme?.(null); update({ theme: theme.id }) }}>
          <span class="swatch" aria-hidden="true"
            style:--sw-side={theme.swatch.side}
            style:--sw-canvas={theme.swatch.canvas}
            style:--sw-card={theme.swatch.card}
            style:--sw-accent={theme.swatch.accent}
            style:--sw-line={theme.swatch.line}>
            <span class="sw-side"><i></i><i></i></span>
            <span class="sw-main">
              <span class="sw-card"></span>
              <span class="sw-card sw-accent"></span>
              <span class="sw-card"></span>
            </span>
          </span>
          <span class="theme-label">
            <span>{theme.name}</span>
            {#if settings.theme === theme.id}<Check size={12} />{/if}
          </span>
        </button>
      {/each}
    </div>
    <hr />
    <button onclick={() => { previewTheme?.(null); update(viewDefaults) }}><RotateCcw size={15} />Reset view</button>
  {/if}
</section>

<style>
  .popover { position: absolute; right: 0; top: calc(100% + 8px); padding: 7px; width: min(278px, 90vw);
    border: 1px solid var(--popover-border); border-radius: 15px; background: var(--popover);
    backdrop-filter: blur(28px) saturate(1.4); max-height: calc(100dvh - 92px); overflow-y: auto;
    transform-origin: top right; box-shadow: var(--shadow); color: var(--ink); font-size: var(--text-base);
    scrollbar-width: thin; scrollbar-color: var(--scrollbar) transparent; z-index: 4 }
  button:not(.theme-card):not(.shape-chip), label, .heading { display: flex; align-items: center; gap: 9px;
    border-radius: 7px; min-height: 32px; padding: 5px 9px; width: 100%; cursor: pointer; font-weight: var(--weight-medium) }
  .heading { font-weight: var(--weight-semibold); font-size: var(--text-md) }
  button:not(.theme-card):not(.shape-chip):hover { background: var(--accent); color: var(--accent-ink) }
  label:hover { background: var(--panel) }
  .end, select, input { margin-left: auto }
  h3 { margin: 6px 9px 4px; font-size: var(--text-xs); font-weight: var(--weight-semibold);
    text-transform: uppercase; letter-spacing: var(--track-caps); color: var(--muted) }
  hr { margin: 6px 8px; border: none; border-bottom: 1px solid var(--line) }
  small { min-width: 16px; text-align: right; color: var(--muted); font-size: var(--text-sm); font-variant-numeric: tabular-nums }
  .badge-count { font-size: var(--text-xs); padding: 1px 6px; border-radius: 99px; background: var(--panel);
    color: var(--muted); font-variant-numeric: tabular-nums; min-width: 0; text-align: center }
  select { max-width: 130px; font-size: var(--text-sm); color: var(--muted); border: none; background: transparent;
    text-align: right; cursor: pointer; text-overflow: ellipsis }
  input { cursor: pointer; accent-color: var(--accent) }
  input[type="range"] {
    --slider-track: 4px;
    --slider-thumb: 14px;
    --progress: 50%;
    appearance: none;
    -webkit-appearance: none;
    width: 96px;
    height: 22px;
    margin-block: 0;
    padding: 0;
    border: 0;
    background: transparent;
  }
  input[type="range"]::-webkit-slider-runnable-track {
    height: var(--slider-track);
    border-radius: 999px;
    background: linear-gradient(to right, var(--accent) var(--progress), var(--switch-off) var(--progress));
  }
  input[type="range"]::-webkit-slider-thumb {
    -webkit-appearance: none;
    appearance: none;
    width: var(--slider-thumb);
    height: var(--slider-thumb);
    margin-top: calc((var(--slider-track) - var(--slider-thumb)) / 2);
    border-radius: 50%;
    background: var(--switch-thumb);
    border: 1px solid var(--line-strong);
    box-shadow: 0 1px 4px rgb(0 0 0 / 0.25);
    transition: transform .14s ease;
  }
  input[type="range"]:hover::-webkit-slider-thumb,
  input[type="range"]:active::-webkit-slider-thumb {
    transform: scale(1.12);
  }
  input[type="range"]::-moz-range-track {
    height: var(--slider-track);
    border: 0;
    border-radius: 999px;
    background: var(--switch-off);
  }
  input[type="range"]::-moz-range-progress {
    height: var(--slider-track);
    border-radius: 999px;
    background: var(--accent);
  }
  input[type="range"]::-moz-range-thumb {
    width: var(--slider-thumb);
    height: var(--slider-thumb);
    border-radius: 50%;
    background: var(--switch-thumb);
    border: 1px solid var(--line-strong);
    box-shadow: 0 1px 4px rgb(0 0 0 / 0.25);
    transition: transform .14s ease;
  }
  input[type="range"]:hover::-moz-range-thumb,
  input[type="range"]:active::-moz-range-thumb {
    transform: scale(1.12);
  }
  input[type="range"]:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; border-radius: 6px }
  input[role="switch"] { appearance: none; width: 30px; height: 17px; border-radius: 12px; background: var(--switch-off);
    box-shadow: inset 0 0 0 1px var(--line-strong); padding: 2px; margin-block: 0; transition: background-color .16s }
  input[role="switch"]:checked { background: var(--switch-on); box-shadow: none }
  input[role="switch"]::before { content: ''; display: block; height: 13px; width: 13px; background: var(--switch-thumb);
    border-radius: 50%; transition: transform .16s; box-shadow: 0 1px 3px #0004 }
  input[role="switch"]:checked::before { transform: translateX(13px) }
  .shapes { display: grid; grid-template-columns: repeat(4, 1fr); gap: 5px; padding: 2px 4px 6px }
  .shape-chip { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 5px;
    padding: 7px 3px 6px; border-radius: 9px; background: var(--panel-subtle); border: 1px solid var(--line);
    color: var(--muted); font-size: var(--text-xs); font-weight: var(--weight-medium);
    transition: border-color .14s, background-color .14s, color .14s, scale .12s }
  .shape-chip:hover { border-color: var(--line-strong); background: var(--panel); color: var(--ink) }
  .shape-chip.active { border-color: var(--accent); background: var(--accent-soft); color: var(--accent-soft-ink);
    font-weight: var(--weight-semibold); box-shadow: inset 0 0 0 1px var(--accent) }
  .shape-chip:active { scale: .96 }
  .shape-icon { height: 18px; display: grid; place-items: center }
  .shape-icon i { display: block; border-radius: 2.5px; border: 1.5px solid currentColor; background: color-mix(in oklab, currentColor 16%, transparent) }
  .ratio-portrait { width: 12px; height: 16px }
  .ratio-square { width: 14px; height: 14px }
  .ratio-landscape { width: 18px; height: 11px }
  .ratio-original { display: grid; grid-template-columns: 1fr 1fr; gap: 2px; align-items: start; width: 16px; height: 16px }
  .ratio-original i { width: 100%; height: 10px }
  .ratio-original i:last-child { height: 15px }
  .themes { display: grid; grid-template-columns: repeat(2, 1fr); gap: 6px; padding: 4px 4px 2px }
  .theme-card { display: flex; flex-direction: column; gap: 5px; padding: 5px; border-radius: 10px;
    background: var(--panel-subtle); border: 1px solid var(--line); color: var(--ink); text-align: left;
    transition: border-color .15s, background-color .15s, box-shadow .15s, scale .12s }
  .theme-card:hover, .theme-card:focus-visible { border-color: var(--accent); background: var(--elevated);
    box-shadow: 0 0 0 2px var(--accent-ring); outline: none }
  .theme-card.active { border-color: var(--accent); background: var(--accent-soft); color: var(--accent-soft-ink);
    box-shadow: inset 0 0 0 1px var(--accent) }
  .theme-card:active { scale: .97 }
  .swatch { display: flex; width: 100%; height: 34px; border-radius: 6px; overflow: hidden;
    background: var(--sw-side); border: 1px solid var(--sw-line); padding: 3px; gap: 3px; forced-color-adjust: none }
  .sw-side { width: 22%; display: flex; flex-direction: column; gap: 3px; padding: 2px 1px }
  .sw-side i { display: block; height: 3px; border-radius: 2px; background: var(--sw-line) }
  .sw-side i:first-child { width: 65%; background: var(--sw-accent) }
  .sw-main { flex: 1; display: grid; grid-template-columns: repeat(3, 1fr); gap: 2px; padding: 3px;
    border-radius: 4px; background: var(--sw-canvas); border: 1px solid var(--sw-line) }
  .sw-card { border-radius: 2px; background: var(--sw-card) }
  .sw-card.sw-accent { background: var(--sw-accent) }
  .theme-label { display: flex; align-items: center; justify-content: space-between; gap: 4px;
    font-size: var(--text-xs); font-weight: var(--weight-semibold); padding: 0 2px }
  .theme-label span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap }
</style>
