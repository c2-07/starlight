# Pinfolio

Starlight is the SvelteKit project for Pinfolio, a personal library of YouTube, Instagram, GitHub, Notion and Medium links. It uses Svelte 5, Motion for JavaScript, SvelteKit's Node adapter and browser local storage.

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
- Open or save a GitHub pin to choose **Overview** (repository details), **Social** (GitHub’s share image), **Avatar** (the owner’s picture) or **Poster** (project name on a colored background). The bottom bar saves the choice immediately. **Apply to all** sets the style for existing and future GitHub pins. Choose **GitHub** in the sidebar or **… → GitHub thumbnails** to reopen the bar for the whole library.
- Select with the circles, ⌘/Ctrl-click or Shift-click. The toolbar can add tags or collections, favorite pins, export a selection or move it to Trash. Restore pins from Trash or permanently delete them there.
- **Settings** exports the library as JSON and can remove all example pins. The starter library links to individual videos, Instagram posts and reels, repositories, articles and Notion templates.

## Data and previews

Use the same browser profile, hostname and port to access the same local library. On first use, the app copies an existing `pinfolio.v1` library at that origin to `starlight.v1`. The original is left intact. Subsequent edits stay separate. New libraries start with 28 examples. Libraries with older examples get a one-time replacement, keeping personal saves, notes and collections. Libraries that already removed all examples stay as they are. Clearing site data removes saves. There is no account or cloud sync.

Saving writes to browser storage before requesting public metadata via `POST /api/preview`. The server uses YouTube oEmbed for videos and parses page headers with `parse5` for other links. It follows redirects only within a supported source. For public GitHub repositories, it also requests the language, stars and forks from GitHub’s API. These counts are snapshots. Rate limits, private pages and missing images may limit the available previews. External thumbnail hosts receive image requests. Exported JSON contains links and metadata, not copies of media.

## Assets

`static/pins/` contains small local previews from the sources linked in [examples.js](src/lib/examples.js): YouTube thumbnails, Instagram and GitHub share images, GitHub avatars, Notion template screenshots and Medium article images from the authors’ feeds. This keeps the starter pins viewable when signed image URLs expire. The images belong to their respective creators. Replace them or confirm distribution rights before publishing. Older local covers, including the supplied reference crops and [Unsplash photos](https://unsplash.com/license), remain for compatibility with personal saves. Instrument Sans is included under the [SIL Open Font License](static/OFL.txt). Icons are from [Lucide](static/lucide-license.txt) and [Simple Icons](https://simpleicons.org/).
