<script lang="ts">
  import { ArrowUpRight, ChevronDown, ChevronLeft, ChevronRight, Cloud, CloudSun, Eye, MapPin, Sun } from './icons'
  import type { DemoProps } from './catalog'
  import italy from './art/italy.webp'
  import venice from './art/venice.webp'
  import canal from './art/amalfi.webp'
  import sky from './art/sky2.webp'

  let { id, open, toggle }: DemoProps = $props()
  const ranges = ['1D', '1W', '1M', '1Y']
  const trend = [12,18,14,26,24,20,22,18,31,35,35,30,38,51,48,57,53,61,49,52,47,38,40,34,42,55,51,54,67,65,75,81,77,82,78,86]
  const increases = [1.8, 6.2, 12.4, 31.8]
  const colors = $props.id()
  let period = $state(2)
  let cursor = $state(35)
  let masked = $state(false)
  let curve = $derived(trend.map((n, i) => n + [6,3,0,-4][period] * Math.sin(i * 1.3) * Math.sin(i * Math.PI / 35)))
  let base = $derived(12840.5 / (1 + increases[period] / 100))
  let total = $derived(base + (12840.5 - base) * (curve[cursor] - 12) / 74)
  const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
  const photos = [venice, italy, canal]
  let index = $state(0)
  let stub = $state(false)
  let fahrenheit = $state(false)
  const degrees = (temp: number) => (fahrenheit ? Math.round(temp * 1.8 + 32) : temp) + '°'
</script>

{#if id === 'balance'}
  <div class="scene balance">
    <div class="balance-label">Total balance<button aria-pressed={masked} aria-label="Hide balance" onclick={() => masked = !masked}><Eye size={16}/></button></div>
    <h3>{masked ? '••••••••' : money.format(total)}</h3>
    <div class="delta"><b><ArrowUpRight size={16}/>{increases[period]}%</b> {['Today','This week','This month','This year'][period]}</div>
    <div class="graph">
      {#key period}
        <svg viewBox="0 0 280 100" preserveAspectRatio="none" aria-hidden="true">
          <defs><linearGradient id={colors} x2="0" y2="1"><stop stop-color="#26c586" stop-opacity=".25"/><stop offset="1" stop-color="#26c586" stop-opacity="0"/></linearGradient></defs>
          <polygon fill={'url(#' + colors + ')'} points={'0,100 ' + curve.map((n,i) => i * 8 + ',' + (100 - n)).join(' ') + ' 280,100'}/>
          <polyline stroke="#0ca474" stroke-width="2.5" stroke-linejoin="round" fill="none" points={curve.map((n,i) => i * 8 + ',' + (100 - n)).join(' ')} />
          <path d={'M' + cursor * 8 + ' 2v98'} stroke="#18ac75" stroke-dasharray="3 4" opacity={open ? .6 : 0}/>
          <circle cx={cursor * 8} cy={100 - curve[cursor]} r={open ? 5 : 4} fill="#0ca474" stroke="white" stroke-width="1.5"/>
        </svg>
      {/key}
      <input type="range" aria-label="Balance history" min="0" max="35" bind:value={cursor} aria-valuetext={masked ? 'Hidden' : money.format(total)}
        onpointermove={e => { if (e.pointerType === 'mouse') cursor = Math.round(e.offsetX / e.currentTarget.clientWidth * 35) }}
        onpointerleave={() => cursor = 35} onblur={() => cursor = 35} />
    </div>
    <div class="line">
      {#each ranges as range, i}
        <button aria-pressed={period === i} onclick={() => { period = i; cursor = 35 }}>{range}</button>
      {/each}
    </div>
  </div>
{:else if id === 'stack'}
  <div class="scene photos">
    {#each photos as photo, i}
      {const position = $derived((i - index + 3) % 3)}
      <div class={["print", { front: !position, left: position === 1, right: position === 2 }]}>
        <img class="photo" src={photo} alt={['Venice at dusk','Stairs by the sea','The Grand Canal'][i]} />
      </div>
    {/each}
    <div class="line">
      <button class="round light" aria-label="Previous photograph" onclick={() => index = (index + 2) % 3}><ChevronLeft size={18}/></button>
      <div><h3 class="heading">Summer roll</h3><span>{index + 1} of 3</span></div>
      <button class="round light" aria-label="Next photograph" onclick={() => index = (index + 1) % 3}><ChevronRight size={18}/></button>
    </div>
  </div>
{:else if id === 'ticket'}
  <div class={["scene ticket", { stub }]}>
    <div class="line"><b>Design Festival</b><span>SEP 18</span></div>
    <h3>Forma<sup>®</sup></h3>
    <svg viewBox="-100 -100 200 200" aria-hidden="true">
      {#each Array(22) as _,i}<ellipse rx="16" ry="61" cx="27" cy="-32" fill="currentColor" transform={'rotate(' + i * 360 / 22 + ')'}/>{/each}
    </svg>
    <button aria-expanded={stub} aria-label="Ticket details" class="stub" onclick={() => stub = !stub}>
      <span class="line"><span class="barcode"></span><ChevronDown size={22} /></span>
      <span class="line" aria-hidden={!stub}><span>Roundhouse, London<br/>Doors at 6 PM</span><b>GA</b></span>
    </button>
  </div>
{:else}
  <div class="scene weather">
    <img src={sky} alt="" class="photo"/>
    <div class="line"><h3><MapPin size="5cqw"/>San Francisco</h3>
      <button class="round" aria-label="Switch temperature units" onclick={() => fahrenheit = !fahrenheit}>{fahrenheit ? '°F' : '°C'}</button>
    </div>
    <strong>{degrees(22)}</strong><span>Partly cloudy</span>
    <div class="forecast reveal" inert={!open}>
      {#each [22,23,23,21] as temp, index}
        {const Icon = $derived([CloudSun,Sun,Sun,Cloud][index])}
        <span>{index + 1} PM<Icon size="6.6cqw"/><b>{degrees(temp)}</b></span>
      {/each}
    </div>
    <button class="hourly" aria-expanded={open} onclick={toggle}>Hourly forecast <ChevronDown size={18}/></button>
  </div>
{/if}

<style>
  .balance { padding: 8cqw 7cqw; box-shadow: inset 0 0 0 1px #17172010; border-radius: inherit; }
  .balance-label, .delta, .delta b { display:flex; align-items:center; gap: 2cqw; }
  .balance-label { font-size: 5cqw; color: #55565d; }
  .balance-label button { color:#777; width: 8cqw; height:8cqw; }
  .balance h3 { font-size: 11.7cqw; font-weight: 620; letter-spacing: -.048em; font-variant-numeric: tabular-nums; margin: 1.5cqw 0; }
  .delta { font-size: 4.3cqw; color: #737479; }
  .delta b { padding: 1cqw 2cqw; gap: .7cqw; color: #087a55; background:#e0f8ec; border-radius: 2cqw; }
  .graph { height: 36cqw; position: relative; margin: 8cqw 0 6cqw; }
  .graph svg, .graph input { width: 100%; height: 100%; position: absolute; inset:0; overflow: visible; }
  .graph svg { animation: draw var(--slow); }
  .graph input { opacity: 0; cursor: crosshair; }
  .graph:focus-within { outline: 2px solid #3578ff; }
  @keyframes draw { from {clip-path: inset(0 100% 0 0)} to {clip-path: inset(0 -3% 0 0)} }
  .balance .line button { font-size: 4.4cqw; color: #63636b; border-radius: 20px; height: 11cqw; width: 20%; }
  .balance .line [aria-pressed=true] { background:#171719; color: white; }
  .photos { background: #eee6da; }
  .print { position: absolute; left: 21%; top: 13%; width: 58%; height: 50%; padding: 1.9cqw 1.9cqw 6cqw; border-radius: 2.7cqw; background:#fff; box-shadow: 0 2cqw 5cqw #39281224, 0 0 0 .4px #0001; transition: transform .5s var(--ease); transform-origin: 50% 90%; }
  .print img { border-radius: 1.3cqw; }
  .front { z-index: 1; transform: rotate(-3deg); }
  .left { transform: rotate(-14deg) translate(-5cqw,1cqw); }
  .right { transform: rotate(13deg) translate(5cqw,1cqw); }
  :global(.open) .front { transform: translateY(-5cqw) rotate(2deg); }
  :global(.open) .left { transform: rotate(-20deg) translate(-11cqw,3cqw); }
  :global(.open) .right { transform: rotate(19deg) translate(11cqw,3cqw); }
  .photos .line { position:absolute; inset: auto 7cqw 8cqw; text-align:center; }
  .photos .line span { color: #6a625b; font-size: .95em; display:block; margin-top: 1cqw; }
  .ticket { background: #e3f972; padding: 7.5cqw; color:#191b15; }
  .ticket .line { font-size: 4.65cqw; letter-spacing: -.02em; font-weight: 640; }
  .ticket h3 { font-weight: 720; font-size: 26cqw; letter-spacing: -.085em; line-height: 1; margin: 2cqw 0 0 -1cqw; }
  .ticket sup { font-size: .3em; vertical-align: top; display:inline-block; padding: 2cqw 0 0 1cqw; }
  .ticket > svg { position:absolute; top: 42cqw; width: 60cqw; left: 19cqw; transition: transform .65s var(--ease); }
  :global(.open) .ticket > svg { transform: rotate(73deg) scale(.9); }
  .ticket button { display: block; position: absolute; top: 80%; left: 0; width: 100%; padding: 5.5cqw 7cqw; background:#e3f972; border-top: .65cqw dashed #191b1588; transition: transform var(--move); }
  .ticket button::after,.ticket button::before { content:''; width:7cqw; height:7cqw; border-radius:50%; background:var(--page); position:absolute; top:-3.8cqw; left:-3.5cqw; }
  .ticket button::after { left:auto; right:-3.5cqw; }
  :global(.open) .ticket button { transform: translateY(-3cqw) rotate(-1deg); }
  .ticket.stub button { transform: translateY(-25cqw); }
  .ticket.stub button :global(svg) { transform: rotate(180deg); }
  .ticket button span { text-align:left; }
  .ticket button .line + .line { margin-top: 9cqw; opacity: 0; transition:opacity var(--fast); }
  .ticket.stub button .line + .line { opacity: 1; }
  .barcode { height: 11cqw; width: 67cqw; background: repeating-linear-gradient(90deg,#111 0 1px,transparent 1px 3px,#111 3px 6px,transparent 6px 7px,#111 7px 8px,transparent 8px 12px,#111 12px 14px,transparent 14px 16px); }
  .weather { background: linear-gradient(#3188d7,#a9d6fc); color: white; padding: 7cqw; }
  .weather img { position:absolute; inset:0; mix-blend-mode: soft-light; opacity:.99; transition: transform .85s var(--ease); }
  .weather::after { content:''; position:absolute; inset:0; background: linear-gradient(140deg,#074582ce,#0c509686 52%,transparent 78%); }
  .weather > :not(img) { position:relative; z-index:1; }
  .weather .round, .hourly, .forecast { background: #0e477da8; backdrop-filter: blur(12px); border: 1px solid #fff4; }
  .weather h3 { display:flex; align-items:center; gap:1.7cqw; font-size:5.6cqw; letter-spacing:-.02em; font-weight:570; }
  .weather strong { font-weight:410; display:block; font-size:25cqw; line-height:1.1; margin:5cqw 0 0; letter-spacing:-.08em; }
  .weather > span { font-size: 5.3cqw; }
  .weather .hourly { position:absolute; bottom:6cqw; width:86%; height:13cqw; border-radius: 4cqw; }
  .weather .forecast { display:flex; justify-content:space-between; text-align:center; border-radius:4cqw; padding: 3.6cqw; margin-top: 4cqw; font-size:4cqw; }
  .forecast :global(svg) { margin: 1cqw auto; }
  :global(.open) .weather img { transform:scale(1.15); }
  :global(.open) .hourly :global(svg) { transform:rotate(180deg); }
</style>
