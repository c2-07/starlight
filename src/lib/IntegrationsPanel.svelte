<script lang="ts">
  import { untrack } from 'svelte'
  import {
    Bookmark, ChevronDown, Copy, KeyRound, Plus, RefreshCw, Send, Terminal, Trash2,
  } from './icons.ts'
  import { parseLink } from './library.ts'
  import Source from './Source.svelte'
  import type {
    CapturedItem,
    IntegrationsPublicConfig,
    Library,
    Settings,
    WebhookConfig,
  } from './types.ts'

  type ProviderTab = 'instagram' | 'telegram' | 'discord' | 'sync' | 'capture'

  let {
    library,
    config,
    update,
    notify,
    refreshIntegrations,
    onCaptured,
  }: {
    library: Library
    config: IntegrationsPublicConfig
    update?: (patch: Partial<Settings>) => boolean
    notify?: (text: string) => void
    refreshIntegrations?: () => Promise<void>
    onCaptured?: (items: CapturedItem[]) => Promise<void> | void
  } = $props()

  let subTab = $state<ProviderTab>('instagram')

  // Instagram state
  let igSetupOpen = $state(false)
  let tokenInput = $state('')
  let tokenBusy = $state(false)
  let tokenError = $state('')
  let appIdInput = $state(untrack(() => config.instagram.appId || ''))
  let appSecretInput = $state('')
  let appBusy = $state(false)
  let appMessage = $state('')
  let testUrl = $state('')
  let testNote = $state('')
  let testBusy = $state(false)
  let testMessage = $state('')
  let syncBusy = $state(false)

  // Telegram state
  let tgToken = $state('')
  let tgChats = $state(untrack(() => config.telegram.allowedChatIds.join(', ')))
  let tgAutoReply = $state(untrack(() => config.telegram.autoReply))
  let tgBusy = $state(false)
  let tgSyncBusy = $state(false)
  let tgError = $state('')
  let tgSetupOpen = $state(false)
  let tgSimText = $state('')
  let tgSimSender = $state('')
  let tgSimBusy = $state(false)
  let tgSimMsg = $state('')

  // Discord state
  let dcBotToken = $state('')
  let dcPublicKey = $state('')
  let dcAppId = $state(untrack(() => config.discord.applicationId || ''))
  let dcBusy = $state(false)
  let dcError = $state('')
  let dcChanId = $state('')
  let dcChanName = $state('')
  let dcChanCol = $state('')
  let dcChanBusy = $state(false)
  let dcSyncBusy = $state(false)
  let dcSetupOpen = $state(false)
  let dcSimUrl = $state('')
  let dcSimChan = $state('')
  let dcSimNote = $state('')
  let dcSimBusy = $state(false)
  let dcSimMsg = $state('')

  // Sync state
  let ghUser = $state(untrack(() => config.sync.githubUsername || ''))
  let ghToken = $state('')
  let ghCol = $state('')
  let ghBusy = $state(false)

  let rdFeed = $state('')
  let rdUser = $state(untrack(() => config.sync.redditUsername || ''))
  let rdToken = $state('')
  let rdCol = $state('')
  let rdBusy = $state(false)

  let ytPlaylist = $state(untrack(() => config.sync.youtubePlaylistId || ''))
  let ytApiKey = $state('')
  let ytCol = $state('')
  let ytBusy = $state(false)

  // Capture API state
  let regenBusy = $state(false)

  $effect(() => {
    if (!appIdInput && config.instagram.appId) appIdInput = config.instagram.appId
    if (!dcAppId && config.discord.applicationId) dcAppId = config.discord.applicationId
    if (!ghUser && config.sync.githubUsername) ghUser = config.sync.githubUsername
    if (!rdUser && config.sync.redditUsername) rdUser = config.sync.redditUsername
    if (!ytPlaylist && config.sync.youtubePlaylistId) ytPlaylist = config.sync.youtubePlaylistId
  })

  $effect(() => {
    tgAutoReply = config.telegram.autoReply
    if (!tgChats && config.telegram.allowedChatIds.length) {
      tgChats = config.telegram.allowedChatIds.join(', ')
    }
  })

  let origin = $derived(typeof location !== 'undefined' ? location.origin : '')
  let igWebhookUrl = $derived(origin ? `${origin}/api/instagram/webhook` : '/api/instagram/webhook')
  let igCallbackUrl = $derived(origin ? `${origin}/api/instagram/callback` : '/api/instagram/callback')
  let tgWebhookUrl = $derived(origin ? `${origin}/api/telegram/webhook` : '/api/telegram/webhook')
  let dcInteractionsUrl = $derived(origin ? `${origin}/api/discord/interactions` : '/api/discord/interactions')
  let captureUrl = $derived(origin ? `${origin}/api/capture` : '/api/capture')

  let bookmarkletCode = $derived.by(() => {
    const endpoint = `${captureUrl}?token=${encodeURIComponent(config.capture.token || '')}`
    return `javascript:(()=>{const u=location.href,t=document.title,n=(getSelection()+'').trim();fetch(${JSON.stringify(endpoint)},{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url:u,title:t,note:n,capturedFrom:'extension'})}).then(r=>alert(r.ok?'Saved to Starlight':'Starlight capture failed')).catch(()=>alert('Could not reach Starlight'))})();`
  })

  let curlSnippet = $derived(
    `curl -X POST ${captureUrl} \\\n  -H "Authorization: Bearer ${config.capture.token || '<token>'}" \\\n  -H "Content-Type: application/json" \\\n  -d '{"url":"https://example.com","note":"Saved from shortcut","capturedFrom":"shortcut"}'`,
  )

  let syncConfigured = $derived(
    Boolean(config.sync.githubUsername || config.sync.redditFeedConfigured || config.sync.youtubePlaylistId),
  )

  const providers: Array<{ id: ProviderTab; label: string; connected: () => boolean }> = [
    { id: 'instagram', label: 'Instagram', connected: () => Boolean(config.instagram.account.connected) },
    { id: 'telegram', label: 'Telegram', connected: () => Boolean(config.telegram.configured) },
    { id: 'discord', label: 'Discord', connected: () => Boolean(config.discord.configured) },
    { id: 'sync', label: 'Sync', connected: () => syncConfigured },
    { id: 'capture', label: 'Capture API', connected: () => Boolean(config.capture.enabled) },
  ]

  async function copyText(value: string, label: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(value)
      notify?.(`${label} copied`)
    } catch {
      notify?.('Clipboard access is unavailable')
    }
  }

  async function postIntegration(payload: Record<string, unknown>): Promise<{
    ok: boolean
    error?: string
    items?: CapturedItem[]
    count?: number
    config?: IntegrationsPublicConfig
  }> {
    const res = await fetch('/api/integrations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean
      error?: string
      items?: CapturedItem[]
      count?: number
      config?: IntegrationsPublicConfig
    }
    if (!res.ok) return { ok: false, error: data.error || 'Request failed.' }
    return { ok: true, ...data }
  }

  // --- Instagram handlers ---
  async function syncRecentDms(): Promise<void> {
    syncBusy = true
    try {
      const res = await fetch('/api/instagram/inbox', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'sync_dms' }),
      })
      const data = (await res.json().catch(() => ({}))) as { items?: CapturedItem[]; error?: string }
      if (!res.ok) {
        notify?.(data.error || 'Could not sync Instagram DMs')
      } else {
        if (data.items?.length) await onCaptured?.(data.items)
        await refreshIntegrations?.()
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
        await refreshIntegrations?.()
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
        await refreshIntegrations?.()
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
        await refreshIntegrations?.()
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

  // --- Telegram handlers ---
  async function saveTelegram(e: SubmitEvent): Promise<void> {
    e.preventDefault()
    tgError = ''
    tgBusy = true
    try {
      const allowedChatIds = tgChats
        .split(/[,\s]+/)
        .map((id) => id.trim())
        .filter(Boolean)
      const res = await postIntegration({
        action: 'save_telegram',
        ...(tgToken.trim() && { botToken: tgToken.trim() }),
        allowedChatIds,
        autoReply: tgAutoReply,
      })
      if (!res.ok) {
        tgError = res.error || 'Could not save Telegram settings.'
      } else {
        tgToken = ''
        await refreshIntegrations?.()
        const bot = res.config?.telegram?.botUsername
        notify?.(bot ? `Connected @${bot}` : 'Telegram settings saved')
      }
    } catch {
      tgError = 'Could not reach the server.'
    } finally {
      tgBusy = false
    }
  }

  async function syncTelegram(): Promise<void> {
    tgSyncBusy = true
    try {
      const res = await postIntegration({ action: 'sync_telegram' })
      if (!res.ok) {
        notify?.(res.error || 'Could not sync Telegram messages')
      } else {
        if (res.items?.length) await onCaptured?.(res.items)
        await refreshIntegrations?.()
        const n = res.items?.length || res.count || 0
        notify?.(n ? `Synced ${n} ${n === 1 ? 'link' : 'links'} from Telegram` : 'No new links in Telegram')
      }
    } catch {
      notify?.('Could not reach the Telegram sync endpoint')
    } finally {
      tgSyncBusy = false
    }
  }

  async function disconnectTelegram(): Promise<void> {
    try {
      const res = await postIntegration({ action: 'disconnect_telegram' })
      if (res.ok) {
        tgChats = ''
        await refreshIntegrations?.()
        notify?.('Disconnected Telegram bot')
      }
    } catch {
      notify?.('Could not disconnect Telegram bot')
    }
  }

  async function simulateTelegram(e: SubmitEvent): Promise<void> {
    e.preventDefault()
    tgSimMsg = ''
    if (!tgSimText.trim()) return
    tgSimBusy = true
    try {
      const res = await postIntegration({
        action: 'simulate_telegram',
        text: tgSimText.trim(),
        ...(tgSimSender.trim() && { sender: tgSimSender.trim() }),
      })
      if (!res.ok) {
        tgSimMsg = res.error || 'Could not simulate Telegram capture.'
      } else {
        if (res.items?.length) await onCaptured?.(res.items)
        tgSimText = ''
        tgSimSender = ''
        tgSimMsg = 'Captured from Telegram simulation.'
      }
    } catch {
      tgSimMsg = 'Could not reach the server.'
    } finally {
      tgSimBusy = false
    }
  }

  // --- Discord handlers ---
  async function saveDiscord(e: SubmitEvent): Promise<void> {
    e.preventDefault()
    dcError = ''
    dcBusy = true
    try {
      const res = await postIntegration({
        action: 'save_discord',
        ...(dcBotToken.trim() && { botToken: dcBotToken.trim() }),
        ...(dcPublicKey.trim() && { publicKey: dcPublicKey.trim() }),
        ...(dcAppId.trim() && { applicationId: dcAppId.trim() }),
      })
      if (!res.ok) {
        dcError = res.error || 'Could not save Discord credentials.'
      } else {
        dcBotToken = ''
        dcPublicKey = ''
        await refreshIntegrations?.()
        notify?.('Discord settings saved')
      }
    } catch {
      dcError = 'Could not reach the server.'
    } finally {
      dcBusy = false
    }
  }

  async function addDiscordChannel(e: SubmitEvent): Promise<void> {
    e.preventDefault()
    if (!dcChanId.trim()) return
    dcChanBusy = true
    try {
      const res = await postIntegration({
        action: 'add_discord_channel',
        channelId: dcChanId.trim(),
        ...(dcChanName.trim() && { name: dcChanName.trim() }),
        ...(dcChanCol && { collection: dcChanCol }),
      })
      if (!res.ok) {
        notify?.(res.error || 'Could not add Discord channel')
      } else {
        dcChanId = ''
        dcChanName = ''
        dcChanCol = ''
        await refreshIntegrations?.()
        notify?.('Discord channel added')
      }
    } catch {
      notify?.('Could not reach the server')
    } finally {
      dcChanBusy = false
    }
  }

  async function removeDiscordChannel(channelId: string): Promise<void> {
    try {
      const res = await postIntegration({ action: 'remove_discord_channel', channelId })
      if (res.ok) {
        await refreshIntegrations?.()
        notify?.('Removed Discord channel')
      }
    } catch {
      notify?.('Could not remove channel')
    }
  }

  async function syncDiscord(): Promise<void> {
    dcSyncBusy = true
    try {
      const res = await postIntegration({ action: 'sync_discord' })
      if (!res.ok) {
        notify?.(res.error || 'Could not sync Discord channels')
      } else {
        if (res.items?.length) await onCaptured?.(res.items)
        await refreshIntegrations?.()
        const n = res.items?.length || res.count || 0
        notify?.(n ? `Synced ${n} ${n === 1 ? 'link' : 'links'} from Discord` : 'No new links in Discord channels')
      }
    } catch {
      notify?.('Could not reach the Discord sync endpoint')
    } finally {
      dcSyncBusy = false
    }
  }

  async function disconnectDiscord(): Promise<void> {
    try {
      const res = await postIntegration({ action: 'disconnect_discord' })
      if (res.ok) {
        dcAppId = ''
        await refreshIntegrations?.()
        notify?.('Disconnected Discord integration')
      }
    } catch {
      notify?.('Could not disconnect Discord')
    }
  }

  async function simulateDiscord(e: SubmitEvent): Promise<void> {
    e.preventDefault()
    dcSimMsg = ''
    if (!dcSimUrl.trim()) return
    dcSimBusy = true
    try {
      const res = await postIntegration({
        action: 'simulate_discord',
        url: dcSimUrl.trim(),
        ...(dcSimChan.trim() && { channelName: dcSimChan.trim() }),
        ...(dcSimNote.trim() && { note: dcSimNote.trim() }),
      })
      if (!res.ok) {
        dcSimMsg = res.error || 'Could not simulate Discord capture.'
      } else {
        if (res.items?.length) await onCaptured?.(res.items)
        dcSimUrl = ''
        dcSimChan = ''
        dcSimNote = ''
        dcSimMsg = 'Captured from Discord simulation.'
      }
    } catch {
      dcSimMsg = 'Could not reach the server.'
    } finally {
      dcSimBusy = false
    }
  }

  // --- Sync providers ---
  async function runSyncProvider(provider: 'github' | 'reddit' | 'youtube'): Promise<void> {
    if (provider === 'github') ghBusy = true
    else if (provider === 'reddit') rdBusy = true
    else ytBusy = true

    try {
      const savePayload: Record<string, unknown> = { action: 'save_sync' }
      let collection = ''
      if (provider === 'github') {
        if (ghUser.trim()) savePayload.githubUsername = ghUser.trim()
        if (ghToken.trim()) savePayload.githubToken = ghToken.trim()
        collection = ghCol
      } else if (provider === 'reddit') {
        if (rdFeed.trim()) savePayload.redditFeedUrl = rdFeed.trim()
        if (rdUser.trim()) savePayload.redditUsername = rdUser.trim()
        if (rdToken.trim()) savePayload.redditToken = rdToken.trim()
        collection = rdCol
      } else {
        if (ytPlaylist.trim()) savePayload.youtubePlaylistId = ytPlaylist.trim()
        if (ytApiKey.trim()) savePayload.youtubeApiKey = ytApiKey.trim()
        collection = ytCol
      }

      const saved = await postIntegration(savePayload)
      if (!saved.ok) {
        notify?.(saved.error || 'Could not save sync settings')
        return
      }
      if (provider === 'github') ghToken = ''
      else if (provider === 'reddit') {
        rdToken = ''
        rdFeed = ''
      } else ytApiKey = ''

      const res = await fetch('/api/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider, ...(collection && { collection }) }),
      })
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean
        count?: number
        items?: CapturedItem[]
        error?: string
      }
      await refreshIntegrations?.()
      if (!res.ok) {
        notify?.(data.error || `Could not sync ${provider}`)
      } else {
        if (data.items?.length) await onCaptured?.(data.items)
        const n = data.items?.length ?? data.count ?? 0
        const names = { github: 'GitHub Stars', reddit: 'Reddit Saved', youtube: 'YouTube Playlist' }
        notify?.(n ? `Synced ${n} ${n === 1 ? 'item' : 'items'} from ${names[provider]}` : `No new items found in ${names[provider]}`)
      }
    } catch {
      notify?.('Could not reach the sync endpoint')
    } finally {
      if (provider === 'github') ghBusy = false
      else if (provider === 'reddit') rdBusy = false
      else ytBusy = false
    }
  }

  // --- Capture API ---
  async function regenerateToken(): Promise<void> {
    regenBusy = true
    try {
      const res = await postIntegration({ action: 'regenerate_capture_token' })
      if (!res.ok) {
        notify?.(res.error || 'Could not regenerate token')
      } else {
        await refreshIntegrations?.()
        notify?.('Capture token regenerated')
      }
    } catch {
      notify?.('Could not reach the server')
    } finally {
      regenBusy = false
    }
  }

  function collectionName(id?: string): string {
    if (!id) return ''
    return library.collections.find((c) => c.id === id)?.name || id
  }
</script>

<div class="integrations-panel">
  <div class="subtabs" role="tablist" aria-label="Integration providers">
    {#each providers as provider (provider.id)}
      <button
        type="button"
        role="tab"
        class={['subtab', { active: subTab === provider.id }]}
        aria-selected={subTab === provider.id}
        onclick={() => (subTab = provider.id)}
      >
        <span>{provider.label}</span>
        {#if provider.connected()}
          <i class="status-dot" aria-hidden="true"></i>
        {/if}
      </button>
    {/each}
  </div>

  {#if subTab === 'instagram'}
    <div class="subpanel">
      <div class="dm-head">
        <h3><Source source="Instagram" size={16} />Instagram DM capture</h3>
        <span class={['badge', { ready: config.instagram.account.connected }]}>
          {#if config.instagram.account.connected}
            {config.instagram.account.username ? `@${config.instagram.account.username}` : 'Connected'}
          {:else}
            Not connected
          {/if}
        </span>
      </div>
      <p>DM any post or reel to your Instagram professional account to save it here automatically.</p>
      <div class="dm-grid">
        {#if config.instagram.account.connected}
          <div class="account-box">
            <div>
              <strong>{config.instagram.account.username ? `@${config.instagram.account.username}` : 'Instagram account'}</strong>
              <small>
                {config.instagram.account.subscribed ? 'Connected · Auto-capturing DMs' : 'Connected · Ready to sync DMs'}
              </small>
            </div>
            <div class="account-actions">
              <button type="button" class="secondary" disabled={syncBusy} onclick={syncRecentDms}>
                {syncBusy ? 'Syncing…' : 'Sync DMs'}
              </button>
              {#if config.instagram.account.source === 'oauth'}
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
          {#if config.instagram.oauthConfigured}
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

        <button type="button" class="disclose" aria-expanded={igSetupOpen} onclick={() => (igSetupOpen = !igSetupOpen)}>
          {igSetupOpen ? 'Hide setup & test tools' : 'OAuth, webhook & local test'}<ChevronDown size={15} />
        </button>
        {#if igSetupOpen}
          <div class="setup-panel">
            <form class="sim" onsubmit={saveAppCredentials}>
              <span class="label">1-click Instagram Login (optional)</span>
              <div class="dm-row">
                <input placeholder="Instagram App ID" aria-label="Instagram App ID" bind:value={appIdInput} />
                <input type="password" placeholder={config.instagram.hasAppSecret ? 'App Secret (saved)' : 'Instagram App Secret'}
                  aria-label="Instagram App Secret" bind:value={appSecretInput} autocomplete="off" />
              </div>
              <div class="inline">
                <button class="secondary" type="submit" disabled={appBusy}>{appBusy ? 'Saving…' : 'Save OAuth app'}</button>
                {#if appMessage}<span class="status">{appMessage}</span>{/if}
              </div>
            </form>
            <div class="copy-row">
              <span>Webhook URL</span>
              <button type="button" class="secondary" onclick={() => copyText(igWebhookUrl, 'Webhook URL')}><Copy size={13} />Copy</button>
            </div>
            {#if config.instagram.verifyToken}
              <div class="copy-row">
                <span>Verify token <code>{config.instagram.verifyToken}</code></span>
                <button type="button" class="secondary" onclick={() => copyText(config.instagram.verifyToken || '', 'Verify token')}><Copy size={13} />Copy</button>
              </div>
            {/if}
            <div class="copy-row">
              <span>OAuth redirect URI</span>
              <button type="button" class="secondary" onclick={() => copyText(igCallbackUrl, 'Redirect URI')}><Copy size={13} />Copy</button>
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

  {:else if subTab === 'telegram'}
    <div class="subpanel">
      <div class="dm-head">
        <h3><Send size={15} />Telegram bot capture</h3>
        <span class={['badge', { ready: config.telegram.configured }]}>
          {#if config.telegram.configured}
            {config.telegram.botUsername ? `@${config.telegram.botUsername}` : 'Connected'}
          {:else}
            Not connected
          {/if}
        </span>
      </div>
      <p>Send or forward any link to your Telegram bot to save it directly into Starlight.</p>
      <div class="dm-grid">
        {#if config.telegram.configured}
          <div class="account-box">
            <div>
              <strong>{config.telegram.botUsername ? `@${config.telegram.botUsername}` : 'Telegram bot'}</strong>
              <small>Connected · Poll or configure webhook</small>
            </div>
            <div class="account-actions">
              <button type="button" class="secondary" disabled={tgSyncBusy} onclick={syncTelegram}>
                <RefreshCw size={13} />{tgSyncBusy ? 'Syncing…' : 'Sync Telegram'}
              </button>
              <button type="button" class="danger" onclick={disconnectTelegram}>Disconnect</button>
            </div>
          </div>
        {/if}

        <form class="connect-form" onsubmit={saveTelegram}>
          <input
            type="password"
            placeholder={config.telegram.configured ? 'New bot token (leave blank to keep)' : 'Paste @BotFather token'}
            aria-label="Telegram bot token"
            bind:value={tgToken}
            autocomplete="off"
          />
          <input
            placeholder="Allowed chat IDs (optional, comma-separated)"
            aria-label="Allowed Telegram chat IDs"
            bind:value={tgChats}
          />
          <button type="button" class="toggle" aria-pressed={tgAutoReply} onclick={() => (tgAutoReply = !tgAutoReply)}>
            <span>Auto-reply with confirmation</span>
            <span class={['pill', { on: tgAutoReply }]}>{tgAutoReply ? 'On' : 'Off'}</span>
          </button>
          {#if tgError}<p class="error" role="alert">{tgError}</p>{/if}
          <div class="inline">
            <button class="primary" type="submit" disabled={tgBusy || (!config.telegram.configured && !tgToken.trim())}>
              {tgBusy ? 'Saving…' : config.telegram.configured ? 'Update bot' : 'Connect bot'}
            </button>
          </div>
        </form>

        <button type="button" class="disclose" aria-expanded={tgSetupOpen} onclick={() => (tgSetupOpen = !tgSetupOpen)}>
          {tgSetupOpen ? 'Hide setup & test tools' : 'Webhook & local test'}<ChevronDown size={15} />
        </button>
        {#if tgSetupOpen}
          <div class="setup-panel">
            <div class="copy-row">
              <span>Webhook URL</span>
              <button type="button" class="secondary" onclick={() => copyText(tgWebhookUrl, 'Telegram webhook URL')}><Copy size={13} />Copy</button>
            </div>
            <form class="sim" onsubmit={simulateTelegram}>
              <span class="label">Test Telegram capture locally</span>
              <input placeholder="Message text or link (e.g. Check out https://svelte.dev)" bind:value={tgSimText} required />
              <input placeholder="Optional sender (e.g. @alex)" bind:value={tgSimSender} maxlength="120" />
              <div class="inline">
                <button class="secondary" type="submit" disabled={tgSimBusy}>{tgSimBusy ? 'Capturing…' : 'Simulate message'}</button>
                {#if tgSimMsg}<span class="status">{tgSimMsg}</span>{/if}
              </div>
            </form>
          </div>
        {/if}
      </div>
    </div>

  {:else if subTab === 'discord'}
    <div class="subpanel">
      <div class="dm-head">
        <h3><Source source="Discord" size={16} />Discord capture</h3>
        <span class={['badge', { ready: config.discord.configured }]}>
          {#if config.discord.configured}
            {config.discord.channels.length ? `${config.discord.channels.length} ${config.discord.channels.length === 1 ? 'channel' : 'channels'}` : 'Configured'}
          {:else}
            Not connected
          {/if}
        </span>
      </div>
      <p>Sync channel links or save links and profiles with <code>/save</code> and Discord context menus.</p>
      <div class="dm-grid">
        {#if config.discord.configured}
          <div class="account-box">
            <div>
              <strong>Discord bot</strong>
              <small>
                {config.discord.hasBotToken ? 'Bot token saved' : 'Interactions only'}
                {config.discord.channels.length ? ` · ${config.discord.channels.length} watched` : ''}
              </small>
            </div>
            <div class="account-actions">
              {#if config.discord.hasBotToken}
                <button type="button" class="secondary" disabled={dcSyncBusy} onclick={syncDiscord}>
                  <RefreshCw size={13} />{dcSyncBusy ? 'Syncing…' : 'Sync Discord'}
                </button>
              {/if}
              <button type="button" class="danger" onclick={disconnectDiscord}>Disconnect</button>
            </div>
          </div>
        {/if}

        <form class="connect-form" onsubmit={saveDiscord}>
          <input
            type="password"
            placeholder={config.discord.hasBotToken ? 'Bot Token (saved)' : 'Discord Bot Token'}
            aria-label="Discord Bot Token"
            bind:value={dcBotToken}
            autocomplete="off"
          />
          <div class="dm-row">
            <input
              type="password"
              placeholder={config.discord.hasPublicKey ? 'Public Key (saved)' : 'Interactions Public Key'}
              aria-label="Discord Public Key"
              bind:value={dcPublicKey}
              autocomplete="off"
            />
            <input
              placeholder="Application ID"
              aria-label="Discord Application ID"
              bind:value={dcAppId}
            />
          </div>
          {#if dcError}<p class="error" role="alert">{dcError}</p>{/if}
          <div class="inline">
            <button class="primary" type="submit" disabled={dcBusy}>
              {dcBusy ? 'Saving…' : 'Save Discord credentials'}
            </button>
          </div>
        </form>

        <div class="card-block">
          <span class="label">Watched channels</span>
          {#if config.discord.channels.length}
            <div class="channel-list">
              {#each config.discord.channels as ch (ch.id)}
                <div class="channel-row">
                  <div class="channel-info">
                    <strong>{ch.name ? `#${ch.name.replace(/^#/, '')}` : ch.id}</strong>
                    <small>
                      {ch.id}{ch.collection ? ` → ${collectionName(ch.collection)}` : ''}
                    </small>
                  </div>
                  <button type="button" class="icon delete-btn" aria-label={`Remove channel ${ch.name || ch.id}`}
                    onclick={() => removeDiscordChannel(ch.id)}>
                    <Trash2 size={14} />
                  </button>
                </div>
              {/each}
            </div>
          {:else}
            <p class="hint">Add a Discord channel ID to sync shared links into a collection.</p>
          {/if}
          <form class="connect-form" onsubmit={addDiscordChannel}>
            <div class="dm-row">
              <input placeholder="Channel ID" aria-label="Discord channel ID" bind:value={dcChanId} required />
              <input placeholder="Name (optional)" aria-label="Discord channel name" bind:value={dcChanName} />
            </div>
            <div class="inline">
              <select aria-label="Channel target collection" bind:value={dcChanCol}>
                <option value="">Inbox (no collection)</option>
                {#each library.collections as c (c.id)}
                  <option value={c.id}>{c.name}</option>
                {/each}
              </select>
              <button type="submit" class="secondary" disabled={dcChanBusy || !dcChanId.trim()}>
                <Plus size={14} />Add
              </button>
            </div>
          </form>
        </div>

        <button type="button" class="disclose" aria-expanded={dcSetupOpen} onclick={() => (dcSetupOpen = !dcSetupOpen)}>
          {dcSetupOpen ? 'Hide setup & test tools' : 'Slash command & local test'}<ChevronDown size={15} />
        </button>
        {#if dcSetupOpen}
          <div class="setup-panel">
            <div class="copy-row">
              <span>Interactions URL</span>
              <button type="button" class="secondary" onclick={() => copyText(dcInteractionsUrl, 'Interactions URL')}><Copy size={13} />Copy</button>
            </div>
            <p class="hint">Point your Discord App’s Interactions Endpoint URL here to enable the <code>/save</code> slash command.</p>
            <form class="sim" onsubmit={simulateDiscord}>
              <span class="label">Test Discord capture locally</span>
              <input placeholder="Paste any URL to save" bind:value={dcSimUrl} inputmode="url" required />
              <div class="dm-row">
                <input placeholder="Channel name (e.g. design)" bind:value={dcSimChan} />
                <input placeholder="Optional note" bind:value={dcSimNote} />
              </div>
              <div class="inline">
                <button class="secondary" type="submit" disabled={dcSimBusy}>{dcSimBusy ? 'Capturing…' : 'Simulate Discord'}</button>
                {#if dcSimMsg}<span class="status">{dcSimMsg}</span>{/if}
              </div>
            </form>
          </div>
        {/if}
      </div>
    </div>

  {:else if subTab === 'sync'}
    <div class="subpanel">
      <div class="card-block">
        <div class="card-head">
          <h4><Source source="GitHub" size={15} />GitHub Stars</h4>
          {#if config.sync.githubUsername}<span class="badge ready">@{config.sync.githubUsername}</span>{/if}
        </div>
        <p class="hint">Public stars work with just your username. Add a token for higher rate limits.</p>
        <div class="dm-row">
          <input placeholder="GitHub username" aria-label="GitHub username" bind:value={ghUser} />
          <input type="password" placeholder={config.sync.hasGithubToken ? 'PAT (saved)' : 'PAT (optional)'}
            aria-label="GitHub personal access token" bind:value={ghToken} autocomplete="off" />
        </div>
        <div class="inline">
          <select aria-label="GitHub Stars collection" bind:value={ghCol}>
            <option value="">Save to Inbox</option>
            {#each library.collections as c (c.id)}
              <option value={c.id}>{c.name}</option>
            {/each}
          </select>
          <button type="button" class="primary" disabled={ghBusy || !ghUser.trim()} onclick={() => runSyncProvider('github')}>
            <RefreshCw size={13} />{ghBusy ? 'Syncing…' : 'Sync Stars'}
          </button>
        </div>
      </div>

      <div class="card-block">
        <div class="card-head">
          <h4><Source source="Reddit" size={15} />Reddit Saved</h4>
          {#if config.sync.redditFeedConfigured || config.sync.redditUsername}
            <span class="badge ready">{config.sync.redditUsername ? `u/${config.sync.redditUsername}` : 'Feed saved'}</span>
          {/if}
        </div>
        <p class="hint">Paste your private Reddit saved <code>.json</code> or <code>.rss</code> feed URL, or use OAuth credentials.</p>
        <input
          type="password"
          placeholder={config.sync.redditFeedConfigured ? 'Private feed URL (saved — paste to replace)' : 'Private saved .json or .rss feed URL'}
          aria-label="Reddit private feed URL"
          bind:value={rdFeed}
          autocomplete="off"
        />
        <div class="dm-row">
          <input placeholder="Username (optional)" aria-label="Reddit username" bind:value={rdUser} />
          <input type="password" placeholder={config.sync.hasRedditToken ? 'OAuth token (saved)' : 'OAuth token (optional)'}
            aria-label="Reddit OAuth token" bind:value={rdToken} autocomplete="off" />
        </div>
        <div class="inline">
          <select aria-label="Reddit Saved collection" bind:value={rdCol}>
            <option value="">Save to Inbox</option>
            {#each library.collections as c (c.id)}
              <option value={c.id}>{c.name}</option>
            {/each}
          </select>
          <button
            type="button"
            class="primary"
            disabled={rdBusy || (!rdFeed.trim() && !config.sync.redditFeedConfigured && !(rdUser.trim() && (rdToken.trim() || config.sync.hasRedditToken)))}
            onclick={() => runSyncProvider('reddit')}
          >
            <RefreshCw size={13} />{rdBusy ? 'Syncing…' : 'Sync Saved'}
          </button>
        </div>
      </div>

      <div class="card-block">
        <div class="card-head">
          <h4><Source source="YouTube" size={15} />YouTube Playlist</h4>
          {#if config.sync.youtubePlaylistId}<span class="badge ready">Configured</span>{/if}
        </div>
        <p class="hint">Public playlists sync via zero-key RSS. Add a Data API key to sync more than 15 videos.</p>
        <div class="dm-row">
          <input placeholder="Playlist URL or ID" aria-label="YouTube playlist URL or ID" bind:value={ytPlaylist} />
          <input type="password" placeholder={config.sync.hasYoutubeApiKey ? 'API key (saved)' : 'API key (optional)'}
            aria-label="YouTube API key" bind:value={ytApiKey} autocomplete="off" />
        </div>
        <div class="inline">
          <select aria-label="YouTube Playlist collection" bind:value={ytCol}>
            <option value="">Save to Inbox</option>
            {#each library.collections as c (c.id)}
              <option value={c.id}>{c.name}</option>
            {/each}
          </select>
          <button type="button" class="primary" disabled={ytBusy || !ytPlaylist.trim()} onclick={() => runSyncProvider('youtube')}>
            <RefreshCw size={13} />{ytBusy ? 'Syncing…' : 'Sync Playlist'}
          </button>
        </div>
      </div>
    </div>

  {:else}
    <div class="subpanel">
      <div class="dm-head">
        <h3><KeyRound size={15} />Capture API & Shortcuts</h3>
        <span class={['badge', { ready: config.capture.enabled }]}>{config.capture.enabled ? 'Ready' : 'Disabled'}</span>
      </div>
      <p>Save any page from your browser, Apple Shortcuts, or scripts using your personal capture endpoint.</p>

      <div class="copy-row">
        <span>Endpoint <code>{captureUrl}</code></span>
        <button type="button" class="secondary" onclick={() => copyText(captureUrl, 'Capture endpoint')}><Copy size={13} />Copy</button>
      </div>

      <div class="copy-row">
        <span>Token <code>{config.capture.token ? `${config.capture.token.slice(0, 12)}…` : 'Not generated'}</code></span>
        <div class="row-actions">
          {#if config.capture.token}
            <button type="button" class="secondary" onclick={() => copyText(config.capture.token, 'Capture token')}><Copy size={13} />Copy</button>
          {/if}
          <button type="button" class="secondary" disabled={regenBusy} onclick={regenerateToken}>
            <RefreshCw size={13} />{regenBusy ? 'Rotating…' : 'Regenerate'}
          </button>
        </div>
      </div>

      <div class="card-block">
        <span class="label"><Bookmark size={14} />One-click Bookmarklet</span>
        <p class="hint">Copy the bookmarklet and paste it as a browser bookmark URL to save any tab with selected text as a note.</p>
        <button type="button" class="secondary fit" disabled={!config.capture.token}
          onclick={() => copyText(bookmarkletCode, 'Bookmarklet')}>
          <Copy size={13} />Copy Bookmarklet
        </button>
      </div>

      <div class="card-block">
        <span class="label"><Terminal size={14} />Apple Shortcut & cURL</span>
        <pre class="snippet"><code>{curlSnippet}</code></pre>
        <button type="button" class="secondary fit" onclick={() => copyText(curlSnippet, 'cURL snippet')}>
          <Copy size={13} />Copy cURL snippet
        </button>
      </div>

      <p class="hint">
        <strong>Chrome / Arc extension:</strong> load the local <code>extension/</code> folder as an unpacked extension and paste the endpoint and token above.
      </p>
    </div>
  {/if}
</div>

<style>
  .integrations-panel { display: flex; flex-direction: column; gap: 12px }
  .subtabs { display: flex; flex-wrap: wrap; gap: 4px }
  .subtab {
    display: inline-flex; align-items: center; gap: 6px; padding: 5px 10px; border-radius: 8px;
    background: var(--panel); border: 1px solid var(--line); color: var(--ink-soft);
    font-size: var(--text-sm); font-weight: var(--weight-medium); transition: background-color .14s, border-color .14s, color .14s;
  }
  .subtab:hover { background: var(--panel-hover); color: var(--ink) }
  .subtab.active { background: var(--accent-soft); border-color: var(--accent); color: var(--accent-soft-ink); font-weight: var(--weight-semibold) }
  .status-dot { display: inline-block; width: 6px; height: 6px; border-radius: 50%; background: var(--success-ink); flex: none }
  .subpanel { display: flex; flex-direction: column; gap: 10px }
  .dm-head { display: flex; align-items: center; justify-content: space-between; gap: 8px }
  .dm-head h3 { display: flex; align-items: center; gap: 7px; margin: 0; font-size: var(--text-md); font-weight: var(--weight-semibold); color: var(--ink) }
  .badge { font-size: var(--text-xs); font-weight: var(--weight-semibold); padding: 3px 8px; border-radius: 99px; background: var(--panel); color: var(--muted); white-space: nowrap }
  .badge.ready { background: var(--success-bg); color: var(--success-ink) }
  .dm-grid { display: flex; flex-direction: column; gap: 10px }
  .dm-row { display: grid; grid-template-columns: 1fr 1fr; gap: 8px }
  .ig-connect { width: fit-content }
  form, .field { display: flex; flex-direction: column; gap: 8px }
  .label, label { display: inline-flex; align-items: center; gap: 6px; font-size: var(--text-sm); font-weight: var(--weight-semibold); color: var(--ink) }
  .field { align-items: stretch; gap: 5px }
  input, select {
    width: 100%; display: block; font: inherit; font-size: var(--text-base); font-weight: var(--weight-regular);
    background: var(--panel); color: var(--ink); padding: 8px 10px; border-radius: 9px; border: 1px solid var(--line);
  }
  input::placeholder { color: var(--muted) }
  input:focus, select:focus { outline: 2px solid var(--accent-ring); outline-offset: 0; border-color: var(--accent); background: var(--elevated) }
  .account-box {
    display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
    padding: 10px 12px; border-radius: 10px; background: var(--success-bg); border: 1px solid var(--success-border);
  }
  .account-box strong { display: block; font-size: var(--text-base); color: var(--ink) }
  .account-box small { font-size: var(--text-sm); color: var(--success-ink) }
  .account-actions, .row-actions { display: flex; gap: 6px; flex-wrap: wrap; align-items: center }
  .setup-panel { display: flex; flex-direction: column; gap: 8px }
  .copy-row {
    display: flex; align-items: center; justify-content: space-between; gap: 8px;
    padding: 6px 8px 6px 10px; border-radius: 9px; background: var(--panel-subtle); border: 1px solid var(--line);
    font-size: var(--text-sm); color: var(--ink);
  }
  .copy-row span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap }
  .copy-row button { min-height: 28px; padding: 0 9px; font-size: var(--text-sm) }
  .toggle {
    display: flex; align-items: center; justify-content: space-between; padding: 9px 12px; border-radius: 9px;
    background: var(--panel); font-size: var(--text-base); font-weight: var(--weight-medium); color: var(--ink);
  }
  .pill { font-size: var(--text-xs); font-weight: var(--weight-semibold); padding: 2px 8px; border-radius: 99px; background: var(--panel-hover); color: var(--muted) }
  .pill.on { background: var(--accent-soft); color: var(--accent-soft-ink) }
  .card-block {
    display: flex; flex-direction: column; gap: 8px; padding: 11px; border-radius: 11px;
    background: var(--panel-subtle); border: 1px solid var(--line);
  }
  .card-head { display: flex; align-items: center; justify-content: space-between; gap: 8px }
  .card-head h4 { display: flex; align-items: center; gap: 7px; margin: 0; font-size: var(--text-base); font-weight: var(--weight-semibold); color: var(--ink) }
  .channel-list { display: flex; flex-direction: column; gap: 6px }
  .channel-row {
    display: flex; align-items: center; justify-content: space-between; gap: 8px;
    padding: 7px 8px 7px 10px; border-radius: 8px; background: var(--elevated); border: 1px solid var(--line);
  }
  .channel-info { min-width: 0 }
  .channel-info strong { display: block; font-size: var(--text-sm); color: var(--ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap }
  .channel-info small { display: block; font-size: var(--text-xs); color: var(--muted); font-family: var(--font-mono) }
  .sim { gap: 8px; padding: 10px; border-radius: 10px; background: var(--panel-subtle); border: 1px solid var(--line) }
  .inline { display: flex; align-items: center; gap: 8px }
  .inline select { flex: 1; min-width: 0 }
  .disclose { display: flex; gap: 7px; align-items: center; font-size: var(--text-base); font-weight: var(--weight-medium); width: fit-content; padding: 4px 0; color: var(--ink-soft) }
  .disclose[aria-expanded=true] :global(svg) { transform: rotate(180deg) }
  .fit { width: fit-content }
  .status { font-size: var(--text-sm); color: var(--muted) }
  .error { color: var(--danger-ink); font-size: var(--text-sm); margin: 0 }
  .hint { font-size: var(--text-sm); margin: 0; color: var(--muted); line-height: 1.45 }
  p { margin: 0; font-size: var(--text-base); color: var(--muted); line-height: 1.48; overflow-wrap: anywhere }
  code { font-family: var(--font-mono); font-size: var(--text-xs); background: var(--panel); padding: 1px 5px; border-radius: 4px; color: var(--ink) }
  .snippet {
    margin: 0; padding: 9px 10px; border-radius: 8px; background: var(--elevated); border: 1px solid var(--line);
    overflow-x: auto; font-size: var(--text-xs); line-height: 1.45;
  }
  .snippet code { background: transparent; padding: 0; white-space: pre }
  @media (max-width: 480px) {
    .dm-row { grid-template-columns: 1fr }
  }
</style>
