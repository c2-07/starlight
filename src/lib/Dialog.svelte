<script lang="ts">
  import { animate } from 'motion'
  import type { Snippet } from 'svelte'
  import type { Attachment } from 'svelte/attachments'
  import { X } from './icons.ts'
  import { appear, exitEase, isReducedMotion } from './motion.ts'

  let { children, title, close }: { children: Snippet; title: string; close: () => void } = $props()

  let dialogEl = $state<HTMLDialogElement | undefined>()
  let sheetEl = $state<HTMLDivElement | undefined>()
  let closing = $state(false)

  const show: Attachment<HTMLDialogElement> = (node) => {
    node.showModal()
    node.querySelector<HTMLElement>('input:not([type=checkbox]), textarea')?.focus()
    return () => {
      if (node.open) node.close()
    }
  }

  async function dismiss(): Promise<void> {
    if (closing) return
    closing = true
    if (dialogEl) {
      dialogEl.style.pointerEvents = 'none'
      dialogEl.setAttribute('data-closing', '')
    }
    if (!isReducedMotion() && sheetEl) {
      await animate(sheetEl, { opacity: [1, 0], y: [0, 8], scale: [1, 0.96] }, { duration: 0.16, ease: exitEase }).finished
    }
    close()
  }
</script>

<dialog bind:this={dialogEl} class={{ closing }} {@attach show} aria-label={title}
  oncancel={e => { e.preventDefault(); dismiss() }}
  onpointerdown={e => { if (e.target === e.currentTarget) dismiss() }}>
  <div class="sheet" bind:this={sheetEl} {@attach appear('dialog')}>
    <header><h2>{title}</h2><button class="icon" data-tip="Close" aria-label="Close" onclick={dismiss}><X size={17} /></button></header>
    {@render children()}
  </div>
</dialog>

<style>
  dialog { background: transparent; color: var(--ink); width: min(468px, calc(100vw - 28px)); padding: 0;
    border: 0; border-radius: 19px; overflow: visible; box-shadow: var(--shadow) }
  dialog::backdrop { background: var(--backdrop); backdrop-filter: blur(5px); transition: opacity .16s ease }
  dialog.closing::backdrop { opacity: 0 }
  .sheet { border-radius: 19px; padding: 16px 20px 20px; background: var(--dialog); border: 1px solid var(--dialog-border);
    color: var(--ink); backdrop-filter: blur(22px) saturate(1.25); overflow-y: auto; max-height: calc(100dvh - 44px) }
  h2 { margin: 0; font-size: var(--text-lg); font-weight: var(--weight-semibold); letter-spacing: var(--track-heading) }
  header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 16px }
</style>
