<script>
  import { X } from './icons.js'
  import { appear } from './motion.js'
  let { children, title, close } = $props()

  function show(node) {
    node.showModal()
    node.querySelector('input:not([type=checkbox]), textarea')?.focus()
    return () => node.close()
  }
</script>

<dialog {@attach show} aria-label={title} oncancel={close} onpointerdown={e => { if (e.target === e.currentTarget) close() }}>
  <div class="sheet" {@attach appear('dialog')}>
    <header><h2>{title}</h2><button class="icon" aria-label="Close" onclick={close}><X size={17} /></button></header>
    {@render children()}
  </div>
</dialog>

<style>
  dialog { background: transparent; color: var(--ink); width: min(460px, calc(100vw - 28px)); padding: 0;
    border: 0; border-radius: 19px; overflow: visible; box-shadow: 0 24px 80px #1113, 0 4px 16px #0001 }
  dialog::backdrop { background: #1b1b1e38; backdrop-filter: blur(5px) }
  .sheet { border-radius: 19px; padding: 16px 20px 20px; background: #fdfdfdf7; border: 1px solid white;
    overflow-y: auto; max-height: calc(100dvh - 44px) }
  h2 { margin: 0; font-size: 17px; font-weight: 640; letter-spacing: -.35px }
  header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 16px }
</style>
