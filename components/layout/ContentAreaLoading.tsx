'use client'

/**
 * Skeleton só na área de conteúdo (sidebar/topo ficam no layout).
 * Cores via tokens do tema (--bg-primary / --bg-card / --border-color).
 */
export function ContentAreaLoading({
  label = 'Carregando',
}: {
  label?: string
}) {
  return (
    <div
      className="w-full px-4 sm:px-6 py-6 space-y-4"
      style={{ background: 'var(--bg-primary)' }}
      aria-busy
      aria-label={label}
    >
      <div
        className="h-8 w-48 max-w-[50%] rounded-xl animate-pulse"
        style={{ background: 'var(--border-color)' }}
      />
      <div
        className="h-4 w-72 max-w-[70%] rounded-lg animate-pulse"
        style={{ background: 'var(--border-color)' }}
      />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-28 rounded-2xl animate-pulse"
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-color)',
            }}
          />
        ))}
      </div>
    </div>
  )
}
