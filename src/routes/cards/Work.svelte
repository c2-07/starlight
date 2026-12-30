<script lang="ts">
  import { onDestroy } from 'svelte'
  import type { DemoProps } from './catalog'
  import { ArrowRight, Check, ChevronDown, Ellipsis, ListFilter, Plus, Sparkles, UserPlus } from './icons'
  import avatar from './art/avatar.webp'
  import teammate from './art/designer.webp'

  let { id, open, toggle }: DemoProps = $props()
  const details = [
    ['Salary', '$110k–$145k per year, plus equity.'],
    ['Benefits', 'Flexible hours and a yearly learning budget.'],
    ['Requirements', 'Show two shipped products and your role on each team.'],
  ]
  const items = [['Brand strategy', 420],['Illustrations', 350],['Printing', 90]] as const
  const prompts = [
    ['Name a film club', 'Night Screen. A new place to see old films.', 'The Last Row. Good company in the dark.'],
    ['Write a coffee slogan', 'Roasted on Monday. On your counter by Friday.', 'A little more morning in every cup.'],
    ['Pitch a photo walk', 'One camera, one block, twelve different views.', 'Follow the last hour of light across the harbor.'],
  ]
  let section = $state(0)
  let bill = $state(false)
  let model = $state(1)
  let prompt = $state(0)
  let response = $state('')
  let writing = $state(false)
  let timer: ReturnType<typeof setInterval>
  let taskDone = $state(false)
  let assigned = $state(false)
  let priority = $state(1)
  const priorities = ['Low','Medium','High']
  function resetPrompt() {
    clearInterval(timer)
    response=''
    writing=false
  }
  function run() {
    resetPrompt()
    const words = prompts[prompt][model].split(' ')
    if(matchMedia('(prefers-reduced-motion: reduce)').matches) {
      response=words.join(' ')
      return
    }
    writing=true
    timer=setInterval(()=>{
      response += (response ? ' ' : '') + words.shift()
      if(!words.length) {
        clearInterval(timer)
        writing=false
      }
    },100)
  }
  onDestroy(()=>clearInterval(timer))
</script>

{#if id==='job'}
  <div class="scene opening">
    <div class="line"><span class="symbol"><i></i><i></i><i></i></span><span>Studio Pine</span></div>
    <h3>Product Designer</h3>
    <p>Full time · Remote</p>
    {#each details as [title,content],i}
      <button aria-expanded={section===i} onclick={()=> section=section===i ? -1 : i}>
        <span class="line">{title}{#if section===i}<ChevronDown size={17}/>{:else}<Plus size={17}/>{/if}</span>
        <small aria-hidden={section!==i}>{content}</small>
      </button>
    {/each}
  </div>
{:else if id==='bill'}
  <div class={['scene bill',{expanded:bill}]}>
    <strong>Receipt</strong><small>Studio services · #062</small>
    <div class="perforation"></div>
    <div class="receipt" aria-hidden={!bill}>
      <div>{#each items as [name,cost]}<p class="line">{name}<span>${cost}</span></p>{/each}</div>
    </div>
    <div class="line total">Total <b>${items.reduce((sum,item)=>sum+item[1],0)}.00</b></div>
    <button class="pill" aria-expanded={bill} onclick={() => bill=!bill}>{bill ? 'Fold receipt' : 'See expenses'}<ChevronDown size={17}/></button>
  </div>
{:else if id==='prompt'}
  <div class="scene ai">
    <div class="line">
      <Sparkles size="7cqw"/>
      <label>{model===1 ? 'Swift' : 'Muse'}<ChevronDown size={15}/>
        <select aria-label="Sample model" bind:value={model} onchange={resetPrompt}>
          <option value={1}>Swift</option><option value={2}>Muse</option>
        </select>
      </label>
    </div>
    <h3>Prompt studio</h3>
    <label>{prompts[prompt][0]}<ListFilter size={17}/>
      <select aria-label="Example prompt" bind:value={prompt} onchange={resetPrompt}>
        {#each prompts as [text],i}<option value={i}>{text}</option>{/each}
      </select>
    </label>
    <p aria-live="polite" aria-busy={writing}>{response || 'Pick a prompt to preview a sample response.'}</p>
    <button class="pill" onclick={run} disabled={writing}>{writing ? 'Writing…' : 'Run demo'} <ArrowRight size={17}/></button>
  </div>
{:else}
  <div class={['scene kanban',{taskDone}]}>
    <div class="line"><b>{taskDone ? 'Done' : 'In progress'}</b>
      <button class="round" aria-label="Task actions" aria-expanded={open} onclick={toggle}><Ellipsis size={21}/></button>
    </div>
    <h3>Design the new checkout flow</h3>
    <div class="line assignee"><img alt="" src={assigned?avatar:teammate}/>{assigned?'Yuna Park':'June Lee'}<span>DES–48</span></div>
    <div class="line"><span>Priority</span><strong>{priorities[priority]}</strong></div>
    <input aria-label="Task priority" type="range" min="0" max="2" aria-valuetext={priorities[priority]} bind:value={priority}/>
    <div class="line scale"><span>Low</span><span>Medium</span><span>High</span></div>
    <div class="actions reveal" inert={!open}>
      <button onclick={() => {assigned=!assigned; toggle()}}><UserPlus size={16}/>Assign to {assigned?'June':'Yuna'}</button>
      <button onclick={() => {taskDone=!taskDone; toggle()}}><Check size={16}/>{taskDone?'Reopen task':'Mark done'}</button>
    </div>
  </div>
{/if}

<style>
  .opening { padding:7cqw; background:#e8eddb; color:#1d3c2d; }
  .opening > .line { font-size:5cqw; font-weight:600; }
  .symbol { width:13cqw; height:13cqw; display:flex; flex-direction:column; align-items:center; justify-content:center; background:#1d3c2d; border-radius:3cqw; }
  .symbol i { width:6.7cqw; height:1.7cqw; border-radius:2cqw; background:#eff4b9; margin:.32cqw; transition:transform var(--move); }
  .symbol i:first-child { width:3.5cqw; }
  .symbol i:nth-child(2) { width:5cqw; }
  :global(.open) .symbol i:first-child { transform:translateY(-.6cqw); }
  :global(.open) .symbol i:last-child { transform:translateY(.6cqw); }
  .opening h3 { margin-top:5cqw; letter-spacing:-.05em; font-size:8cqw; }
  .opening p { margin-bottom:5cqw; }
  .opening button { display:block; text-align:left; width:100%; padding:3.6cqw 0; border-top:1px solid #1d3c2d33; font-size:4.9cqw; font-weight:600; }
  .opening small { display:block; font-size:4.3cqw; font-weight:460; height:0; overflow:hidden; opacity:0; transition:var(--move); }
  .opening [aria-expanded=true] small { height:15cqw; padding-top:1.7cqw; opacity:.85; }
  .scene.bill { padding:8cqw; text-align:center; background:#f4f3ef; perspective:500px; display:flex; flex-direction:column; justify-content:center; }
  .bill strong { font-size:9cqw; letter-spacing:-.05em; }
  .bill small { color:#616166; font-size:4.5cqw; }
  .perforation { border-top:2px dashed #b8b5a9; margin:6cqw 0 3cqw; }
  .receipt { height:0; overflow:hidden; transition:height var(--move); }
  .receipt div { transform:rotateX(90deg); transform-origin:top; opacity:0; transition:transform var(--move),opacity var(--fast); }
  .expanded .receipt { height:31cqw; }
  .expanded .receipt div { transform:none; opacity:1; }
  .bill p { font-size:4.5cqw; padding:1.5cqw 0; }
  .total { margin:3cqw 0 5cqw; font-size:5cqw; }
  .total b { font-size:7cqw; font-variant-numeric:tabular-nums; }
  .bill button { border:1px solid #767469; }
  :global(.open) .bill button { background:#222; color:#fff; }
  .expanded button :global(svg) { transform:rotate(180deg); }
  .ai { background:linear-gradient(145deg,#e6d7ff,#fce2d1); color:#31203c; padding:7cqw; }
  .ai h3 { font-size:8cqw; letter-spacing:-.05em; margin:5cqw 0; }
  .ai label { position:relative; display:flex; justify-content:space-between; align-items:center; padding:3.8cqw; background:#fff9; border-radius:3.5cqw; }
  .ai select { opacity:0; position:absolute; inset:0; width:100%; pointer-events:auto; cursor:pointer; }
  .ai label:focus-within { outline:2px solid #5a54b1; }
  .ai .line label { border-radius:50px; font-size:4.4cqw; padding:2cqw 3cqw; gap:2cqw; }
  .ai p { padding:5cqw 1cqw; font-size:4.8cqw; }
  .ai button { position:absolute; bottom:7cqw; inset-inline:7cqw; background:#31203c; color:white; }
  .ai button :global(svg) { transition:transform var(--move); }
  :global(.open) .ai button :global(svg) { transform:translateX(2cqw); }
  .kanban { padding:7cqw; background:#f5f6f9; }
  .kanban b { padding:1.7cqw 3cqw; font-size:4.2cqw; font-weight:570; background:#ffebc5; color:#85410d; border-radius:20px; }
  .kanban h3 { font-size:8.45cqw; letter-spacing:-.04em; line-height:1.12; margin:5cqw 0; }
  .taskDone h3 { text-decoration:line-through; opacity:.7; }
  .taskDone b { background:#cff7d5; color:#19633a; }
  .assignee { gap:2cqw; margin:6cqw 0; padding-bottom:5cqw; border-bottom:1px solid #d8dae1; }
  .assignee img { width:10cqw; height:10cqw; border-radius:50%; object-fit:cover; }
  .assignee span { margin-left:auto; color:#70737c; }
  .kanban input { width:100%; accent-color:#5453cd; margin:2cqw 0; cursor:grab; }
  .scale { font-size:4.1cqw; color:#666977; }
  .actions { position:absolute; right:6cqw; top:20cqw; background:white; padding:2cqw; border-radius:4cqw; box-shadow:0 4px 18px #17172020; }
  .actions button { display:flex; padding:3cqw; width:100%; justify-content:flex-start; border-radius:2cqw; }
  .actions button:hover { background:#ededef; }
</style>
