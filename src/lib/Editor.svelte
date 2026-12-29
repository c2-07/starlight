<script>
  import { untrack } from 'svelte'
  import { Link2, Star, FolderPlus, ChevronDown, Check, Pin, Plus, Download } from './icons.js'
  import { parseLink, parseTags } from './library.js'
  import Dialog from './Dialog.svelte'
  import Source from './Source.svelte'

  let { task, library, scope, persist, done, close, download, confirm } = $props()
  const { kind, pin, group, ids = [], url: pasted } = untrack(() => task)
  const headings = {
    pin: pin ? 'Edit pin' : 'Add pin', collection: group ? 'Edit collection' : 'New collection',
    settings: 'Library settings', tags: 'Add tags', groups: 'Add to collections',
  }
  let url = $state(pin?.url || pasted || '')
  let title = $state(pin?.title || '')
  let note = $state(pin?.note || '')
  let tags = $state(pin?.tags.join(', ') || '')
  let favorite = $state(pin?.favorite || false)
  let name = $state(group?.name || '')
  let pinned = $state(group?.pinned || false)
  let details = $state(!!pin)
  let creating = $state(false)
  let error = $state('')
  let chosen = $state(untrack(() => pin?.collections || (kind === 'pin' && library.collections.some(c => c.id === scope) ? [scope] : [])))
  let added = $state([])
  let groups = $derived([...library.collections, ...added])
  let link = $derived(parseLink(url))
  let duplicate = $derived(link && library.pins.find(p => p.key === link.key && p.id !== pin?.id && !p.sample))

  function toggle(id) {
    chosen = chosen.includes(id) ? chosen.filter(c => c !== id) : [...chosen, id]
  }

  function createGroup() {
    if (!name.trim()) { error = 'Enter a collection name.'; return false }
    if (groups.some(c => c.id !== group?.id && c.name.toLowerCase() === name.trim().toLowerCase())) {
      error = 'That collection already exists.'
      return false
    }
    const next = { ...group, id: group?.id || crypto.randomUUID(), name: name.trim(), pinned }
    if (kind === 'collection') {
      const collections = group ? groups.map(c => c.id === group.id ? next : c) : [...groups, next]
      if (persist({ ...library, collections })) done(group ? 'Collection updated' : 'Collection created')
    } else {
      added.push(next)
      toggle(next.id)
      name = ''
      creating = false
      error = ''
    }
    return true
  }

  function submit(e) {
    e.preventDefault()
    error = ''
    if (kind === 'collection') { createGroup(); return }
    const parsedTags = parseTags(tags)
    if (creating && name.trim() && !createGroup()) return
    if (kind === 'pin') {
      if (!link) { error = 'Enter a YouTube, Instagram, GitHub, Notion or Medium link.'; return }
      if (duplicate) {
        error = duplicate.deleted ? 'This link is in Trash. Restore it there.' : `Already saved as “${duplicate.title}”.`
        return
      }
      const changed = pin?.url !== link.url
      const custom = title.trim()
      const latest = library.pins.find(p => p.id === pin?.id)
      const savedTitle = custom === pin?.title ? (changed ? link.title : latest?.title) : custom
      const next = {
        ...(changed ? link : latest), id: pin?.id || crypto.randomUUID(), date: pin?.date || Date.now(),
        ...(changed && link.source === 'GitHub' && { githubStyle: pin?.githubStyle || library.githubStyle }),
        title: savedTitle || link.title,
        note: note.trim(), favorite, tags: parsedTags, collections: chosen, sample: false,
      }
      const others = library.pins.filter(p => p.id !== pin?.id && (!p.sample || p.key !== next.key))
      if (persist({ ...library, collections: groups, pins: [next, ...others] })) {
        done(pin ? 'Changes saved' : 'Pin saved', next, changed)
      }
      return
    }
    const key = kind === 'tags' ? 'tags' : 'collections'
    const values = kind === 'tags' ? parsedTags : chosen
    if (!values.length) { error = kind === 'tags' ? 'Enter at least one tag.' : 'Choose at least one collection.'; return }
    const pins = library.pins.map(p => ids.includes(p.id) ? { ...p, [key]: [...new Set([...p[key], ...values])] } : p)
    if (persist({ ...library, pins, collections: groups })) done(kind === 'tags' ? 'Tags added' : 'Added to collections')
  }
</script>

{#snippet collections()}
  <fieldset>
    <legend>Collections</legend>
    <div class="chips">
      {#each groups as c (c.id)}
        <button type="button" aria-pressed={chosen.includes(c.id)} onclick={() => toggle(c.id)}>
          {#if chosen.includes(c.id)}<Check size={13} />{/if}{c.name}
        </button>
      {/each}
      <button type="button" onclick={() => creating = !creating}><Plus size={14} />New</button>
    </div>
    {#if creating}
      <div class="inline">
        <input placeholder="Collection name" aria-label="Collection name" bind:value={name} maxlength="80"
          onkeydown={e => { if (e.key === 'Enter') { e.preventDefault(); createGroup() } }} />
        <button class="secondary" type="button" onclick={createGroup}>Add</button>
      </div>
    {/if}
  </fieldset>
{/snippet}

{#snippet tagInput()}
  <label>Tags<input placeholder="Separate tags with commas" bind:value={tags} maxlength="500" /></label>
{/snippet}

<Dialog title={headings[kind]} {close}>
  {#if kind === 'settings'}
    <p>Starlight saves your library in this browser. Clearing site data removes your pins.</p>
    <button class="secondary" onclick={() => download(library)}><Download size={16} />Export library as JSON</button>
    {#if library.pins.some(p => p.sample)}
      <hr />
      <p>Remove the starter links and keep your own pins and collections.</p>
      <button class="danger" onclick={() => confirm('Remove example pins?', 'Your own pins and collections will stay in the library.', 'Remove examples',
        () => persist({ ...library, pins: library.pins.filter(p => !p.sample) }))}>Remove example pins</button>
    {/if}
    <hr />
    <p>Press ⌘ K or Ctrl K to search. Select several pins with ⌘ or Ctrl + click. Press Space on a card to expand it.</p>
  {:else}
    <form onsubmit={submit} oninput={() => error = ''}>
      {#if kind === 'pin'}
        <div class="url">
          {#if link}<Source source={link.source} size={18} />{:else}<Link2 size={18} />{/if}
          <input aria-label="Link" placeholder="Paste a link" bind:value={url} inputmode="url" maxlength="4096" autocomplete="off" required />
        </div>
        {#if !link}<p>YouTube, Instagram, GitHub, Notion or Medium</p>{/if}
        <button type="button" class="disclose" aria-expanded={details} onclick={() => details = !details}>
          {details ? 'Hide details' : 'Add details'}<ChevronDown size={15} />
        </button>
        {#if details}
          <label>Title<input placeholder={link?.title || 'Use the page title'} bind:value={title} maxlength="250" /></label>
          {@render collections()}
          {@render tagInput()}
          <label>Note<textarea rows="3" placeholder="What would you like to remember?" maxlength="5000" bind:value={note}></textarea></label>
          <button type="button" class="disclose" aria-pressed={favorite} onclick={() => favorite = !favorite}>
            <Star size={16} fill={favorite ? '#ffce39' : 'none'} />Favorite
          </button>
        {:else if chosen.length}
          <p>Saving to {groups.filter(c => chosen.includes(c.id)).map(c => c.name).join(', ')}</p>
        {/if}
      {:else if kind === 'collection'}
        <label>Collection name<input bind:value={name} required placeholder="Name your collection" maxlength="80" /></label>
        <button type="button" class="disclose" aria-pressed={pinned} onclick={() => pinned = !pinned}>
          <Pin size={16} fill={pinned ? 'currentColor' : 'none'} />{pinned ? 'Pinned in sidebar' : 'Pin in sidebar'}
        </button>
      {:else if kind === 'groups'}
        {@render collections()}
      {:else if kind === 'tags'}
        {@render tagInput()}
      {/if}
      {#if error}<p class="error" role="alert">{error}</p>{/if}
      <footer>
        {#if group}
          <button type="button" class="danger" onclick={() => confirm('Delete collection?', `Pins in “${group.name}” will stay in your library.`, 'Delete', () =>
            persist({ ...library, collections: library.collections.filter(c => c.id !== group.id),
              pins: library.pins.map(p => ({ ...p, collections: p.collections.filter(id => id !== group.id) })) }))}>
            Delete
          </button>
        {/if}
        <button class="secondary cancel" type="button" onclick={close}>Cancel</button>
        <button class="primary" type="submit">
          {#if kind === 'groups'}<FolderPlus size={15} />Add
          {:else if kind === 'pin' && !pin}Save pin
          {:else if kind === 'collection' && !group}Create
          {:else}Save{/if}
        </button>
      </footer>
    </form>
  {/if}
</Dialog>

<style>
  form, label { display: flex; flex-direction: column; gap: 14px }
  label, legend { font-size: 13px; font-weight: 580; gap: 6px }
  input, textarea { width: 100%; display: block; font: inherit; font-size: 14px; font-weight: 450; background: #f4f4f4;
    color: var(--ink); padding: 10px 12px; border-radius: 9px; border: 1px solid #0000000d; resize: vertical }
  input:focus, textarea:focus { outline: 2px solid #4095f899; outline-offset: 0; background: white }
  .url { position: relative }
  .url :global(svg), .url :global(.source-icon) { position: absolute; left: 12px; top: 13px; color: #666 }
  .url input { padding-left: 40px; height: 44px; font-size: 15px }
  .disclose { display: flex; gap: 7px; align-items: center; font-size: 13px; font-weight: 550; width: fit-content; padding: 4px 0 }
  .disclose[aria-expanded=true] :global(svg) { transform: rotate(180deg) }
  fieldset { min-width: 0; margin: 0; padding: 0; border: none }
  legend { padding: 0 0 8px }
  .chips { display: flex; flex-wrap: wrap; gap: 6px }
  .chips button { display: inline-flex; align-items: center; gap: 4px; background: #efefef; border-radius: 7px; padding: 6px 9px;
    font-size: 12px; font-weight: 520; color: #505054; overflow-wrap: anywhere }
  .chips button[aria-pressed=true] { color: #0868ce; background: #dcecff }
  footer, .inline { display: flex; align-items: center; gap: 8px; margin-top: 10px }
  .cancel { margin-left: auto }
  hr { margin: 18px 0; border: 0; border-top: 1px solid var(--line) }
  p { margin: 0 0 12px; font-size: 13px; color: var(--muted); line-height: 1.5; overflow-wrap: anywhere }
  form p { margin: -6px 0 0 }
  .error { color: #bf3535 }
  @media (max-width: 600px) { input, textarea, .url input { font-size: 16px } }
</style>
