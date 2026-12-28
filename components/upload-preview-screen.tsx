"use client"

import { useState, useRef } from "react"
import { Header } from "@/components/home/header"
import { Icon, type IconName } from "@/components/common/icon"
import { Button } from "@/components/common/button"
import { Modal, ModalActions, ModalTitle } from "@/components/common/modal"

// 1. 텍스트 입력/수정용 모달 (Figma 1-1)
const TextModal = ({
  initialText,
  onClose,
  onRegister,
  showCancel
}: {
  initialText: string,
  onClose: () => void,
  onRegister: (text: string) => void,
  showCancel: boolean
}) => {
  const [text, setText] = useState(initialText);
  const submit = () => { if (text.trim()) onRegister(text.trim()); };

  return (
    <Modal belowHeader>
      <p className="type-title-md text-black text-center">궁금한 것을 물어봐요</p>

      <input
        type="text"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) submit(); }}
        placeholder="텍스트를 입력하세요"
        autoFocus
        // 키보드 위 자동완성·추천 줄을 최대한 띄우지 않는다
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        enterKeyHint="done"
        className="w-full py-3 px-4 rounded-lg bg-line/50 border border-transparent text-center type-body-lg text-black placeholder:text-subtle outline-none transition-colors hover:bg-line/70 focus:border-brand"
      />

      <ModalActions>
        {showCancel && <Button variant="secondary" onClick={onClose}>취소</Button>}
        <Button onClick={submit} disabled={!text.trim()}>등록</Button>
      </ModalActions>
    </Modal>
  );
};

// 2. 투표 작성용 모달 (Figma 투표 모달1·2)
const PollModal = ({
  initialOptions,
  onClose,
  onRegister
}: {
  initialOptions?: string[],
  onClose: () => void,
  onRegister: (options: string[]) => void
}) => {
  const [options, setOptions] = useState<string[]>(
    initialOptions && initialOptions.length > 0 ? initialOptions : ["", ""]
  );

  // 현재 칸이 모두 채워져 있고 3개 미만일 때만 추가 가능
  const canAddOption = options.length < 3 && options.every(opt => opt.trim() !== "");

  const addOption = () => {
    if (canAddOption) setOptions([...options, ""]);
  };

  const handleOptionChange = (index: number, value: string) => {
    const newOptions = [...options];
    newOptions[index] = value;
    setOptions(newOptions);
  };

  return (
    <Modal belowHeader>
      <ModalTitle title="무엇을 투표하시겠어요?" description="최대 3개까지 선택지를 작성할 수 있습니다" />

      <div className="w-full flex flex-col gap-2">
        {options.map((option, index) => (
          <input
            key={index}
            type="text"
            value={option}
            onChange={(e) => handleOptionChange(index, e.target.value)}
            placeholder="항목을 입력해 주세요"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint="done"
            className="w-full px-4 py-3 rounded-lg bg-white border border-brand type-body-md text-black placeholder:text-subtle outline-none transition-shadow hover:shadow-[0_0_0_1px_var(--color-brand-line)] focus:shadow-[0_0_0_3px_var(--color-brand-soft)]"
          />
        ))}
        {/* 추가 버튼: 항상 보이고, 지금 있는 칸을 모두 채우면(최대 3개 전) 주황색으로 활성화 */}
        <button
          type="button"
          onClick={addOption}
          disabled={!canAddOption}
          aria-label="항목 추가"
          className={`w-full py-3 px-10 rounded-lg bg-white border border-dashed flex items-center justify-center transition-[background-color,border-color,transform] duration-150 ${
            canAddOption
              ? "border-brand hover:bg-brand-soft/50 active:bg-brand-soft active:scale-[0.98]"
              : "border-brand-line cursor-not-allowed"
          }`}
        >
          <Icon name={canAddOption ? "plus-active" : "plus"} />
        </button>
      </div>

      <ModalActions>
        <Button variant="secondary" onClick={onClose}>취소</Button>
        <Button onClick={() => onRegister(options.filter(opt => opt.trim() !== "").map(opt => opt.trim()))}>등록</Button>
      </ModalActions>
    </Modal>
  );
};

// 하단 도구 버튼 (Figma "Frame 82")
const ToolButton = ({
  icon,
  label,
  active,
  onClick,
}: {
  icon: IconName
  label: string
  active?: boolean
  onClick: () => void
}) => (
  <button
    type="button"
    onClick={onClick}
    aria-pressed={active}
    className={`flex flex-col items-center justify-center gap-1 px-2 py-1 -mx-2 -my-1 rounded-lg transition-[background-color,transform] duration-150 active:scale-95 outline-none focus-visible:ring-2 focus-visible:ring-brand/40 ${
      active ? "bg-brand-soft" : "hover:bg-black/5 active:bg-black/10"
    }`}
  >
    <Icon name={icon} />
    <span className={`type-label-sm whitespace-nowrap ${active ? "text-brand" : "text-on-bg"}`}>{label}</span>
  </button>
)

interface UploadPreviewScreenProps {
  onClose: () => void
  onUpload: (questionText: string, mergedImage?: string, pollOptions?: string[]) => void
  capturedImage?: string
}

export function UploadPreviewScreen({ 
  onClose, 
  onUpload,
  capturedImage
}: UploadPreviewScreenProps) {
  const [step, setStep] = useState<"text" | "mosaic">("text")
  const [questionText, setQuestionText] = useState("")
  const [pollOptions, setPollOptions] = useState<string[]>([])
  const [isMosaicMode, setIsMosaicMode] = useState(false)
  const [isEraserMode, setIsEraserMode] = useState(false)
  
  // 모달 상태 관리
  const [isTextModalOpen, setIsTextModalOpen] = useState(true)
  const [isPollModalOpen, setIsPollModalOpen] = useState(false)
  
  const [strokes, setStrokes] = useState<{x: number, y: number}[][]>([])
  const [currentStroke, setCurrentStroke] = useState<{x: number, y: number}[]>([])
  const [isPointerDown, setIsPointerDown] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  // 사진을 찍은 뒤 X를 누르면 바로 나가지 않고 확인 모달(Figma "1번 나가기 모달")을 띄운다
  const [isExitModalOpen, setIsExitModalOpen] = useState(false)
  
  const containerRef = useRef<HTMLDivElement>(null)

  const handleMosaicIconClick = () => {
    setIsMosaicMode(prev => !prev)
    setIsEraserMode(false)
  }

  const handleEraserIconClick = () => {
    setIsEraserMode(prev => !prev)
    setIsMosaicMode(false)
  }

  const handlePointerDown = (e: React.PointerEvent) => {
    if (step !== "mosaic" || (!isMosaicMode && !isEraserMode)) return
    setIsPointerDown(true)
    const rect = e.currentTarget.getBoundingClientRect()
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top

    if (isMosaicMode) {
      setCurrentStroke([{ x, y }])
    } else if (isEraserMode) {
      setStrokes(prev => prev.filter(stroke => !stroke.some(p => Math.hypot(p.x - x, p.y - y) < 30)))
    }
  }

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isPointerDown || step !== "mosaic") return
    const rect = e.currentTarget.getBoundingClientRect()
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top

    if (isMosaicMode) {
      setCurrentStroke(prev => [...prev, { x, y }])
    } else if (isEraserMode) {
      setStrokes(prev => prev.filter(stroke => !stroke.some(p => Math.hypot(p.x - x, p.y - y) < 30)))
    }
  }

  const handlePointerUp = () => {
    setIsPointerDown(false)
    if (isMosaicMode && currentStroke.length > 0) {
      setStrokes(prev => [...prev, currentStroke])
      setCurrentStroke([])
    }
  }

  const handleUploadClick = async () => {
    if (isUploading) return
    if (!capturedImage) {
      onUpload(questionText, capturedImage, pollOptions)
      return
    }
    setIsUploading(true)
    try {
      const container = containerRef.current
      if (!container) {
        onUpload(questionText, capturedImage, pollOptions)
        return
      }

      if (typeof window === "undefined") return

      const img = new window.Image()
      img.crossOrigin = "anonymous"
      await new Promise((resolve, reject) => {
        img.onload = resolve
        img.onerror = reject
        img.src = capturedImage
      })

      // 카드 비율이 기기마다 달라서, 화면에 보이는 영역(object-cover 가운데)만 잘라 올린다
      const { clientWidth, clientHeight } = container
      const cardAspect = clientWidth / clientHeight
      let sx = 0, sy = 0, sw = img.width, sh = img.height
      if (img.width / img.height > cardAspect) {
        sw = img.height * cardAspect
        sx = (img.width - sw) / 2
      } else {
        sh = img.width / cardAspect
        sy = (img.height - sh) / 2
      }
      const outWidth = Math.round(sw)
      const outHeight = Math.round(sh)
      const canvas = document.createElement("canvas")
      canvas.width = outWidth
      canvas.height = outHeight
      const ctx = canvas.getContext("2d")
      if (!ctx) {
        onUpload(questionText, capturedImage, pollOptions)
        return
      }

      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outWidth, outHeight)

      if (strokes.length > 0 || currentStroke.length > 0) {
        const strokeScale = outWidth / clientWidth
        const allStrokes = currentStroke.length > 0 ? [...strokes, currentStroke] : strokes

        // Blur via multi-step downsample → smooth upsample (works on all browsers including iOS Safari)
        const blurFactor = Math.max(4, Math.round(20 * strokeScale))
        const smallW = Math.max(1, Math.round(outWidth / blurFactor))
        const smallH = Math.max(1, Math.round(outHeight / blurFactor))

        const smallCanvas = document.createElement("canvas")
        smallCanvas.width = smallW
        smallCanvas.height = smallH
        const smallCtx = smallCanvas.getContext("2d")

        const mosaicCanvas = document.createElement("canvas")
        mosaicCanvas.width = outWidth
        mosaicCanvas.height = outHeight
        const mosaicCtx = mosaicCanvas.getContext("2d")

        if (smallCtx && mosaicCtx) {
          smallCtx.imageSmoothingEnabled = true
          smallCtx.imageSmoothingQuality = "high"
          smallCtx.drawImage(img, sx, sy, sw, sh, 0, 0, smallW, smallH)

          // smooth upsample → blur effect (not pixelation)
          mosaicCtx.imageSmoothingEnabled = true
          mosaicCtx.imageSmoothingQuality = "high"
          mosaicCtx.drawImage(smallCanvas, 0, 0, outWidth, outHeight)

          const maskCanvas = document.createElement("canvas")
          maskCanvas.width = outWidth
          maskCanvas.height = outHeight
          const maskCtx = maskCanvas.getContext("2d")
          if (maskCtx) {
            maskCtx.strokeStyle = "black"
            maskCtx.fillStyle = "black"
            maskCtx.lineWidth = 50 * strokeScale
            maskCtx.lineCap = "round"
            maskCtx.lineJoin = "round"
            maskCtx.shadowColor = "black"
            maskCtx.shadowBlur = 8 * strokeScale
            allStrokes.forEach(stroke => {
              if (stroke.length === 0) return
              if (stroke.length === 1) {
                maskCtx.beginPath()
                maskCtx.arc(stroke[0].x * strokeScale, stroke[0].y * strokeScale, 25 * strokeScale, 0, Math.PI * 2)
                maskCtx.fill()
              } else {
                maskCtx.beginPath()
                maskCtx.moveTo(stroke[0].x * strokeScale, stroke[0].y * strokeScale)
                for (let i = 1; i < stroke.length; i++) maskCtx.lineTo(stroke[i].x * strokeScale, stroke[i].y * strokeScale)
                maskCtx.stroke()
              }
            })
            maskCtx.shadowColor = "transparent"
            maskCtx.shadowBlur = 0
            maskCtx.globalCompositeOperation = "source-in"
            maskCtx.drawImage(mosaicCanvas, 0, 0)
            ctx.globalCompositeOperation = "source-over"
            ctx.drawImage(maskCanvas, 0, 0)
          }
        }
      }

      const mergedImageData = canvas.toDataURL("image/jpeg", 0.9)
      onUpload(questionText, mergedImageData, pollOptions)
    } catch (e) {
      console.error(e)
      onUpload(questionText, capturedImage, pollOptions)
    } finally {
      setIsUploading(false)
    }
  }

  const isToolMode = step === "mosaic" && (isMosaicMode || isEraserMode)

  return (
    <div className="fixed inset-0 bg-white z-50 flex flex-col overflow-hidden">
      <Header variant="sub" showLogo={isTextModalOpen && step === "text"} onClose={() => setIsExitModalOpen(true)}
        zIndex="z-[105]"
        // 입력 모달이 떠 있을 때도 X는 누를 수 있게 모달 위에 두되, 배경처럼 어둡게 보이게 한다
        className={(isTextModalOpen || isPollModalOpen) && !isExitModalOpen ? "after:absolute after:inset-0 after:bg-black/40 after:pointer-events-none" : ""}
      />

      {/* 사진 카드: 좌우 20px 여백에 꽉 맞추고 세로는 남는 공간을 채움 (라운드 12) */}
      <div className="flex-1 min-h-0 flex px-5 pt-10">
        <div
          ref={containerRef}
          className={`relative w-full h-full bg-line rounded-xl overflow-hidden ${isToolMode ? "touch-none cursor-crosshair" : ""}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
        >
          {capturedImage && <img src={capturedImage} alt="촬영한 사진" className="absolute inset-0 w-full h-full object-cover pointer-events-none" />}

          {capturedImage && (strokes.length > 0 || currentStroke.length > 0) && (
            <svg className="absolute inset-0 w-full h-full pointer-events-none z-10">
              <defs>
                <filter id="mosaicBlur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="16" /></filter>
                <mask id="brushMask">
                  <rect width="100%" height="100%" fill="black" />
                  {[...strokes, currentStroke].map((stroke, i) => {
                    if (stroke.length === 0) return null
                    if (stroke.length === 1) return <circle key={i} cx={stroke[0].x} cy={stroke[0].y} r="25" fill="white" />
                    return <path key={i} d={`M ${stroke.map(p => `${p.x} ${p.y}`).join(' L ')}`} stroke="white" strokeWidth="50" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                  })}
                </mask>
              </defs>
              <image href={capturedImage} width="100%" height="100%" preserveAspectRatio="xMidYMid slice" filter="url(#mosaicBlur)" mask="url(#brushMask)" />
            </svg>
          )}

          {questionText && (
            <div className="absolute left-4 top-4 max-w-[calc(100%-32px)] px-3 py-1 rounded bg-line/70 z-30 pointer-events-none">
              <p className="type-title-sm text-black line-clamp-2 break-words">{questionText}</p>
            </div>
          )}
        </div>
      </div>

      {/* 하단 도구 막대 (Figma "Frame 82") */}
      <div
        className="shrink-0 px-5"
        style={{ paddingBottom: "max(40px, calc(env(safe-area-inset-bottom) + 16px))" }}
      >
        <div className={`w-full max-w-[350px] mx-auto flex items-center justify-between py-3 ${step === "mosaic" ? "" : "invisible"}`}>
          <ToolButton icon="text" label="텍스트" onClick={() => setIsTextModalOpen(true)} />
          <ToolButton icon="grid" label="모자이크" active={isMosaicMode} onClick={handleMosaicIconClick} />
          <ToolButton icon="eraser" label="지우개" active={isEraserMode} onClick={handleEraserIconClick} />
          <ToolButton icon="inbox" label="투표" active={pollOptions.length > 0} onClick={() => setIsPollModalOpen(true)} />
          <Button onClick={handleUploadClick} disabled={isUploading} className="pl-[17px] pr-[13px]">
            {isUploading ? "업로드 중" : "업로드"}
            <Icon name="arrow-right" />
          </Button>
        </div>
      </div>

      {/* 나가기 확인 중에는 입력 모달을 숨긴다 (입력한 내용은 유지) */}
      <div className={isExitModalOpen ? "hidden" : "contents"}>
      {/* 텍스트 입력/수정 모달 */}
      {isTextModalOpen && (
        <TextModal
          initialText={questionText}
          showCancel={step === "mosaic"}
          onClose={() => {
            setIsTextModalOpen(false);
            setStep("mosaic");
          }}
          onRegister={(text) => {
            setQuestionText(text);
            setIsTextModalOpen(false);
            setStep("mosaic");
          }}
        />
      )}

      {/* 투표 선택지 입력 모달 */}
      {isPollModalOpen && (
        <PollModal
          initialOptions={pollOptions}
          onClose={() => setIsPollModalOpen(false)}
          onRegister={(options) => {
            setPollOptions(options);
            setIsPollModalOpen(false);
          }}
        />
      )}
      </div>

      {/* 나가기 확인 모달 (Figma "1번 나가기 모달") — 다른 모달 위에 뜨도록 z-index를 높인다 */}
      {isExitModalOpen && (
        <Modal zIndex="z-[110]">
          <ModalTitle title="삭제하시겠습니까?" description="작업한 먹물은 저장되지 않아요" />
          <ModalActions>
            <Button variant="secondary" onClick={onClose}>나가기</Button>
            <Button onClick={() => setIsExitModalOpen(false)}>계속 진행 하기</Button>
          </ModalActions>
        </Modal>
      )}
    </div>
  )
}
