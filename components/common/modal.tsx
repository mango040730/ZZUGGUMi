import type { ReactNode } from "react"

// Figma "픽스": 폭 316, 흰 배경, 라운드 12, 좌우 20 / 상하 24, 간격 24
export function Modal({
  children,
  spacing = "gap-6 py-6",
  zIndex = "z-[100]",
}: {
  children: ReactNode
  spacing?: string
  zIndex?: string
}) {
  return (
    <div className={`fixed inset-0 ${zIndex} flex items-center justify-center p-[37px]`} role="dialog" aria-modal="true">
      <div className={`w-full max-w-[316px] bg-white rounded-xl flex flex-col px-5 ${spacing}`}>
        {children}
      </div>
    </div>
  )
}

export function ModalTitle({ title, description }: { title: string; description?: string }) {
  return (
    <div className="flex flex-col items-center gap-1 text-center">
      <p className="type-title-md text-black px-6">{title}</p>
      {description && <p className="type-body-md text-subtle">{description}</p>}
    </div>
  )
}

export function ModalActions({ children }: { children: ReactNode }) {
  return <div className="flex gap-2 w-full [&>*]:flex-1 [&>*]:min-w-0">{children}</div>
}
