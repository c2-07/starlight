import type { ThemeId } from './themes.ts'
export type { ThemeId }

export type SourceName = 'YouTube' | 'Instagram' | 'GitHub' | 'Notion' | 'Medium'

export type PinType = 'Page' | 'Repository' | 'Reel' | 'Post' | 'Article' | 'Video'

export type ViewMode = 'Cards' | 'List' | 'Timeline' | 'Canvas'

export type CardShape = 'Portrait' | 'Original' | 'Square' | 'Landscape'

export type SortOrder = 'Newest first' | 'Oldest first' | 'Title A–Z'

export type DateFilter = '' | 'Today' | 'Last 7 days' | 'Last 30 days'

export interface RepositoryStats {
  language?: string | null
  stars: number
  forks: number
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
}

export interface Pin extends ParsedLink {
  id: string
  description?: string
  avatar?: string
  repository?: RepositoryStats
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
  capturedFrom?: 'instagram-dm'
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
  theme: ThemeId
  dmAutoCapture: boolean
  dmCollection: string
  dmTag: string
}

export interface SeedLibrary {
  collections: Collection[]
  pins: Pin[]
  exampleVersion?: number
  settingsVersion?: number
  settings?: Partial<Settings>
  layout?: string
}

export interface Library {
  pins: Pin[]
  collections: Collection[]
  settings: Settings
  exampleVersion?: number
  settingsVersion?: number
  layout?: string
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

export interface CapturedItem extends ParsedLink {
  id: string
  description?: string
  image?: string
  repository?: RepositoryStats
  limited?: boolean
  note: string
  senderId?: string
  sender?: string
  mid?: string
  capturedFrom: 'instagram-dm'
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
