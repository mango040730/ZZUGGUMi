"use client"

import { useEffect, useState, type ReactNode } from "react"

// 키보드가 올라오면 보이는 영역(visualViewport)이 줄어든다.
// 모달만 그 영역에 맞춰 위로 올리고, 페이지(상단바·이미지)는 움직이지 않게 고정한다.
function useVisibleArea() {
  const [area, setArea] = useState<{ top: number; height: number } | null>(null)

  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return

    const update = () => {
      // iOS는 입력창에 포커스가 가면 페이지 전체를 위로 밀어 올린다 → 원위치로 되돌린다
      if (window.scrollY !== 0) window.scrollTo(0, 0)
      setArea({ top: vv.offsetTop, height: vv.height })
    }

    update()
    vv.addEventListener("resize", update)
    vv.addEventListener("scroll", update)
    window.addEventListener("scroll", update)
    return () => {
      vv.removeEventListener("resize", update)
      vv.removeEventListener("scroll", update)
      window.removeEventListener("scroll", update)
    }
  }, [])

  return area
}

// Figma "픽스": 폭 316, 흰 배경, 라운드 12, 좌우 20 / 상하 24, 간격 24
export function Modal({
  children,
  spacing = "gap-6 py-6",
  zIndex = "z-[100]",
  belowHeader = false,
}: {
  children: ReactNode
  spacing?: string
  zIndex?: string
  // 상단바가 모달 위에 떠 있는 화면: 모달이 상단바 밑으로 들어가지 않게 위쪽을 비운다
  belowHeader?: boolean
}) {
  const area = useVisibleArea()

  return (
    <div className={`fixed inset-0 ${zIndex}`} role="dialog" aria-modal="true">
      {/* 뒤 배경 살짝 어둡게 (화면 전체 고정) */}
      <div className="absolute inset-0 bg-black/40 animate-[fade-in_150ms_ease-out]" aria-hidden />

      {/* 보이는 영역(키보드 위)에 맞춰 모달 위치를 잡고, 넘치면 모달 영역만 스크롤 */}
      <div
        className="fixed inset-x-0 top-0 h-full overflow-y-auto overscroll-contain flex flex-col px-[37px] py-6"
        style={{
          ...(area ? { top: area.top, height: area.height } : {}),
          ...(belowHeader ? { paddingTop: "calc(max(16px, env(safe-area-inset-top)) + 48px)" } : {}),
        }}
      >
        <div className={`my-auto mx-auto w-full max-w-[316px] shrink-0 bg-white rounded-xl flex flex-col px-5 ${spacing}`}>
          {children}
        </div>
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
