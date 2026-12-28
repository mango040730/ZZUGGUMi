"use client"

import { Icon } from "@/components/common/icon"

interface CameraButtonProps {
  onClick?: () => void
}

// Figma home "Frame 55": 40×40 주황 원, 아이콘 24, 하단에서 40px
export function CameraButton({ onClick }: CameraButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="absolute left-1/2 -translate-x-1/2 z-30 p-2 rounded-full bg-brand transition-[background-color,transform] duration-150 hover:bg-brand-hover active:bg-brand-pressed active:scale-90 outline-none focus-visible:ring-2 focus-visible:ring-brand/40 focus-visible:ring-offset-2"
      style={{ bottom: "max(40px, calc(env(safe-area-inset-bottom) + 16px))" }}
      aria-label="사진 찍기"
    >
      <Icon name="camera-white" />
    </button>
  )
}
