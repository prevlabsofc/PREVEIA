/** Registro leve de zonas de drop na página (destaca a área sob o cursor). */

export type DropZoneEntry = {
  id: string
  el: HTMLElement
  setPageDrag: (v: boolean) => void
  setHover: (v: boolean) => void
  accept: (file: File) => boolean
  onFile: (file: File) => void
}

const zones = new Map<string, DropZoneEntry>()
let listening = false
let pageDrag = false
let depth = 0
let hoverId: string | null = null

function hasFiles(dt: DataTransfer | null): boolean {
  return Boolean(dt?.types && Array.from(dt.types).includes('Files'))
}

function syncHover(clientX: number, clientY: number) {
  const under = document.elementFromPoint(clientX, clientY)
  let found: string | null = null
  if (under) {
    for (const z of zones.values()) {
      if (z.el.contains(under) || z.el === under) {
        found = z.id
        break
      }
    }
  }
  // Uma única zona na página: destaca mesmo sem cursor em cima
  if (!found && zones.size === 1) {
    found = zones.keys().next().value || null
  }
  if (found === hoverId) return
  hoverId = found
  for (const z of zones.values()) {
    z.setHover(z.id === hoverId)
  }
}

function setAllPageDrag(v: boolean) {
  pageDrag = v
  for (const z of zones.values()) z.setPageDrag(v)
  if (!v) {
    hoverId = null
    for (const z of zones.values()) z.setHover(false)
  }
}

function onDragEnter(e: DragEvent) {
  if (!hasFiles(e.dataTransfer)) return
  e.preventDefault()
  depth += 1
  if (!pageDrag) setAllPageDrag(true)
  syncHover(e.clientX, e.clientY)
}

function onDragOver(e: DragEvent) {
  if (!hasFiles(e.dataTransfer)) return
  e.preventDefault()
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'
  if (!pageDrag) setAllPageDrag(true)
  syncHover(e.clientX, e.clientY)
}

function onDragLeave(e: DragEvent) {
  if (!hasFiles(e.dataTransfer) && !pageDrag) return
  depth = Math.max(0, depth - 1)
  if (depth === 0) setAllPageDrag(false)
}

function onDrop(e: DragEvent) {
  if (!hasFiles(e.dataTransfer)) return
  e.preventDefault()
  depth = 0
  const file = e.dataTransfer?.files?.[0]
  const targetId = hoverId
  setAllPageDrag(false)
  if (!file || !targetId) return
  const zone = zones.get(targetId)
  if (!zone) return
  if (!zone.accept(file)) return
  zone.onFile(file)
}

function onPaste(e: ClipboardEvent) {
  const items = e.clipboardData?.items
  if (!items?.length) return

  const active = document.activeElement as HTMLElement | null
  const typing =
    active instanceof HTMLInputElement ||
    active instanceof HTMLTextAreaElement ||
    Boolean(active?.isContentEditable)
  if (typing) {
    // Só processa se o foco estiver dentro de uma zona
    let focusZone: DropZoneEntry | null = null
    for (const z of zones.values()) {
      if (active && z.el.contains(active)) {
        focusZone = z
        break
      }
    }
    if (!focusZone) return
  }

  const files: File[] = []
  for (const item of Array.from(items)) {
    if (item.kind === 'file') {
      const f = item.getAsFile()
      if (f) files.push(f)
    }
  }
  if (!files.length) return

  // Preferência: zona com foco → única zona → primeira que aceitar
  let target: DropZoneEntry | null = null
  if (active) {
    for (const z of zones.values()) {
      if (z.el.contains(active) || z.el === active) {
        target = z
        break
      }
    }
  }
  if (!target && zones.size === 1) {
    target = zones.values().next().value || null
  }
  if (!target) {
    for (const z of zones.values()) {
      if (z.accept(files[0]!)) {
        target = z
        break
      }
    }
  }
  if (!target) return
  const file = files[0]!
  if (!target.accept(file)) return
  e.preventDefault()
  target.onFile(file)
}

function ensureListeners() {
  if (listening || typeof window === 'undefined') return
  listening = true
  window.addEventListener('dragenter', onDragEnter, true)
  window.addEventListener('dragover', onDragOver, true)
  window.addEventListener('dragleave', onDragLeave, true)
  window.addEventListener('drop', onDrop, true)
  window.addEventListener('paste', onPaste)
}

function maybeRemoveListeners() {
  if (!listening || zones.size > 0) return
  listening = false
  window.removeEventListener('dragenter', onDragEnter, true)
  window.removeEventListener('dragover', onDragOver, true)
  window.removeEventListener('dragleave', onDragLeave, true)
  window.removeEventListener('drop', onDrop, true)
  window.removeEventListener('paste', onPaste)
  depth = 0
  setAllPageDrag(false)
}

export function registerDropZone(entry: DropZoneEntry): () => void {
  zones.set(entry.id, entry)
  ensureListeners()
  return () => {
    zones.delete(entry.id)
    maybeRemoveListeners()
  }
}
