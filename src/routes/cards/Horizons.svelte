<script lang="ts">
  import { ChevronDown, House, MapPin, RotateCw, Snowflake, Wifi } from './icons'
  import type { DemoProps } from './catalog'
  import exterior from './art/villa.webp'
  import living from './art/house.webp'
  import kitchen from './art/kitchen.webp'
  import dining from './art/room.webp'
  import court from './art/court.webp'

  let { id }: DemoProps = $props()
  const rooms = [['Exterior',exterior],['Living',living],['Kitchen',kitchen],['Dining',dining]]
  let room = $state(0)
  let frozen = $state(false)
  let flipped = $state(false)
  const plays = [
    ['3:15',91,92,'Reed sinks a three'],
    ['1:41',93,92,'Davis drives for two'],
    ['0:28',93,94,'Banks scores on the break'],
    ['0:06',96,94,'Cole hits the winner'],
  ]
  let highlights = $state(false)
  let play = $state(3)
  const stops = [
    ['Harbor', 'Start', 17, 73, 'M60 221'],
    ['Old town', '0.8 km', 46, 51, 'H112V155H162'],
    ['Botanic garden', '1.6 km', 70, 20, 'H212V115H246V61'],
  ] as const
  let destination = $state(2)
</script>

{#if id === 'villa'}
  <div class="scene panel estate">
    <div class="rooms visual">
      {#each rooms as [label,url],i}
        <img src={url} alt={label} class={['photo',{visible:room===i}]} />
      {/each}
      <button aria-label="View exterior" onclick={() => room = 0}><House size="1.2em"/>{rooms[room][0]}</button>
    </div>
    <div class="copy">
      <h3>Casa Sol</h3><p>Marbella, Spain</p>
      <div class="plan">{#each rooms.slice(1) as [name],i}
        <button aria-pressed={room===i+1} onpointerenter={e => { if(e.pointerType==='mouse') room=i+1 }}
          onclick={() => room=i+1}>{name}</button>
      {/each}</div>
      <div class="line"><strong>€1.2M</strong><span>184 m²</span></div>
    </div>
  </div>
{:else if id === 'bank'}
  <div class="scene panel banking">
    <div class={['plastic',{ flipped, frozen }]}>
      <div class="face">
        <div class="line"><strong>Alloy</strong><Wifi size="1.45em"/></div>
        <i class="chip"></i><code>•••• &nbsp; •••• &nbsp; •••• &nbsp; {frozen ? '••••' : '2840'}</code>
        <div class="line"><span>{frozen ? 'Frozen' : 'Ari Lee'}</span><i class="circles"></i></div>
      </div>
      <div class="face back">
        <div class="stripe"></div><span>Sample card</span><code>{frozen ? 'Card frozen' : 'Valid thru 08 / 31'}</code>
      </div>
    </div>
    <div class="bank-tools">
      <button aria-label="Flip metal card" aria-pressed={flipped} onclick={() => flipped=!flipped}><RotateCw size="1.25em"/>Flip</button>
      <button aria-label="Freeze metal card" aria-pressed={frozen} onclick={() => frozen=!frozen}><Snowflake size="1.25em"/>{frozen ? 'Unfreeze' : 'Freeze'}</button>
    </div>
  </div>
{:else if id === 'score'}
  <div class="scene panel match">
    <img class="photo" src={court} alt="Basketball passing through the net"/>
    <div class="clockline">Quarter 4 · {plays[play][0]}</div>
    {#key play}
      <div class="teams"><span><b>{plays[play][1]}</b>Brooklyn</span>–<span><b>{plays[play][2]}</b>Chicago</span></div>
    {/key}
    <button aria-expanded={highlights} class="highlights" onclick={() => highlights=!highlights}>Highlights <ChevronDown size="1.1em"/></button>
    {#if highlights}
      <div class="plays">
        <div>{#each plays as [time],i}<button aria-pressed={play===i} onclick={() => play=i}>{time}</button>{/each}</div>
        <p>{plays[play][3]}</p>
      </div>
    {/if}
  </div>
{:else}
  <div class="scene panel route">
    <div class="visual map">
      <svg viewBox="0 0 350 304" preserveAspectRatio="none" aria-hidden="true">
        <path fill="#b9d9b6" d="M185 0h165v72h-81l-18 23h-66zM115 59h38v59h-38zM12 86h44v71H12z"/>
        <path fill="#99d3e9" d="M0 232l69 7 39 -24 80 22 44 -17 26 8 30 -34 62 -18v128H0Z"/>
        <path fill="none" stroke="#fff" stroke-width="5" d="M0 45H178V0M10 0v227m49 6V0m54 210V0m49 0v220M210 0v225M246 0v218m47 -41V0M328 0v174M0 115h350M0 155h350M0 190h310M0 82h169l60 -21h121M0 221h121M0 9h305"/>
        <path fill="none" stroke="#fff" stroke-width="9" d="M-5 154 85 25h190l80 120M-8 217l112 -64h83l170 -65"/>
        {#key destination}
          <path class="trail" d={stops.slice(0,destination+1).map(s=>s[4]).join(' ')} pathLength="1" fill="none" stroke="#2f60ce" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" />
        {/key}
      </svg>
      {#each stops as [name,,x,y],i}
        <button aria-label={'Map pin ' + name} aria-pressed={i===destination} style:left={x+'%'} style:top={y+'%'} onclick={() => destination=i}>{i+1}</button>
      {/each}
    </div>
    <div class="copy">
      <h3>Harbor walk</h3>
      <p><MapPin size="1em"/> {stops[destination][1]} · {stops[destination][0]}</p>
      <div class="stops">
        {#each stops as [name],i}
          <button aria-pressed={i === destination} onclick={() => destination=i}><span>{i+1}</span>{name}</button>
        {/each}
      </div>
    </div>
  </div>
{/if}

<style>
  .scene.panel { display:flex; align-items:center; font-size:2.65cqw; background:#f4f1ea; }
  .visual { width:55%; height:100%; position:relative; overflow:hidden; }
  .rooms img { position:absolute; inset:0; opacity:0; transition:opacity var(--move), transform var(--slow); }
  .rooms .visible { opacity:1; }
  :global(.open) .rooms .visible { transform:scale(1.06); }
  .rooms button,.highlights { position:absolute; bottom:6%; left:6%; color:white; background:#191919ae; backdrop-filter:blur(8px); border-radius:30px; padding:.6em 1em; }
  .copy { width:45%; padding:4%; }
  .copy h3 { font-size:1.7em; letter-spacing:-.04em; line-height:1.15; }
  .copy p { margin-top:.28em; opacity:.75; font-size:.88em; display:flex; align-items:center; gap:.4em; }
  .plan { display:grid; grid-template-columns:1fr 1fr; height:20cqw; background:#463e34; border:2px solid #463e34; gap:2px; margin:3cqw 0; }
  .plan button { background:#fbfaf7; font-size:.83em; }
  .plan button:first-child { grid-row:span 2; }
  .plan button[aria-pressed=true] { background:#e2ba83; }
  .copy strong { font-size:1.2em; }
  .scene.banking { background:radial-gradient(ellipse at top,#51535c,#282931 88%); justify-content:center; gap:6cqw; perspective:900px; color:white; }
  .plastic { position:relative; width:62cqw; aspect-ratio:1.58; transform-style:preserve-3d; transition:transform .55s var(--ease); --flip:0deg; transform:rotateY(var(--flip)); font-size:2.8cqw; }
  .plastic.flipped { --flip:180deg; }
  :global(.open) .plastic { transform: rotateX(calc(var(--my,-.32)*-17deg)) rotateY(calc(var(--flip) + var(--mx,.2)*23deg)); }
  .face { position:absolute; inset:0; padding:8%; border-radius:1em; backface-visibility:hidden; color:#252632; overflow:hidden;
    box-shadow: inset 0 0 0 1px #fff6,0 3cqw 5cqw #0004; display:flex; flex-direction:column; justify-content:space-between;
    background:repeating-linear-gradient(0deg,#fff2 0 .5px,transparent .6px 2px),linear-gradient(125deg,#9ba2b2,#e1e1e6 20%,#999eae 33%,#afb5bc 45%,#fcfaf9 57%,#a4a7b2 86%,#d4d8df) calc(50% + var(--mx,0)*77%) 50%/170% 100%; }
  .frozen .face { background:#bcdeef; }
  .face strong { font-size:1.5em; letter-spacing:-.05em; }
  .chip { border-radius:.32em; background:linear-gradient(90deg,transparent 30%,#736e7166 31% 34%,transparent 35% 65%,#736e7166 66% 69%,transparent 70%),linear-gradient(120deg,#938977,#e7ddbd,#8b8071); width:2.5em; height:1.8em; }
  .face code { font-size:1em; }
  .circles { width:1.7em; height:1.7em; border-radius:50%; background:#1d2328bb; box-shadow:-1em 0 #1d23285c; }
  .back { transform:rotateY(180deg); text-align:right; }
  .stripe { margin-inline:-15%; height:32%; background:#151519; }
  .bank-tools { display:flex; flex-direction:column; gap:1em; }
  .bank-tools button { padding:.8em; width:7.6em; border-radius:12px; background:#fff2; }
  .bank-tools [aria-pressed=true] { background:#eeeffa; color:#242533; }
  .scene.match { background:#141415; color:white; text-align:center; justify-content:center; }
  .match img { position:absolute; inset:0; opacity:.47; transition:transform var(--slow); }
  :global(.open) .match img { transform:scale(1.09); }
  .clockline { position:absolute; top:9%; font-variant-numeric:tabular-nums; }
  .teams { position:absolute; top:23%; width:88%; display:flex; justify-content:space-around; align-items:center; animation:appear var(--move); transition:transform var(--move); }
  .teams span { width:42%; font-size:1.24em; }
  .teams b { display:block; font-size:4em; letter-spacing:-.06em; line-height:1; font-variant-numeric:tabular-nums; }
  .match:has(.plays) .teams { transform:translateY(-19%) scale(.78); }
  .highlights { left:auto; bottom:9%; border:1px solid #fff7; background:#fff2; }
  .highlights[aria-expanded=true] { bottom:32%; font-size:.83em; }
  .plays { position:absolute; bottom:3%; width:90%; animation:appear var(--move); }
  .plays div { display:flex; gap:1%; }
  .plays button { flex:1; background:#ffffff20; padding:.4em; border-radius:.55em; }
  .plays [aria-pressed=true] { color:#151519; background:#ffb370; }
  .plays p { margin-top:.5em; }
  .scene.route { background:#ebeff6; color:#15274a; }
  .map { background:#e1ded3; }
  .map svg { width:100%; height:100%; }
  .map button,.stops span { width:2em; height:2em; background:#fff; color:#335594; border-radius:50%; font-weight:650; box-shadow:0 .2em .8em #1c365523; }
  .map button { position:absolute; margin:-1em; }
  .map [aria-pressed=true],.stops [aria-pressed=true] span { color:white; background:#2951bf; }
  .stops { margin-top:1.3em; }
  .stops button { display:flex; padding:.32em 0; }
  .stops span { display:grid; place-items:center; font-size:.84em; }
  .trail { stroke-dasharray:1; animation:trace .9s var(--ease); }
  @keyframes trace { from {stroke-dashoffset:1} }
  :global(.open) .map [aria-pressed=true] { transform:scale(1.2); }
  @container (max-width:460px) {
    .scene.panel { font-size:4.6cqw; flex-direction:column; }
    .visual { width:100%; height:51%; }
    .copy { width:100%; padding:5cqw 6cqw; }
    .plan { height:19cqw; margin:2.5cqw 0; }
    .plastic { width:88cqw; font-size:4cqw; }
    .bank-tools { flex-direction:row; }
    .map { height:55%; }
    .stops { display:flex; margin-top:3cqw; justify-content:space-between; }
    .stops button { font-size:.9em; gap:1cqw; flex-direction:column; }
    .teams { top:28%; }
    .match:has(.plays) .teams { transform:translateY(-20%) scale(.93); }
    .highlights[aria-expanded=true] { bottom:36%; }
    .plays { bottom:8%; }
  }
  @media (prefers-reduced-motion:reduce) {
    :global(.open) .plastic { transform: rotateY(var(--flip)); }
  }
</style>
