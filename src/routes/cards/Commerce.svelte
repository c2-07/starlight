<script lang="ts">
  import { Check, ChevronDown, Droplet, Leaf, Package, Sun, Truck, ZoomIn, ZoomOut } from './icons'
  import type { DemoProps } from './catalog'
  import plant from './art/plant.webp'
  import watch from './art/tokens.webp'
  import mug from './art/mug.webp'

  let { id, open, toggle }: DemoProps = $props()
  let care = $state(0)
  let annual = $state(false)
  let zoom = $state(false)
  let x = $state(50)
  let y = $state(50)
  let stage = $state(1)
  const steps = [
    ['Order confirmed', 'June 8 · 10:24 AM', Check],
    ['In transit', 'June 9 · Left the warehouse', Truck],
    ['Delivery', 'Expected on June 12', Package],
  ] as const
  function pan(event: PointerEvent) {
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect()
    x = (event.clientX - box.left) / box.width * 100
    y = (event.clientY - box.top) / box.height * 100
  }
</script>

{#if id === 'plant'}
  <div class="scene plant">
    <img class="photo" src={plant} alt="Glossy leaves of a rubber plant" />
    <button class="care" aria-expanded={open} onclick={toggle}><Leaf size={16}/>Care</button>
    <div class="options reveal" inert={!open}>
      <button class="round" aria-label="Light" aria-pressed={!care} onclick={() => care = 0}><Sun size={20}/></button>
      <button class="round" aria-label="Watering" aria-pressed={!!care} onclick={() => care = 1}><Droplet size={19}/></button>
    </div>
    <div class="plant-info">
      <div class="line"><h3 class="heading">Rubber plant</h3><b>$32</b></div>
      <p>{open ? (care ? 'Let the topsoil dry between waterings.' : 'Bright, indirect sunlight') : 'Ficus elastica'}</p>
    </div>
  </div>
{:else if id === 'plan'}
  <div class="scene plan">
    <h3 class="heading">Studio</h3>
    <div class={['period', { annual }]}>
      <button aria-pressed={!annual} onclick={() => annual = false}>Monthly</button>
      <button aria-pressed={annual} onclick={() => annual = true}>Yearly</button>
    </div>
    {#key annual}<div class="rate"><b>{annual ? '$16' : '$20'}</b> / month</div>{/key}
    <span>{annual ? '$192 billed yearly' : 'Billed monthly'}</span>
    {#each ['Unlimited projects','Five team members','50 GB storage'] as feature}
      <p><Check size={18}/>{feature}</p>
    {/each}
  </div>
{:else if id === 'watch'}
  <div class={['scene watch', { zoom }]}>
    <button class="watch-photo" aria-label="Zoom watch photo" aria-pressed={zoom} onclick={() => zoom = !zoom}
      onpointermove={pan} onpointerleave={() => {x = 50; y = 50}}>
      <img src={watch} class="photo" alt="Two minimalist white watches" style:transform-origin={x + '% ' + y + '%'} />
      <span>{#if zoom}<ZoomOut size={20}/>{:else}<ZoomIn size={20}/>{/if}</span>
    </button>
    <div class="line">
      <div><h3 class="heading">Orbit 38</h3><p class="sub">Porcelain white</p></div>
      <b>$210</b>
    </div>
  </div>
{:else}
  <div class="scene order">
    <div class="parcel">
      <img src={mug} alt="White ceramic mug"/>
      <div><span class="sub">Order #2894</span><h3 class="heading">Clay mug</h3></div>
    </div>
    {#each steps as [title, update, Icon],i}
      <button aria-expanded={i === stage} onclick={() => stage = i}>
        <i><Icon size="5.8cqw"/></i>
        <span>{title}<small>{update}</small></span><ChevronDown size={16}/>
      </button>
    {/each}
  </div>
{/if}

<style>
  .plant { background:#f5f5f5; color:#103a25; }
  .plant img { position:absolute; inset:0; object-position:66%; transition: transform var(--slow); }
  :global(.open) .plant img { transform: scale(1.13) translateX(-3%); }
  .plant .care { position:absolute; background:#fff; padding: 2.8cqw 4.8cqw; border-radius:50px; top:6cqw; right:6cqw; }
  .options { position:absolute; top:21cqw; right:6cqw; display:grid; gap:2cqw; }
  .options button { background:white; }
  .options [aria-pressed=true] { background:#103a25; color:white; }
  .options button + button { transform: translateY(-4cqw); transition: transform .35s .08s var(--ease); }
  :global(.open) .options button + button { transform:none; }
  .plant-info { position:absolute; bottom: 4cqw; inset-inline:4cqw; padding:5cqw; background:#fffffff0; border-radius:5cqw; backdrop-filter: blur(10px); }
  .plant-info p { margin-top: 1cqw; font-size: 4.1cqw; }
  .plant-info b { font-size: 6cqw; }
  .plan { padding: 7.5cqw; background: #194e42; color:#e6ffe9; }
  .plan h3 { font-size:8cqw; }
  .period { display:flex; position:relative; margin: 5.5cqw 0; padding: 1.3cqw; background:#123e34; border-radius: 25px; }
  .period::before { position:absolute; content:''; background:#d0f598; border-radius:25px; width: calc(50% - 1.3cqw); height:11cqw; transition:transform var(--move); }
  .annual::before { transform: translateX(100%); }
  .period button { width: 50%; position:relative; font-size:4.5cqw; height:11cqw; }
  .period [aria-pressed=true] { color:#194e42; }
  .rate { animation: appear var(--move); }
  .rate b { font-size: 16cqw; letter-spacing:-.05em; line-height:1.2; font-weight:590; }
  .plan > span { display: block; margin: 0 0 5cqw; color:#bddecf; font-size:4.3cqw; }
  .plan p { display:flex; align-items:center; gap:2cqw; margin-top:3cqw; }
  .plan p :global(svg) { color:#d0f598; transition:transform var(--move); }
  :global(.open) .plan p :global(svg) { transform: translateX(-1cqw) scale(1.13); }
  .watch .watch-photo { position:relative; width:100%; height:73%; overflow:hidden; cursor:zoom-in; }
  .watch img { transition:transform var(--move); }
  :global(.open) .watch img { transform: scale(1.39); }
  .scene.watch.zoom img { transform: scale(2.2); }
  .zoom .watch-photo { cursor:zoom-out; }
  .watch-photo span { display:grid; place-items:center; position:absolute; right:5cqw; top:5cqw; background:white; width:12cqw; height:12cqw; border-radius:50%; }
  .watch .line { position:absolute; inset:auto 7cqw 7cqw; }
  .watch .sub { margin-top:1cqw; }
  .watch .line b { font-size:6cqw; }
  .order { padding: 8cqw; background:#f6f2ee; }
  .parcel { display:flex; gap:5cqw; align-items:center; margin-bottom:6cqw; }
  .parcel img { width: 25cqw; height:25cqw; object-fit:cover; object-position: 13%; border-radius: 5cqw; }
  .parcel h3 { margin-top: 1cqw; }
  .order button { position:relative; width:100%; padding: 3.5cqw 0; gap:4cqw; text-align:left; justify-content:flex-start; font-size:5cqw; font-weight:580; }
  .order button:not(:last-child)::before { position:absolute; content:''; left:6cqw; height:100%; top:50%; border-left:1px dashed #ae9d8b; }
  .order button > :global(svg) { margin-left:auto; }
  .order button[aria-expanded=true] > :global(svg) { transform: rotate(180deg); }
  .order button i { position:relative; display:grid; place-items:center; border-radius:50%; background:#fff; width:12cqw; height:12cqw; transition:background var(--move); }
  .order button:nth-child(3) i { background:#ff813b; }
  .order small { display:block; color:#6f685f; opacity:0; font-size:4cqw; height:0; transition:height var(--move), opacity var(--fast); }
  .order [aria-expanded=true] small { opacity:1; height:6cqw; }
  :global(.open) .order button i { box-shadow: 0 1cqw 2cqw #24170018; }
</style>
