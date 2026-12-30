<script lang="ts">
  import type { DemoProps } from './catalog'
  import fox from './art/fox.webp'
  import camera from './art/camera.webp'
  import { Check, PawPrint } from './icons'

  let {id}: DemoProps = $props()
  let topic = $state(0)
  const facts = [
    ['Habitat','From woodland edges to gardens on busy city streets.'],
    ['Diet','Small mammals, fruit and insects are all on the menu.'],
    ['Behavior','Most active after dark, often hunting alone.'],
  ]
  let amount = $state(100)
  let pledged = $state(false)
  const closes = [102,104,108,106,108,111,107,105,101,104,106,104,110,109,113,110,114,116,115,118,117,121,119,115,112,115,118,116,119,121]
  const data = closes.map((close,i)=>{
    const start = closes[i-1] ?? 100
    return {start,close,high:Math.max(start,close)+1+(i%4), low:Math.min(start,close)-1-(i%3)}
  })
  let day = $state(data.length-1)
  let current = $derived(data[day])
</script>

{#if id==='fox'}
  <div class="scene fox">
    <img src={fox} alt="Red fox standing in snow" class="photo"/>
    <svg class="forest" viewBox="0 0 320 100" aria-hidden="true">
      <path fill="#c4d9e6" d="M0 35Q50 75 164 77T320 20V100H0Z"/>
      {#each [0,20,45,65,80,230,260,287,310] as x,i}
        <path transform={'translate('+x+' 86) scale('+(1.2-Math.min(i,8-i)*.21)+')'} d="M0 -68 -11 -40H-7L-16 -24H-11L-23 -4H-4V8H4V-4H23L11 -24H16L7 -40H11Z" fill={i%2?'#32605f':'#1f4746'}/>
      {/each}
      <path d="M0 60Q70 99 180 78T320 51V100H0Z" fill="#153936"/>
    </svg>
    <div class="guide-panel">
      <h3>Red fox<PawPrint size="5.5cqw"/></h3>
      {#key topic}<p>{facts[topic][1]}</p>{/key}
      <div class="line">{#each facts as [name],i}<button aria-pressed={i===topic} onclick={() => topic=i}>{name}</button>{/each}</div>
    </div>
  </div>
{:else if id==='fund'}
  <div class="scene fund">
    <img class="photo" src={camera} alt="A vintage instant camera"/>
    <div class="project">
      <h3>Film for everyone</h3>
      <div class="line"><strong>${(4500+amount).toLocaleString('en-US')}</strong><span>of $5,000 {pledged?'raised':'preview'}</span></div>
      <div class="meter"><i style:width={(4500+amount)/50+'%'}></i></div>
      <div class="line options">
        {#each [25,50,100,500] as n}<button aria-pressed={n===amount} disabled={pledged} onclick={() => amount=n}>${n}</button>{/each}
      </div>
      <button class="pill solid" onclick={() => pledged=!pledged}>{#if pledged}<Check size={17}/>Undo pledge{:else}Pledge ${amount}{/if}</button>
    </div>
  </div>
{:else}
  <div class="scene market">
    <div class="ticker">
      <div><span>NOVA · Day {day+1}</span><h3>${current.close}.00</h3></div>
      <div class="values">
        {#each [['Open',current.start], ['High',current.high], ['Low',current.low]] as [label,price]}
          <p>{label}<b>${price}</b></p>
        {/each}
      </div>
    </div>
    <div class="chart">
      <svg viewBox="0 0 300 190" preserveAspectRatio="none" aria-hidden="true">
        {#each [10,50,90,130,170] as y}<path d={'M0 '+y+'h300'} stroke="#ffffff27" stroke-dasharray="3 3"/>{/each}
        {#each data as candle,i}
          <g stroke={candle.close>=candle.start ? '#6bdfba' : '#ff7e87'}>
            <path d={'M'+(10*i+5)+' '+(126-candle.low)*6+'V'+(126-candle.high)*6}/>
            <path d={'M'+(10*i+5)+' '+(126-candle.start)*6+'V'+(126-candle.close)*6} stroke-width="6"/>
          </g>
        {/each}
        <path d={'M'+(day*10+5)+' 0v190M0 '+(126-current.close)*6+'h300'} stroke="#ffffffaa" stroke-dasharray="2 3"/>
      </svg>
      <input type="range" aria-label="Inspect trading day" min="0" max="29" bind:value={day}
        aria-valuetext={'Day '+(day+1)+', close $'+current.close}
        onpointermove={e => { if(e.pointerType==='mouse') day=Math.max(0,Math.min(29,Math.floor(e.offsetX/e.currentTarget.clientWidth*30))) }}/>
      <div class="line"><span>Day 1</span><span>Day 15</span><span>Day 30</span></div>
    </div>
  </div>
{/if}

<style>
  .fox { color:white; background:#153936; }
  .scene.fox .photo { height:62%; object-position:42% top; transition:transform var(--slow); }
  .forest { width:106%; height:34%; position:absolute; top:32%; left:-3%; transition:transform var(--slow); }
  :global(.open) .fox img { transform:scale(1.1) translateY(-2cqw); }
  :global(.open) .forest { transform:translateY(4cqw) scale(1.16); }
  .guide-panel { position:absolute; inset:auto 0 0; padding:0 6cqw 6cqw; background:#153936; }
  .guide-panel h3 { display:flex; align-items:center; justify-content:space-between; font-size:7cqw; letter-spacing:-.03em; }
  .guide-panel p { font-size:4.4cqw; height:17cqw; color:#d1e8e4; animation:appear var(--move); }
  .guide-panel button { font-size:4.1cqw; padding:2.3cqw 4cqw; background:#ffffff17; border-radius:30px; }
  .guide-panel [aria-pressed=true] { color:#163c38; background:white; }
  .scene.fund .photo { height:47%; object-position:50% 100%; transition:transform var(--slow); }
  :global(.open) .fund img { transform:scale(1.1); }
  .project { position:absolute; inset:auto 0 0; padding:5cqw 6cqw 6cqw; background:white; }
  .fund h3 { font-size:6.6cqw; line-height:1.1; letter-spacing:-.04em; margin-bottom:3cqw; }
  .fund .line { font-size:4.3cqw; }
  .fund strong { font-size:5.6cqw; }
  .meter { height:3.7cqw; border-radius:12px; background:#e7e9e9; overflow:hidden; margin:2cqw 0 4cqw; }
  .meter i { display:block; background:linear-gradient(115deg,#19a97e,#6edab6,#168d78) 0 0/180% 100%; border-radius:inherit; height:100%; transition:width var(--slow),background-position var(--slow); }
  :global(.open) .meter i { background-position:100% 0; }
  .options button { border:1px solid #ddd; width:23%; height:10cqw; border-radius:3cqw; }
  .options [aria-pressed=true] { background:#d8f7e9; border-color:#228468; opacity:1; }
  .fund .pill { width:100%; margin-top:4cqw; }
  .scene.market { color:#fbfbfc; background:#191a25; padding:5%; display:flex; align-items:center; justify-content:space-between; font-variant-numeric:tabular-nums; font-size:2.5cqw; }
  .ticker { width:30%; }
  .ticker span,.values p,.chart .line { color:#b0b5c6; }
  .ticker h3 { font-size:6.5cqw; letter-spacing:-.05em; }
  .values { margin-top:6cqw; }
  .values p { display:flex; justify-content:space-between; padding:1cqw 0; }
  .values b { color:white; font-weight:540; }
  .chart { width:63%; position:relative; }
  .chart svg { width:100%; }
  .chart input { position:absolute; inset:0; opacity:0; width:100%; height:100%; cursor:crosshair; }
  .chart:focus-within { outline:2px solid #6bdfba; }
  .chart .line { font-size:.85em; }
  @container (max-width:460px) {
    .scene.market { flex-direction:column; padding:8cqw 6cqw; font-size:4.4cqw; }
    .ticker { display:flex; width:100%; justify-content:space-between; align-items:center; }
    .ticker h3 { font-size:10cqw; }
    .values { margin:0; width:32%; }
    .chart { width:100%; }
  }
</style>
