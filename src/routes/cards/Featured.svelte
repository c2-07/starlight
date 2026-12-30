<script lang="ts">
  import { onDestroy } from 'svelte'
  import { ArrowUpRight, BadgeCheck, Bell, BellOff, Check, Clock, Copy, Ellipsis, Footprints, Heart, MapPin,
    Mountain, Pause, Play, Plus, RotateCcw, RotateCw, ShoppingBag } from './icons'
  import type { DemoProps } from './catalog'
  import { copyText } from './actions'
  import peaks from './art/peaks.webp'
  import shoe from './art/runner.webp'
  import cover from './art/bloom.svg'
  import audio from './art/slow-bloom.mp3'
  import avatar from './art/avatar.webp'
  import banner from './art/canvas.svg'

  let { id, open, toggle }: DemoProps = $props()
  let liked = $state(false)
  let size = $state(9)
  let bag = $state(false)
  let following = $state(false)
  let menu = $state(false)
  let more = $state<HTMLButtonElement>()
  let alerts = $state(false)
  let handle = $state('Copy handle')
  let player = $state<HTMLAudioElement>()
  let paused = $state(true)
  let progress = $state(0)
  let error = $state(false)
  const time = (seconds: number) => '0:' + String(Math.floor(seconds)).padStart(2, '0')

  $effect(() => {
    if (!open) menu = false
  })
  onDestroy(() => player?.pause())

  function dismissMenu(event: KeyboardEvent) {
    if (menu && event.key === 'Escape') {
      event.preventDefault()
      menu = false
      more?.focus({ preventScroll: true })
    }
  }

  async function play() {
    if (paused) {
      try { await player?.play() }
      catch { error = true }
    } else player?.pause()
  }
</script>

{#snippet like(label: string)}
  <button class={["heart round", { liked }]} aria-pressed={liked} aria-label={'Like ' + label} onclick={() => liked = !liked}>
    <Heart size="6.35cqw" />
  </button>
{/snippet}

{#if id === 'place'}
  <div class="scene destination">
    <img src={peaks} class="photo" alt="Sunlit green ridge between the rocky spires of the Dolomites" />
    {@render like('Dolomites')}
    <div class="destination-title">
      <h3>Dolomites</h3>
      <span><MapPin size="5cqw" />South Tyrol, Italy</span>
    </div>
    <div class="trail reveal" inert={!open}>
      <span><Footprints size={16}/> 8 km</span><span><Clock size={16} />3 hr</span><span><Mountain size={16}/>410 m</span>
    </div>
    <button class="round light expand" aria-expanded={open} aria-label="Trail details" onclick={toggle}><ArrowUpRight size="7.5cqw" /></button>
  </div>
{:else if id === 'shoe'}
  <div class="scene shop">
    <span class="new">New</span>
    {@render like('Aero Runner')}
    <div class="shadow"></div>
    <img src={shoe} alt="Tangerine trail running shoe with ivory laces" />
    <div class="sizes reveal" inert={!open}>
      <span>US</span>
      {#each [7, 8, 9, 10, 11] as option}
        <button aria-label={'US size ' + option} aria-pressed={size === option} onclick={() => {size = option; bag = false}}>{option}</button>
      {/each}
    </div>
    <div class="line price">
      <div><h3 class="heading">Aero Runner</h3><span aria-live="polite">{bag ? 'Size ' + size + ' in bag' : '$148.00'}</span></div>
      <button class="round solid" aria-label={bag ? 'Remove from bag' : open ? 'Add size ' + size + ' to bag' : 'Choose shoe size'}
        onclick={() => { if (!open && !bag) toggle(); else bag = !bag }}>
        {#if bag}<Check size="7cqw"/>{:else if open}<ShoppingBag size="6.3cqw"/>{:else}<Plus size="7cqw"/>{/if}
      </button>
    </div>
  </div>
{:else if id === 'record'}
  <div class={["scene music", { playing: !paused }]}>
    <audio src={audio} preload="none" bind:this={player} bind:paused bind:currentTime={progress} onended={() => progress = 0}></audio>
    <div class="album">
      <div class="disc"><div></div></div>
      <img src={cover} alt="Sun setting behind screen-printed mountain ridges" />
    </div>
    <div class="line song">
      <div><h3 class="heading">Slow Bloom</h3><span>{error ? 'Audio unavailable' : 'Mira Vale'}</span></div>
      {@render like('Slow Bloom')}
    </div>
    <input type="range" aria-label="Seek in Slow Bloom" aria-valuetext={time(progress)} min="0" max="24" step="0.1" bind:value={progress}
      style:--fill={progress / 24 * 100 + '%'} />
    <div class="line times"><span>{time(progress)}</span><span>0:24</span></div>
    <div class="controls">
      <button aria-label="Back 10 seconds" onclick={() => progress = Math.max(0, progress - 10)}><RotateCcw size="7.5cqw" /><span>10</span></button>
      <button class="round light" aria-label={paused ? 'Play Slow Bloom' : 'Pause Slow Bloom'} onclick={play}>
        {#if paused}<Play size="7.5cqw" fill="currentColor" />{:else}<Pause size="7cqw" fill="currentColor" />{/if}
      </button>
      <button aria-label="Forward 10 seconds" onclick={() => progress = Math.min(24, progress + 10)}><RotateCw size="7.5cqw" /><span>10</span></button>
    </div>
  </div>
{:else}
  <div class="scene profile">
    <img class="banner" src={banner} alt="" />
    <img class="avatar" src={avatar} alt="Yuna Park" />
    <h3 class="heading">Yuna Park <BadgeCheck size="6.5cqw" color="white" fill="#3288fa"/></h3>
    <span class="sub">Visual designer</span>
    <div class="stats">
      <div><b>128</b><span>Posts</span></div><div><b>14.2K</b><span>Followers</span></div><div><b>246</b><span>Following</span></div>
    </div>
    <div class="profile-actions">
      <button class={["solid pill", { following }]} aria-pressed={following} onclick={() => following = !following}>
        {#if following}<Check size={18} />Following{:else}<Plus size={18}/>Follow{/if}
      </button>
      <div class="profile-options" role="group" aria-label="Profile actions"
        onpointerenter={e => { if (e.pointerType !== 'touch') menu = true }}
        onpointerleave={e => { if (e.pointerType !== 'touch' && !e.currentTarget.querySelector(':focus-visible')) menu = false }}
        onfocusout={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) menu = false }}>
        <button bind:this={more} class="round more" aria-label="Profile options" aria-expanded={menu} onkeydown={dismissMenu} onclick={e => {
          if (!open) toggle()
          menu = e instanceof PointerEvent && e.pointerType === 'mouse' ? true : !menu
        }}><Ellipsis size={20} /></button>
        {#if menu}
          <div class="popup">
            <button onkeydown={dismissMenu} onclick={() => alerts = !alerts}>
              {#if alerts}<BellOff size={16}/>Mute updates{:else}<Bell size={16}/>Notify me{/if}
            </button>
            <button onkeydown={dismissMenu} onclick={async () => handle = await copyText('@yunapark')}><Copy size={16}/>{handle}</button>
          </div>
        {/if}
      </div>
    </div>
  </div>
{/if}

<style>
  .scene .heart { position: absolute; top: 5.5cqw; right: 5.5cqw; background: #ffffffcd; backdrop-filter: blur(8px); color: #19191c; }
  .scene .heart.liked { color: #e53955; }
  .heart:hover { transform: scale(1.08); }
  .destination { isolation: isolate; color: white; background: #304832; }
  .destination::before { position: absolute; inset: 0; content: ''; background: linear-gradient(transparent 37%, #070e0966 68%, #070e09cc); z-index: 0; }
  .destination .photo { position: absolute; inset: 0; z-index: -1; transition: transform .75s var(--ease); }
  :global(.open) .destination .photo { transform: scale(1.1); }
  .destination h3 { letter-spacing: -.045em; font-weight: 615; font-size: 10.4cqw; line-height: 1.08; margin-bottom: 2.1cqw; }
  .destination-title { position: absolute; bottom: 8cqw; left: 7.5cqw; transition: transform var(--move); }
  :global(.open) .destination-title { transform: translateY(-15cqw); }
  .destination span { display:flex; gap: 1.65cqw; align-items: center; font-size: 4.7cqw; }
  .scene.destination .expand { position: absolute; bottom: 8cqw; right: 7cqw; width: 14cqw; height: 14cqw; transition: transform var(--move); }
  :global(.open) .expand { transform: rotate(90deg); }
  .trail { position: absolute; left: 7.5cqw; bottom: 10cqw; display: flex; gap: 3.4cqw; }
  .trail span { font-size: 4.1cqw; gap: 1.4cqw; }

  .shop { background: linear-gradient(150deg, #f5f5f4, #eeefed 60%, #f5f5f4); }
  .new { display: inline-block; background: white; padding: 1.5cqw 4cqw; font-size: 4.2cqw; font-weight: 600; margin: 6.7cqw; border-radius: 38px; }
  .shop .heart { background: none; }
  .shop img { position: absolute; width: 88%; top: 17%; left: 6%; transition: transform .54s var(--ease); transform: rotate(-3deg); }
  .shadow { position: absolute; background: #41241036; border-radius: 50%; width: 63%; height: 5.2%; left: 12%; top: 66%; filter: blur(3cqw); transition: var(--move); }
  :global(.open) .shop img { transform: translateY(-8cqw) rotate(7deg) scale(.91); }
  :global(.open) .shadow { transform: translateY(-10cqw) scaleX(.68); opacity: .55; }
  .price { position: absolute; inset: auto 7cqw 7.5cqw; }
  .price span { display: inline-block; font-size: 5cqw; font-weight: 530; color: #56565d; margin-top: 1.2cqw; }
  .scene .price .round { width: 14cqw; height: 14cqw; }
  .sizes { position: absolute; bottom: 29cqw; inset-inline: 7cqw; display: flex; justify-content: space-between; align-items: center; }
  .sizes button { background: white; height: 11cqw; width: 13cqw; border-radius: 3cqw; }
  .sizes [aria-pressed=true] { color: white; background: #222; }

  .music { color: white; padding: 7.5cqw; background: radial-gradient(ellipse at 18% 0%,#533b34 0%,#292525 38%,#1b1b1e 78%); }
  .album { width: 72cqw; height: 49cqw; position: relative; margin: 0 auto 4.7cqw; }
  .album img { width: 49cqw; border-radius: 2cqw; position: relative; box-shadow: 1cqw 1.7cqw 4cqw #0006; transition: transform var(--move); }
  .disc { top: 1cqw; bottom: 1cqw; right: 0; position: absolute; width: 47cqw; border-radius: 50%; transition: transform var(--move);
    background: repeating-radial-gradient(circle,#ffffff14 0 .18cqw,transparent .29cqw .76cqw), conic-gradient(#090909,#242424 12%,#494949 16%,#0c0c0c 24%,#050505 33%,#363636 45%,#070707 50%,#222 62%,#494949 66%,#090909 74%,#090909 89%,#303030 95%,#090909);
    box-shadow: 0 1cqw 4cqw #0008, inset 0 0 0 1cqw #101010; }
  .disc div { width: 34%; height: 34%; position: absolute; inset: 33%; border-radius: 100%; background: radial-gradient(circle,#141313 0 8%,transparent 9%), linear-gradient(135deg,#df592c 50%,#f68c5c 50%); animation: spin 3.5s linear infinite paused; }
  .playing .disc div { animation-play-state: running; }
  @keyframes spin { to { transform: rotate(360deg); } }
  :global(.open) .disc, .playing .disc { transform: translateX(6cqw); }
  :global(.open) .album img, .playing img { transform: translateX(-5cqw); }
  .song span { display: block; color: #c2bdbd; margin-top: .7cqw; }
  .song .heart { color: white; position: static; background: none; margin-right: -2.4cqw; }
  .music input { display: block; width: 100%; appearance: none; height: 6cqw; margin: 2.5cqw 0 -.5cqw; cursor: pointer;
    background: linear-gradient(90deg, #fff var(--fill), #ffffff45 var(--fill)) center / 100% 3px no-repeat; }
  .music input::-webkit-slider-thumb { appearance: none; background: white; width: 3cqw; height: 3cqw; border-radius: 50%; }
  .music input::-moz-range-thumb { background: white; width: 3cqw; height: 3cqw; border: none; border-radius: 50%; }
  .times { font-variant-numeric: tabular-nums; color: #c6c5c7; font-size: 3.9cqw; font-weight: 450; }
  .controls { display: flex; align-items: center; justify-content: center; gap: 7cqw; margin-top: 1.5cqw; }
  .controls button { width: 12cqw; height: 12cqw; position: relative; }
  .controls button span { position: absolute; font-size: 2.8cqw; font-weight: 660; padding-top: 1cqw; }
  .scene .controls .round { width: 15cqw; height: 15cqw; }
  .controls :global(.lucide-play) { margin-left: .8cqw; }

  .profile { text-align: center; box-shadow: inset 0 0 0 1px #1111; border-radius: inherit; }
  .banner { width: 100%; height: 34cqw; object-fit: cover; }
  .avatar { margin: -16cqw auto 3cqw; width: 29cqw; border-radius: 50%; border: 1.4cqw solid white; position: relative; transition: transform var(--move); }
  :global(.open) .avatar { transform: translateY(-2cqw) scale(1.06); }
  .profile h3 { display:flex; align-items: center; justify-content: center; gap: 1cqw; margin-bottom: 1cqw; }
  .profile .sub { font-size: 4.7cqw; }
  .stats { display: grid; grid-template-columns: repeat(3,1fr); margin: 7cqw 6cqw 0; }
  .stats b { display: block; font-size: 5.3cqw; font-weight: 650; }
  .stats span { font-size: 4.35cqw; color: #696970; }
  .stats div + div { border-left: 1px solid #eee; }
  .profile-actions { position: absolute; bottom: 6.5cqw; inset-inline: 7cqw; display: flex; gap: 3cqw; }
  .profile-actions .pill { flex: 1; }
  .profile-actions .more, .profile-actions button.following { background: #f0f0f1; color: #161619; }
  .profile-options { position: relative; pointer-events: auto; }
  .profile .popup {
    position: absolute;
    bottom: 100%; right: 0;
    width: max-content;
    background: white;
    box-shadow: 0 6px 32px #18181e22, 0 0 0 1px #1111;
    padding: 5px;
    border-radius: 13px;
    animation: appear var(--fast);
  }
  .popup button { display: flex; width: 100%; border-radius: 9px; justify-content: flex-start; padding: 10px 14px; }
  .popup button:hover { background: #f2f2f3; }
</style>
