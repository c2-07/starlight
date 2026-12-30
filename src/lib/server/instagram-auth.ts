import { randomBytes } from 'node:crypto'
import { chmodSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import type { InstagramAccountPublic } from '../types.ts'

export const INSTAGRAM_API_VERSION = 'v27.0'
export const INSTAGRAM_SCOPES = ['instagram_business_basic', 'instagram_business_manage_messages'] as const

export interface StoredInstagramAppConfig {
  appId?: string
  appSecret?: string
  verifyToken?: string
}

export interface StoredInstagramAccount {
  userId: string
  appScopedId?: string
  username: string
  name?: string
  accountType?: string
  accessToken: string
  expiresAt?: number
  subscribed: boolean
  connectedAt: number
  refreshedAt?: number
}

export interface InstagramOAuthConfig {
  appId: string
  appSecret: string
  redirectUri: string
  configured: boolean
}

export interface ActiveInstagramAuth {
  accessToken: string
  igId: string
  username?: string
  source: 'oauth' | 'env'
}

function accountStorePath(): string {
  return resolve(process.env.STARLIGHT_IG_ACCOUNT_FILE || '.starlight/instagram-account.json')
}

function configStorePath(): string {
  return resolve(process.env.STARLIGHT_IG_CONFIG_FILE || '.starlight/instagram-config.json')
}

function writeSecureJson(file: string, data: unknown): void {
  mkdirSync(dirname(file), { recursive: true })
  const temp = `${file}.${process.pid}.${Date.now()}.tmp`
  writeFileSync(temp, JSON.stringify(data, null, 2), { mode: 0o600 })
  try {
    chmodSync(temp, 0o600)
  } catch {
    // Ignore on filesystems that don't support POSIX modes.
  }
  renameSync(temp, file)
}

export function getStoredAppConfig(): StoredInstagramAppConfig {
  try {
    const raw = readFileSync(configStorePath(), 'utf8')
    const parsed = JSON.parse(raw) as StoredInstagramAppConfig
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

export function saveStoredAppConfig(patch: Partial<StoredInstagramAppConfig>): StoredInstagramAppConfig {
  const current = getStoredAppConfig()
  const next: StoredInstagramAppConfig = { ...current }
  if (patch.appId !== undefined) next.appId = patch.appId.trim() || undefined
  if (patch.appSecret !== undefined && patch.appSecret.trim()) next.appSecret = patch.appSecret.trim()
  if (patch.verifyToken !== undefined && patch.verifyToken.trim()) next.verifyToken = patch.verifyToken.trim()
  writeSecureJson(configStorePath(), next)
  return next
}

export function getVerifyToken(autoCreate = false): string {
  const envToken = process.env.INSTAGRAM_WEBHOOK_VERIFY_TOKEN?.trim()
  if (envToken) return envToken
  const stored = getStoredAppConfig()
  if (stored.verifyToken) return stored.verifyToken
  if (!autoCreate) return ''
  const generated = `starlight_${randomBytes(12).toString('hex')}`
  saveStoredAppConfig({ verifyToken: generated })
  return generated
}

export function getAppSecret(): string {
  return process.env.INSTAGRAM_APP_SECRET?.trim() || getStoredAppConfig().appSecret || ''
}

export function getAppId(): string {
  return process.env.INSTAGRAM_APP_ID?.trim() || getStoredAppConfig().appId || ''
}

export function getInstagramOAuthConfig(origin: string): InstagramOAuthConfig {
  const appId = getAppId()
  const appSecret = getAppSecret()
  const redirectUri = process.env.INSTAGRAM_REDIRECT_URI?.trim() || `${origin}/api/instagram/callback`
  return {
    appId,
    appSecret,
    redirectUri,
    configured: Boolean(appId && appSecret),
  }
}

export function buildInstagramAuthUrl(origin: string, state: string): string {
  const { appId, redirectUri } = getInstagramOAuthConfig(origin)
  const params = new URLSearchParams({
    client_id: appId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: INSTAGRAM_SCOPES.join(','),
    state,
    enable_fb_login: 'false',
  })
  return `https://www.instagram.com/oauth/authorize?${params.toString()}`
}

export function getStoredAccount(): StoredInstagramAccount | null {
  try {
    const raw = readFileSync(accountStorePath(), 'utf8')
    const parsed = JSON.parse(raw) as Partial<StoredInstagramAccount>
    if (!parsed || typeof parsed.accessToken !== 'string' || !parsed.accessToken) return null
    return {
      userId: String(parsed.userId || ''),
      appScopedId: parsed.appScopedId ? String(parsed.appScopedId) : undefined,
      username: String(parsed.username || ''),
      name: parsed.name ? String(parsed.name) : undefined,
      accountType: parsed.accountType ? String(parsed.accountType) : undefined,
      accessToken: parsed.accessToken,
      expiresAt: typeof parsed.expiresAt === 'number' ? parsed.expiresAt : undefined,
      subscribed: Boolean(parsed.subscribed),
      connectedAt: typeof parsed.connectedAt === 'number' ? parsed.connectedAt : Date.now(),
      refreshedAt: typeof parsed.refreshedAt === 'number' ? parsed.refreshedAt : undefined,
    }
  } catch {
    return null
  }
}

export function saveStoredAccount(account: StoredInstagramAccount): void {
  writeSecureJson(accountStorePath(), account)
}

export function clearStoredAccount(): boolean {
  const existed = Boolean(getStoredAccount())
  rmSync(accountStorePath(), { force: true })
  return existed
}

export function getActiveInstagramAuth(): ActiveInstagramAuth | null {
  const stored = getStoredAccount()
  if (stored?.accessToken) {
    return {
      accessToken: stored.accessToken,
      igId: stored.userId || 'me',
      username: stored.username || undefined,
      source: 'oauth',
    }
  }
  const envToken = process.env.INSTAGRAM_ACCESS_TOKEN?.trim()
  if (envToken) {
    return {
      accessToken: envToken,
      igId: process.env.INSTAGRAM_ACCOUNT_ID?.trim() || 'me',
      source: 'env',
    }
  }
  return null
}

export function getPublicAccountStatus(): InstagramAccountPublic {
  const stored = getStoredAccount()
  if (stored) {
    return {
      connected: true,
      userId: stored.userId || undefined,
      username: stored.username || undefined,
      name: stored.name,
      accountType: stored.accountType,
      subscribed: stored.subscribed,
      expiresAt: stored.expiresAt,
      source: 'oauth',
    }
  }
  if (process.env.INSTAGRAM_ACCESS_TOKEN?.trim()) {
    return {
      connected: true,
      userId: process.env.INSTAGRAM_ACCOUNT_ID?.trim() || undefined,
      source: 'env',
    }
  }
  return { connected: false }
}

interface ShortLivedTokenResponse {
  access_token?: string
  user_id?: string | number
  data?: Array<{
    access_token?: string
    user_id?: string | number
    permissions?: string
  }>
  error_message?: string
}

interface LongLivedTokenResponse {
  access_token?: string
  expires_in?: number
}

interface MeProfileResponse {
  id?: string
  user_id?: string
  username?: string
  name?: string
  account_type?: string
  data?: Array<{
    id?: string
    user_id?: string
    username?: string
    name?: string
    account_type?: string
  }>
}

export async function subscribeAccountToMessages(
  igId: string,
  accessToken: string,
  signal: AbortSignal = AbortSignal.timeout(8000),
): Promise<boolean> {
  if (!igId || !accessToken) return false
  const endpoint = `https://graph.instagram.com/${INSTAGRAM_API_VERSION}/${encodeURIComponent(igId)}/subscribed_apps?subscribed_fields=messages&access_token=${encodeURIComponent(accessToken)}`
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
      signal,
    })
    if (!res.ok) {
      await res.body?.cancel()
      return false
    }
    const data = (await res.json().catch(() => ({}))) as { success?: boolean }
    return data.success !== false
  } catch {
    return false
  }
}

export async function exchangeCodeForAccount(
  rawCode: string,
  origin: string,
  signal: AbortSignal = AbortSignal.timeout(12000),
): Promise<StoredInstagramAccount> {
  const { appId, appSecret, redirectUri, configured } = getInstagramOAuthConfig(origin)
  if (!configured) throw Error('Instagram Business Login is not configured on the server.')

  // Meta appends "#_" to the redirect URI code in some flows.
  const code = rawCode.replace(/#_$/, '').trim()
  if (!code) throw Error('Missing authorization code.')

  // Step 2: Exchange authorization code for short-lived Instagram User access token.
  const form = new URLSearchParams({
    client_id: appId,
    client_secret: appSecret,
    grant_type: 'authorization_code',
    redirect_uri: redirectUri,
    code,
  })
  const tokenRes = await fetch('https://api.instagram.com/oauth/access_token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
    signal,
  })
  const tokenJson = (await tokenRes.json().catch(() => ({}))) as ShortLivedTokenResponse
  const tokenEntry = Array.isArray(tokenJson.data) ? tokenJson.data[0] : tokenJson
  const shortToken = tokenEntry?.access_token
  const appScopedId = tokenEntry?.user_id ? String(tokenEntry.user_id) : ''
  if (!tokenRes.ok || !shortToken) {
    throw Error(tokenJson.error_message || 'Failed to exchange Instagram authorization code.')
  }

  // Step 3: Upgrade short-lived token to 60-day long-lived Instagram User access token.
  let accessToken = shortToken
  let expiresAt: number | undefined = Date.now() + 3600 * 1000
  try {
    const exchangeUrl =
      `https://graph.instagram.com/access_token?grant_type=ig_exchange_token` +
      `&client_secret=${encodeURIComponent(appSecret)}` +
      `&access_token=${encodeURIComponent(shortToken)}`
    const longRes = await fetch(exchangeUrl, { signal })
    if (longRes.ok) {
      const longJson = (await longRes.json()) as LongLivedTokenResponse
      if (longJson.access_token) {
        accessToken = longJson.access_token
        expiresAt = longJson.expires_in ? Date.now() + longJson.expires_in * 1000 : undefined
      }
    } else {
      await longRes.body?.cancel()
    }
  } catch {
    // Keep the valid short-lived token if long-lived exchange fails.
  }

  // Step 4: Fetch the Instagram professional account ID (<IG_ID>) and username.
  let userId = appScopedId
  let username = ''
  let name: string | undefined
  let accountType: string | undefined
  try {
    const meUrl = `https://graph.instagram.com/${INSTAGRAM_API_VERSION}/me?fields=id,user_id,username,name,account_type&access_token=${encodeURIComponent(accessToken)}`
    const meRes = await fetch(meUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal,
    })
    if (meRes.ok) {
      const meJson = (await meRes.json()) as MeProfileResponse
      const profile = Array.isArray(meJson.data) ? meJson.data[0] : meJson
      if (profile?.user_id) userId = String(profile.user_id)
      else if (profile?.id && !userId) userId = String(profile.id)
      if (profile?.username) username = String(profile.username)
      if (profile?.name) name = String(profile.name)
      if (profile?.account_type) accountType = String(profile.account_type)
    } else {
      await meRes.body?.cancel()
    }
  } catch {
    // Non-fatal; fallback to app-scoped ID.
  }

  // Step 5: Enable `messages` webhook notifications for this Instagram professional account.
  const subscribed = await subscribeAccountToMessages(userId || 'me', accessToken, signal)

  const account: StoredInstagramAccount = {
    userId: userId || 'me',
    appScopedId: appScopedId || undefined,
    username,
    name,
    accountType,
    accessToken,
    expiresAt,
    subscribed,
    connectedAt: Date.now(),
  }
  saveStoredAccount(account)
  return account
}

export async function connectWithAccessToken(
  rawToken: string,
  signal: AbortSignal = AbortSignal.timeout(10000),
): Promise<StoredInstagramAccount> {
  const accessToken = rawToken.trim()
  if (!accessToken || accessToken.length < 20) {
    throw Error('Paste a valid Instagram User access token.')
  }

  const meUrl = `https://graph.instagram.com/${INSTAGRAM_API_VERSION}/me?fields=id,user_id,username,name,account_type&access_token=${encodeURIComponent(accessToken)}`
  const meRes = await fetch(meUrl, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal,
  })
  const meJson = (await meRes.json().catch(() => ({}))) as MeProfileResponse & { error?: { message?: string } }
  if (!meRes.ok) {
    throw Error(meJson.error?.message || 'Instagram rejected that token. Generate a fresh token and try again.')
  }
  const profile = Array.isArray(meJson.data) ? meJson.data[0] : meJson
  const userId = String(profile?.user_id || profile?.id || '').trim()
  const username = String(profile?.username || '').trim()
  if (!userId && !username) {
    throw Error('Could not read your Instagram professional account profile from that token.')
  }

  const subscribed = await subscribeAccountToMessages(userId || 'me', accessToken, signal)
  const account: StoredInstagramAccount = {
    userId: userId || 'me',
    appScopedId: profile?.id ? String(profile.id) : undefined,
    username,
    name: profile?.name ? String(profile.name) : undefined,
    accountType: profile?.account_type ? String(profile.account_type) : undefined,
    accessToken,
    subscribed,
    connectedAt: Date.now(),
  }
  saveStoredAccount(account)
  return account
}

export async function refreshStoredToken(signal: AbortSignal = AbortSignal.timeout(8000)): Promise<StoredInstagramAccount | null> {
  const stored = getStoredAccount()
  if (!stored) return null
  const refreshUrl =
    `https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token` +
    `&access_token=${encodeURIComponent(stored.accessToken)}`
  const res = await fetch(refreshUrl, { signal })
  if (!res.ok) {
    await res.body?.cancel()
    return null
  }
  const data = (await res.json()) as LongLivedTokenResponse
  if (!data.access_token) return null
  const updated: StoredInstagramAccount = {
    ...stored,
    accessToken: data.access_token,
    expiresAt: data.expires_in ? Date.now() + data.expires_in * 1000 : stored.expiresAt,
    refreshedAt: Date.now(),
  }
  saveStoredAccount(updated)
  return updated
}
