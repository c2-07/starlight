<script lang="ts">
  import { onMount } from 'svelte'
  import { CalendarDays, ChevronDown, MapPin, Plane, ScanLine, X } from './icons'
  import type { DemoProps } from './catalog'
  import city from './art/city.webp'
  import venice from './art/venice.webp'
  import wave from './art/wave.webp'
  import temple from './art/temple.webp'
  import ramen from './art/ramen.webp'

  let { id, open, toggle }: DemoProps = $props()
  let boarding = $state(false)
  let now = $state<Date>()
  let activeCity = $state(0)
  const cities = [
    ['Tokyo', 'Asia/Tokyo', city],
    ['Venice', 'Europe/Rome', venice],
    ['Sydney', 'Australia/Sydney', wave],
  ]
  const stops = [
    ['Kyoto', 'Walk the old streets at dusk', temple],
    ['Osaka', 'Try a bowl of local ramen', ramen],
    ['Tokyo', 'Explore Shinjuku after dark', city],
  ]
  let stop = $state(0)

  onMount(() => {
    if (id !== 'clock') return
    now = new Date()
    const clock = setInterval(() => now = new Date(), 1000)
    return () => clearInterval(clock)
  })
</script>

{#if id === 'flight'}
  <div class="scene flight">
    <div class="line airline"><strong><Plane size="6cqw" fill="currentColor" /> Altair</strong><span>AT 720</span></div>
    <div class="line airports">
      <div><b>SFO</b>San Francisco</div>
      <div class="route"><Plane size="6.5cqw" fill="currentColor"/></div>
      <div><b>JFK</b>New York</div>
    </div>
    <div class="line when"><CalendarDays size={16}/> June 14 <span>08:30 – 17:05</span></div>
    <div class="details">
      {#if boarding}
        <div class="code"><i></i>AT720 SFO–JFK 12A</div>
      {:else}
        <div class="line">
          {#each [['Gate', 'B22'],['Boarding', '07:50'],['Seat', '12A']] as [key, value]}
            <span>{key}<b>{value}</b></span>
          {/each}
        </div>
      {/if}
      <button class="pill solid" aria-expanded={boarding} onclick={() => boarding = !boarding}>
        {#if boarding}<X size={18}/>Close pass{:else}<ScanLine size={18}/>Boarding pass{/if}
      </button>
    </div>
  </div>
{:else if id === 'clock'}
  <div class="scene world">
    {#each cities as [label,zone,img],i}
      <img src={img} alt="" class={['photo',{active: i === activeCity}]} />
    {/each}
    <div class="clock">
      <button aria-label="Choose city" aria-expanded={open} onclick={toggle}><MapPin size={21}/>{cities[activeCity][0]}<ChevronDown size={18}/></button>
      {#if now}
        {const timeZone = $derived(cities[activeCity][1])}
        <h3>{now.toLocaleTimeString('en-GB',{timeZone,hour:'2-digit',minute:'2-digit'})}</h3>
        <p>{now.toLocaleDateString('en-US',{timeZone,weekday:'long',month:'long',day:'numeric'})}</p>
      {/if}
    </div>
    <div class="cities reveal" inert={!open}>
      {#each cities as [name], i}<button aria-pressed={activeCity === i} onclick={() => activeCity = i}>{name}</button>{/each}
    </div>
  </div>
{:else}
  <div class="scene trip">
    {#each stops as [name, detail, image],i}
      <button aria-expanded={stop === i} onclick={() => stop = i}>
        <img src={image} alt="" class="photo" />
        <span><b>{name}</b><span>{detail}</span></span>
        <ChevronDown size={18}/>
      </button>
    {/each}
  </div>
{/if}

<style>
  .flight { color: #292145; background: #d6ccff; padding: 7.5cqw; }
  .airline strong { display:flex; align-items: center; gap: 1cqw; font-size: 6.5cqw; letter-spacing:-.04em; }
  .airline strong :global(svg) { transform: rotate(18deg); }
  .airports { margin: 6cqw 0; font-size: 4cqw; }
  .airports b { display:block; font-size: 12cqw; letter-spacing: -.05em; line-height: 1.15; }
  .airports div:last-child { text-align: right; }
  .route { width: 22cqw; border-top: 1px dashed #4230818c; position: relative; }
  .route :global(svg) { position:absolute; top: -3cqw; left: 0; transform: rotate(45deg); transition: transform .65s var(--ease); }
  :global(.open) .route :global(svg) { transform: translateX(15cqw) rotate(45deg); }
  .when { font-size: 4.3cqw; gap: 1.5cqw; }
  .when span { margin-left: auto; }
  .details { position:absolute; background: #f5f3ff; inset: auto 0 0; padding: 6cqw 7.5cqw 7cqw; border-top: 2px dashed #b9addf; }
  .details .line, .code { height: 16cqw; animation: appear var(--move); }
  .details .line span { font-size: 4.3cqw; }
  .details b { display:block; font-size: 6cqw; }
  .details .pill { width: 100%; margin-top: 5cqw; background:#292145; }
  .code { text-align: center; font-size: 3.7cqw; letter-spacing: .1em; }
  .code i { display:block; height: 10cqw; margin-bottom: 1cqw; background: repeating-linear-gradient(90deg,#222 0 2px,transparent 2px 3px,#222 3px 4px,transparent 4px 6px,#222 6px 10px,transparent 10px 13px); }
  .world { color: #fff; background: #192235; }
  .world img, .world::after { position:absolute; inset:0; opacity:0; transition:opacity var(--slow); }
  .world img.active { opacity: 1; }
  .world::after { content:''; background:linear-gradient(#0b1021bc,#05163266 64%,#0307237a); opacity:1; }
  .clock { position:relative; padding:13cqw 7cqw 0; text-align:center; z-index:1; text-shadow: 0 1px 5px #0004; }
  .clock button { font-weight: 570; font-size: 6cqw; }
  .clock h3 { font-size: 26cqw; letter-spacing: -.065em; line-height:1.1; font-weight:520; margin-top:4cqw; font-variant-numeric:tabular-nums; }
  .cities { position:absolute; z-index:1; bottom:7cqw; inset-inline:6cqw; display:flex; padding:1cqw; background:#17171980; border-radius:50px; backdrop-filter:blur(14px); }
  .cities button { width:33.333%; height:12cqw; border-radius:24px; font-size:4.5cqw; }
  .cities [aria-pressed=true] { background:#fff; color:#19191c; }
  .trip { display: flex; flex-direction: column; gap: 2px; color:white; background:#111; }
  .trip button { text-align:left; flex:1; min-height:0; padding: 0 7cqw; position:relative; isolation:isolate; overflow:hidden; justify-content:space-between; transition: flex .45s var(--ease); }
  .trip img { position:absolute; inset:0; z-index:-1; transition:transform .55s var(--ease); }
  .trip button::after { content:''; position:absolute; inset:0; background:linear-gradient(90deg,#0c0c15a6,#0c0c1555); z-index:-1; }
  .trip b { display:block; font-size:7cqw; letter-spacing:-.03em; }
  .trip button > span span { display:block; height:0; opacity:0; transition:opacity var(--move), height var(--move); }
  .trip [aria-expanded=true] { flex: 2.6; }
  .trip [aria-expanded=true] span span { height:7cqw; opacity:1; }
  .trip [aria-expanded=true] :global(svg) { transform: rotate(180deg); }
  :global(.open) .trip [aria-expanded=true] img { transform: scale(1.1); }
</style>
