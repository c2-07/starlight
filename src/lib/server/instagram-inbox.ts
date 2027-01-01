import type { WebhookConfig } from '../types.ts'
import {
  getActiveInstagramAuth,
  getAppId,
  getAppSecret,
  getPublicAccountStatus,
  getVerifyToken,
} from './instagram-auth.ts'

export { ackCaptured, addCaptured, listCaptured, subscribeCaptured } from './capture-inbox.ts'

export function getWebhookConfig(): WebhookConfig {
  const verifyToken = getVerifyToken(true)
  const appId = getAppId()
  const appSecret = getAppSecret()
  const hasVerifyToken = Boolean(verifyToken)
  const hasAppSecret = Boolean(appSecret)
  const oauthConfigured = Boolean(appId && hasAppSecret)
  const account = getPublicAccountStatus()
  const hasAccessToken = Boolean(getActiveInstagramAuth())
  const autoReply = process.env.INSTAGRAM_AUTO_REPLY === 'true'
  return {
    configured: account.connected || oauthConfigured,
    oauthConfigured,
    hasVerifyToken,
    hasAppSecret,
    hasAccessToken,
    autoReply,
    verifyToken,
    ...(appId && { appId }),
    account,
  }
}
