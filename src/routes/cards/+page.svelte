<script lang="ts">
  import { onMount, tick } from 'svelte'
  import { flip } from 'svelte/animate'
  import { ArrowUp, BookOpen, Bookmark, ChevronDown, ChevronLeft, ChevronRight, Maximize2, Moon, MousePointer2, Search, Shuffle, Sun, X } from './icons'
  import { cards, principles, isNew, shapeOf, type Card, type Category, type Shape } from './catalog'
  import { additions, collections, shapes } from './additions'
  import Sample from './Sample.svelte'
  import './gallery.css'

  let saved = $state<string[]>([])
  let onlySaved = $state(false)
  let dark = $state(false)
  let category = $state<Category | 'All cards' | 'New'>('All cards')
  let shape = $state<Shape | ''>('')
  let picker: HTMLDialogElement
  let byCategory = $derived(category !== 'All cards' && category !== 'New')
  let query = $state('')
  let preview = $state(false)
  let order = $state.raw<readonly Card[]>(cards)
  let results = $derived(order.filter((item) =>
    (!onlySaved || saved.includes(item.id)) &&
    (category === 'All cards' || (category === 'New' ? isNew(item) : item.category === category)) &&
    (!shape || shapeOf(item) === shape) &&
    [item.name, item.category, item.effect, shapeOf(item)].join(' ').toLowerCase().includes(query.trim().toLowerCase()),
  ))
  let search: HTMLInputElement
  let modal: HTMLDialogElement
  let selected = $state.raw<Card | null>(null)
  let demoHover = $state(false)
  let opener: HTMLElement
  let savedButton: HTMLButtonElement
  let storageWarning = $state(false)

  onMount(() => {
    try {
      const ids: unknown = JSON.parse(localStorage.getItem('cardfolio.saved') || '[]')
      if (Array.isArray(ids)) saved = cards.filter(card => ids.includes(card.id)).map(card => card.id)
      dark = localStorage.getItem('cardfolio.theme') === 'dark'
    } catch { /* The examples also work without storage. */ }
  })

  function store(key: string, value: string) {
    try { localStorage.setItem('cardfolio.' + key, value) }
    catch { storageWarning = true }
  }
  function save(id: string) {
    const index = results.findIndex(card => card.id === id)
    saved = saved.includes(id) ? saved.filter(item => item !== id) : [...saved, id]
    store('saved', JSON.stringify(saved))
    if (!onlySaved) return
    if (!modal.open) savedButton.focus({ preventScroll: true })
    else if (!results.length) modal.close()
    else {
      selected = results[Math.min(index, results.length - 1)]
      demoHover = false
    }
  }
  function reset(showSaved = false) {
    onlySaved = showSaved
    category = 'All cards'
    shape = ''
    query = ''
    order = cards
  }
  function shuffle() {
    const shuffled = [...order]
    for (let i = shuffled.length - 1; i > 0; i--) {
      const index = Math.floor(Math.random() * (i + 1))
      ;[shuffled[i], shuffled[index]] = [shuffled[index], shuffled[i]]
    }
    if (results[0] === shuffled.find(card => results.includes(card))) {
      const i = shuffled.indexOf(results[0]), j = shuffled.indexOf(results[1])
      ;[shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]
    }
    order = shuffled
  }

  async function inspect(event: MouseEvent, card: Card | null) {
    opener = event.currentTarget as HTMLElement
    document.querySelectorAll<HTMLAudioElement>('.cardfolio audio').forEach(audio => audio.pause())
    selected = card
    demoHover = false
    await tick()
    modal.showModal()
  }
  function step(direction: number) {
    if (!selected) return
    selected = results[(results.indexOf(selected) + direction + results.length) % results.length]
    demoHover = false
  }
  function shortcuts(event: KeyboardEvent) {
    if (modal.open || picker.open || event.altKey || event.ctrlKey || event.metaKey) return
    if (event.key === '/' && document.activeElement !== search) {
      event.preventDefault()
      search.focus()
    }
  }
</script>

<svelte:head>
  <title>Cardfolio — Interactive card gallery</title>
  <meta name="description" content={'Try ' + cards.length + ' interactive card designs and explore the layout and motion choices behind each one.'} />
</svelte:head>

<svelte:window onkeydown={shortcuts} />

<div class={["cardfolio", { dark }]}>
  <header>
    <div class="wrap">
      <button class="wordmark" onclick={() => reset()} aria-label="Cardfolio, show all cards">
        <svg viewBox="0 0 38 36" width="35" height="35" fill="currentColor" aria-hidden="true">
          <rect x="4" y="6.5" width="19" height="26" rx="4" transform="rotate(-23 13.5 19.5)" />
          <rect x="10" y="4" width="19" height="27" rx="4" stroke="var(--page)" stroke-width="2" />
          <rect x="15" y="6" width="19" height="27" rx="4" transform="rotate(19 24.5 19.5)" stroke="var(--page)" stroke-width="2" />
        </svg>
        Cardfolio
      </button>
      <nav aria-label="Gallery">
        <button onclick={e => inspect(e, null)} aria-label="Design guide"><BookOpen size={18} /><span>Design guide</span></button>
        <button bind:this={savedButton} aria-label="Saved cards" aria-pressed={onlySaved} onclick={() => reset(!onlySaved)}>
          <Bookmark size={18} fill={onlySaved ? 'currentColor' : 'none'} /><span>Saved</span>
          {#if saved.length}<b>{saved.length}</b>{/if}
        </button>
        <i></i>
        <button aria-label={dark ? 'Light mode' : 'Dark mode'} onclick={() => { dark = !dark; store('theme', dark ? 'dark' : 'light') }}>
          {#if dark}<Sun size={20} />{:else}<Moon size={19} />{/if}
        </button>
      </nav>
    </div>
  </header>

  <main class="wrap">
    <div class="intro">
      <div>
        <h1>{onlySaved ? 'Saved cards' : 'Card gallery'}</h1>
        <p>{onlySaved ? 'Your bookmarked designs on this device.' : 'Hover or tap to explore layouts, animations, and menus.'}</p>
      </div>
      <div class="search">
        <Search size={18} />
        <input type="text" inputmode="search" placeholder="Search cards..." aria-label="Search cards" bind:this={search} bind:value={query}
          onkeydown={e => { if (e.key === 'Escape') query = '' }} />
        {#if query}<button aria-label="Clear search" onclick={() => {query = ''; search.focus()}}><X size={17} /></button>{:else}<kbd>/</kbd>{/if}
      </div>
    </div>
    <div class="toolbar">
      <div class="filters" role="group" aria-label="Card category">
        <button aria-pressed={category === 'All cards'} onclick={() => {category = 'All cards'; shape = ''}}>
          All cards<span>{onlySaved ? saved.length : cards.length}</span>
        </button>
        <button aria-pressed={category === 'New'} onclick={() => category = 'New'}>
          New<span>{onlySaved ? additions.filter(i => saved.includes(i.id)).length : additions.length}</span>
        </button>
        <button aria-haspopup="dialog" aria-pressed={byCategory} onclick={() => picker.showModal()}>
          {byCategory ? category : 'Categories'}<ChevronDown size={15}/>
        </button>
        <label class={['shape', {chosen: !!shape}]}>
          {shape || 'Shape'}<ChevronDown size={15}/>
          <select aria-label="Card shape" bind:value={shape}>
            <option value="">All shapes</option>
            {#each shapes as value}<option>{value}</option>{/each}
          </select>
        </label>
      </div>
      <div class="view-controls">
        <button role="switch" aria-checked={preview} onclick={() => preview = !preview}>Show hover states<i></i></button>
        <button title="Shuffle cards" aria-label="Shuffle cards" disabled={results.length < 2} onclick={shuffle}><Shuffle size={17} /></button>
      </div>
    </div>
    {#if storageWarning}<p role="status">Storage is unavailable. Preferences will last for this visit only.</p>{/if}
    <div class="sr" aria-live="polite">{results.length} cards</div>
    <div class="collection">
      {#each results as card (card.id)}
        <article aria-label={card.name} data-shape={shapeOf(card)} animate:flip={{ duration: () => matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 350 }}>
          <Sample {card} force={preview} />
          <div class="caption">
            <button class="notes" title="View design notes" aria-label={'Design notes for ' + card.name} onclick={e => inspect(e, card)}>
              <span><strong>{card.name}</strong><small>{card.effect}</small></span>
              <Maximize2 size={15} />
            </button>
            {@render bookmark(card)}
          </div>
        </article>
      {:else}
        <div class="empty">
          {#if onlySaved && !saved.length}
            <Bookmark size={32} /><h2>No saved cards yet</h2><p>Select the bookmark below a card to keep it here.</p>
          {:else}
            <Search size={32} /><h2>No matching cards</h2><p>Try a different category or search term.</p>
          {/if}
          <button onclick={() => reset()}>Show all cards</button>
        </div>
      {/each}
    </div>
    {#if results.length > 4}
      <footer>
        <span>{results.length} interactive examples</span>
        <button onclick={() => { window.scrollTo(0, 0); search.focus({ preventScroll: true }) }}>Back to top <ArrowUp size={16} /></button>
      </footer>
    {/if}
  </main>

  {#snippet bookmark(card: Card)}
    <button class="bookmark" aria-label={'Save ' + card.name} aria-pressed={saved.includes(card.id)}
      title={saved.includes(card.id) ? 'Remove from saved' : 'Save card'} onclick={() => save(card.id)}>
      <Bookmark size={19} fill={saved.includes(card.id) ? 'currentColor' : 'none'} />
    </button>
  {/snippet}

  <dialog class="picker" bind:this={picker} aria-labelledby="categories-title" onclick={e => { if (e.target === picker) picker.close() }}>
    <div class="sheet">
      <button class="close" aria-label="Close categories" onclick={() => picker.close()}><X size={20}/></button>
      <h2 id="categories-title">Categories</h2>
      <div class="groups">
        {#each Object.entries(collections) as [title, labels]}
          <section>
            <h3>{title}</h3>
            {#each labels as label}
              <button aria-pressed={category === label} onclick={() => {
                category = label
                shape = ''
                query = ''
                picker.close()
              }}>{label}</button>
            {/each}
          </section>
        {/each}
      </div>
    </div>
  </dialog>

  <dialog bind:this={modal} aria-labelledby="dialog-title"
    onclose={() => { selected = null; (opener?.isConnected ? opener : savedButton).focus({ preventScroll: true }) }}
    onclick={e => { if (e.target === modal) modal.close() }}>
    <div class="sheet">
      <button class="close" aria-label="Close" onclick={() => modal.close()}><X size={21} /></button>
      {#if selected}
        {const current = $derived(selected)}
        <div class="inspector">
          {#key current.id}<Sample card={current} force={demoHover} />{/key}
          <div class="explain">
            <div class="stepper">
              <button aria-label="Previous card" disabled={results.length < 2} onclick={() => step(-1)}><ChevronLeft size={18} /></button>
              {results.indexOf(current) + 1} of {results.length}
              <button aria-label="Next card" disabled={results.length < 2} onclick={() => step(1)}><ChevronRight size={18} /></button>
            </div>
            <h2 id="dialog-title">{current.name}</h2>
            <h3>Layout</h3><p>{current.layout}</p>
            <h3>{current.effect}</h3><p>{current.motion}</p>
            <div class="detail-actions">
              <button aria-pressed={demoHover} onclick={() => demoHover = !demoHover}><MousePointer2 size={17} />{demoHover ? 'Release hover' : 'Hold hover'}</button>
              {@render bookmark(current)}
            </div>
          </div>
        </div>
      {:else}
        <div class="guide">
          <h2 id="dialog-title">Design guide</h2>
          {#each principles as [title, tip]}<h3>{title}</h3><p>{tip}</p>{/each}
          <small>Select any card’s name to see its design notes. All examples use sample data and local controls.</small>
        </div>
      {/if}
    </div>
  </dialog>
</div>
