import type { ButtonHTMLAttributes } from "react"

type Variant = "primary" | "secondary"

const VARIANTS: Record<Variant, string> = {
  primary:
    "bg-brand border-brand text-on-brand hover:bg-brand-hover hover:border-brand-hover active:bg-brand-pressed active:border-brand-pressed",
  secondary:
    "bg-line border-line text-on-secondary hover:bg-line-hover hover:border-line-hover active:bg-line-pressed active:border-line-pressed",
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
}

// Figma "btn": 높이 34, 라운드 8, label-medium(600)
export function Button({ variant = "primary", className, type = "button", ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={`flex items-center justify-center gap-2 px-[25px] py-[9px] rounded-lg border type-label-md font-semibold whitespace-nowrap transition-[background-color,border-color,transform] duration-150 active:scale-[0.98] outline-none focus-visible:ring-2 focus-visible:ring-brand/40 focus-visible:ring-offset-1 disabled:opacity-40 disabled:pointer-events-none ${VARIANTS[variant]} ${className ?? ""}`}
      {...props}
    />
  )
}

// 아이콘만 있는 버튼 (헤더 메뉴/닫기 등)
export function IconButton({ className, type = "button", ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type={type}
      className={`relative flex items-center justify-center size-6 rounded-full transition-[background-color,transform] duration-150 before:absolute before:-inset-2 before:rounded-full before:transition-colors hover:before:bg-black/5 active:before:bg-black/10 active:scale-95 outline-none focus-visible:before:ring-2 focus-visible:before:ring-brand/40 disabled:opacity-30 disabled:pointer-events-none ${className ?? ""}`}
      {...props}
    />
  )
}
