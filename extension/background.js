const DEFAULT_SERVER_URL = 'http://127.0.0.1:5173'
const MENU_SAVE_PAGE = 'starlight-save-page'
const MENU_SAVE_LINK = 'starlight-save-link'

function registerMenus() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_SAVE_PAGE,
      title: 'Save page to Starlight',
      contexts: ['page', 'selection'],
    })
    chrome.contextMenus.create({
      id: MENU_SAVE_LINK,
      title: 'Save link to Starlight',
      contexts: ['link'],
    })
  })
}

chrome.runtime.onInstalled.addListener(registerMenus)
chrome.runtime.onStartup.addListener(registerMenus)

async function flashBadge(text, color, tabId) {
  try {
    await chrome.action.setBadgeBackgroundColor({ color, ...(tabId ? { tabId } : {}) })
    await chrome.action.setBadgeText({ text, ...(tabId ? { tabId } : {}) })
    setTimeout(() => {
      chrome.action.setBadgeText({ text: '', ...(tabId ? { tabId } : {}) }).catch(() => {})
    }, 2500)
  } catch {
    // Ignore badge failures on closed tabs.
  }
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  const isLink = info.menuItemId === MENU_SAVE_LINK
  const targetUrl = isLink ? info.linkUrl : info.pageUrl || tab?.url
  if (!targetUrl || !/^https?:\/\//i.test(targetUrl)) return

  const stored = await chrome.storage.local.get(['serverUrl', 'captureToken'])
  const serverUrl = (stored.serverUrl || DEFAULT_SERVER_URL).trim().replace(/\/+$/, '')
  const captureToken = (stored.captureToken || '').trim()

  if (!captureToken) {
    await flashBadge('!', '#f87171', tab?.id)
    return
  }

  try {
    const res = await fetch(`${serverUrl}/api/capture`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${captureToken}`,
      },
      body: JSON.stringify({
        url: targetUrl,
        title: !isLink && tab?.title ? tab.title : undefined,
        note: info.selectionText ? info.selectionText.trim().slice(0, 1000) : undefined,
        capturedFrom: 'extension',
      }),
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    await flashBadge('OK', '#10b981', tab?.id)
  } catch {
    await flashBadge('ERR', '#f87171', tab?.id)
  }
})
