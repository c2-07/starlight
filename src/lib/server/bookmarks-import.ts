import { parse } from 'parse5'
import type { DefaultTreeAdapterTypes } from 'parse5'
import { parseLink } from '../library.ts'
import type { ParsedLink } from '../types.ts'

export type ParsedBookmark = ParsedLink & {
  collectionHint?: string
  addedAt?: number
}

const IGNORED_ROOT_FOLDERS = new Set([
  'bookmarks',
  'all bookmarks',
  'bookmarks bar',
  'bookmarks menu',
  'bookmarks toolbar',
  'other bookmarks',
  'mobile bookmarks',
  'unsorted bookmarks',
  'favorites',
  'favorites bar',
  'favourites',
  'favourites bar',
  'imported',
])

function isElement(node: DefaultTreeAdapterTypes.ChildNode): node is DefaultTreeAdapterTypes.Element {
  return 'tagName' in node
}

function isTextNode(node: DefaultTreeAdapterTypes.ChildNode): node is DefaultTreeAdapterTypes.TextNode {
  return node.nodeName === '#text'
}

function getAttr(el: DefaultTreeAdapterTypes.Element, name: string): string {
  const lower = name.toLowerCase()
  const found = el.attrs.find((attr) => attr.name.toLowerCase() === lower)
  return found?.value ?? ''
}

function textContent(node: DefaultTreeAdapterTypes.ChildNode): string {
  if (isTextNode(node)) return node.value
  if (!isElement(node) || !node.childNodes?.length) return ''
  return node.childNodes.map(textContent).join('')
}

function parseAddDate(raw: string): number | undefined {
  const trimmed = raw.trim()
  if (!trimmed || !/^\d+$/.test(trimmed)) return undefined
  const num = Number(trimmed)
  if (!Number.isFinite(num) || num <= 0) return undefined
  // Netscape bookmarks use Unix seconds (or Chrome microseconds in some tools).
  if (num > 1e14) return Math.floor(num / 1000)
  return num < 1e12 ? num * 1000 : num
}

function normalizeFolder(raw: string): string | undefined {
  const name = raw.replace(/\s+/g, ' ').trim().slice(0, 120)
  if (!name) return undefined
  if (IGNORED_ROOT_FOLDERS.has(name.toLowerCase())) return undefined
  return name
}

export function parseBookmarksHtml(html: string): ParsedBookmark[] {
  if (typeof html !== 'string' || !html.trim()) return []
  const doc = parse(html)
  const results: ParsedBookmark[] = []
  const seen = new Set<string>()
  const folderStack: string[] = []

  const pushAnchor = (el: DefaultTreeAdapterTypes.Element): void => {
    const href = getAttr(el, 'href').trim()
    if (!href) return
    const link = parseLink(href)
    if (!link || seen.has(link.key)) return
    seen.add(link.key)
    const rawTitle = textContent(el).replace(/\s+/g, ' ').trim().slice(0, 250)
    const addedAt = parseAddDate(getAttr(el, 'add_date'))
    const collectionHint = folderStack.at(-1)
    results.push({
      ...link,
      title: rawTitle || link.title,
      ...(collectionHint && { collectionHint }),
      ...(addedAt !== undefined && { addedAt }),
    })
  }

  const walkChildren = (nodes: DefaultTreeAdapterTypes.ChildNode[], state: { pendingFolder?: string }): void => {
    for (const node of nodes) {
      if (!isElement(node)) continue
      const tag = node.tagName.toLowerCase()

      if (tag === 'h3') {
        state.pendingFolder = textContent(node)
        continue
      }

      if (tag === 'a') {
        pushAnchor(node)
        continue
      }

      if (tag === 'dl') {
        const folder = state.pendingFolder !== undefined ? normalizeFolder(state.pendingFolder) : undefined
        state.pendingFolder = undefined
        if (folder) folderStack.push(folder)
        walkChildren(node.childNodes || [], {})
        if (folder) folderStack.pop()
        continue
      }

      if (tag === 'dt') {
        // In Netscape HTML, <H3> may be followed by a nested <DL> inside <DT> or a sibling <DL> after </DT>.
        const dtState: { pendingFolder?: string } = {}
        walkChildren(node.childNodes || [], dtState)
        if (dtState.pendingFolder !== undefined) {
          state.pendingFolder = dtState.pendingFolder
        }
        continue
      }

      if (node.childNodes?.length) {
        walkChildren(node.childNodes, state)
      }
    }
  }

  walkChildren(doc.childNodes || [], {})
  return results
}
