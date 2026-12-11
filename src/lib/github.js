export const githubStyles = ['Overview', 'Social', 'Avatar', 'Poster']

export function githubInfo(pin) {
  const url = new URL(pin.url)
  const [account, project] = url.pathname.split('/').filter(Boolean)
  const owner = /^[a-z\d-]{1,39}$/i.test(account || '') ? account : ''
  const repo = url.hostname !== 'gist.github.com' && owner && /^[\w.-]+$/.test(project || '') ? project : ''
  const name = repo || pin.title.replace(/^GitHub - /, '')
  const avatar = pin.avatar || (owner ? `https://github.com/${owner}.png?size=400` : '')
  const social = pin.image?.startsWith('/art/') ? '' : pin.image
  return {
    owner, name, avatar,
    social: social || (repo ? `https://opengraph.githubassets.com/1/${owner}/${repo}` : ''),
  }
}

export function thumbnailImage(pin) {
  if (pin.source !== 'GitHub') return pin.image
  if (pin.githubStyle === 'Social') return githubInfo(pin).social
  if (pin.githubStyle === 'Avatar') return githubInfo(pin).avatar
}

export function thumbnailRatio(pin) {
  if (pin.source !== 'GitHub') return pin.ratio || (pin.image ? .625 : .78)
  if (pin.githubStyle === 'Social') return pin.ratio || .5
  if (pin.githubStyle === 'Avatar') return 1
  return .72
}

// A single-pin change leaves the default for future saves alone.
export function setGithubStyle(library, style, id) {
  const pins = library.pins.map(pin =>
    pin.source === 'GitHub' && (!id || pin.id === id) ? { ...pin, githubStyle: style } : pin)
  return { ...library, pins, githubStyle: id ? library.githubStyle : style }
}
