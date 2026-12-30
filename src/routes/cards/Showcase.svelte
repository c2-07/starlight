<script lang="ts">
  import type { DemoProps } from './catalog'
  import { ChevronUp, Layers, Plus, Shield, Swords, Zap } from './icons'
  import coupe from './art/coupe.webp'
  import hero from './art/sentinel.webp'
  import fashion from './art/coat.webp'

  let { id, open, toggle }: DemoProps = $props()
  const paints = [
    ['Rosso', '#d52530', 'none'], ['Ocean', '#2077c2', 'hue-rotate(218deg)'],
    ['Forest', '#2d745a', 'hue-rotate(155deg) saturate(.52) brightness(.74)'],
    ['Silver', '#c0bfbd', 'grayscale(1) brightness(1.58)'],
  ]
  let paint = $state(0)
  let lights = $state(false)
  let floor = $state(1)
  const floors = ['Lobby', 'Studio', 'Terrace']
  const tags = [['Rose mini bag', '$89', 39, 51], ['Sky trench', '$210', 64, 36], ['Silk scarf', '$65', 46, 26]] as const
  const stats = [[Swords,86],[Shield,74],[Zap,92]] as const
  let tag = $state(0)
  const key = $props.id()
</script>

{#if id === 'coupe'}
  <div class={['scene coupe', { lights }]}>
    <div class="line">
      <div><h3>Corsa S</h3><p>Grand touring</p></div>
      <button class="round" aria-label="Headlights" aria-pressed={lights} onclick={() => lights = !lights}>
        <svg width="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.7"><path d="M11 5Q22 3 22 12T11 19Q7 12 11 5ZM6 7 2 9m4 3-4 2m4 3-4 2"/></svg>
      </button>
    </div>
    <div class="car">
      <img src={coupe} alt={paints[paint][0]+' sports coupe'} style:filter={paints[paint][2]} />
      <i></i><i></i>
    </div>
    <div class="line finishes">
      <div>{#each paints as [name,color],i}
        <button aria-pressed={paint === i} aria-label={name+' paint'} style:--paint={color} onclick={() => paint = i}></button>
      {/each}</div>
      <span>{paints[paint][0]}</span>
    </div>
  </div>
{:else if id === 'hero'}
  <div class="scene holo">
    <div class="foil">
      <div class="line"><span><Shield size="5cqw"/> Vanguard</span><b>SSR</b></div>
      <img src={hero} alt="Astra in a silver fox helmet and orange scarf" />
      <div class="shine"></div>
      <div class="attributes reveal">
        {#each stats as [Icon,value]}
          <span><Icon size="5cqw"/>{value}</span>
        {/each}
      </div>
      <button aria-expanded={open} aria-label="Character stats" onclick={toggle}>
        <span><strong>Astra</strong>Ember sentinel</span><ChevronUp size="7cqw"/>
      </button>
    </div>
  </div>
{:else if id === 'tower'}
  <div class="scene building">
    <div class="line"><h3>House N°8</h3><button class="round" aria-label="Separate floors" aria-expanded={open} onclick={toggle}><Layers size={19}/></button></div>
    <svg class="model" viewBox="0 0 320 290" aria-label="Three-story cutaway of a modern concrete house">
      <defs>
        <linearGradient id={key} x1="0" y1="0" x2="1" y2="1">
          <stop stop-color="#7a9790"/><stop offset=".45" stop-color="#395552"/><stop offset="1" stop-color="#112d2a"/>
        </linearGradient>
      </defs>
      <path d="M17 196 128 151 310 216 199 265Z" fill="#648177" opacity=".2"/>
      {#each floors as name, i}
        <g transform={'translate(0 '+(183-i*38)+')'}>
          <g class="level" style:--offset={(1-i)*32+'px'}>
            <path d="M24 0 151 -51 295 4 168 57Z" fill="#c5c5b3" />
            <path d="M24 0 168 57V65L24 8Z" fill="#faf9e9"/>
            <path d="M168 57 295 4V12L168 65Z" fill="#87948c"/>
            {#if i < 2}
              <path d="M45 -1V-31L166 17V47Z M166 47V17L275 -28V2Z" fill={'url(#'+key+')'}/>
              {#each Array(10) as _,j}
                <path d={'M'+(45+j*13)+' '+(j*5.15-31)+'v30'} stroke="#ede8d8" stroke-width="1.5"/>
                <path d={'M'+(166+j*12)+' '+(17-j*5)+'v30'} stroke="#1f3531" stroke-width="1.8"/>
              {/each}
              <path d={i ? 'M62 -24 104 -7V22L62 6Z' : 'M122 0 162 16V45L122 30Z'} fill="#e6e1ce"/>
              <path d="M223 -6 260 -22V8L223 23Z" fill="#a67349"/>
              {#each Array(6) as _,j}<path d={'M'+(225+j*6)+' '+(-7-j*2.45)+'v28'} stroke="#664731"/>{/each}
            {:else}
              <path d="M32 0 152 -48 286 4 168 53Z" fill="#f8f6e9"/>
              <path d="M48 -2 136 -37 201 -12 112 23Z" fill="#99b39b"/>
              <path d="M114 27 211 -12 268 8 171 48Z" fill="#c8a781"/>
              {#each Array(8) as _,j}<path d={'M'+(117+j*7)+' '+(28+j*2.5)+'l96 -39'} stroke="#a68261" stroke-width=".8"/>{/each}
              <path d="M142 -2 205 -27 244 -11 182 15Z" fill="#647973"/>
              <path d="M142 -2V-18L182 -1V15Z" fill="#ede9d9"/>
              <path d="M182 15V-1L244 -27V-11Z" fill="#a1a499"/>
              <path d="M142 -18 204 -43 244 -27 182 -1Z" fill="#fffdf2"/>
              {#each [[76,-4,15],[97,-14,20],[124,-21,12],[111,6,10],[146,14,9]] as [x,y,r]}
                <ellipse cx={x+8} cy={y} rx={r} ry={r*.42} fill="#314e3840"/>
                <path d={'M'+x+' '+y+'v-17'} stroke="#534735" stroke-width="2"/>
                <ellipse cx={x} cy={y-22} rx={r*.7} ry={r} fill="#46634d"/>
                <ellipse cx={x-3} cy={y-25} rx={r*.55} ry={r*.82} fill="#729261"/>
              {/each}
            {/if}
            <path d="M24 6 168 63 295 10" stroke={i === floor ? '#d8642f' : '#153a311f'} stroke-width={i === floor ? 3 : 1} fill="none"/>
          </g>
        </g>
      {/each}
    </svg>
    <div class="levels">{#each floors as name,i}
      <button aria-pressed={i === floor} onclick={() => {floor = i; if (!open) toggle()}}>{name}</button>
    {/each}</div>
  </div>
{:else}
  <div class="scene look">
    <img src={fashion} class="photo" alt="Powder blue trench, pink handbag and white knee boots" />
    {#each tags as [item, price, x, y],i}
      <button aria-label={item} aria-pressed={tag === i} style:left={x+'%'} style:top={y+'%'}
        onpointerenter={() => tag = i} onfocus={() => tag = i} onclick={() => tag = i}><Plus size="5.4cqw"/></button>
    {/each}
    {#key tag}<div class="line"><strong>{tags[tag][0]}</strong><span>{tags[tag][1]}</span></div>{/key}
  </div>
{/if}

<style>
  .coupe { background:linear-gradient(165deg,#f6f6f6,#d6d7d8 55%,#eeeeef 74%,#fafafa); padding:7cqw; transition:color var(--move); }
  .coupe::before { content:''; position:absolute; inset:0; background:linear-gradient(#181924,#313747 60%,#161721); opacity:0; transition:opacity var(--slow); }
  .coupe.lights { color:white; }
  .lights::before { opacity:1; }
  .coupe .line { position:relative; }
  .coupe h3 { font-size:9cqw; letter-spacing:-.055em; font-weight:660; line-height:1.08; }
  .coupe p { margin-top:1cqw; opacity:.72; }
  .coupe .round { background:#fff; color:#212226; }
  .coupe .round[aria-pressed=true] { background:#ade4ff; }
  .car { position:absolute; top:29%; left:3%; width:94%; transition:transform var(--slow); }
  :global(.open) .car { transform:translateX(-1cqw) scale(1.045); }
  .car::before { position:absolute; content:''; bottom:4%; width:95%; left:2%; height:12%; background:#0008; border-radius:50%; filter:blur(2cqw); }
  .car img { width:100%; position:relative; transition:filter var(--move); }
  .car i { position:absolute; width:9%; height:17%; border-radius:50%; background:#e2faff; filter:blur(.8cqw); box-shadow:0 0 6cqw 2cqw #a7deff,0 0 12cqw 4cqw #fff9; opacity:0; left:4.6%; top:40%; transition:opacity var(--fast); }
  .car i + i { left:47.2%; width:10%; }
  .lights i { opacity:.96; }
  .coupe .finishes { position:absolute; inset:auto 7cqw 7cqw; }
  .finishes div { display:flex; gap:1cqw; }
  .finishes button { height:11cqw; width:11cqw; border-radius:50%; border:1.5px solid transparent; }
  .finishes button::after { content:''; border-radius:50%; background:var(--paint); width:8cqw; height:8cqw; box-shadow:inset 0 2px 4px #fff7,inset 0 -2px 4px #0002; }
  .finishes [aria-pressed=true] { border-color:currentColor; }
  .holo { padding:1.6cqw; background:linear-gradient(125deg,#414454,#8de9ff 24%,#f9e6ff 40%,#373667 63%,#ffb492 82%,#6dc1e3); color:white; }
  .foil { overflow:hidden; border-radius:calc(clamp(20px,1.7vw,28px) - 1.5cqw); position:relative; height:100%; background:radial-gradient(ellipse at 80% 30%,#90c4ed,#394481 45%,#10162e 82%); }
  .foil::before { content:''; position:absolute; inset:0; background:repeating-linear-gradient(124deg,#fff1 0 1px,transparent 1px 9px); }
  .foil img { width:113%; position:absolute; top:5cqw; left:-7%; transition:transform var(--slow); }
  :global(.open) .foil img { transform:scale(1.07) translateX(calc(var(--mx,0)*5%)); }
  .foil .line { position:absolute; inset:4cqw 4cqw auto; z-index:1; }
  .foil .line span { display:flex; gap:1.5cqw; align-items:center; background:#0a102eb8; padding:1.7cqw 3cqw; border-radius:24px; font-size:4cqw; }
  .foil b { font-size:6.2cqw; letter-spacing:-.05em; color:#fff9d0; font-style:italic; text-shadow:0 1px 7px #7e3920; }
  .shine { position:absolute; inset:0; mix-blend-mode:screen; opacity:.16; background:linear-gradient(124deg,transparent 25%,#7edbff88 38%,#ffa3b3a1 46%,#ffffd2 50%,#96fffb88 54%,transparent 65%) 0% 50% / 280% 180%; transition:opacity var(--fast),background-position .22s ease-out; }
  :global(.open) .shine { background-position:calc(50% + var(--mx,.2)*90%) calc(50% + var(--my,.25)*70%); opacity:.48; }
  .foil button { position:absolute; inset:auto 0 0; width:100%; padding:14cqw 5.5cqw 5cqw; background:linear-gradient(transparent,#090f22ee 58%); justify-content:space-between; text-align:left; }
  .foil strong { display:block; font-size:10cqw; letter-spacing:-.04em; line-height:1.1; }
  .foil [aria-expanded=true] :global(svg) { transform:rotate(180deg); }
  .attributes { position:absolute; inset:auto 6cqw 29cqw; display:flex; justify-content:space-between; border-radius:4cqw; background:#0b1226e6; padding:3cqw 4cqw; z-index:1; }
  .attributes span { display:flex; gap:1.5cqw; align-items:center; }
  .building { padding:6cqw; background:#dfe8e1; color:#233733; }
  .building h3 { font-size:7cqw; letter-spacing:-.04em; font-weight:580; }
  .building .round { background:#ffffffad; }
  .model { position:absolute; inset:17cqw 0 auto; width:100%; height:78cqw; overflow:visible; }
  .level { transition:transform .55s var(--ease); }
  :global(.open) .level { transform:translateY(var(--offset)); }
  .levels { position:absolute; inset:auto 6cqw 6cqw; display:flex; background:#ffffff96; padding:1cqw; border-radius:50px; }
  .levels button { flex:1; font-size:4.3cqw; height:11cqw; border-radius:40px; }
  .levels [aria-pressed=true] { background:#243c33; color:white; }
  .look img { object-position:50% 40%; }
  .look button { position:absolute; border-radius:50%; height:10.5cqw; width:10.5cqw; margin:-5.25cqw; background:#ffffffeb; box-shadow:0 0 0 1cqw #fff4,0 1px 7px #0003; }
  :global(.open) .look button { transform:scale(1.12); }
  .look [aria-pressed=true] { color:white; background:#18181a; }
  .look .line { position:absolute; inset:auto 5cqw 5cqw; background:#fffffff0; padding:4cqw 5cqw; border-radius:4cqw; backdrop-filter:blur(12px); animation:appear var(--move); }
</style>
