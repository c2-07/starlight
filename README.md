# Starlight
Starlight is a personal library supporting 20 sources — YouTube, Instagram, GitHub, Notion, Medium, X, Bluesky, Reddit, Hacker News, Substack, Spotify, Figma, Dribbble, Pinterest, Letterboxd, Goodreads, arXiv, npm, Discord, and universal Web links. It uses Svelte 5, Motion for JavaScript, SvelteKit's Node adapter, browser local storage, and optional local server persistence.

<img width="3148" height="2054" alt="image" src="https://github.com/user-attachments/assets/d7dade45-bcb4-4f7b-acfa-8ca6ca374ebd" />

## Interactive card gallery

Visit `/cards` for Cardfolio, an independent gallery of 54 interactive designs in 35 categories. Choose **New** for the 30 additions or filter by category and shape. Hover over or tap a card to try it. Select its caption for layout and motion notes. The examples use local sample data. Bookmarks and theme preferences use separate `cardfolio.*` storage keys.

Run `node scripts/export-cards.mjs` to create `dist/Cardfolio.html` with the font, artwork, audio and code embedded. It opens directly in a browser. After generating that file and running `npm run build`, run `node test/cards-browser.ts` to check both versions in isolated Chrome. See [gallery asset credits](src/routes/cards/art/credits.md).

## Local development

This checkout was initialized with `develop web`. The included Nix flake targets Apple Silicon and provides Node.js 22 and npm. Run these one-off checks from the project directory:

```sh
nix develop -c npm ci
nix develop -c npm test
nix develop -c npm run check
nix develop -c npm run build
nix develop -c npm run test:browser
```

The last step uses installed Google Chrome with an isolated profile. It reads the production build, intercepts requests and supplies test metadata. It does not open a port, start a watcher or use your saved library.

**For agents:** Ask before starting a server. The previous React dev server overheated this Mac. When authorized, use `nix develop -c npm run dev` in the foreground and stop with Ctrl+C. Vite binds to `http://127.0.0.1:5173`. The web `.envrc` avoids source symlinks under `.direnv`. Polling and symlink traversal are disabled, caches and build outputs are excluded, and dependency discovery starts at the page component. Check idle CPU and hot reload before leaving the server running.

## Using the library

- Open the Command Center with **⌘ K** / **Ctrl K** (or press **N**, or paste a URL outside a text field) to save any public link. Add a title, note, comma-separated tags or collections under **Add details**. Inbox shows pins without collections.
- Click a card for its details. Use the expand icon or press Space on a focused card to view the cover. Arrow keys step through the current results. Escape closes the preview. Follow the source link to view the original.
- Filter by source, type, tag and save date from the top bar. Search matches titles, notes, tags, collections, and structured metadata (author, handle, subreddit, and domain). Related pins use shared tags and collections.
- Use **…** or the view switcher to toggle between Cards, List, Timeline and Canvas. In Canvas, drag a grip or focus it and press the arrow keys. Positions and view preferences persist locally.
- Select with the circles, ⌘/Ctrl-click or Shift-click. The dock morphs into a selection bar to add tags or collections, favorite pins, export a selection or move it to Trash. Restore pins from Trash or permanently delete them there.

## Supported sources & rich structured cards

Starlight recognizes 19 dedicated platforms and falls back to **Web** for any public `http(s)` URL (blocking localhost, private IPs, and non-public hostnames with SSRF guards).

- **Rich structured cards** render automatically for image-less items from **GitHub** (repository overview), **Hacker News**, **X**, **Bluesky**, **arXiv**, **npm**, **Reddit**, and **Discord**, displaying source-specific metadata such as points, comments, likes, authors, versions, weekly downloads, or server member counts.
- **Spotify** links (tracks, albums, playlists, episodes) include an inline Spotify embed preview inside the inspector and preview modal.

## Capture channels

Open **Settings → Integrations** to configure automatic capture channels. Incoming links stream into the library in real time over `/api/capture/stream` and `/api/capture/inbox`:

- **Instagram DM**: Connects via the **Instagram API with Instagram Login** (`instagram_business_basic`, `instagram_business_manage_messages`) so shared posts and reels — including self-messages (`is_self: true`) — are captured automatically via `/api/instagram/webhook` or pulled on demand with **Sync DMs**. Configure `INSTAGRAM_APP_ID`, `INSTAGRAM_APP_SECRET`, and `INSTAGRAM_WEBHOOK_VERIFY_TOKEN` in `.env` (or in-app under **Settings → Integrations → Instagram**).
- **Telegram Bot**: Connect a `@BotFather` token, optionally restrict `allowedChatIds`, and capture links + `#tags` + notes via `/api/telegram/webhook` (`X-Telegram-Bot-Api-Secret-Token`) or on-demand polling (`getUpdates`).
- **Discord profiles** — Paste `https://discord.com/users/<id>` to save a profile. Starlight automatically fetches public profile details, including the avatar, banner, badges and account creation date. It uses Discord directly with a configured bot token. Otherwise it sends only the Discord user ID to [JAPI](https://docs.japi.rest/). Set `DISCORD_PUBLIC_LOOKUP=false` to disable JAPI. Register a Discord User command (type 2) to save profiles directly from the user context menu without a bot token.
- **Discord**: Verify signed Interactions (`/api/discord/interactions` with Ed25519) for the `/save` slash command and message or user context menus, or sync watched Discord channels into target collections with snowflake pagination.
- **Universal Capture API, Bookmarklet & Apple Shortcut**: Send `POST /api/capture` (CORS-enabled) with `Authorization: Bearer <token>` from scripts, Apple Shortcuts, or the one-click Bookmarklet in **Settings → Integrations → Capture API**.
- **Browser Extension**: Load the zero-build Manifest V3 extension in [extension/](extension/README.md) unpacked in Chrome, Arc, Brave, or Edge to clip tabs, selections, and context-menu links.

## Account syncs & bookmarks import

- **Account syncs** (`POST /api/sync` or **Settings → Integrations → Sync**): Import **GitHub Stars** (username or PAT), **Reddit Saved** (private `.json`/`.rss` feed URL or OAuth), and **YouTube Playlists** (zero-key Atom RSS fallback or Data API v3).
- **Export & Import** (**Settings → Data & Shortcuts**): Export your library as JSON, or import a Starlight JSON backup or browser **Netscape Bookmarks HTML** export (preserving folder names as collections and `ADD_DATE` timestamps).

## Data, thumbnails & server persistence

New libraries start in browser storage (`starlight.v1`) with 28 starter examples across the five core sources. Libraries with older examples get a one-time upgrade while keeping personal saves, notes, and collections.

- **Metadata previews** (`POST /api/preview`): Uses source APIs/oEmbed (`fxtwitter`, Bluesky public API, Hacker News Firebase, Spotify/Figma/YouTube oEmbed, arXiv Atom, npm registry/downloads, Reddit JSON, Discord invites and user profiles) and SSRF-checked `parse5` HTML parsing for general web pages.
- **Local thumbnail caching** (`/api/media/cache` & `/api/media/[file]`): Optionally downloads remote thumbnails (up to 5 MiB, raster images only) to `.starlight/media` so pins stay viewable even after signed CDN URLs (such as Meta `oe=` links) expire.
- **Server library persistence** (`/api/library`): Optionally mirrors your library to `.starlight/library.json` on the local Starlight server, and lets background webhooks append captured pins even when no browser tab is open.

## Assets

`static/pins/` contains small local previews from the sources linked in [examples.ts](src/lib/examples.ts): YouTube thumbnails, Instagram and GitHub share images, GitHub avatars, Notion template screenshots and Medium article images from the authors’ feeds. This keeps the starter pins viewable when signed image URLs expire. The images belong to their respective creators. Replace them or confirm distribution rights before publishing. Older local covers, including the supplied reference crops and [Unsplash photos](https://unsplash.com/license), remain for compatibility with personal saves. Instrument Sans is included under the [SIL Open Font License](static/OFL.txt). Icons are from [Lucide](static/lucide-license.txt) and [Simple Icons](https://simpleicons.org/).
