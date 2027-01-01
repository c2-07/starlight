import { lookup } from 'node:dns/promises'

const TLD_RE = /^(?:[a-z]{2,63}|xn--[a-z0-9-]+)$/i
const LABEL_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i
const IPV4_LIKE_RE = /^(?:0x[0-9a-f]+|0[0-7]*|\d+)(?:\.(?:0x[0-9a-f]+|0[0-7]*|\d+))*$/i
const TRANSIENT_DNS_CODES = new Set(['ENOTFOUND', 'EAI_AGAIN', 'ENODATA', 'ESERVFAIL', 'EAI_NONAME'])

function parseIpv4Octets(addr: string): [number, number, number, number] | null {
  const parts = addr.split('.')
  if (parts.length !== 4) return null
  const octets: number[] = []
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null
    const value = Number(part)
    if (!Number.isInteger(value) || value < 0 || value > 255) return null
    octets.push(value)
  }
  return [octets[0], octets[1], octets[2], octets[3]]
}

function isPrivateIpv4Octets(a: number, b: number, c: number): boolean {
  if (a === 0 || a === 10 || a === 127) return true
  if (a === 100 && b >= 64 && b <= 127) return true
  if (a === 169 && b === 254) return true
  if (a === 172 && b >= 16 && b <= 31) return true
  if (a === 192 && b === 168) return true
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true
  if (a === 198 && (b === 18 || b === 19)) return true
  if (a === 198 && b === 51 && c === 100) return true
  if (a === 203 && b === 0 && c === 113) return true
  if (a >= 224) return true
  return false
}

function parseIpv6Groups(raw: string): number[] | null {
  let addr = raw.toLowerCase()
  const lastColon = addr.lastIndexOf(':')
  let embeddedIpv4: [number, number, number, number] | null = null
  if (lastColon !== -1 && addr.slice(lastColon + 1).includes('.')) {
    embeddedIpv4 = parseIpv4Octets(addr.slice(lastColon + 1))
    if (!embeddedIpv4) return null
    const hi = ((embeddedIpv4[0] << 8) | embeddedIpv4[1]).toString(16)
    const lo = ((embeddedIpv4[2] << 8) | embeddedIpv4[3]).toString(16)
    addr = `${addr.slice(0, lastColon + 1)}${hi}:${lo}`
  }

  const halves = addr.split('::')
  if (halves.length > 2) return null

  const parseSide = (side: string): number[] | null => {
    if (!side) return []
    const items = side.split(':')
    const out: number[] = []
    for (const item of items) {
      if (!/^[0-9a-f]{1,4}$/.test(item)) return null
      out.push(parseInt(item, 16))
    }
    return out
  }

  if (halves.length === 1) {
    const groups = parseSide(halves[0])
    return groups && groups.length === 8 ? groups : null
  }

  const left = parseSide(halves[0])
  const right = parseSide(halves[1])
  if (!left || !right) return null
  const missing = 8 - (left.length + right.length)
  if (missing < 1) return null
  return [...left, ...new Array<number>(missing).fill(0), ...right]
}

export function isPrivateIp(ip: string): boolean {
  let cleaned = ip.trim()
  if (cleaned.startsWith('[') && cleaned.endsWith(']')) {
    cleaned = cleaned.slice(1, -1)
  }
  const zoneIndex = cleaned.indexOf('%')
  if (zoneIndex !== -1) cleaned = cleaned.slice(0, zoneIndex)
  if (!cleaned) return true

  const v4 = parseIpv4Octets(cleaned)
  if (v4) return isPrivateIpv4Octets(v4[0], v4[1], v4[2])

  if (cleaned.includes(':')) {
    const g = parseIpv6Groups(cleaned)
    if (!g) return true
    const [g0, g1, g2, g3, g4, g5, g6, g7] = g
    // :: (unspecified) and ::1 (loopback)
    if (g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0 && g6 === 0 && (g7 === 0 || g7 === 1)) {
      return true
    }
    // ::ffff:0:0/96 (IPv4-mapped IPv6, dotted or hex)
    if (g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0xffff) {
      return isPrivateIpv4Octets((g6 >> 8) & 0xff, g6 & 0xff, (g7 >> 8) & 0xff)
    }
    // ::/96 (deprecated IPv4-compatible IPv6)
    if (g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0) {
      return isPrivateIpv4Octets((g6 >> 8) & 0xff, g6 & 0xff, (g7 >> 8) & 0xff)
    }
    // 64:ff9b::/96 (NAT64)
    if (g0 === 0x0064 && g1 === 0xff9b && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0) {
      return isPrivateIpv4Octets((g6 >> 8) & 0xff, g6 & 0xff, (g7 >> 8) & 0xff)
    }
    // fc00::/7 (unique local)
    if ((g0 & 0xfe00) === 0xfc00) return true
    // fe80::/10 (link-local) and fec0::/10 (site-local)
    if ((g0 & 0xffc0) === 0xfe80 || (g0 & 0xffc0) === 0xfec0) return true
    // ff00::/8 (multicast)
    if ((g0 & 0xff00) === 0xff00) return true
    // 100::/64 (discard-only)
    if (g0 === 0x0100 && g1 === 0 && g2 === 0 && g3 === 0) return true
    // 2001:db8::/32 (documentation)
    if (g0 === 0x2001 && g1 === 0x0db8) return true
    return false
  }

  return true
}

export function isPublicHostname(hostname: string): boolean {
  const h = hostname.trim().toLowerCase()
  if (!h || h.includes(':') || h.startsWith('[') || h.endsWith(']') || /\s/.test(h)) return false
  if (
    h === 'localhost' ||
    h.endsWith('.localhost') ||
    h.endsWith('.local') ||
    h.endsWith('.internal') ||
    h.endsWith('.home.arpa') ||
    h.endsWith('.arpa')
  ) {
    return false
  }
  if (IPV4_LIKE_RE.test(h)) return false
  const labels = h.split('.')
  if (labels.length < 2) return false
  if (!labels.every((label) => LABEL_RE.test(label))) return false
  const tld = labels.at(-1) || ''
  return TLD_RE.test(tld)
}

export type DnsLookupFn = (
  hostname: string,
  opts: { all: true },
) => Promise<Array<{ address: string; family: number }>>

export async function assertSafePublicUrl(url: URL, lookupFn?: DnsLookupFn): Promise<void> {
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error('Blocked unsupported protocol')
  }
  if (url.port || url.username || url.password) {
    throw new Error('Blocked URL with port or credentials')
  }
  if (!isPublicHostname(url.hostname)) {
    throw new Error('Blocked non-public hostname')
  }

  const resolveDns: DnsLookupFn = lookupFn ?? ((host, opts) => lookup(host, opts))
  let records: Array<{ address: string; family: number }>
  try {
    records = await resolveDns(url.hostname, { all: true })
  } catch (err) {
    const code = (err as NodeJS.ErrnoException | null)?.code
    if (code && TRANSIENT_DNS_CODES.has(code)) return
    throw err
  }
  for (const record of records) {
    if (isPrivateIp(record.address)) {
      throw new Error('Blocked private address')
    }
  }
}
