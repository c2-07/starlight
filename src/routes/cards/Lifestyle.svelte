<script lang="ts">
  import { Check, ChevronDown, ChevronUp, Coffee, GitBranch, Heart, PawPrint, Star } from './icons'
  import type { DemoProps } from './catalog'
  import pup from './art/puppy.webp'
  import film from './art/film.webp'

  let {id,open,toggle}: DemoProps = $props()
  let stamps = $state(3)
  let liked = $state(false)
  let cast = $state(false)
  let branch = $state(0)
  let menu = $state(false)
  let branchButton = $state<HTMLButtonElement>()
  $effect(() => { if (!open) menu = false })
  let day = $state(97)
  const branches = ['main','feature/card','docs']
  let grid = $derived(Array.from({length:98},(_,i) => Math.max(0,Math.round(5*Math.sin((i+3)*61+branch*3.1)+3-branch))))
</script>

{#if id==='stamp'}
  <div class="scene club">
    <h3>Sunday<br/>Coffee Club</h3>
    <div class="stamps">
      {#each Array(6) as _,i}<div class={{filled:i<stamps}}>{#if i<stamps}<Coffee size="10cqw"/>{:else}{i+1}{/if}</div>{/each}
    </div>
    <p aria-live="polite">{stamps === 6 ? 'Free coffee unlocked!' : (6-stamps)+' more for a free coffee'}</p>
    <button class="pill" onclick={() => stamps=(stamps+1)%7}>{stamps===6 ? 'Redeem reward' : 'Add stamp'}</button>
  </div>
{:else if id==='pet'}
  <div class="scene pet">
    <img class="photo" alt="French bulldog wearing a yellow sweatshirt" src={pup}/>
    <button class="round" aria-label="Favorite Mochi" aria-pressed={liked} onclick={() => liked=!liked}><Heart size={19} fill={liked?'currentColor':'none'}/></button>
    <div class="bio">
      <button class="line" aria-label="Meet Mochi" aria-expanded={open} onclick={toggle}><span><strong>Mochi</strong>French bulldog · 2 years</span><PawPrint size="7cqw"/></button>
      <div class="traits" aria-hidden={!open}><span>Playful</span><span>Affectionate</span><span>Curious</span></div>
    </div>
  </div>
{:else if id==='movie'}
  <div class="scene movie">
    <img class="photo" src={film} alt="Golden light on a remote mountain valley"/>
    <div class="film-details">
      <button aria-expanded={open} aria-label="Film details" onclick={toggle}>
        <strong>Afterlight</strong>
        <span><Star size="1em" fill="#ffd373" color="#ffd373"/> 8.4 &nbsp;·&nbsp; Drama &nbsp;·&nbsp; 1h 42m <ChevronUp size="1.3em"/></span>
      </button>
      <div class="panel" inert={!open}>
        <button aria-pressed={!cast} onclick={() => cast=false}>Story</button>
        <button aria-pressed={cast} onclick={() => cast=true}>Cast</button>
        <p>{cast ? 'Ida Moore as Ada, Nico Hayes as Eli and Joy Park as June.' : 'Two siblings cross a flooded valley to recover the last reel of their father’s film.'}</p>
      </div>
    </div>
  </div>
{:else}
  <div class="scene repo">
    <div class="line"><GitBranch size="8cqw"/><span>Public</span></div>
    <h3>orbit-kit</h3><p>Motion tools for the web</p>
    <div class="heat">
      {#each grid as n,i}
        <i class={{here:day===i}} style:--shade={n/8} style:--delay={Math.floor(i/7)*20+'ms'}></i>
      {/each}
      <input type="range" aria-label="Contribution day" min="0" max="97" bind:value={day}
        onpointermove={e=>{
          if(e.pointerType!=='mouse')return
          const el=e.currentTarget
          const column=Math.max(0,Math.min(13,Math.floor(e.offsetX/el.clientWidth*14)))
          const row=Math.max(0,Math.min(6,Math.floor(e.offsetY/el.clientHeight*7)))
          day=column*7+row
        }}/>
    </div>
    <small>Day {day+1} · {grid[day]} commits</small>
    <button aria-label="Choose branch" bind:this={branchButton} aria-expanded={menu}
      onclick={() => { if (!open) toggle(); menu=!menu }}><GitBranch size="1.1em"/>{branches[branch]}<ChevronDown size={16}/></button>
    {#if menu}
      <div class="menu reveal">
        {#each branches as name,i}<button aria-pressed={branch===i} onclick={() => {branch=i; menu=false; branchButton?.focus()}}>{name}{#if branch===i}<Check size={16}/>{/if}</button>{/each}
      </div>
    {/if}
  </div>
{/if}

<style>
  .club { padding:8cqw; text-align:center; color:#512e23; background:#f8d7af; }
  .club h3 { font-size:9cqw; line-height:1; font-weight:770; letter-spacing:-.065em; transform:rotate(-3deg); }
  .stamps { display:grid; grid-template-columns:repeat(3,1fr); gap:3cqw; margin:6cqw 5cqw 4cqw; }
  .stamps div { border:1px dashed #542e2388; width:21cqw; height:21cqw; display:grid; place-items:center; border-radius:50%; color:#815e45; transition:background var(--fast); }
  .stamps .filled { color:#9f3c23; border:2px solid; box-shadow:inset 0 0 0 1cqw #f8d7af,inset 0 0 0 1.25cqw; transform:rotate(-12deg); }
  .filled :global(svg) { animation:stamp .35s var(--ease); }
  .stamps .filled:nth-child(even) { transform:rotate(14deg); }
  @keyframes stamp { from {opacity:0; transform:scale(2.2)} 65% {transform:scale(.8)} }
  :global(.open) .stamps .filled + div:not(.filled) { background:#fff6; }
  .club p { font-size:4.3cqw; }
  .club button { background:#512e23; color:#fff1df; margin-top:4cqw; }
  .pet { background:#087caa; }
  .scene.pet .photo { height:85%; object-position:center 30%; transition:transform var(--move); }
  .pet .round { position:absolute; top:5cqw; right:5cqw; background:white; }
  .pet [aria-pressed=true] { color:#dd4347; }
  .bio { position:absolute; top:71%; width:100%; padding:5cqw 7cqw 9cqw; border-radius:10cqw 10cqw 0 0; background:#ffdf69; transition:transform var(--move); }
  :global(.open) .bio { transform:translateY(-13cqw); }
  :global(.open) .pet img { transform:translateY(-5cqw) scale(1.09); }
  .bio button { text-align:left; width:100%; }
  .bio strong { display:block; font-size:8.8cqw; letter-spacing:-.045em; line-height:1.25; }
  .traits { display:flex; gap:2cqw; margin-top:5cqw; font-size:4cqw; transition:opacity var(--fast); }
  .traits[aria-hidden=true] { opacity:0; }
  .traits span { background:#fff8; padding:1.5cqw 2.8cqw; border-radius:20px; }
  .movie { color:#fff9ec; }
  .movie img { object-position:65% center; }
  .movie::before { content:''; position:absolute; inset:0; background:linear-gradient(transparent 22%,#1219146b 44%,#0f140ef5 93%); }
  .film-details { position:absolute; top:68%; width:100%; padding:0 6cqw; transition: transform .45s var(--ease); perspective:450px; }
  :global(.open) .film-details { transform:translateY(-39cqw); }
  .film-details > button { display:block; width:100%; text-align:left; }
  .film-details strong { font-size:14cqw; font-weight:530; letter-spacing:-.07em; }
  .film-details span { display:flex; align-items:center; gap:1cqw; }
  .film-details span :global(svg:last-child) { margin-left:auto; }
  .panel { transform-origin:top; transform:rotateX(-88deg); opacity:0; transition:transform var(--move),opacity var(--fast); margin-top:4cqw; }
  :global(.open) .panel { transform:none; opacity:1; }
  .panel button { padding:1.8cqw 4cqw; font-size:4.3cqw; border-radius:18px; }
  .panel [aria-pressed=true] { background:#fff3; }
  .panel p { margin-top:3cqw; font-size:4.6cqw; }
  .repo { padding:7cqw; color:#e8ecee; background:#172026; }
  .repo .line span { border:1px solid #46545c; padding:1cqw 3cqw; border-radius:20px; font-size:4cqw; }
  .repo h3 { font-size:8cqw; margin-top:4cqw; letter-spacing:-.04em; }
  .repo p,.repo small { color:#b4c1ca; }
  .heat { display:grid; grid-template-rows:repeat(7,1fr); grid-auto-flow:column; gap:1cqw; margin:6cqw 0 2cqw; position:relative; }
  .heat i { background:color-mix(in srgb,#63e694 calc(var(--shade)*100%),#313d44); border-radius:1.2px; aspect-ratio:1; transition:transform var(--fast) var(--delay), background var(--move); }
  .heat input { position:absolute; inset:0; width:100%; height:100%; opacity:0; cursor:crosshair; }
  .heat:focus-within { outline:2px solid #829aff; }
  .here { outline:1px solid #fff; }
  :global(.open) .heat i { transform:translateY(calc(-1.5cqw*var(--shade))); }
  .repo > button { position:absolute; bottom:6cqw; inset-inline:7cqw; padding:3cqw; border-radius:3cqw; background:#303c43; }
  .menu { position:absolute; bottom:21cqw; inset-inline:7cqw; padding:1.5cqw; border-radius:3cqw; background:#35444d; box-shadow:0 2px 16px #1116; }
  .menu button { width:100%; justify-content:space-between; padding:2cqw 3cqw; border-radius:2cqw; }
  .menu button:hover { background:#ffffff1c; }
</style>
