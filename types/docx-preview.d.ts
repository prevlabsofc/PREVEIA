declare module 'docx-preview' {
  export type Options = {
    className?: string
    inWrapper?: boolean
    ignoreWidth?: boolean
    ignoreHeight?: boolean
    breakPages?: boolean
    renderHeaders?: boolean
    renderFooters?: boolean
    renderFootnotes?: boolean
  }

  export function renderAsync(
    data: Blob | ArrayBuffer | Uint8Array,
    bodyContainer: HTMLElement,
    styleContainer?: HTMLElement,
    options?: Options,
  ): Promise<unknown>
}
