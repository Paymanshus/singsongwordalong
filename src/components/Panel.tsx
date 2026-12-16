import type { ReactNode } from 'react'

/** A full-screen message: one large line, one explanation, one or two actions. */
export function Panel({ title, detail, children }: { title: string; detail?: string; children?: ReactNode }) {
  return (
    <section className="panel">
      <h1>{title}</h1>
      {detail && <p>{detail}</p>}
      {children && <div className="panel-actions">{children}</div>}
    </section>
  )
}
