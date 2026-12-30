<script lang="ts">
  import { tick, untrack } from 'svelte'
  import { Link2, Star, FolderPlus, ChevronDown, Check, Pin as PinIcon, Plus, Download, Copy } from './icons.ts'
  import { parseLink, parseTags } from './library.ts'
  import { glideX } from './motion.ts'
  import { themes } from './themes.ts'
  import Dialog from './Dialog.svelte'
  import Source from './Source.svelte'
  import type { Collection, Library, NonConfirmTask, Pin, Settings, WebhookConfig } from './types.ts'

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
    notify,
    refreshConfig,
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
    notify?: (text: string) => void
    refreshConfig?: () => Promise<void>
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
  let setupOpen = $state(false)
  let settingsTab = $state<'general' | 'instagram' | 'data'>('general')
  let tabListEl = $state<HTMLDivElement | undefined>()
  let tabPillEl = $state<HTMLSpanElement | undefined>()
  let tabMounted = false
  const settingsTabs: ['general' | 'instagram' | 'data', string][] = [
    ['general', 'General'],
    ['instagram', 'Instagram DM'],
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
  let tokenInput = $state('')
  let tokenBusy = $state(false)
  let tokenError = $state('')
  let appIdInput = $state(untrack(() => dmConfig?.appId || ''))
  let appSecretInput = $state('')
  let appBusy = $state(false)
  let appMessage = $state('')
  let testUrl = $state('')
  let testNote = $state('')
  let testBusy = $state(false)
  let testMessage = $state('')
  let syncBusy = $state(false)
  let webhookUrl = $derived(typeof location !== 'undefined' ? `${location.origin}/api/instagram/webhook` : '/api/instagram/webhook')
  let callbackUrl = $derived(typeof location !== 'undefined' ? `${location.origin}/api/instagram/callback` : '/api/instagram/callback')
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
        error = 'Enter a YouTube, Instagram, GitHub, Notion or Medium link.'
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

  async function copyText(value: string, label: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(value)
      notify?.(`${label} copied`)
    } catch {
      notify?.('Clipboard access is unavailable')
    }
  }

  async function syncRecentDms(): Promise<void> {
    syncBusy = true
    try {
      const res = await fetch('/api/instagram/inbox', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'sync_dms' }),
      })
      const data = (await res.json().catch(() => ({}))) as { items?: unknown[]; error?: string }
      if (!res.ok) {
        notify?.(data.error || 'Could not sync Instagram DMs')
      } else {
        await refreshConfig?.()
        const count = data.items?.length || 0
        notify?.(count ? `Synced ${count} ${count === 1 ? 'link' : 'links'} from Instagram DMs` : 'No new links found in recent DMs')
      }
    } catch {
      notify?.('Could not reach the Instagram sync endpoint')
    } finally {
      syncBusy = false
    }
  }

  async function connectToken(e: SubmitEvent): Promise<void> {
    e.preventDefault()
    tokenError = ''
    if (!tokenInput.trim()) return
    tokenBusy = true
    try {
      const res = await fetch('/api/instagram/inbox', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'connect_token', token: tokenInput.trim() }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string; config?: WebhookConfig }
      if (!res.ok) {
        tokenError = data.error || 'Could not verify that Instagram token.'
      } else {
        tokenInput = ''
        await refreshConfig?.()
        const user = data.config?.account?.username
        notify?.(user ? `Connected @${user}` : 'Connected Instagram account')
      }
    } catch {
      tokenError = 'Could not reach the server.'
    } finally {
      tokenBusy = false
    }
  }

  async function saveAppCredentials(e: SubmitEvent): Promise<void> {
    e.preventDefault()
    appMessage = ''
    if (!appIdInput.trim()) {
      appMessage = 'Enter your Instagram App ID.'
      return
    }
    appBusy = true
    try {
      const res = await fetch('/api/instagram/inbox', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'save_app', appId: appIdInput.trim(), appSecret: appSecretInput.trim() }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) {
        appMessage = data.error || 'Could not save credentials.'
      } else {
        appSecretInput = ''
        await refreshConfig?.()
        appMessage = 'Saved. You can now use Connect with Instagram.'
      }
    } catch {
      appMessage = 'Could not reach the server.'
    } finally {
      appBusy = false
    }
  }

  async function disconnectInstagram(): Promise<void> {
    try {
      const res = await fetch('/api/instagram/inbox', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'disconnect' }),
      })
      if (res.ok) {
        await refreshConfig?.()
        notify?.('Disconnected Instagram account')
      }
    } catch {
      notify?.('Could not disconnect Instagram account')
    }
  }

  async function simulateDm(e: SubmitEvent): Promise<void> {
    e.preventDefault()
    testMessage = ''
    if (!parseLink(testUrl)) {
      testMessage = 'Enter a valid Instagram post or reel link.'
      return
    }
    testBusy = true
    try {
      const res = await fetch('/api/instagram/inbox', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'simulate', url: testUrl, note: testNote }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) {
        testMessage = data.error || 'Could not simulate DM capture.'
      } else {
        testUrl = ''
        testNote = ''
        testMessage = library.settings.dmAutoCapture
          ? 'Sent to webhook — captured automatically.'
          : 'Queued in DM inbox. Enable auto-add to import it.'
      }
    } catch {
      testMessage = 'Could not reach the local webhook endpoint.'
    } finally {
      testBusy = false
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
        <p class="hint">Starlight stores your library locally in this browser. Clearing site data removes your pins.</p>
      </div>
    {:else if settingsTab === 'instagram'}
      <div class="tab-panel" role="tabpanel" aria-labelledby="settings-tab-instagram">
        <div class="dm-head">
          <h3><Source source="Instagram" size={16} />Instagram DM capture</h3>
          <span class={['badge', { ready: dmConfig?.account?.connected }]}>
            {#if dmConfig?.account?.connected}
              {dmConfig.account.username ? `@${dmConfig.account.username}` : 'Connected'}
            {:else}
              Not connected
            {/if}
          </span>
        </div>
        <p>DM any post or reel to your Instagram professional account to save it here automatically.</p>
        <div class="dm-grid">
          {#if dmConfig?.account?.connected}
            <div class="account-box">
              <div>
                <strong>{dmConfig.account.username ? `@${dmConfig.account.username}` : 'Instagram account'}</strong>
                <small>
                  {dmConfig.account.subscribed ? 'Connected · Auto-capturing DMs' : 'Connected · Ready to sync DMs'}
                </small>
              </div>
              <div class="account-actions">
                <button type="button" class="secondary" disabled={syncBusy} onclick={syncRecentDms}>
                  {syncBusy ? 'Syncing…' : 'Sync DMs'}
                </button>
                {#if dmConfig.account.source === 'oauth'}
                  <button type="button" class="danger" onclick={disconnectInstagram}>Disconnect</button>
                {/if}
              </div>
            </div>
            <button type="button" class="toggle" aria-pressed={library.settings.dmAutoCapture}
              onclick={() => update?.({ dmAutoCapture: !library.settings.dmAutoCapture })}>
              <span>Auto-add captured DMs</span>
              <span class={['pill', { on: library.settings.dmAutoCapture }]}>{library.settings.dmAutoCapture ? 'On' : 'Off'}</span>
            </button>
            <div class="dm-row">
              <label class="field">
                Save to
                <select value={library.settings.dmCollection || ''} onchange={e => update?.({ dmCollection: e.currentTarget.value })}>
                  <option value="">Inbox</option>
                  {#each library.collections as c (c.id)}
                    <option value={c.id}>{c.name}</option>
                  {/each}
                </select>
              </label>
              <label class="field">
                Default tag
                <input value={library.settings.dmTag || ''} placeholder="instagram-dm" maxlength="120"
                  oninput={e => update?.({ dmTag: e.currentTarget.value })} />
              </label>
            </div>
          {:else}
            {#if dmConfig?.oauthConfigured}
              <a class="primary ig-connect" href="/api/instagram/auth">
                <Source source="Instagram" size={15} />Connect with Instagram
              </a>
            {/if}
            <form class="connect-form" onsubmit={connectToken}>
              <div class="inline">
                <input type="password" placeholder="Paste Instagram access token" aria-label="Instagram access token"
                  bind:value={tokenInput} autocomplete="off" />
                <button class="primary" type="submit" disabled={tokenBusy || !tokenInput.trim()}>
                  {tokenBusy ? 'Connecting…' : 'Connect'}
                </button>
              </div>
              {#if tokenError}<p class="error" role="alert">{tokenError}</p>{/if}
              <p class="hint">In Meta App Dashboard → Instagram → click <strong>Generate token</strong> and paste it here.</p>
            </form>
          {/if}

          <button type="button" class="disclose" aria-expanded={setupOpen} onclick={() => setupOpen = !setupOpen}>
            {setupOpen ? 'Hide setup & test tools' : 'OAuth, webhook & local test'}<ChevronDown size={15} />
          </button>
          {#if setupOpen}
            <div class="setup-panel">
              <form class="sim" onsubmit={saveAppCredentials}>
                <span class="label">1-click Instagram Login (optional)</span>
                <div class="dm-row">
                  <input placeholder="Instagram App ID" aria-label="Instagram App ID" bind:value={appIdInput} />
                  <input type="password" placeholder={dmConfig?.hasAppSecret ? 'App Secret (saved)' : 'Instagram App Secret'}
                    aria-label="Instagram App Secret" bind:value={appSecretInput} autocomplete="off" />
                </div>
                <div class="inline">
                  <button class="secondary" type="submit" disabled={appBusy}>{appBusy ? 'Saving…' : 'Save OAuth app'}</button>
                  {#if appMessage}<span class="status">{appMessage}</span>{/if}
                </div>
              </form>
              <div class="copy-row">
                <span>Webhook URL</span>
                <button type="button" class="secondary" onclick={() => copyText(webhookUrl, 'Webhook URL')}><Copy size={13} />Copy</button>
              </div>
              {#if dmConfig?.verifyToken}
                <div class="copy-row">
                  <span>Verify token <code>{dmConfig.verifyToken}</code></span>
                  <button type="button" class="secondary" onclick={() => copyText(dmConfig.verifyToken || '', 'Verify token')}><Copy size={13} />Copy</button>
                </div>
              {/if}
              <div class="copy-row">
                <span>OAuth redirect URI</span>
                <button type="button" class="secondary" onclick={() => copyText(callbackUrl, 'Redirect URI')}><Copy size={13} />Copy</button>
              </div>
              <form class="sim" onsubmit={simulateDm}>
                <span class="label">Test DM capture locally</span>
                <input placeholder="Paste an Instagram post or reel URL" bind:value={testUrl} inputmode="url" required />
                <input placeholder="Optional note" bind:value={testNote} maxlength="300" />
                <div class="inline">
                  <button class="secondary" type="submit" disabled={testBusy}>{testBusy ? 'Capturing…' : 'Simulate DM'}</button>
                  {#if testMessage}<span class="status">{testMessage}</span>{/if}
                </div>
              </form>
            </div>
          {/if}
        </div>
      </div>
    {:else}
      <div class="tab-panel" role="tabpanel" aria-labelledby="settings-tab-data">
        <div class="settings-block">
          <span class="label">Export</span>
          <p class="hint">Download all pins and collections as a JSON backup.</p>
          <button class="secondary fit" onclick={() => download(library)}><Download size={16} />Export library as JSON</button>
        </div>
        {#if library.pins.some(p => p.sample)}
          <div class="settings-block">
            <span class="label">Starter examples</span>
            <p class="hint">Remove the starter links while keeping your own pins and collections.</p>
            <button class="danger fit" onclick={() => confirm('Remove example pins?', 'Your own pins and collections will stay in the library.', 'Remove examples',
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
  form, label, .field { display: flex; flex-direction: column; gap: 14px }
  label, legend, .label { font-size: var(--text-base); font-weight: var(--weight-semibold); gap: 6px; color: var(--ink) }
  .field { gap: 6px }
  input, textarea, select { width: 100%; display: block; font: inherit; font-size: var(--text-md); font-weight: var(--weight-regular); background: var(--panel);
    color: var(--ink); padding: 10px 12px; border-radius: 9px; border: 1px solid var(--line); resize: vertical }
  input::placeholder, textarea::placeholder { color: var(--muted) }
  input:focus, textarea:focus, select:focus { outline: 2px solid var(--accent-ring); outline-offset: 0; border-color: var(--accent); background: var(--elevated) }
  .dm-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 2px }
  .dm-head h3 { display: flex; align-items: center; gap: 7px; margin: 0; font-size: var(--text-md); font-weight: var(--weight-semibold); color: var(--ink) }
  .badge { font-size: var(--text-xs); font-weight: var(--weight-semibold); padding: 3px 8px; border-radius: 99px; background: var(--panel); color: var(--muted) }
  .badge.ready { background: var(--success-bg); color: var(--success-ink) }
  .dm-grid { display: flex; flex-direction: column; gap: 10px }
  .dm-row { display: grid; grid-template-columns: 1fr 1fr; gap: 8px }
  .ig-connect { width: fit-content }
  .connect-form { gap: 8px }
  .connect-form .inline, .sim .inline { margin-top: 0 }
  .account-box { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
    padding: 10px 12px; border-radius: 10px; background: var(--success-bg); border: 1px solid var(--success-border) }
  .account-box strong { display: block; font-size: var(--text-base); color: var(--ink) }
  .account-box small { font-size: var(--text-sm); color: var(--success-ink) }
  .account-actions { display: flex; gap: 6px; flex-wrap: wrap }
  .setup-panel { display: flex; flex-direction: column; gap: 8px }
  .copy-row { display: flex; align-items: center; justify-content: space-between; gap: 8px;
    padding: 6px 8px 6px 10px; border-radius: 9px; background: var(--panel-subtle); border: 1px solid var(--line); font-size: var(--text-sm); color: var(--ink) }
  .copy-row span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap }
  .copy-row button { min-height: 28px; padding: 0 9px; font-size: var(--text-sm) }
  .toggle { display: flex; align-items: center; justify-content: space-between; padding: 9px 12px; border-radius: 9px;
    background: var(--panel); font-size: var(--text-base); font-weight: var(--weight-medium); color: var(--ink) }
  .pill { font-size: var(--text-xs); font-weight: var(--weight-semibold); padding: 2px 8px; border-radius: 99px; background: var(--panel-hover); color: var(--muted) }
  .pill.on { background: var(--accent-soft); color: var(--accent-soft-ink) }
  .hint { font-size: var(--text-sm); margin: 0; color: var(--muted) }
  code { font-family: var(--font-mono); font-size: var(--text-xs); background: var(--panel-subtle); padding: 1px 5px; border-radius: 4px; color: var(--ink) }
  .sim { gap: 8px; padding: 10px; border-radius: 10px; background: var(--panel-subtle); border: 1px solid var(--line) }
  .status { font-size: var(--text-sm); color: var(--muted) }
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
