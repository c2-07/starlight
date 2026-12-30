<script lang="ts">
  import { onDestroy } from 'svelte'
  import { Activity, Check, Flame, Footprints, Pause, Play, RotateCcw, Timer } from './icons'
  import type { DemoProps } from './catalog'

  let { id, open, toggle }: DemoProps = $props()
  let length = $state(25)
  let seconds = $state(1500)
  let running = $state(false)
  let interval: ReturnType<typeof setInterval>
  const pad = (n: number) => String(n).padStart(2, '0')
  function reset(minutes: number) {
    clearInterval(interval)
    running = false
    length = minutes
    seconds = minutes * 60
  }
  function start() {
    if (running) {
      running = false
      clearInterval(interval)
      return
    }
    if (!seconds) reset(length)
    const end = Date.now() + seconds * 1000
    running = true
    interval = setInterval(() => {
      seconds = Math.max(0, Math.ceil((end - Date.now()) / 1000))
      if (seconds === 0) {
        running = false
        clearInterval(interval)
      }
    }, 250)
  }
  onDestroy(() => clearInterval(interval))

  const tasks = ['Choose a concept','Sketch the layout','Test the prototype','Share with the team']
  let done = $state([true,false,false,false])
  let count = $derived(done.filter(Boolean).length)
  const stats = [
    ['Move', '420', 'kcal', 500, '#ff7249', Flame],
    ['Exercise', '21', 'min', 30, '#c1f87d', Timer],
    ['Steps', '5,680', 'steps', 10000, '#63d3ff', Footprints],
  ] as const
  let metric = $state(0)
</script>

{#if id === 'timer'}
  <div class="scene timer">
    <button class="length" aria-expanded={open} onclick={toggle}><Timer size={17}/>Focus timer</button>
    <svg class="dial" viewBox="-100 -100 200 200" aria-hidden="true">
      {#each Array(60) as _,i}
        <path d={i%5 ? 'M0 -94v5' : 'M0 -94v10'} stroke-width="1.8" stroke-linecap="round"
          stroke={i < seconds / (length * 60) * 60 ? '#ff8a44' : '#656565'} transform={'rotate(' + i * 6 + ')'}/>
      {/each}
    </svg>
    <strong>{seconds === 0 ? 'Done' : pad(Math.floor(seconds / 60)) + ':' + pad(seconds % 60)}</strong>
    <div class="durations reveal" inert={!open}>
      {#each [5,15,25] as mins}<button aria-pressed={length === mins} aria-label={mins + ' minutes'} onclick={() => reset(mins)}>{mins}m</button>{/each}
    </div>
    <div class="timer-actions">
      <button class="pill" onclick={start}>{#if running}<Pause size={16} fill="currentColor"/>Pause{:else}<Play size={16} fill="currentColor"/>{seconds % (length * 60) ? 'Resume' : 'Start'}{/if}</button>
      <button class="round" aria-label="Reset timer" onclick={() => reset(length)}><RotateCcw size={19}/></button>
    </div>
  </div>
{:else if id === 'tasks'}
  <div class="scene tasks">
    <h3>Design sprint</h3>
    <div class="line"><span>Today</span><b>{count} of 4 done</b></div>
    <div class="progress"><span style:width={count * 25 + '%'}></span></div>
    {#each tasks as task,i}
      <button aria-pressed={done[i]} onclick={() => done[i] = !done[i]}>
        <i>{#if done[i]}<Check size="5cqw"/>{/if}</i><span>{task}</span>
      </button>
    {/each}
  </div>
{:else}
  <div class="scene rings">
    <h3 class="heading"><Activity size={20}/> Daily activity</h3>
    <div class="chart">
      <svg viewBox="0 0 220 220" aria-hidden="true">
        {#each stats as [label, value, unit, goal, color], i}
          {const percent = $derived(Number(value.replace(',', '')) / goal * 100)}
          <circle cx="110" cy="110" r={101 - i * 17} stroke={color} opacity=".14"/>
          <circle cx="110" cy="110" r={101 - i * 17} stroke={color} pathLength="100" stroke-linecap="round"
            stroke-dasharray={percent + ' 100'} opacity={metric === i || !open ? 1 : .45}/>
        {/each}
      </svg>
      {#key metric}<div><b>{stats[metric][1]}</b>{stats[metric][2]}</div>{/key}
    </div>
    <div class="line">
      {#each stats as [label, value, unit, goal, color, Icon], i}
        <button aria-pressed={metric === i} onclick={() => metric = i} aria-label={label + ', ' + value + ' of ' + goal + ' ' + unit}><Icon {color} size="5.5cqw"/>{label}</button>
      {/each}
    </div>
  </div>
{/if}

<style>
  .timer { background:#222224; color:#fff; text-align:center; padding:6cqw; }
  .timer .length { height:10cqw; font-size:5cqw; }
  .dial { width:72cqw; margin:1cqw auto; transition: transform var(--slow); }
  :global(.open) .dial { transform:rotate(12deg); }
  .timer strong { position:absolute; top:45cqw; left:0; width:100%; line-height:1; font-size:13.5cqw; font-variant-numeric: tabular-nums; font-weight:480; letter-spacing:-.04em; transition: transform var(--move); }
  :global(.open) .timer strong { transform: translateY(-4cqw); }
  .durations { position:absolute; inset:56cqw 29cqw auto; display:flex; gap:.5cqw; }
  .durations button { width:14cqw; height:10cqw; border-radius:40px; font-size:4cqw; }
  .durations [aria-pressed=true] { background:#454547; }
  .timer-actions { position:absolute; bottom:7cqw; inset-inline:12cqw; display:flex; justify-content:center; gap:3cqw; }
  .timer-actions .pill { color:#18181a; background:#ff8a44; width:49cqw; }
  .timer-actions .round { background:#38383b; }
  .tasks { padding: 8cqw; background:#fff2bf; color:#332e1c; }
  .tasks h3 { font-size:8cqw; letter-spacing:-.04em; font-weight:620; }
  .tasks .line { margin:3.5cqw auto 2.6cqw; font-size:4.6cqw; }
  .tasks b { font-weight:550; }
  .progress { height:2.2cqw; background:#ebdca1; border-radius:12px; overflow:hidden; margin-bottom:5cqw; }
  .progress span { display:block; background:#332e1c; height:100%; border-radius:inherit; transition:width var(--move); }
  .tasks button { height:16.8cqw; width:100%; justify-content:flex-start; border-bottom:1px solid #3e31091c; gap:3.5cqw; font-size:5cqw; }
  .tasks i { border:1.6px solid #463d21; border-radius:50%; display:grid; place-items:center; width:7cqw; height:7cqw; transition:transform var(--move); }
  :global(.open) .tasks button[aria-pressed=false] i { transform:scale(1.1); }
  .tasks [aria-pressed=true] i { background:#332e1c; color:#fff2bf; }
  .tasks [aria-pressed=true] span { color:#74693f; }
  .tasks button span { position:relative; }
  .tasks button span::after { position:absolute; content:''; inset:52% 0 auto; border-top:1px solid; transform:scaleX(0); transform-origin:0 0; transition:transform var(--move); }
  .tasks [aria-pressed=true] span::after { transform:none; }
  .rings { background:#1d2023; color:white; text-align:center; padding:7cqw 5cqw; }
  .rings h3 { display:flex; justify-content:center; align-items:center; gap:2.5cqw; font-size:5.7cqw; }
  .chart { margin: 4cqw auto; width:68cqw; position:relative; }
  .chart svg { width:100%; fill:none; stroke-width:13; transform:rotate(-90deg); }
  .chart circle { transition:opacity var(--move); }
  .chart div { position:absolute; line-height:1.15; inset:0; display:flex; flex-direction:column; justify-content:center; color:#bec0c4; animation:appear var(--move); }
  .chart b { font-size:9.5cqw; letter-spacing:-.04em; color:white; }
  .rings button { display:grid; justify-items:center; width:32%; gap:1.3cqw; padding:2cqw 0; border-radius:4cqw; font-size:4.2cqw; }
  .rings [aria-pressed=true] { background:#ffffff12; }
</style>
