<script>
  import {
    GalleryVerticalEnd, Rows2, List, LayoutDashboard, Check, Shapes, ArrowUpDown, Type, Tags, Image,
    AlignLeft, Hash, Columns3, MoveHorizontal, Contrast, RotateCcw, SlidersHorizontal,
  } from './icons.js'
  import { sources, defaults } from './library.js'
  import { appear } from './motion.js'

  let { menu, settings, update, pins, filters = $bindable(), resetCanvas, scope, thumbnails } = $props()
  const views = [['Cards', GalleryVerticalEnd], ['List', Rows2], ['Timeline', List], ['Canvas', LayoutDashboard]]
  const switches = [
    ['titles', 'Title', Type], ['tags', 'Tags', Tags], ['previews', 'Link previews', Image],
    ['summary', 'Link summary', AlignLeft], ['counts', 'Sidebar counts', Hash],
  ]
  const unique = key => [...new Set(pins.flatMap(p => p[key]))].sort()
  const cards = $derived(['Cards', 'Canvas'].includes(settings.view))
</script>

<section class="popover" {@attach appear()} aria-label={menu === 'filter' ? 'Filters' : 'View options'}>
  {#if menu === 'filter'}
    <div class="heading"><SlidersHorizontal size={15} />Filter pins</div>
    {#each [['source','Source',sources], ['type','Type',unique('type')], ['tag','Tag',unique('tags')], ['date','Saved',['Today','Last 7 days','Last 30 days']]] as [key, label, values]}
      {#if key !== 'source' || !sources.includes(scope)}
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
    {#if thumbnails}
      <button onclick={thumbnails}><Image size={15} />GitHub thumbnails</button>
    {/if}
    <hr />
    <h3>Arrange</h3>
    {#if cards}
      <label><Shapes size={15} />Card shape
        <select value={settings.shape} onchange={e => update({ shape: e.currentTarget.value })}>
          <option>Original</option><option>Square</option><option>Landscape</option>
        </select>
      </label>
    {/if}
    <label><ArrowUpDown size={15} />Order
      <select value={settings.view === 'Timeline' && settings.order === 'Title A–Z' ? 'Newest first' : settings.order}
        onchange={e => update({ order: e.currentTarget.value })}>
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
      {#if cards || key === 'counts' || key === 'previews'}
        <label><Icon size={15} />{name}
          <input type="checkbox" role="switch" checked={settings[key]} onchange={e => update({ [key]: e.currentTarget.checked })} />
        </label>
      {/if}
    {/each}
    {#if cards}
      <hr />
      <h3>Layout</h3>
      {#each [['columns','Columns', Columns3, 1, 8], ['gap','Spacing', MoveHorizontal, 4, 30]] as [key, name, Icon, min, max]}
        <label title={`${name}: ${settings[key]}`}><Icon size={15} />{name}
          <input type="range" {min} {max} value={settings[key]} oninput={e => update({ [key]: e.currentTarget.valueAsNumber })} />
          <small>{settings[key]}</small>
        </label>
      {/each}
    {/if}
    <hr />
    {#if cards}
      <label><Contrast size={15} />Background<input type="color" value={settings.background} onchange={e => update({ background: e.currentTarget.value })} /></label>
    {/if}
    <button onclick={() => update(defaults)}><RotateCcw size={15} />Reset view</button>
  {/if}
</section>

<style>
  .popover { position: absolute; right: 0; top: calc(100% + 8px); padding: 7px; width: min(265px, 90vw);
    border: 1px solid #00000013; border-radius: 15px; background: #fafafaeF; backdrop-filter: blur(28px) saturate(1.5);
    max-height: calc(100dvh - 92px); overflow-y: auto; transform-origin: top right; box-shadow: var(--shadow);
    color: #272729; font-size: 13px; scrollbar-width: thin; z-index: 4 }
  button, label, .heading { display: flex; align-items: center; gap: 9px; border-radius: 7px; min-height: 32px;
    padding: 5px 9px; width: 100%; cursor: pointer; font-weight: 510 }
  .heading { font-weight: 650; font-size: 14px }
  button:hover { background: var(--blue); color: white }
  label:hover { background: #00000006 }
  .end, select, input { margin-left: auto }
  h3 { margin: 6px 9px 3px; font-size: 10.5px; text-transform: uppercase; letter-spacing: .05em; color: #777 }
  hr { margin: 5px 8px; border: none; border-bottom: 1px solid #0001 }
  small { min-width: 13px; color: var(--muted) }
  select { max-width: 130px; font-size: 12px; color: #626264; border: none; background: transparent;
    text-align: right; cursor: pointer; text-overflow: ellipsis }
  input { cursor: pointer; accent-color: #353536 }
  input[type="range"] { width: 98px; height: 4px }
  input[type="color"] { width: 30px; height: 24px; border: 0; padding: 0; background: none }
  input[role="switch"] { appearance: none; width: 30px; height: 17px; border-radius: 12px; background: #c7c7c9;
    padding: 2px; margin-block: 0; transition: .16s }
  input[role="switch"]:checked { background: #343434 }
  input[role="switch"]::before { content: ''; display: block; height: 13px; width: 13px; background: white;
    border-radius: 50%; transition: .16s; box-shadow: 0 1px 3px #0003 }
  input[role="switch"]:checked::before { transform: translateX(13px) }
</style>
