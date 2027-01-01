import type { ParsedLink, Pin } from './types.ts'

export interface GithubInfo {
  owner: string
  name: string
  avatar: string
}

export function githubInfo(pin: Pick<Pin, 'url' | 'title'> & { avatar?: string } | ParsedLink): GithubInfo {
  const url = new URL(pin.url)
  const [account, project] = url.pathname.split('/').filter(Boolean)
  const owner = /^[a-z\d-]{1,39}$/i.test(account || '') ? account : ''
  const repo = url.hostname !== 'gist.github.com' && owner && /^[\w.-]+$/.test(project || '') ? project : ''
  const name = repo || pin.title.replace(/^GitHub - /, '')
  const existingAvatar = 'avatar' in pin ? pin.avatar : undefined
  const avatar = existingAvatar || (owner ? `https://github.com/${owner}.png?size=400` : '')
  return { owner, name, avatar }
}

export function thumbnailImage(
  pin: Pick<Pin, 'source' | 'image'> & { cachedImage?: string },
): string | undefined {
  if (pin.source === 'GitHub') return
  return pin.cachedImage || pin.image
}

export function thumbnailRatio(
  pin: Pick<Pin, 'source' | 'ratio' | 'image'> & { cachedImage?: string; type?: Pin['type'] },
): number {
  if (pin.source === 'GitHub') return 0.72
  if (pin.ratio) return pin.ratio
  const hasImage = Boolean(pin.cachedImage || pin.image)
  if (pin.source === 'Instagram') return pin.type === 'Reel' ? 4 / 3 : 1
  if (pin.source === 'YouTube') return 9 / 16
  if (pin.source === 'Spotify') return 1
  if (pin.source === 'Letterboxd' || pin.source === 'Goodreads') return 1.45
  if (
    !hasImage &&
    (pin.source === 'Hacker News' ||
      pin.source === 'arXiv' ||
      pin.source === 'npm' ||
      pin.source === 'Discord')
  ) {
    return 0.78
  }
  if (!hasImage && (pin.source === 'X' || pin.source === 'Bluesky')) return 0.82
  return hasImage ? 0.625 : 0.78
}
