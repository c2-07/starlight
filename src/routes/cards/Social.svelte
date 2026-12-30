<script lang="ts">
  import { Check, Clock, Heart, Laugh, MapPin, PartyPopper, Smile, ThumbsUp, Users } from './icons'
  import type { DemoProps } from './catalog'
  import avatar from './art/avatar.webp'
  import profile from './art/profile.webp'
  import designer from './art/designer.webp'

  let { id, open, toggle }: DemoProps = $props()
  let reaction = $state(-1)
  const reactions = [ThumbsUp, Heart, Laugh, PartyPopper]
  const reactionNames = ['Like','Love','Laugh','Celebrate']
  let Face = $derived(reactions[reaction] ?? Smile)
  const answers = ['Early morning', 'Afternoon', 'Late at night']
  let vote = $state(-1)
  let going = $state(false)
</script>

{#if id === 'quote'}
  <div class="scene quote">
    <span>“</span>
    <p>Our first prototype was a pile of paper and a roll of tape. We learned more in an hour than we had all week.</p>
    <div class="line">
      <img src={profile} alt=""/>
      <div><b>Alex Martin</b><small>Design lead</small></div>
      <button class="round" aria-expanded={open} aria-label="Show reactions" onclick={toggle}><Face size="6.8cqw"/></button>
    </div>
    <div class="reactions reveal" inert={!open}>
      {#each reactions as Icon,i}
        <button aria-pressed={reaction === i} aria-label={reactionNames[i]} onclick={() => reaction = reaction === i ? -1 : i}>
          <Icon size="6cqw"/>
        </button>
      {/each}
    </div>
  </div>
{:else if id === 'poll'}
  <div class="scene poll">
    <span><Users size={17}/> Community poll</span>
    <h3>When do you do your best work?</h3>
    {#each answers as answer, i}
      {const percent = $derived(Math.round(([38,26,35][i] + (i === vote ? 1 : 0))))}
      <button class="line" aria-pressed={vote === i} onclick={() => vote = i}>
        <i style:width={vote === -1 ? 0 : percent + '%'}></i>
        <span>{#if vote === i}<Check size={16}/>{/if}{answer}</span>
        {#if vote !== -1}<b>{percent}%</b>{/if}
      </button>
    {/each}
    <div class="line"><span>{vote === -1 ? 99 : 100} votes</span>{#if vote !== -1}<button onclick={() => vote = -1}>Undo vote</button>{/if}</div>
  </div>
{:else}
  <div class="scene invite">
    <div class="line"><div class="day">Jun<b>18</b></div>
      <div class="people">
        {#each [designer,avatar,profile] as img}
          <img src={img} alt=""/>
        {/each}
        <span>{going ? '+6' : '+5'}</span>
      </div>
    </div>
    <h3>Design brunch</h3>
    <p><Clock size={18}/>10:30 AM – 12:00 PM</p>
    <p><MapPin size={18}/>Garden Café, Brooklyn</p>
    <button class="solid pill" aria-pressed={going} onclick={() => going = !going}>
      {#if going}<Check size={18}/>Going · 9 guests{:else}Join 8 guests{/if}
    </button>
  </div>
{/if}

<style>
  .quote { padding:7cqw; background:#ffd5c1; color:#522d21; }
  .quote > span { display:block; height:17cqw; font-size:30cqw; font-weight:740; line-height:1; }
  .quote p { font-size:6.4cqw; line-height:1.2; letter-spacing:-.033em; font-weight:570; }
  .quote .line { position:absolute; bottom:7cqw; inset-inline:7cqw; gap:3cqw; }
  .quote img { width:13cqw; height:13cqw; object-fit:cover; object-position:center 34%; border-radius:50%; }
  .quote small { display:block; margin-top:.5cqw; }
  .quote .round { margin-left:auto; background:#fff6; }
  .reactions { display:flex; position:absolute; right:6cqw; bottom:22cqw; padding:1.3cqw; border-radius:30px; background:white; box-shadow: 0 2cqw 7cqw #3f100c20; }
  .reactions button { width:12cqw; height:12cqw; border-radius:50%; }
  .reactions button:hover { transform:scale(1.25) translateY(-1cqw); }
  .reactions [aria-pressed=true] { background:#ffe0ca; }
  .poll { background:#dadfff; padding:7cqw; color:#222553; }
  .poll span { display:flex; align-items:center; gap:2cqw; }
  .poll h3 { font-size: 8cqw; line-height:1.13; margin:5cqw 0 6cqw; font-weight:640; letter-spacing:-.035em;}
  .poll button.line { position:relative; width:100%; height:15cqw; margin-bottom:2.5cqw; background:#ffffffaa; padding:0 4cqw; border-radius:4cqw; overflow:hidden; font-weight:580; }
  .poll i { position:absolute; inset:0 auto 0 0; background:#b6befb; transition:width .5s var(--ease); }
  .poll [aria-pressed=true] i { background:#9da7ff; }
  .poll button span, .poll b { position:relative; }
  .poll div { font-size:4.2cqw; margin-top:5cqw; }
  .poll div button { text-decoration:underline; }
  .poll button.line:hover { background:white; }
  .invite { padding:8cqw; background:#e0ece5; color:#203d31; }
  .day { border-radius:5cqw; background:white; width:21cqw; height:24cqw; display:grid; place-content:center; line-height:1.2; text-align:center; }
  .day b { font-size:9cqw; font-weight:650; }
  .people { display:flex; align-items:center; }
  .people > * { width:13cqw; height:13cqw; object-fit:cover; border: .8cqw solid #e0ece5; border-radius:50%; margin-left:-3cqw; transition:margin var(--move); }
  .people span { background:#fff; font-size:4.4cqw; display:grid; place-items:center; }
  :global(.open) .people > * { margin-left:0; }
  .invite h3 { font-size:8.7cqw; letter-spacing:-.04em; margin:7cqw 0 3.5cqw; font-weight:620; }
  .invite p { display:flex; align-items:center; gap:2cqw; margin-top:2.6cqw; font-size:4.8cqw; }
  .invite .pill { position:absolute; bottom:8cqw; inset-inline:8cqw; background:#203d31; }
  .invite [aria-pressed=true] { color:#203d31; background:white; }
</style>
