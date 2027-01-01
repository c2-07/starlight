<script lang="ts">
  import { tick, untrack } from 'svelte'
  import {
    Link2, Star, FolderPlus, ChevronDown, Check, Pin as PinIcon, Plus, Download, Upload, HardDrive, RefreshCw,
  } from './icons.ts'
  import { parseLink, parseTags } from './library.ts'
  import { glideX } from './motion.ts'
  import { themes } from './themes.ts'
  import Dialog from './Dialog.svelte'
  import Source from './Source.svelte'
  import IntegrationsPanel from './IntegrationsPanel.svelte'
  import type {
    CapturedItem,
    Collection,
    IntegrationsPublicConfig,
    Library,
    NonConfirmTask,
    ParsedLink,
    Pin,
    Settings,
    WebhookConfig,
  } from './types.ts'

  export type ImportedBookmark = ParsedLink & { collectionHint?: string; addedAt?: number }

  let {
    task,
    library,
    scope,
    persist,
    done,
    close,
    download,
    confirm,
    update,
    dmConfig,
    integrationsConfig,
    notify,
    refreshConfig,
    refreshIntegrations,
    onCaptured,
    onImportBookmarks,
    onImportLibrary,
    onServerSyncNow,
    onServerRestore,
    serverSyncStatus = '',
  }: {
    task: NonConfirmTask
    library: Library
    scope: string
    persist: (next: Library) => boolean
    done: (message: string, pin?: Pin, changed?: boolean) => void
    close: () => void
    download: (data: Library | Pin[]) => void
    confirm: (title: string, body: string, label: string, action: () => boolean) => void
    update?: (patch: Partial<Settings>) => boolean
    dmConfig?: WebhookConfig
    integrationsConfig?: IntegrationsPublicConfig
    notify?: (text: string) => void
    refreshConfig?: () => Promise<void>
    refreshIntegrations?: () => Promise<void>
    onCaptured?: (items: CapturedItem[]) => Promise<void> | void
    onImportBookmarks?: (bookmarks: ImportedBookmark[]) => void
    onImportLibrary?: (incoming: { pins: Pin[]; collections?: Collection[] }) => void
    onServerSyncNow?: () => Promise<void>
    onServerRestore?: () => Promise<void>
    serverSyncStatus?: string
  } = $props()

  const initialTask = untrack(() => task)
  const kind = initialTask.kind
  const pin = initialTask.kind === 'pin' ? initialTask.pin : undefined
  const group = initialTask.kind === 'collection' ? initialTask.group : undefined
  const ids = initialTask.kind === 'tags' || initialTask.kind === 'groups' ? initialTask.ids : []
  const pasted = initialTask.kind === 'pin' ? initialTask.url : undefined

  const headings: Record<NonConfirmTask['kind'], string> = {
    pin: pin ? 'Edit pin' : 'Add pin',
    collection: group ? 'Edit collection' : 'New collection',
    settings: 'Library settings',
    tags: 'Add tags',
    groups: 'Add to collections',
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
  let settingsTab = $state<'general' | 'integrations' | 'data'>('general')
  let tabListEl = $state<HTMLDivElement | undefined>()
  let tabPillEl = $state<HTMLSpanElement | undefined>()
  let fileInputEl = $state<HTMLInputElement | undefined>()
  let importBusy = $state(false)
  let importError = $state('')
  let serverBusy = $state<'sync' | 'restore' | ''>('')
  let tabMounted = false
  const settingsTabs: ['general' | 'integrations' | 'data', string][] = [
    ['general', 'General'],
    ['integrations', 'Integrations'],
    ['data', 'Data & Shortcuts'],
  ]
  const shortcuts: [string, string][] = [
    ['Open command center', '⌘ K'],
    ['Add pin', 'N'],
    ['Toggle sidebar', '⌘ \\'],
    ['Select all pins', '⌘ A'],
    ['Expand focused card', 'Space'],
    ['Previous / next preview', '← / →'],
    ['Close overlay or clear', 'Esc'],
    ['Move selected to trash', 'Delete'],
  ]

  const emptyInstagram: WebhookConfig = {
    configured: false,
    oauthConfigured: false,
    hasVerifyToken: false,
    hasAppSecret: false,
    hasAccessToken: false,
    autoReply: false,
    account: { connected: false },
  }

  let effectiveIntegrations = $derived<IntegrationsPublicConfig>(
    integrationsConfig ?? {
      instagram: dmConfig ?? emptyInstagram,
      telegram: { configured: false, hasSecretToken: false, allowedChatIds: [], autoReply: false },
      discord: { configured: false, hasBotToken: false, hasPublicKey: false, channels: [] },
      sync: {
        hasGithubToken: false,
        redditFeedConfigured: false,
        hasRedditToken: false,
        hasYoutubeApiKey: false,
      },
      capture: { token: '', enabled: false },
    },
  )

  function syncTabPill(instant = false): void {
    if (!tabListEl || !tabPillEl) return
    const active = tabListEl.querySelector<HTMLButtonElement>('[aria-selected="true"]')
    if (!active) return
    glideX(tabPillEl, active.offsetLeft, active.offsetWidth, instant)
  }

  function cycleSettingsTab(event: KeyboardEvent, index: number): void {
    let next = index
    if (event.key === 'ArrowRight') next = (index + 1) % settingsTabs.length
    else if (event.key === 'ArrowLeft') next = (index - 1 + settingsTabs.length) % settingsTabs.length
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = settingsTabs.length - 1
    else return
    event.preventDefault()
    settingsTab = settingsTabs[next][0]
    tick().then(() => {
      tabListEl?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus()
    })
  }

  $effect(() => {
    if (kind !== 'settings') return
    settingsTab
    tabListEl
    tabPillEl
    tick().then(() => {
      syncTabPill(!tabMounted)
      tabMounted = true
    })
  })

  let chosen = $state<string[]>(
    untrack(() => pin?.collections || (kind === 'pin' && library.collections.some((c) => c.id === scope) ? [scope] : [])),
  )
  let added = $state<Collection[]>([])
  let groups = $derived([...library.collections, ...added])
  let link = $derived(parseLink(url))
  let duplicate = $derived(link && library.pins.find((p) => p.key === link.key && p.id !== pin?.id && !p.sample))

  function toggle(id: string): void {
    chosen = chosen.includes(id) ? chosen.filter((c) => c !== id) : [...chosen, id]
  }

  function createGroup(): boolean {
    if (!name.trim()) {
      error = 'Enter a collection name.'
      return false
    }
    if (groups.some((c) => c.id !== group?.id && c.name.toLowerCase() === name.trim().toLowerCase())) {
      error = 'That collection already exists.'
      return false
    }
    const next: Collection = { ...group, id: group?.id || crypto.randomUUID(), name: name.trim(), pinned }
    if (kind === 'collection') {
      const collections = group ? groups.map((c) => (c.id === group.id ? next : c)) : [...groups, next]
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

  function submit(e: SubmitEvent): void {
    e.preventDefault()
    error = ''
    if (kind === 'collection') {
      createGroup()
      return
    }
    const parsedTags = parseTags(tags)
    if (creating && name.trim() && !createGroup()) return
    if (kind === 'pin') {
      if (!link) {
        error = 'Enter a valid public http(s) link.'
        return
      }
      if (duplicate) {
        error = duplicate.deleted ? 'This link is in Trash. Restore it there.' : `Already saved as “${duplicate.title}”.`
        return
      }
      const changed = pin?.url !== link.url
      const custom = title.trim()
      const latest = library.pins.find((p) => p.id === pin?.id)
      const savedTitle = custom === pin?.title ? (changed ? link.title : latest?.title) : custom
      const base = changed || !latest ? link : latest
      const next: Pin = {
        ...base,
        id: pin?.id || crypto.randomUUID(),
        date: pin?.date || Date.now(),
        title: savedTitle || link.title,
        note: note.trim(),
        favorite,
        tags: parsedTags,
        collections: chosen,
        sample: false,
      }
      const others = library.pins.filter((p) => p.id !== pin?.id && (!p.sample || p.key !== next.key))
      if (persist({ ...library, collections: groups, pins: [next, ...others] })) {
        done(pin ? 'Changes saved' : 'Pin saved', next, changed)
      }
      return
    }
    const key: 'tags' | 'collections' = kind === 'tags' ? 'tags' : 'collections'
    const values = kind === 'tags' ? parsedTags : chosen
    if (!values.length) {
      error = kind === 'tags' ? 'Enter at least one tag.' : 'Choose at least one collection.'
      return
    }
    const pins = library.pins.map((p) => (ids.includes(p.id) ? { ...p, [key]: [...new Set([...p[key], ...values])] } : p))
    if (persist({ ...library, pins, collections: groups })) done(kind === 'tags' ? 'Tags added' : 'Added to collections')
  }

  async function handleImportFile(e: Event): Promise<void> {
    const input = e.currentTarget as HTMLInputElement
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    importError = ''
    importBusy = true
    try {
      const text = await file.text()
      const lower = file.name.toLowerCase()
      if (lower.endsWith('.html') || lower.endsWith('.htm')) {
        const res = await fetch('/api/integrations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'import_bookmarks', html: text }),
        })
        const data = (await res.json().catch(() => ({}))) as {
          bookmarks?: ImportedBookmark[]
          error?: string
        }
        if (!res.ok) {
          importError = data.error || 'Could not parse bookmarks HTML.'
        } else if (!data.bookmarks?.length) {
          importError = 'No public links found in that bookmarks file.'
        } else {
          onImportBookmarks?.(data.bookmarks)
        }
      } else {
        let parsed: unknown
        try {
          parsed = JSON.parse(text)
        } catch {
          importError = 'File is not valid JSON.'
          return
        }
        const incomingPins = Array.isArray(parsed)
          ? parsed
          : parsed && typeof parsed === 'object' && Array.isArray((parsed as { pins?: unknown }).pins)
            ? (parsed as { pins: unknown[] }).pins
            : null
        if (!incomingPins) {
          importError = 'JSON file must be a Starlight library or pin export.'
          return
        }
        const incomingCollections =
          !Array.isArray(parsed) &&
          parsed &&
          typeof parsed === 'object' &&
          Array.isArray((parsed as { collections?: unknown }).collections)
            ? ((parsed as { collections: Collection[] }).collections)
            : undefined
        onImportLibrary?.({ pins: incomingPins as Pin[], collections: incomingCollections })
      }
    } catch {
      importError = 'Could not read that file.'
    } finally {
      importBusy = false
    }
  }

  async function runServerSync(): Promise<void> {
    if (!onServerSyncNow) return
    serverBusy = 'sync'
    try {
      await onServerSyncNow()
    } finally {
      serverBusy = ''
    }
  }

  async function runServerRestore(): Promise<void> {
    if (!onServerRestore) return
    serverBusy = 'restore'
    try {
      await onServerRestore()
    } finally {
      serverBusy = ''
    }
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
    <div class="settings-tabs" role="tablist" aria-label="Settings sections" bind:this={tabListEl}>
      <span class="tab-pill" bind:this={tabPillEl} aria-hidden="true"></span>
      {#each settingsTabs as [id, label], i (id)}
        <button type="button" role="tab" id={`settings-tab-${id}`}
          aria-selected={settingsTab === id}
          tabindex={settingsTab === id ? 0 : -1}
          onclick={() => (settingsTab = id)}
          onkeydown={e => cycleSettingsTab(e, i)}>
          {label}
        </button>
      {/each}
    </div>

    {#if settingsTab === 'general'}
      <div class="tab-panel" role="tabpanel" aria-labelledby="settings-tab-general">
        <button type="button" class="toggle" aria-pressed={library.settings.counts}
          onclick={() => update?.({ counts: !library.settings.counts })}>
          <span>Sidebar counts</span>
          <span class={['pill', { on: library.settings.counts }]}>{library.settings.counts ? 'On' : 'Off'}</span>
        </button>
        <button type="button" class="toggle" aria-pressed={library.settings.expired}
          onclick={() => update?.({ expired: !library.settings.expired })}>
          <span>Show expired or invalid links</span>
          <span class={['pill', { on: library.settings.expired }]}>{library.settings.expired ? 'On' : 'Off'}</span>
        </button>
        <button type="button" class="toggle" aria-pressed={library.settings.cacheThumbnails}
          onclick={() => update?.({ cacheThumbnails: !library.settings.cacheThumbnails })}>
          <span>Cache thumbnails locally</span>
          <span class={['pill', { on: library.settings.cacheThumbnails }]}>{library.settings.cacheThumbnails ? 'On' : 'Off'}</span>
        </button>
        <button type="button" class="toggle" aria-pressed={library.settings.serverSync}
          onclick={() => update?.({ serverSync: !library.settings.serverSync })}>
          <span class="toggle-meta">
            <span>Server library sync</span>
            {#if serverSyncStatus}<small class="sync-note">{serverSyncStatus}</small>{/if}
          </span>
          <span class={['pill', { on: library.settings.serverSync }]}>{library.settings.serverSync ? 'On' : 'Off'}</span>
        </button>
        <div class="settings-block">
          <span class="label">Theme</span>
          <div class="theme-pills" role="group" aria-label="Quick theme">
            {#each themes as t (t.id)}
              <button type="button" class={['theme-pill', { active: library.settings.theme === t.id }]}
                aria-pressed={library.settings.theme === t.id}
                onclick={() => update?.({ theme: t.id })}>
                <i style:background={t.swatch.canvas} style:border-color={t.swatch.accent}></i>
                {t.name}
              </button>
            {/each}
          </div>
        </div>
        <p class="hint">Starlight stores your library locally in this browser and can mirror backups to your local server.</p>
      </div>
    {:else if settingsTab === 'integrations'}
      <div class="tab-panel" role="tabpanel" aria-labelledby="settings-tab-integrations">
        <IntegrationsPanel
          {library}
          config={effectiveIntegrations}
          {update}
          {notify}
          refreshIntegrations={refreshIntegrations ?? refreshConfig}
          {onCaptured}
        />
      </div>
    {:else}
      <div class="tab-panel" role="tabpanel" aria-labelledby="settings-tab-data">
        <div class="settings-block">
          <span class="label">Export & import</span>
          <p class="hint">Export a JSON backup, or import a Starlight JSON file or browser bookmarks HTML.</p>
          <div class="action-row">
            <button type="button" class="secondary fit" onclick={() => download(library)}>
              <Download size={15} />Export library as JSON
            </button>
            <button type="button" class="secondary fit" disabled={importBusy}
              onclick={() => fileInputEl?.click()}>
              <Upload size={15} />{importBusy ? 'Importing…' : 'Import JSON or Bookmarks HTML'}
            </button>
            <input
              bind:this={fileInputEl}
              hidden
              tabindex="-1"
              aria-hidden="true"
              type="file"
              accept=".json,.html,.htm"
              onchange={handleImportFile}
            />
          </div>
          {#if importError}<p class="error" role="alert">{importError}</p>{/if}
        </div>
        <div class="settings-block">
          <span class="label">Server backup</span>
          <p class="hint">
            Push your local library to the Starlight server or restore the latest snapshot.
            {#if serverSyncStatus} ({serverSyncStatus}){/if}
          </p>
          <div class="action-row">
            <button type="button" class="secondary fit" disabled={serverBusy !== '' || !onServerSyncNow}
              onclick={runServerSync}>
              <HardDrive size={15} />{serverBusy === 'sync' ? 'Syncing…' : 'Sync to server'}
            </button>
            <button type="button" class="secondary fit" disabled={serverBusy !== '' || !onServerRestore}
              onclick={runServerRestore}>
              <RefreshCw size={15} />{serverBusy === 'restore' ? 'Restoring…' : 'Restore from server'}
            </button>
          </div>
        </div>
        {#if library.pins.some(p => p.sample)}
          <div class="settings-block">
            <span class="label">Starter examples</span>
            <p class="hint">Remove the starter links while keeping your own pins and collections.</p>
            <button type="button" class="danger fit" onclick={() => confirm('Remove example pins?', 'Your own pins and collections will stay in the library.', 'Remove examples',
              () => persist({ ...library, pins: library.pins.filter(p => !p.sample) }))}>Remove example pins</button>
          </div>
        {/if}
        <div class="settings-block">
          <span class="label">Keyboard shortcuts</span>
          <dl class="shortcuts">
            {#each shortcuts as [desc, key]}
              <div><dt>{desc}</dt><dd><kbd>{key}</kbd></dd></div>
            {/each}
          </dl>
        </div>
      </div>
    {/if}
  {:else}
    <form onsubmit={submit} oninput={() => error = ''}>
      {#if kind === 'pin'}
        <div class="url">
          {#if link}<Source source={link.source} size={18} />{:else}<Link2 size={18} />{/if}
          <input aria-label="Link" placeholder="Paste any link" bind:value={url} inputmode="url" maxlength="4096" autocomplete="off" required />
        </div>
        {#if !link}<p>Paste any link — YouTube, Instagram, GitHub, X, Reddit, Spotify, Discord, and the web</p>{/if}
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
          <PinIcon size={16} fill={pinned ? 'currentColor' : 'none'} />{pinned ? 'Pinned in sidebar' : 'Pin in sidebar'}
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
  .settings-tabs { position: relative; display: grid; grid-template-columns: repeat(3, 1fr); gap: 2px; padding: 3px;
    margin-bottom: 16px; border-radius: 10px; background: var(--panel); box-shadow: inset 0 0 0 1px var(--line) }
  .tab-pill { position: absolute; inset-block: 3px; left: 0; border-radius: 7px; background: var(--elevated);
    box-shadow: 0 1px 3px rgb(0 0 0 / 0.14), inset 0 0 0 1px var(--line); pointer-events: none; z-index: 0; opacity: 0 }
  .settings-tabs [role='tab'] { position: relative; z-index: 1; height: 28px; padding: 0 8px; border-radius: 7px;
    font-size: var(--text-sm); font-weight: var(--weight-medium); color: var(--muted); white-space: nowrap;
    transition: color .14s }
  .settings-tabs [role='tab']:hover { color: var(--ink) }
  .settings-tabs [role='tab'][aria-selected='true'] { color: var(--ink); font-weight: var(--weight-semibold) }
  .tab-panel { display: flex; flex-direction: column; gap: 12px }
  .settings-block { display: flex; flex-direction: column; gap: 8px; padding: 12px; border-radius: 11px;
    background: var(--panel-subtle); border: 1px solid var(--line) }
  .action-row { display: flex; flex-wrap: wrap; gap: 8px }
  .fit { width: fit-content }
  .theme-pills { display: flex; flex-wrap: wrap; gap: 6px }
  .theme-pill { display: inline-flex; align-items: center; gap: 6px; padding: 5px 9px; border-radius: 8px;
    background: var(--panel); border: 1px solid var(--line); font-size: var(--text-sm); font-weight: var(--weight-medium);
    color: var(--ink-soft); transition: border-color .14s, background-color .14s }
  .theme-pill:hover { background: var(--panel-hover); color: var(--ink) }
  .theme-pill.active { background: var(--accent-soft); border-color: var(--accent); color: var(--accent-soft-ink);
    font-weight: var(--weight-semibold) }
  .theme-pill i { display: inline-block; width: 10px; height: 10px; border-radius: 50%; border: 2px solid }
  .shortcuts { margin: 0; display: grid; gap: 7px }
  .shortcuts div { display: flex; align-items: center; justify-content: space-between; gap: 10px; font-size: var(--text-base) }
  .shortcuts dt { color: var(--ink-soft) }
  .shortcuts dd { margin: 0 }
  kbd { font-family: var(--font-mono); font-size: var(--text-xs); font-weight: var(--weight-medium); color: var(--ink);
    background: var(--elevated); padding: 2px 6px; border-radius: 5px; box-shadow: inset 0 0 0 1px var(--line-strong) }
  form, label { display: flex; flex-direction: column; gap: 14px }
  label, legend, .label { font-size: var(--text-base); font-weight: var(--weight-semibold); gap: 6px; color: var(--ink) }
  input, textarea { width: 100%; display: block; font: inherit; font-size: var(--text-md); font-weight: var(--weight-regular); background: var(--panel);
    color: var(--ink); padding: 10px 12px; border-radius: 9px; border: 1px solid var(--line); resize: vertical }
  input::placeholder, textarea::placeholder { color: var(--muted) }
  input:focus, textarea:focus { outline: 2px solid var(--accent-ring); outline-offset: 0; border-color: var(--accent); background: var(--elevated) }
  .toggle { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 9px 12px; border-radius: 9px;
    background: var(--panel); font-size: var(--text-base); font-weight: var(--weight-medium); color: var(--ink); text-align: left }
  .toggle-meta { display: flex; flex-direction: column; gap: 2px }
  .sync-note { font-size: var(--text-xs); font-weight: var(--weight-regular); color: var(--muted) }
  .pill { font-size: var(--text-xs); font-weight: var(--weight-semibold); padding: 2px 8px; border-radius: 99px; background: var(--panel-hover); color: var(--muted); flex: none }
  .pill.on { background: var(--accent-soft); color: var(--accent-soft-ink) }
  .hint { font-size: var(--text-sm); margin: 0; color: var(--muted) }
  .url { position: relative }
  .url :global(svg), .url :global(.source-icon) { position: absolute; left: 12px; top: 13px; color: var(--muted) }
  .url input { padding-left: 40px; height: 44px; font-size: var(--text-base); font-family: var(--font-mono) }
  .disclose { display: flex; gap: 7px; align-items: center; font-size: var(--text-base); font-weight: var(--weight-medium); width: fit-content; padding: 4px 0; color: var(--ink-soft) }
  .disclose[aria-expanded=true] :global(svg) { transform: rotate(180deg) }
  fieldset { min-width: 0; margin: 0; padding: 0; border: none }
  legend { padding: 0 0 8px }
  .chips { display: flex; flex-wrap: wrap; gap: 6px }
  .chips button { display: inline-flex; align-items: center; gap: 4px; background: var(--panel); border-radius: 7px; padding: 6px 9px;
    font-size: var(--text-sm); font-weight: var(--weight-medium); color: var(--ink-soft); overflow-wrap: anywhere }
  .chips button:hover { background: var(--panel-hover); color: var(--ink) }
  .chips button[aria-pressed=true] { color: var(--accent-soft-ink); background: var(--accent-soft) }
  footer, .inline { display: flex; align-items: center; gap: 8px; margin-top: 10px }
  .cancel { margin-left: auto }
  p { margin: 0 0 8px; font-size: var(--text-base); color: var(--muted); line-height: 1.5; overflow-wrap: anywhere }
  form p { margin: -6px 0 0 }
  .error { color: var(--danger-ink) }
  @media (max-width: 600px) { input, textarea, .url input { font-size: var(--text-lg) } }
</style>
