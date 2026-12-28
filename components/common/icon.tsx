import Image from "next/image"

// public/icons 에 있는 Figma 아이콘 (원본 크기 그대로 사용)
const ICONS = {
  menu: 24,
  "user-circle": 24,
  "camera-white": 24,
  repeat: 24,
  close: 13.8,
  text: 24,
  grid: 24,
  eraser: 24,
  inbox: 24,
  "arrow-right": 16,
  plus: 20,
  "plus-active": 20,
  "thumbs-up-sm": 16,
  "thumbs-down-sm": 16,
  "thumbs-up-lg": 32,
  "thumbs-down-lg": 32,
  "thumbs-up-white": 16,
  "thumbs-down-white": 16,
} as const

export type IconName = keyof typeof ICONS

export function Icon({ name, className }: { name: IconName; className?: string }) {
  const size = ICONS[name]
  return (
    <Image
      src={`/icons/${name}.svg`}
      alt=""
      aria-hidden
      width={size}
      height={size}
      className={`shrink-0 pointer-events-none select-none ${className ?? ""}`}
    />
  )
}
