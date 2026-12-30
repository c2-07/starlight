<script lang="ts">
  import { onMount } from 'svelte'
  import { Orbit, RotateCw } from './icons'
  import { gasGiant } from './spheres'
  import land from './art/land.json'
  import type { DemoProps } from './catalog'
  let { id, open }: DemoProps = $props()
  const facts = [
    ['Size', '120,500 km', 'Equatorial diameter'],
    ['Orbit', '29.4 years', 'One trip around the Sun'],
    ['Day', '10.7 hours', 'One rotation on its axis'],
  ]
  const regions = [
    ['Americas', 12846, -78, 25], ['Europe', 8204, 12, 48], ['Asia', 6471, 106, 30],
  ] as const
  let fact = $state(0)
  let region = $state(0)
  let angle = $state(0)
  let dragging = $state(false)
  let globe = $state<HTMLCanvasElement>()
  let planet = $state<HTMLCanvasElement>()
  let draw = $state<(angle:number)=>void>()
  let visible = $state(false)
  let reduce = $state(false)
  let heading = -78
  const rad = Math.PI/180
  const dots = land.map(([lon,lat]) => [lon,Math.sin(lat*rad), Math.cos(lat*rad)])

  function renderGlobe(lon: number) {
    const ctx = globe!.getContext('2d')!
    ctx.clearRect(0,0,400,400)
    ctx.fillStyle = '#91d0ff'
    ctx.beginPath()
    for (const [x,y,z] of dots) {
      const a = (x-lon)*rad
      const depth = z*Math.cos(a)
      if (depth <= 0) continue
      const radius = 1.8 + depth*1.35
      const px = 200 + 192*z*Math.sin(a), py = 200 - 192*y
      ctx.moveTo(px+radius,py)
      ctx.arc(px,py,radius,0,Math.PI*2)
    }
    ctx.fill()
    const [, ,lng,lat] = regions[region]
    const a = (lng-lon)*rad
    if (Math.cos(a) > 0) {
      const px = 200+192*Math.sin(a)*Math.cos(lat*rad), py = 200-192*Math.sin(lat*rad)
      for (const radius of [22,10]) {
        ctx.fillStyle = radius > 10 ? '#ffd97577' : '#ffcb4f'
        ctx.beginPath()
        ctx.arc(px,py,radius,0,Math.PI*2)
        ctx.fill()
      }
    }
  }

  onMount(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => reduce = media.matches
    sync()
    media.addEventListener('change',sync)
    const observer = new IntersectionObserver(([entry]) => visible = entry.isIntersecting)
    observer.observe(planet ?? globe!)
    return () => { observer.disconnect(); media.removeEventListener('change',sync) }
  })
  $effect(() => {
    if (!visible || id !== 'globe') return
    const target = regions[region][2] + (open && !reduce ? 14 : 0)
    let frame = 0
    function rotate() {
      const delta = ((target - heading + 540) % 360 + 360) % 360 - 180
      heading = reduce || Math.abs(delta)<.3 ? target : heading + delta*.13
      renderGlobe(heading)
      if (heading !== target) frame = requestAnimationFrame(rotate)
    }
    rotate()
    return () => cancelAnimationFrame(frame)
  })
  $effect(() => { if (visible && planet && !draw) draw = gasGiant(planet) })
  $effect(() => draw?.(angle))
  $effect(() => {
    if (!visible || !open || dragging || reduce || id !== 'saturn') return
    const timer = setInterval(() => angle = (angle + 1) % 360, 55)
    return () => clearInterval(timer)
  })
</script>

{#if id === 'saturn'}
  <div class="scene universe">
    <div class="orbit">
      <div class="ring"></div>
      <canvas width="340" height="340" bind:this={planet} aria-label="Rotating sphere with banded clouds"></canvas>
      <div class="ring front"></div>
      <input type="range" min="0" max="359" aria-label="Planet rotation" bind:value={angle}
        onpointerdown={() => dragging = true} onpointerup={() => dragging = false} onpointercancel={() => dragging = false}
        onkeydown={() => dragging = true} onblur={() => dragging = false}/>
    </div>
    <div class="facts">
      <span><Orbit size="1.2em"/> Solar system</span><h3>Saturn</h3>
      {#key fact}<div class="reading"><b>{facts[fact][1]}</b><p>{facts[fact][2]}</p></div>{/key}
      <div class="choices">
        {#each facts as [name], i}<button aria-pressed={fact === i} onclick={() => fact=i}>{name}</button>{/each}
      </div>
    </div>
    <span class="drag"><RotateCw size="1em"/>Drag to rotate</span>
  </div>
{:else}
  <div class="scene audience">
    <p>Unique visitors</p>
    <h3>{regions[region][1].toLocaleString('en-US')}</h3>
    <canvas width="400" height="400" bind:this={globe} aria-label="Visitor region on Earth"></canvas>
    <div class="choices">{#each regions as [name],i}<button aria-pressed={i === region} onclick={() => region = i}>{name}</button>{/each}</div>
  </div>
{/if}

<style>
  .universe { color:white; background: radial-gradient(ellipse at 28% 30%,#343043,transparent 65%), #10101b; }
  .universe::before { position:absolute; inset:0; content:''; opacity:.65; background-image: radial-gradient(#fff 0 .5px,transparent 1px),radial-gradient(#fff9 0 .7px, transparent 1.2px),radial-gradient(#fff7 0 .5px,transparent 1px); background-size:63px 83px,137px 107px,39px 37px; background-position:12px 29px,0 11px, 21px 25px; }
  .orbit { position:absolute; width:57%; aspect-ratio:1; left:1%; top:-2%; }
  .orbit canvas { position:absolute; width:51%; height:47%; left:24.5%; top:26.5%; transform:rotate(-20deg); border-radius:50%; box-shadow:-.5em 0 2em #ffdea422; }
  .ring { position:absolute; inset:0; transform:rotate(-20deg) scaleY(.27); border-radius:50%; background:radial-gradient(closest-side, transparent 53%, #a58a68 55%,#d6ae79 62%,#7e6958 65%,#f1cc95 68%,#f4dcb5 71%,#a37e52 78%,transparent 79% 81%, #b59470 82%, #d5b88f 88%, #665239 93%,transparent 94%),repeating-radial-gradient(closest-side,#0003 1%,transparent 2%); mask:radial-gradient(closest-side,transparent 53%,black 56% 93%, transparent 95%); }
  .front { clip-path:inset(50% 0 0 0); filter:brightness(.9); }
  .orbit input { width:100%; height:83%; position:absolute; top:8%; opacity:0; cursor:ew-resize; }
  .orbit:focus-within canvas { outline:2px solid white; }
  .universe .facts { position:absolute; top:15%; left:59%; width:35%; font-size:2.4cqw; }
  .facts > span,.drag { display:flex; gap:.5em; align-items:center; color:#ded4c6; font-size:.93em; }
  .drag { position:absolute; bottom:9%; left:19%; font-size:2cqw; }
  .facts h3 { font-size:7.8cqw; font-weight:530; line-height:1; letter-spacing:-.04em; margin-top:1.2cqw; }
  .reading { margin:4cqw 0; line-height:1.5; animation:appear var(--move); }
  .reading b { font-size:1.4em; font-weight:550; }
  .reading p { color:#cfccd6; }
  .choices { display:flex; padding:1%; border-radius:40px; background:#ffffff1c; }
  .choices button { flex:1; font-size:.9em; padding:.6em 0; border-radius:30px; }
  .choices [aria-pressed=true] { background:#fff; color:#18181a; }
  .audience { padding:6cqw; color:white; text-align:center; background:linear-gradient(#10243c,#092443); }
  .audience h3 { font-size:10cqw; letter-spacing:-.04em; }
  .audience p { font-size:4.5cqw; color:#c9def5; }
  .audience canvas { width:64cqw; margin:2cqw auto; background:radial-gradient(ellipse at 48% 25%,#0e5098,#0d2b54 60%,#041b3c); border-radius:50%; box-shadow:inset 0 0 3cqw #72bdff55; }
  .audience .choices { position:absolute; bottom:5cqw; inset-inline:6cqw; background:#203957ed; font-size:4.4cqw; backdrop-filter:blur(8px); }
  @container (max-width:460px) {
    .universe .orbit { width:91%; top:-12%; left:4%; }
    .universe .facts { top:56%; left:7%; width:86%; font-size:4.2cqw; }
    .universe .drag { bottom:44%; font-size:3.7cqw; left:auto; right:7%; }
    .facts > span { display:none; }
    .facts h3 { font-size:9cqw; }
    .reading { margin:3cqw 0; }
  }
</style>
