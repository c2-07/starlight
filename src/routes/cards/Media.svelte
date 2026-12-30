<script lang="ts">
  import { ChevronUp, Clock, Copy, Minus, MoveHorizontal, Plus, Utensils } from './icons'
  import { copyText } from './actions'
  import type { DemoProps } from './catalog'
  import bowl from './art/ramen.webp'
  import sea from './art/wave.webp'

  let { id, open }: DemoProps = $props()
  let portions = $state(2)
  let recipe = $state(false)
  const palette = ['#223B54','#427A83','#8FC3B8','#FFE1A5','#FF8866']
  let color = $state('')
  let selected = $state(3)
  let split = $state(50)
</script>

{#if id === 'recipe'}
  <div class={['scene recipe', { recipeOpen: recipe }]}>
    <img class="photo" src={bowl} alt="Noodles with chilli oil, prawns and a soft-boiled egg"/>
    <div class="ingredients">
      <button class="line" aria-expanded={recipe} aria-label="Ramen ingredients" onclick={() => recipe = !recipe}>
        <span class="heading">Chilli ramen</span><ChevronUp size={22}/>
      </button>
      <div class="time"><Clock size={16}/>25 min <Utensils size={16}/>{portions} {portions === 1 ? 'serving' : 'servings'}</div>
      <div class="portions" inert={!recipe}>
        <div class="line servings"><b>Ingredients</b>
          <button aria-label="Fewer portions" disabled={portions <= 1} onclick={() => portions--}><Minus size={17}/></button>
          {portions}
          <button aria-label="More portions" disabled={portions >= 8} onclick={() => portions++}><Plus size={17}/></button>
        </div>
        {#each [['Noodles', portions * 120 + ' g'],['Stock',portions * 250 + ' ml'],['Prawns',portions * 3],['Eggs',portions],['Chilli oil',portions + ' tsp']] as [name,amount]}
          <div class="line amount"><span>{name}</span><b>{amount}</b></div>
        {/each}
      </div>
    </div>
  </div>
{:else if id === 'palette'}
  <div class="scene colors">
    <div class="swatches">
      {#each palette as hex,i}
        <button style:background={hex} style:color={i < 2 ? '#fff' : '#192635'} aria-label={'Copy ' + hex}
          class={{ selected: i === selected && open }}
          onpointerenter={e => { if (e.pointerType === 'mouse') selected = i }}
          onfocus={() => selected = i}
          onclick={async () => { selected = i; color = await copyText(hex, 'Copied ' + hex) }}>
          {hex}
        </button>
      {/each}
    </div>
    <div class="line palette">
      <div><h3 class="heading">Tidal pool</h3><span aria-live="polite" class="sub">{color || 'Tap a color to copy'}</span></div>
      <button class="round" aria-label="Copy palette" onclick={async () => color = await copyText(palette.join(', '))}><Copy size={19}/></button>
    </div>
  </div>
{:else}
  <div class="scene grade">
    <img class="photo" src={sea} alt="A breaking wave at sunset"/>
    <img class="photo before" src={sea} alt="" style:clip-path={'inset(0 ' + (100-split) + '% 0 0)'}/>
    <div class="line labels"><span>Before</span><span>After</span></div>
    <div class="seam" style:left={split + '%'}><span><MoveHorizontal size={19}/></span></div>
    <input type="range" min="0" max="100" bind:value={split} aria-label="Before and after split"/>
  </div>
{/if}

<style>
  .recipe img { height:77%; object-position: 50% 45%; transition: transform var(--slow); }
  :global(.open) .recipe img { transform:scale(1.09); }
  .ingredients { background:#fff; color:#332117; padding:5cqw 7cqw; position:absolute; top:70%; width:100%; height:100%; border-radius:7cqw 7cqw 0 0; transition:transform var(--move); }
  :global(.open) .ingredients { transform:translateY(-3cqw); }
  .recipe.recipeOpen .ingredients { transform:translateY(-69cqw); }
  .ingredients button.line { height:12cqw; width:100%; }
  .recipeOpen button.line :global(svg) { transform:rotate(180deg); }
  .time { display:flex; align-items:center; gap:1.6cqw; color:#706058; font-size:4.4cqw; margin-top:1cqw; }
  .time :global(svg:nth-child(2)) { margin-left:3cqw; }
  .portions { opacity:0; transition: opacity var(--fast); }
  .recipeOpen .portions { opacity:1; }
  .servings { margin-top:12cqw; gap:3cqw; margin-bottom:3cqw; }
  .servings b { margin-right:auto; }
  .servings button { background:#f3efed; border-radius:50%; height:10cqw; width:10cqw; }
  .amount { font-size:4.5cqw; height:9.5cqw; border-top:1px solid #eee; }
  .swatches { display:flex; height:72%; }
  .swatches button { height:100%; width:0; flex:1; font-size:4.2cqw; font-weight:600; letter-spacing:.02em; writing-mode:vertical-rl; transition:flex var(--move); }
  .swatches button.selected, .swatches button:focus-visible { flex:2.3; }
  .palette { height:28%; padding:0 7cqw; }
  .palette .sub { display:block; margin-top:1cqw; max-width:66cqw; font-size:4.25cqw; }
  .palette button { background:#eee; }
  .grade .photo { position:absolute; inset:0; filter:saturate(1.55) contrast(1.15); }
  .grade img.before { filter:grayscale(1); }
  .labels { position:absolute; top:6cqw; inset-inline:6cqw; }
  .labels span { background:#0008; border-radius:30px; color:white; padding:1.5cqw 4cqw; font-size:4.2cqw; }
  .seam { position:absolute; top:0; bottom:0; width:2px; background:white; }
  .seam span { position:absolute; top:50%; left:50%; border-radius:50%; width:13cqw; height:13cqw; display:grid; place-items:center; transform: translate(-50%,-50%); background:white; transition:width var(--fast), height var(--fast); }
  :global(.open) .seam span { width:16cqw; height:16cqw; }
  .grade input { width:100%; height:100%; cursor:ew-resize; position:absolute; inset:0; opacity:0; }
  .grade:focus-within .seam span { outline:3px solid #3578ff; }
</style>
