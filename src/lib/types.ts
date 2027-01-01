import type { ThemeId } from './themes.ts'
export type { ThemeId }

export type SourceName =
  | 'YouTube'
  | 'Instagram'
  | 'GitHub'
  | 'Notion'
  | 'Medium'
  | 'X'
  | 'Bluesky'
  | 'Reddit'
  | 'Hacker News'
  | 'Substack'
  | 'Spotify'
  | 'Figma'
  | 'Dribbble'
  | 'Pinterest'
  | 'Letterboxd'
  | 'Goodreads'
  | 'arXiv'
  | 'npm'
  | 'Discord'
  | 'Web'

export type PinType =
  | 'Page'
  | 'Repository'
  | 'Reel'
  | 'Post'
  | 'Article'
  | 'Video'
  | 'Discussion'
  | 'Track'
  | 'Album'
  | 'Playlist'
  | 'Podcast'
  | 'Design'
  | 'Pin'
  | 'Film'
  | 'Book'
  | 'Paper'
  | 'Package'
  | 'Message'
  | 'Server'
  | 'Profile'
  | 'Link'

export type CaptureSource =
  | 'instagram-dm'
  | 'telegram'
  | 'discord'
  | 'extension'
  | 'shortcut'
  | 'github-stars'
  | 'reddit-saved'
  | 'youtube-sync'
  | 'api'

export type ViewMode = 'Cards' | 'List' | 'Timeline' | 'Canvas'

export type CardShape = 'Portrait' | 'Original' | 'Square' | 'Landscape'

export type SortOrder = 'Newest first' | 'Oldest first' | 'Title A–Z'

export type DateFilter = '' | 'Today' | 'Last 7 days' | 'Last 30 days'

export interface RepositoryStats {
  language?: string | null
  stars: number
  forks: number
}

export interface PinMeta {
  discord?: {
    id: string
    created: string
    badges: string[]
    bot?: boolean
    system?: boolean
    banner?: string
    accent?: string
    decoration?: string
    tag?: string
    guildBadge?: string
    nameplate?: string
    palette?: string
  }
  author?: string
  handle?: string
  subreddit?: string
  points?: number
  comments?: number
  likes?: number
  reposts?: number
  domain?: string
  version?: string
  downloads?: number
  license?: string
  authors?: string[]
  year?: string
  category?: string
  members?: number
  online?: number
  mediaKind?: string
  embedUrl?: string
  favicon?: string
}

export interface PinPosition {
  x: number
  y: number
}

export interface ParsedLink {
  url: string
  source: SourceName
  type: PinType
  title: string
  key: string
  image?: string
}

export interface InstagramMediaInfo {
  kind: 'p' | 'reel'
  id: string
  type: 'Post' | 'Reel'
  canonicalUrl: string
}

export interface PreviewMetadata {
  title?: string
  description?: string
  image?: string
  repository?: RepositoryStats
  meta?: PinMeta
}

export interface Pin extends ParsedLink {
  id: string
  description?: string
  avatar?: string
  cachedImage?: string
  repository?: RepositoryStats
  meta?: PinMeta
  ratio?: number
  note: string
  favorite: boolean
  deleted?: boolean
  limited?: boolean
  invalid?: boolean
  sample?: boolean
  tags: string[]
  collections: string[]
  date: number
  position?: PinPosition
  capturedFrom?: CaptureSource
  sender?: string
}

export interface Collection {
  id: string
  name: string
  icon?: string
  pinned?: boolean
}

export interface Settings {
  view: ViewMode
  shape: CardShape
  order: SortOrder
  columns: number
  gap: number
  titles: boolean
  tags: boolean
  previews: boolean
  summary: boolean
  counts: boolean
  expired: boolean
  sidebarCollapsed: boolean
  theme: ThemeId
  dmAutoCapture: boolean
  dmCollection: string
  dmTag: string
  cacheThumbnails: boolean
  serverSync: boolean
}

export interface SavedWorkspace {
  scope: string
  filters: Filters
  query: string
  details: string
  updatedAt?: number
}

export interface SeedLibrary {
  collections: Collection[]
  pins: Pin[]
  exampleVersion?: number
  settingsVersion?: number
  settings?: Partial<Settings>
  workspace?: SavedWorkspace
  layout?: string
  updatedAt?: number
}

export interface Library {
  pins: Pin[]
  collections: Collection[]
  settings: Settings
  exampleVersion?: number
  settingsVersion?: number
  workspace?: SavedWorkspace
  layout?: string
  updatedAt?: number
}

export interface Filters {
  source?: SourceName | ''
  type?: string
  tag?: string
  date?: DateFilter
}

export interface CardItem {
  pin: Pin
  x: number
  y: number
  imageHeight: number
  captionHeight: number
}

export interface CardLayoutResult {
  cards: CardItem[]
  height: number
  size: number
}

export interface InstagramAccountPublic {
  connected: boolean
  userId?: string
  username?: string
  name?: string
  accountType?: string
  subscribed?: boolean
  expiresAt?: number
  source?: 'oauth' | 'env'
}

export interface WebhookConfig {
  configured: boolean
  oauthConfigured: boolean
  hasVerifyToken: boolean
  hasAppSecret: boolean
  hasAccessToken: boolean
  autoReply: boolean
  verifyToken?: string
  appId?: string
  account: InstagramAccountPublic
}

export interface TelegramPublicConfig {
  configured: boolean
  botUsername?: string
  hasSecretToken: boolean
  allowedChatIds: string[]
  autoReply: boolean
  lastUpdateId?: number
}

export interface DiscordChannelConfig {
  id: string
  name?: string
  collection?: string
}

export interface DiscordPublicConfig {
  configured: boolean
  hasBotToken: boolean
  hasPublicKey: boolean
  applicationId?: string
  channels: DiscordChannelConfig[]
}

export interface SyncPublicConfig {
  githubUsername?: string
  hasGithubToken: boolean
  redditFeedConfigured: boolean
  redditUsername?: string
  hasRedditToken: boolean
  youtubePlaylistId?: string
  hasYoutubeApiKey: boolean
}

export interface CaptureApiPublicConfig {
  token: string
  enabled: boolean
}

export interface IntegrationsPublicConfig {
  instagram: WebhookConfig
  telegram: TelegramPublicConfig
  discord: DiscordPublicConfig
  sync: SyncPublicConfig
  capture: CaptureApiPublicConfig
}

export interface CapturedItem extends ParsedLink {
  id: string
  description?: string
  image?: string
  repository?: RepositoryStats
  meta?: PinMeta
  limited?: boolean
  note: string
  tags?: string[]
  collectionHint?: string
  senderId?: string
  sender?: string
  mid?: string
  capturedFrom: CaptureSource
  receivedAt: number
}

export type EditorTask =
  | { kind: 'pin'; pin?: Pin; url?: string }
  | { kind: 'collection'; group?: Collection }
  | { kind: 'settings' }
  | { kind: 'tags'; ids: string[] }
  | { kind: 'groups'; ids: string[] }
  | { kind: 'confirm'; title: string; body: string; label: string; action: () => boolean }

export type NonConfirmTask = Exclude<EditorTask, { kind: 'confirm' }>

export interface StorageLike {
  getItem(key: string): string | null | undefined
}

export interface WritableStorageLike extends StorageLike {
  setItem(key: string, value: string): void
}
