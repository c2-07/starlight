<script lang="ts">
  import type { DemoProps } from './catalog'
  import { Pause, Play, RotateCcw, RotateCw } from './icons'
  import sand from './art/sand.webp'

  let {id}: DemoProps = $props()
  let weight = $state(640)
  let space = $state(-4)
  let started = $state(false)
  let elapsed = $state(0)
  let inhale = $derived(elapsed < 4)
  let turned = $state(false)
  let index = $state(0)
  let review = $state(0)
  const deck = [
    ['Kerning','The spacing between a particular pair of letters.'],
    ['Leading','The distance from one line of type to the next.'],
    ['Tracking','Spacing adjusted across a group of letters.'],
  ]
  let finished = $derived(index === deck.length)
  $effect(() => {
    if (!started) return
    const timer = setInterval(() => elapsed = (elapsed + 1) % 10,1000)
    return () => clearInterval(timer)
  })
  function rate(again: boolean) {
    if (again) review++
    index++
    turned = false
  }
</script>

{#if id==='type'}
  <div class="scene specimen">
    <div class="line">Figtree<button aria-label="Reset type" onclick={() => { weight=640;space=-4 }}><RotateCcw size={17}/></button></div>
    <h3 style:font-weight={weight} style:letter-spacing={space/100+'em'}>Aa</h3>
    <label>Weight <input aria-label="Font weight" type="range" min={300} max={900} step={10} bind:value={weight}/><span>{weight}</span></label>
    <label>Spacing <input aria-label="Letter spacing" type="range" min={-10} max={28} bind:value={space}/><span>{space}%</span></label>
  </div>
{:else if id==='breath'}
  <div class={['scene breathe',{started}]}>
    <div class="flower">{#each Array(8) as _,i}<i style:--r={i*45+'deg'}></i>{/each}</div>
    <div class="cue">
      <h3>{!started ? 'Breathe' : inhale ? 'Inhale' : 'Exhale'}</h3>
      <button aria-label={started ? 'Pause breathing' : 'Start breathing'} onclick={() => started=!started}>
        {#if started}<Pause size={15}/>{(inhale ? 4 : 10)-elapsed}s{:else}<Play size={15}/>{elapsed ? 'Resume' : 'Start'}{/if}
      </button>
    </div>
  </div>
{:else if id==='study'}
  <div class="scene deck">
    <div class="line">Design terms <span>{finished ? 'Done' : (index+1)+' / 3'}</span></div>
    {#if finished}
      <h3>{review} to review</h3>
      <button class="pill solid" onclick={() => {index=0;review=0}}>Study again</button>
    {:else}
      {#key index}
        <button class={['term',{turned}]} aria-label="Flip definition" aria-pressed={turned} onclick={() => turned=!turned}>
          <span aria-hidden={turned}>{deck[index][0]}</span><span aria-hidden={!turned}>{deck[index][1]}</span>
        </button>
      {/key}
      <div class="ratings">
        {#if turned}
          <button onclick={() => rate(true)}>Review</button><button onclick={() => rate(false)}>Got it</button>
        {:else}
          <button onclick={() => turned=true}><RotateCw size={17}/>Show answer</button>
        {/if}
      </div>
    {/if}
  </div>
{:else}
  <div class="scene novel">
    <button class={['book',{turned}]} aria-label="Open book" aria-expanded={turned} onclick={() => turned = !turned}>
      <span class="page" aria-hidden={!turned}><b>Chapter one</b>By noon, all the red dust in the valley had found its way into our car. Even the map had changed color.</span>
      <span class="jacket" aria-hidden={turned}>
        <img class="photo" src={sand} alt=""/>
        <strong>West<br/>of Here</strong>
        <small>Lea Navarro</small>
      </span>
    </button>
    <button class="read" onclick={() => turned=!turned}>{turned ? 'Close book' : 'Read excerpt'} <RotateCw size={16}/></button>
  </div>
{/if}
<style>
  .specimen { background:#ff7142; color:#30160e; padding:5cqw 7cqw; }
  .specimen .line { font-size:5cqw; font-weight:600; }
  .specimen button { height:10cqw; width:10cqw; border:1px solid #34160866; border-radius:50%; }
  .specimen h3 { font-size:40cqw; text-align:center; line-height:1.23; margin:0 auto 4cqw; transition:transform var(--move),font-weight .12s,letter-spacing .12s; }
  :global(.open) .specimen h3 { transform:translateY(-2cqw); }
  .specimen label { display:grid; grid-template-columns:24% 55% 17%; align-items:center; gap:2%; font-size:4.3cqw; height:11cqw; pointer-events:auto; }
  .specimen input { width:100%; cursor:ew-resize; accent-color:#32170a; }
  .specimen span { text-align:right; }
  .breathe { background:radial-gradient(circle,#caece3,#b1dbd5); display:grid; place-items:center; color:#133934; }
  .flower { position:absolute; inset:0; transition:transform var(--slow); }
  :global(.open) .flower { transform:rotate(22.5deg); }
  .flower i { position:absolute; width:44cqw; height:44cqw; inset:28cqw; background:linear-gradient(185deg,#238f8680,#032d2b66); border-radius:50%; animation:breath 10s ease-in-out infinite paused; transform:rotate(var(--r)) translateY(-17cqw); }
  .started i { animation-play-state:running; }
  @keyframes breath {
    0%,100% { transform:rotate(var(--r)) translateY(-17cqw); }
    40% { transform:rotate(var(--r)) translateY(-25cqw) scale(1.1); }
  }
  .cue { z-index:1; display:grid; justify-items:center; gap:2cqw; color:white; }
  .cue h3 { font-weight:500; font-size:7.5cqw; letter-spacing:-.04em; }
  .cue button { background:#103736ad; border:1px solid #fff5; width:30cqw; height:11cqw; font-size:4.3cqw; border-radius:30px; }
  .deck { background:#dee3fa; padding:6cqw 7cqw; text-align:center; color:#242242; perspective:700px; }
  .deck .line { font-size:4.7cqw; }
  .deck h3 { margin:15cqw auto; font-size:10cqw; }
  .deck .term { display:block; width:100%; position:relative; margin:6cqw auto; height:53cqw; transform-style:preserve-3d; transition:transform .62s cubic-bezier(.25,1.32,.4,1); }
  .term span { position:absolute; inset:0; backface-visibility:hidden; background:white; border-radius:5cqw; display:grid; place-items:center; padding:6cqw; box-shadow:0 2cqw 4cqw #23336415; font-size:9cqw; font-weight:610; transition:box-shadow var(--move); }
  :global(.open) .term span { box-shadow:0 4cqw 6cqw #23336434; }
  .deck .term.turned, .term span+span { transform:rotateY(180deg); }
  .term span+span { font-size:5.1cqw; font-weight:510; }
  .ratings { display:flex; gap:2cqw; }
  .ratings button { flex:1; height:13cqw; background:#282457; border-radius:4cqw; color:white; }
  .ratings button:not(:last-child) { background:white; color:#282457; }
  .novel { background:#e4dacf; perspective:720px; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:5cqw; }
  .novel .book { width:60%; height:73%; position:relative; transform-style:preserve-3d; box-shadow:1cqw 1.5cqw #fff9ef,2cqw 2cqw 1px #d7c9bb,4cqw 5cqw 7cqw #5e43344d; transition:transform var(--slow); }
  .novel .book.turned { transform:translateX(9cqw) rotateY(-7deg); }
  .page,.jacket { position:absolute; inset:0; text-align:left; border-radius:1cqw; overflow:hidden; }
  .page { background:#fffaef; color:#4d4032; padding:6cqw; font-size:4.7cqw; line-height:1.33; box-shadow:inset 3cqw 0 6cqw #4d40321a; }
  .page b { display:block; margin-bottom:3cqw; font-size:5cqw; }
  .jacket { transform-origin:left; transition:transform .7s var(--ease); background:#74321b; backface-visibility:hidden; }
  .jacket img { opacity:.83; }
  .jacket::after { content:''; position:absolute; inset:0; background:linear-gradient(90deg,#0005,transparent 4%,#0002 6%,transparent 8%); }
  .jacket strong,.jacket small { position:absolute; left:6cqw; color:#fff8e7; }
  .jacket strong { top:5cqw; font-size:13cqw; letter-spacing:-.065em; font-weight:600; line-height:.9; }
  .jacket small { bottom:4cqw; font-size:4.6cqw; }
  :global(.open) .book:not(.turned) .jacket { transform:rotateY(-26deg); }
  .turned .jacket { transform:rotateY(-110deg); }
  .read { height:10cqw; }
</style>
