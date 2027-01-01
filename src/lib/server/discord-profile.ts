import type { PreviewMetadata } from '../types.ts'
import { getDiscordConfig } from './integrations-store.ts'

export interface DiscordUser {
  id?: string
  username?: string
  discriminator?: string
  global_name?: string | null
  avatar?: string | null
  banner?: string | null
  accent_color?: number | null
  public_flags?: number
  bot?: boolean
  system?: boolean
  bio?: string | null
  avatar_decoration_data?: { asset?: string } | null
  primary_guild?: { identity_enabled?: boolean; tag?: string; identity_guild_id?: string; badge?: string } | null
  collectibles?: { nameplate?: { label?: string; palette?: string } } | null
}

const flags: Record<number, string> = {
  0: 'Discord Staff', 1: 'Partnered Server Owner', 2: 'HypeSquad Events', 3: 'Bug Hunter',
  6: 'House Bravery', 7: 'House Brilliance', 8: 'House Balance', 9: 'Early Supporter',
  10: 'Team', 14: 'Bug Hunter Level 2', 16: 'Verified Bot', 17: 'Early Verified Bot Developer',
  18: 'Moderator Programs Alumni', 19: 'HTTP Interactions Bot', 22: 'Active Developer',
}

const cdn = 'https://cdn.discordapp.com'
const asset = (hash: unknown): hash is string => typeof hash === 'string' && /^[a-zA-Z0-9_]+$/.test(hash)

function profileMetadata(user: DiscordUser, id: string): PreviewMetadata {
  const legacy = user.discriminator && /^\d{4}$/.test(user.discriminator) && user.discriminator !== '0000'
  const handle = legacy ? `${user.username}#${user.discriminator}` : `@${user.username}`
  const title = user.global_name?.trim() || handle
  const timestamp = Number(BigInt(id) >> 22n) + 1420070400000
  const index = legacy ? Number(user.discriminator) % 5 : Number((BigInt(id) >> 22n) % 6n)
  const image = asset(user.avatar)
    ? `${cdn}/avatars/${id}/${user.avatar}.${user.avatar.startsWith('a_') ? 'gif' : 'png'}?size=512`
    : `${cdn}/embed/avatars/${index}.png`
  const guild = user.primary_guild
  const decoration = user.avatar_decoration_data?.asset
  const color = user.accent_color
  const plate = user.collectibles?.nameplate
  const bio = typeof user.bio === 'string' ? user.bio.trim().slice(0, 800) : ''
  return {
    title, image,
    ...(bio && { description: bio }),
    meta: {
      domain: 'discord.com', author: title, handle,
      discord: {
        id, created: new Date(timestamp).toISOString(),
        badges: Object.entries(flags).filter(([bit]) => (user.public_flags ?? 0) & (1 << Number(bit))).map(([, name]) => name),
        ...(user.bot && { bot: true }),
        ...(user.system && { system: true }),
        ...(asset(user.banner) && { banner: `${cdn}/banners/${id}/${user.banner}.${user.banner.startsWith('a_') ? 'gif' : 'png'}?size=1024` }),
        ...(typeof color === 'number' && Number.isInteger(color) && color >= 0 && color <= 0xffffff &&
          { accent: '#' + color.toString(16).padStart(6, '0') }),
        ...(asset(decoration) && { decoration: `${cdn}/avatar-decoration-presets/${decoration}.png?size=160` }),
        ...(guild?.identity_enabled && typeof guild.tag === 'string' && {
          tag: guild.tag,
          ...(asset(guild.badge) && guild.identity_guild_id && /^\d+$/.test(guild.identity_guild_id) &&
            { guildBadge: `${cdn}/clan-badges/${guild.identity_guild_id}/${guild.badge}.png` }),
        }),
        ...(typeof plate?.label === 'string' && plate.label && { nameplate: plate.label }),
        ...(typeof plate?.palette === 'string' && { palette: plate.palette }),
      },
    },
  }
}

export async function fetchDiscordProfile(id: string, signal: AbortSignal, resolved?: DiscordUser): Promise<PreviewMetadata> {
  const fallback = { title: `Discord user · ${id}`, meta: { domain: 'discord.com' } }
  if (!/^[1-9]\d{0,19}$/.test(id)) return fallback
  const { botToken } = getDiscordConfig()
  if (botToken || process.env.DISCORD_PUBLIC_LOOKUP !== 'false') {
    const url = botToken ? `https://discord.com/api/v10/users/${id}` : `https://japi.rest/discord/v1/user/${id}`
    try {
      const res = await fetch(url, {
        ...(botToken && { headers: { Authorization: `Bot ${botToken}` } }),
        redirect: 'error', signal,
      })
      if (res.ok) {
        const json = await res.json()
        const user: DiscordUser = botToken ? json : json?.data
        if (user?.id === id && typeof user.username === 'string' && user.username.trim()) {
          return profileMetadata({ ...resolved, ...user }, id)
        }
      } else {
        await res.body?.cancel()
      }
    } catch {
      // A signed interaction can still supply a profile when lookup is unavailable.
    }
  }
  return resolved?.id === id && resolved.username ? profileMetadata(resolved, id) : fallback
}
