<img width="3148" height="2054" alt="image" src="https://github.com/user-attachments/assets/f89c0ba4-df9a-422b-a382-ff20e9a6bb87" /># Starlight

Starlight is a personal library of YouTube, Instagram, GitHub, Notion and Medium links. It uses Svelte 5, Motion for JavaScript, SvelteKit's Node adapter and browser local storage.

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

- Click **+** or paste a URL outside a text field to add a pin. Only the link is required. Add a title, note, comma-separated tags or several collections under **Add details**. Inbox shows pins without collections.
- Click a card for its details. Use the expand icon or press Space on a focused card to view the cover. Arrow keys step through the current results. Escape closes the preview. Follow the source link to view the original.
- Search with **⌘ K** or **Ctrl K** within the current view. The filter button narrows results by source, type, tag and save date. Related pins use shared tags and collections.
- Use **…** to switch between Cards, List, Timeline and Canvas. In Canvas, drag a grip or focus it and press the arrow keys. Positions and view preferences persist locally.
- GitHub pins render as **Overview** cards showing repository details (owner, avatar, description, language, stars and forks).
- Select with the circles, ⌘/Ctrl-click or Shift-click. The toolbar can add tags or collections, favorite pins, export a selection or move it to Trash. Restore pins from Trash or permanently delete them there.
- **Settings** exports the library as JSON and can remove all example pins. The starter library links to individual videos, Instagram posts and reels, repositories, articles and Notion templates.

## Data and previews

Use the same browser profile, hostname and port to access the same local library (`starlight.v1`). New libraries start with 28 examples. Libraries with older examples get a one-time replacement, keeping personal saves, notes and collections. Libraries that already removed all examples stay as they are. Clearing site data removes saves. There is no account or cloud sync.

Saving writes to browser storage before requesting public metadata via `POST /api/preview`. The server uses YouTube oEmbed for videos, crawler User-Agent metadata fetching (with optional `INSTAGRAM_OEMBED_TOKEN` support) and canonical URL normalization for Instagram posts and reels, and `parse5` header parsing for other links. It follows redirects only within a supported source. For public GitHub repositories, it also requests the language, stars and forks from GitHub’s API. These counts are snapshots. Rate limits, private pages and missing images may limit the available previews. External thumbnail hosts receive image requests. Exported JSON contains links and metadata, not copies of media.

## Instagram DM capture (Instagram API with Instagram Login)

Starlight integrates with the **Instagram API with Instagram Login** (no Facebook Page required) using the `instagram_business_basic` and `instagram_business_manage_messages` scopes so posts and reels sent via DM — including self-messages (`is_self: true`) — are added to your library automatically:

1. Copy `.env.example` to `.env` and set `INSTAGRAM_APP_ID`, `INSTAGRAM_APP_SECRET`, and `INSTAGRAM_WEBHOOK_VERIFY_TOKEN` from **App Dashboard → Instagram → API setup with Instagram login**.
2. Add `<your-origin>/api/instagram/callback` as an OAuth redirect URI and `<your-origin>/api/instagram/webhook` as your Meta Webhooks callback URL (subscribed to `messages`).
3. Open **Settings → Instagram DM capture** and click **Connect with Instagram Login**. Starlight exchanges the OAuth code for a 60-day long-lived Instagram User access token, subscribes your account to `messages` webhooks, and listens in real time over `/api/instagram/stream`.
4. You can also pull recent DMs on demand with **Sync recent DMs** (Conversations API) or run a local dry run with **Test DM capture locally**.

## Assets

`static/pins/` contains small local previews from the sources linked in [examples.ts](src/lib/examples.ts): YouTube thumbnails, Instagram and GitHub share images, GitHub avatars, Notion template screenshots and Medium article images from the authors’ feeds. This keeps the starter pins viewable when signed image URLs expire. The images belong to their respective creators. Replace them or confirm distribution rights before publishing. Older local covers, including the supplied reference crops and [Unsplash photos](https://unsplash.com/license), remain for compatibility with personal saves. Instrument Sans is included under the [SIL Open Font License](static/OFL.txt). Icons are from [Lucide](static/lucide-license.txt) and [Simple Icons](https://simpleicons.org/).
