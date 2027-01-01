const DEFAULT_SERVER_URL = 'http://127.0.0.1:5173'

const clipView = document.getElementById('clip-view')
const settingsView = document.getElementById('settings-view')
const toggleSettingsBtn = document.getElementById('toggle-settings')

const clipForm = document.getElementById('clip-form')
const urlInput = document.getElementById('url')
const titleInput = document.getElementById('title')
const noteInput = document.getElementById('note')
const tagsInput = document.getElementById('tags')
const collectionInput = document.getElementById('collection')
const saveBtn = document.getElementById('save-btn')
const statusEl = document.getElementById('status')

const settingsForm = document.getElementById('settings-form')
const serverUrlInput = document.getElementById('server-url')
const captureTokenInput = document.getElementById('capture-token')
const settingsStatusEl = document.getElementById('settings-status')

let showingSettings = false

function setStatus(el, message, kind = '') {
  el.textContent = message
  el.className = kind ? `status ${kind}` : 'status'
}

function normalizeServerUrl(raw) {
  return (raw || DEFAULT_SERVER_URL).trim().replace(/\/+$/, '')
}

function setView(settingsOpen) {
  showingSettings = settingsOpen
  clipView.classList.toggle('hidden', settingsOpen)
  settingsView.classList.toggle('hidden', !settingsOpen)
  toggleSettingsBtn.textContent = settingsOpen ? 'Back' : 'Settings'
}

toggleSettingsBtn.addEventListener('click', () => {
  setView(!showingSettings)
})

async function loadConfig() {
  const stored = await chrome.storage.local.get(['serverUrl', 'captureToken'])
  const serverUrl = normalizeServerUrl(stored.serverUrl || DEFAULT_SERVER_URL)
  const captureToken = (stored.captureToken || '').trim()
  serverUrlInput.value = serverUrl
  captureTokenInput.value = captureToken
  return { serverUrl, captureToken }
}

async function hydrateActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  if (!tab) return
  if (tab.url && /^https?:\/\//i.test(tab.url)) {
    urlInput.value = tab.url
  }
  if (tab.title) {
    titleInput.value = tab.title
  }
  if (tab.id && tab.url && /^https?:\/\//i.test(tab.url)) {
    try {
      const [{ result }] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => (window.getSelection ? String(window.getSelection()).trim() : ''),
      })
      if (result && !noteInput.value) {
        noteInput.value = result.slice(0, 1000)
      }
    } catch {
      // Restricted pages (chrome://, Chrome Web Store) do not allow scripting.
    }
  }
}

settingsForm.addEventListener('submit', async (event) => {
  event.preventDefault()
  const serverUrl = normalizeServerUrl(serverUrlInput.value)
  const captureToken = captureTokenInput.value.trim()
  if (!captureToken) {
    setStatus(settingsStatusEl, 'Enter your Capture Token.', 'err')
    return
  }
  await chrome.storage.local.set({ serverUrl, captureToken })
  setStatus(settingsStatusEl, 'Settings saved.', 'ok')
  setTimeout(() => {
    setStatus(settingsStatusEl, '')
    setView(false)
  }, 500)
})

clipForm.addEventListener('submit', async (event) => {
  event.preventDefault()
  const { serverUrl, captureToken } = await loadConfig()
  if (!captureToken) {
    setStatus(statusEl, 'Set your Capture Token in Settings first.', 'err')
    setView(true)
    return
  }

  const targetUrl = urlInput.value.trim()
  if (!targetUrl) {
    setStatus(statusEl, 'Enter a URL to save.', 'err')
    return
  }

  saveBtn.disabled = true
  setStatus(statusEl, 'Saving...')

  const tags = tagsInput.value
    .split(',')
    .map((t) => t.trim().replace(/^#/, ''))
    .filter(Boolean)

  try {
    const res = await fetch(`${serverUrl}/api/capture`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${captureToken}`,
      },
      body: JSON.stringify({
        url: targetUrl,
        title: titleInput.value.trim() || undefined,
        note: noteInput.value.trim() || undefined,
        tags: tags.length ? tags : undefined,
        collection: collectionInput.value.trim() || undefined,
        capturedFrom: 'extension',
      }),
    })

    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      throw new Error(data.error || `Request failed (${res.status})`)
    }
    setStatus(statusEl, 'Saved to Starlight.', 'ok')
    setTimeout(() => window.close(), 700)
  } catch (err) {
    setStatus(statusEl, err instanceof Error ? err.message : 'Could not reach Starlight.', 'err')
  } finally {
    saveBtn.disabled = false
  }
})

;(async () => {
  const { captureToken } = await loadConfig()
  await hydrateActiveTab()
  if (!captureToken) {
    setView(true)
  }
})()
