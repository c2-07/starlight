<script lang="ts">
  import { tick } from 'svelte'
  import type { DemoProps } from './catalog'
  import { Check, Lightbulb, Moon, Power, Sun, SunMedium, X } from './icons'
  import lamp from './art/light.webp'
  import wall from './art/painting.webp'
  import home from './art/home.webp'
  import woods from './art/scene.webp'
  import city from './art/temple.webp'
  import sea from './art/wave.webp'

  let { id, open, toggle }: DemoProps = $props()
  let level = $state(74)
  let power = $state(true)
  let brightness = $derived(power ? level/100 : 0)
  let frame = $state(0)
  let light = $state(true)
  let hour = $state(0)
  const times = [['Day',Sun],['Dusk',SunMedium],['Evening',Moon]] as const
  const frames = [['Oak','#bd895a'],['Black','#282421'],['Gold','#bc9640']]
  const prints = [['Woods',woods],['Kyoto',city],['Sea',sea]]
  let file = $state(-1)
  let previousFile: HTMLButtonElement
  let photo = $state<HTMLButtonElement>()
  async function showFile(index:number, trigger:HTMLButtonElement) {
    previousFile = trigger
    file = index
    await tick()
    photo?.focus({preventScroll:true})
  }
  async function closeFile() {
    file = -1
    await tick()
    previousFile.focus({preventScroll:true})
  }
  let table = $state(2)
  let booked = $state(false)
</script>

{#if id==='lamp'}
  <div class="scene lamp" style:--level={brightness}>
    <img class="photo" src={lamp} alt="Adjustable reading lamp"/>
    <div class="beam"></div>
    <div class="line"><strong>Reading light</strong><button aria-label="Lamp power" aria-pressed={power} class="round" onclick={() => power=!power}><Power size={19}/></button></div>
    <div class="dimmer">
      <div class="line"><span>Brightness</span><b>{power ? level+'%' : 'Off'}</b></div>
      <input aria-label="Lamp brightness" type="range" min={1} max={100} bind:value={level} oninput={() => power=true}/>
    </div>
  </div>
{:else if id==='frame'}
  <div class={['scene wall',{light}]} style:--wood={frames[frame][1]}>
    <div class="frame"><img class="photo" src={wall} alt="Dutch floral still life"/></div>
    <div class="line">
      {#each frames as [name],i}<button aria-pressed={frame===i} onclick={() => frame=i}>{name}</button>{/each}
      <button class="round" aria-label="Gallery spotlight" aria-pressed={light} onclick={() => light=!light}><Lightbulb size={18}/></button>
    </div>
  </div>
{:else if id==='interior'}
  <div class="scene room">
    <img class="photo" src={home} alt="Wood and glass lounge with a wall of windows"/>
    <div class="dusk" style:opacity={hour===1?1:0}></div><div class="night" style:opacity={hour===2?1:0}></div>
    <div class="options">
      {#each times as [time,Icon],i}<button aria-pressed={hour===i} onclick={() => hour=i}><Icon size="5cqw"/>{time}</button>{/each}
    </div>
  </div>
{:else if id==='folder'}
  <div class="scene folder">
    <h3 class="heading">Field studies</h3><span>3 images</span>
    <div class="case"></div>
    {#each prints as [name,img],i}
      <button class="sheet-file" inert={file!==-1} aria-label={'Preview '+name+' file'} style:--n={i-1} onclick={e => showFile(i,e.currentTarget)}><img src={img} class="photo" alt=""/></button>
    {/each}
    <button class="flap" inert={file!==-1} aria-expanded={open} aria-label="Open files" onclick={toggle}>{open ? 'Choose a photo' : 'Open folder'}</button>
    {#if file!==-1}
      <button class="file" aria-label="Close photo" bind:this={photo} onclick={closeFile}
        onkeydown={e => {
          if(e.key==='Escape') {
            e.preventDefault()
            e.stopPropagation()
            closeFile()
          }
        }}><img src={prints[file][1]} alt={prints[file][0]} class="photo"/><span><X size={19}/></span></button>
    {/if}
  </div>
{:else}
  <div class="scene dining">
    <h3>Oliva</h3><p>Dining room · 7:30 PM</p>
    <div class="tables">
      {#each [1,2,3,4,5,6] as number}
        <button disabled={number===1||number===5||booked} aria-label={'Table '+number} aria-pressed={number===table}
          onclick={() => table=number}>{number}</button>
      {/each}
    </div>
    <button class="pill" aria-pressed={booked} onclick={() => booked=!booked}>
      {#if booked}<Check size={16}/>Cancel table {table}{:else}Reserve table {table}{/if}
    </button>
  </div>
{/if}
<style>
  .lamp { background:#312d26; color:white; }
  .lamp img { filter:brightness(calc(.17 + var(--level)*.55)) sepia(calc(var(--level)*.4)); transition:filter var(--fast); }
  .beam { position:absolute; inset:0; background:radial-gradient(ellipse 58% 50% at 90% 53%,#fff6d8,#ffcd7766 68%,transparent); clip-path:polygon(41% 41%, 57% 29%,160% 56%,108% 124%,28% 112%); opacity:var(--level); mix-blend-mode:screen; transition:opacity var(--fast); }
  .lamp > .line { position:absolute; inset:5cqw 6cqw auto; text-shadow:0 1px 6px #0009; }
  .lamp strong { font-size:5.6cqw; letter-spacing:-.02em; }
  .lamp button { background:#2020227f; }
  .lamp button[aria-pressed=true] { background:#ffe7a8; color:#352a1a; }
  .dimmer { position:absolute; inset:auto 5cqw 5cqw; padding:5cqw; background:#181816cc; backdrop-filter:blur(16px); border-radius:5cqw; transition:transform var(--move); }
  :global(.open) .dimmer { transform:translateY(-2cqw); }
  .dimmer input { width:100%; accent-color:#ffe499; margin-top:4cqw; cursor:ew-resize; }
  .wall { padding:12cqw 7cqw 6cqw; background:#777362; transition:background var(--move); }
  .wall::before { content:''; position:absolute; inset:0; opacity:0; background:radial-gradient(ellipse at top,#fff7e0 12%,#e4dcc8 62%,#bfb8a8); transition:opacity var(--slow); }
  .wall.light::before { opacity:1; }
  .frame { position:relative; width:59cqw; height:75cqw; margin:auto; border:3.5cqw ridge var(--wood); padding:2cqw; background:#f5edda; box-shadow:0 1cqw 1cqw #241d1544,0 4cqw 7cqw #221c1544; transition:border-color var(--move),transform var(--slow); }
  :global(.open) .frame { transform:translateY(-1cqw) scale(1.035); }
  .wall .line { position:absolute; bottom:6cqw; inset-inline:6cqw; }
  .wall button { padding:2.5cqw; min-width:19cqw; font-size:4.2cqw; color:#221f1c; background:#fffc; border-radius:40px; }
  .wall button.round { min-width:0; }
  .wall [aria-pressed=true] { background:#2c261d; color:#fff; }
  .room img { object-position:65%; transition:transform var(--slow); }
  :global(.open) .room img { transform:scale(1.05); }
  .dusk,.night { position:absolute; inset:0; transition:opacity .7s ease; }
  .dusk { background:linear-gradient(125deg,#38202099,#ee975266,#95594099); }
  .night { background:radial-gradient(ellipse at 19% 62%,#ffbb5533,#281b2aaa 38%,#091131df 70%); }
  .options { position:absolute; display:flex; inset:auto 5cqw 5cqw; padding:1.5cqw; border-radius:5cqw; background:#19171696; backdrop-filter:blur(12px); }
  .options button { flex:1; display:grid; justify-items:center; gap:1cqw; color:#fff; font-size:4.3cqw; padding:2cqw; border-radius:4cqw; }
  .options [aria-pressed=true] { background:#fff; color:#201b15; }
  .folder { background:#deecff; color:#203f69; text-align:center; padding:7cqw; perspective:600px; }
  .folder h3 { margin-bottom:1cqw; }
  .case,.flap { position:absolute; bottom:11cqw; inset-inline:12cqw; background:#5791f3; border-radius:5cqw; height:48cqw; }
  .case::before { content:''; position:absolute; top:-6cqw; left:0; height:13cqw; width:39%; background:inherit; border-radius:4cqw; }
  .folder .sheet-file { position:absolute; left:32%; width:36%; height:42cqw; top:41cqw; background:white; border-radius:3cqw; padding:1.6cqw; box-shadow:0 1cqw 4cqw #33466933; transform:rotate(calc(var(--n)*9deg)) translateX(calc(var(--n)*10cqw)); transition:transform var(--move); }
  .sheet-file img { border-radius:2cqw; }
  :global(.open) .sheet-file { transform:translate(calc(var(--n)*25cqw),-9cqw) rotate(calc(var(--n)*12deg)); }
  :global(.open) .sheet-file:is(:hover,:focus-visible) { z-index:2; transform:translate(calc(var(--n)*25cqw),-14cqw) rotate(0); }
  .folder .flap { width:76%; background:linear-gradient(140deg,#a3d6ff,#548df0); color:#132e5d; height:39cqw; box-shadow:inset 0 2px #ffffff77,0 5cqw 6cqw #265cef30; transform-origin:bottom; transition:transform var(--move); font-weight:650; }
  :global(.open) .folder .flap { transform:rotateX(-29deg); }
  .folder .file { position:absolute; inset:0; width:100%; height:100%; z-index:3; animation:appear var(--move); }
  .file span { position:absolute; top:5cqw; right:5cqw; padding:3cqw; border-radius:50%; background:white; }
  .dining { padding:6cqw; text-align:center; color:#f4e9c7; background:#243f30; }
  .dining h3 { font-size:10cqw; font-weight:530; letter-spacing:-.05em; }
  .dining p { font-size:4.5cqw; }
  .tables { display:grid; grid-template-columns:repeat(3,1fr); justify-items:center; gap:13cqw 0; margin:12cqw auto; border-inline:1px solid #cdffdd33; }
  .tables button { width:17cqw; height:17cqw; border-radius:4cqw; background:#44644e; position:relative; }
  .tables button:nth-child(even) { border-radius:50%; }
  .tables button::before,.tables button::after { content:''; position:absolute; width:50%; height:2.5cqw; top:-3.5cqw; left:25%; background:#dddfbe; border-radius:3cqw; }
  .tables button::after { top:auto; bottom:-3.5cqw; }
  .tables [aria-pressed=true],.dining .pill { color:#253f30; background:#f7e6b4; }
  .tables [aria-pressed=true] { opacity:1; }
  .tables button:not(:disabled):hover { transform:scale(1.1); }
  .dining .pill { position:absolute; bottom:6cqw; inset-inline:8cqw; }
</style>
