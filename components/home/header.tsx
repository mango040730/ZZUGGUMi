"use client"

import { Icon } from "@/components/common/icon"
import { IconButton } from "@/components/common/button"

interface HeaderProps {
  // home: 메뉴 + 로고 + 프로필 / sub: (빈칸) + 로고 + 닫기
  variant?: "home" | "sub"
  showLogo?: boolean
  onClose?: () => void
  closeDisabled?: boolean
  className?: string
  // 모달 위로 올려야 할 때 (예: 입력 모달이 떠 있어도 닫기 버튼을 누를 수 있게)
  zIndex?: string
}

export function Header({ variant = "home", showLogo = true, onClose, closeDisabled, className, zIndex = "z-40" }: HeaderProps) {
  return (
    <header
      className={`relative ${zIndex} flex items-center justify-between px-5 pb-4 bg-white shrink-0 ${className ?? ""}`}
      style={{ paddingTop: "max(16px, env(safe-area-inset-top))" }}
    >
      {variant === "home" ? (
        <IconButton aria-label="메뉴">
          <Icon name="menu" />
        </IconButton>
      ) : (
        <span className="size-6" aria-hidden />
      )}

      <h1 className={`type-label-sm text-black text-center ${showLogo ? "" : "invisible"}`}>
        ZZUGGUM<span className="text-brand">i</span>
      </h1>

      {variant === "home" ? (
        <IconButton aria-label="프로필">
          <Icon name="user-circle" />
        </IconButton>
      ) : (
        <IconButton aria-label="닫기" onClick={onClose} disabled={closeDisabled}>
          <Icon name="close" className="size-[13.8px]" />
        </IconButton>
      )}
    </header>
  )
}
