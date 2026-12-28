"use client"

import { Icon } from "@/components/common/icon"
import { Header } from "@/components/home/header"
import { useEffect, useRef, useState } from "react"

interface CameraScreenProps {
  onClose: () => void
  onCapture: (imageData: string) => void
}

export function CameraScreen({ onClose, onCapture }: CameraScreenProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const [isReady, setIsReady] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment")

  const [zoomLevel, setZoomLevel] = useState<number>(1)

  // 0.5x(초광각) 지원 방식
  // - "device": 카메라 목록에 초광각 렌즈가 따로 있음 (아이폰 사파리 등) → 그 렌즈로 바꿔 켠다
  // - "zoom": 카메라가 0.5배 줌을 지원함 (일부 안드로이드) → 줌 값을 바꾼다
  // - null: 지원 안 함 → 0.5x 버튼을 숨긴다
  const [ultraWideMode, setUltraWideMode] = useState<"device" | "zoom" | null>(null)
  const ultraWideDeviceIdRef = useRef<string | null>(null)
  const [lens, setLens] = useState<"main" | "ultra">("main")
  const [isZoomUltraWide, setIsZoomUltraWide] = useState(false)
  const isUltraWide = lens === "ultra" || isZoomUltraWide
  const zoomLevels = ultraWideMode ? [0.5, 1, 2, 3] : [1, 2, 3]

  const initialDistance = useRef<number | null>(null)
  const initialZoom = useRef<number>(1)

  // Safari iOS는 가로(landscape) 픽셀 버퍼를 반환할 수 있다.
  // 이 경우 video를 CSS로 90° 회전해 세로 화각으로 보여준다.
  const [isLandscapeStream, setIsLandscapeStream] = useState(false)

  useEffect(() => {
    async function startCamera() {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop())
      }
      // 렌즈 전환 중에는 영상을 숨겨 빈 비디오(작은 사각형)가 보이지 않게 한다
      setIsReady(false)

      const ultraWideId = ultraWideDeviceIdRef.current
      const useUltraWideDevice = lens === "ultra" && facingMode === "environment" && !!ultraWideId

      try {
        // height 제약을 제거해 Safari가 망원(2x) 렌즈 대신 광각(1x) 렌즈를 선택하도록 한다.
        const stream = await navigator.mediaDevices.getUserMedia({
          video: useUltraWideDevice
            ? { deviceId: { exact: ultraWideId! }, width: { ideal: 1080 } }
            : { facingMode: facingMode, width: { ideal: 1080 } },
        })

        streamRef.current = stream

        // 기본(1x) 후면 카메라가 켜졌을 때 초광각 지원 여부를 확인한다
        if (facingMode === "environment" && lens === "main") {
          const devices = await navigator.mediaDevices.enumerateDevices()
          const ultraWide = devices.find(
            d => d.kind === "videoinput" &&
              /ultra\s*wide|울트라\s*와이드|초광각/i.test(d.label) &&
              !/front|전면/i.test(d.label)
          )
          ultraWideDeviceIdRef.current = ultraWide?.deviceId ?? null

          const caps = stream.getVideoTracks()[0]?.getCapabilities?.() as
            (MediaTrackCapabilities & { zoom?: { min: number } }) | undefined
          setUltraWideMode(ultraWide ? "device" : caps?.zoom && caps.zoom.min <= 0.5 ? "zoom" : null)
        }

        if (videoRef.current) {
          videoRef.current.srcObject = stream
          videoRef.current.onloadedmetadata = () => {
            const v = videoRef.current!
            // 스트림이 가로이고 화면이 세로이면 회전 모드 활성화
            setIsLandscapeStream(v.videoWidth > v.videoHeight && window.innerWidth < window.innerHeight)
            // 실제로 화면이 재생되기 시작한 뒤에 영상을 보여준다
            v.play().catch(() => {}).finally(() => setIsReady(true))
          }
        }
      } catch (err) {
        console.error("Camera access error:", err)
        if (useUltraWideDevice) {
          // 초광각 렌즈를 못 켜면 1x로 되돌린다
          ultraWideDeviceIdRef.current = null
          setUltraWideMode(null)
          setLens("main")
          return
        }
        setError("카메라에 접근할 수 없습니다")
      }
    }

    startCamera()

    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop())
      }
    }
  }, [facingMode, lens])

  const handleClose = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop())
    }
    onClose()
  }

  const handleCapture = () => {
    const video = videoRef.current
    const canvas = canvasRef.current
    const container = video?.parentElement

    if (!video || !canvas || !container) return

    // Figma 사진 카드 비율 350×640
    const targetAspect = 350 / 640
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    if (isLandscapeStream) {
      canvas.width = 1080
      canvas.height = Math.round(1080 / targetAspect)

      ctx.translate(canvas.width / 2, canvas.height / 2)
      const rotDir = facingMode === "user" ? -1 : 1
      ctx.rotate(rotDir * Math.PI / 2)
      if (facingMode === "user") ctx.scale(-1, 1)

      const dstW = canvas.height
      const dstH = canvas.width
      const srcW = video.videoWidth / zoomLevel
      const srcH = video.videoHeight / zoomLevel
      const srcX = (video.videoWidth - srcW) / 2
      const srcY = (video.videoHeight - srcH) / 2

      ctx.drawImage(video, srcX, srcY, srcW, srcH, -dstW / 2, -dstH / 2, dstW, dstH)
    } else {
      const videoAspect = video.videoWidth / video.videoHeight
      let cropWidth = video.videoWidth
      let cropHeight = video.videoHeight
      let cropX = 0
      let cropY = 0

      if (videoAspect > targetAspect) {
        cropWidth = video.videoHeight * targetAspect
        cropX = (video.videoWidth - cropWidth) / 2
      } else {
        cropHeight = video.videoWidth / targetAspect
        cropY = (video.videoHeight - cropHeight) / 2
      }

      const sourceWidth = cropWidth / zoomLevel
      const sourceHeight = cropHeight / zoomLevel
      const sourceX = cropX + (cropWidth - sourceWidth) / 2
      const sourceY = cropY + (cropHeight - sourceHeight) / 2

      canvas.width = 1080
      canvas.height = Math.round(1080 / targetAspect)

      if (facingMode === "user") {
        ctx.translate(canvas.width, 0)
        ctx.scale(-1, 1)
      }

      ctx.drawImage(video, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, canvas.width, canvas.height)
    }

    const imageData = canvas.toDataURL("image/jpeg", 0.9)
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop())
    }
    onCapture(imageData)
  }

  const selectZoom = async (level: number) => {
    if (level < 1) {
      if (ultraWideMode === "device") {
        setLens("ultra")
      } else if (ultraWideMode === "zoom") {
        try {
          await streamRef.current?.getVideoTracks()[0]?.applyConstraints({ advanced: [{ zoom: level } as MediaTrackConstraintSet] })
          setIsZoomUltraWide(true)
        } catch (e) {
          console.error(e)
          return
        }
      }
      setZoomLevel(1)
      return
    }

    if (lens === "ultra") setLens("main")
    if (isZoomUltraWide) {
      try {
        await streamRef.current?.getVideoTracks()[0]?.applyConstraints({ advanced: [{ zoom: 1 } as MediaTrackConstraintSet] })
      } catch (e) {
        console.error(e)
      }
      setIsZoomUltraWide(false)
    }
    setZoomLevel(level)
  }

  const isZoomSelected = (level: number) =>
    level < 1 ? isUltraWide : !isUltraWide && Math.abs(zoomLevel - level) < 0.1

  const toggleCamera = () => {
    setFacingMode(prev => prev === "environment" ? "user" : "environment")
    setZoomLevel(1)
    setLens("main")
    setIsZoomUltraWide(false)
    setUltraWideMode(null)
  }

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      )
      initialDistance.current = dist
      initialZoom.current = zoomLevel
    }
  }

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && initialDistance.current !== null) {
      const currentDist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      )
      const scaleFactor = currentDist / initialDistance.current
      const newZoom = Math.min(Math.max(1, initialZoom.current * scaleFactor), 5)
      setZoomLevel(newZoom)
    }
  }

  const handleTouchEnd = () => {
    initialDistance.current = null
  }

  // 가로 스트림을 세로 화각으로 보여주기 위한 비디오 스타일
  const videoStyle: React.CSSProperties = isLandscapeStream
    ? {
        position: "absolute",
        // 회전 전: 요소를 세로 길이×가로 길이로 설정, 90° 회전 후 컨테이너를 가득 채움
        width: "100dvh",
        height: "100dvw",
        top: "50%",
        left: "50%",
        objectFit: "cover",
        transform: `translate(-50%, -50%) rotate(${facingMode === "user" ? -90 : 90}deg) scale(${zoomLevel})`,
      }
    : {
        transform: `scale(${facingMode === "user" ? -zoomLevel : zoomLevel}, ${zoomLevel})`,
      }

  return (
    <div
      className="fixed inset-0 bg-black z-50 overflow-hidden flex flex-col"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
    >
      {/* 다른 화면과 같은 상단바: 가운데 로고 + 오른쪽 닫기 */}
      <Header variant="sub" onClose={handleClose} />

      <div className="relative flex-1 min-h-0 overflow-hidden">
      <div className="absolute inset-0 w-full h-full bg-black">
        {error ? (
          <div className="absolute inset-0 flex items-center justify-center">
            <p className="text-white text-center px-8 text-sm">{error}</p>
          </div>
        ) : (
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={`${isLandscapeStream ? "" : "absolute inset-0 w-full h-full object-cover"} transition-[transform,opacity] duration-75 ease-out ${isReady ? "opacity-100" : "opacity-0"}`}
            style={videoStyle}
          />
        )}
      </div>

      <div className="relative z-10 flex flex-col h-full justify-between pointer-events-none">

        <div aria-hidden />

        <div
          className="relative flex flex-col items-center gap-5 w-full pointer-events-auto"
          style={{ paddingBottom: "max(40px, calc(env(safe-area-inset-bottom) + 16px))" }}
        >
          {/* Figma "Frame 81": 반투명 흰색 알약, label-large */}
          <div className="flex items-center justify-center gap-2 px-6 py-2 rounded-full bg-white/50 backdrop-blur-sm">
            {zoomLevels.map((level) => {
              const selected = isZoomSelected(level)
              return (
                <button
                  key={level}
                  type="button"
                  onClick={() => selectZoom(level)}
                  aria-pressed={selected}
                  className={`type-label-lg transition-[color,opacity,transform] duration-150 active:scale-90 outline-none focus-visible:underline ${
                    selected ? "text-brand font-bold" : "text-black hover:opacity-60"
                  }`}
                >
                  {level}x
                </button>
              )
            })}
          </div>

          {/* Figma "Frame 55": 흰색 40px 셔터 */}
          <button
            type="button"
            onClick={handleCapture}
            disabled={!isReady}
            className="size-10 rounded-full bg-white transition-[background-color,transform] duration-150 hover:bg-white/85 active:bg-white/70 active:scale-90 disabled:opacity-50 outline-none focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:ring-offset-2 focus-visible:ring-offset-black"
            aria-label="촬영하기"
          />

          {/* Figma "repeat-04": 왼쪽 39px, 셔터와 같은 높이 */}
          <button
            type="button"
            onClick={toggleCamera}
            className="absolute left-[39px] bottom-0 flex items-center justify-center size-10 -translate-x-2 rounded-full transition-[background-color,transform] duration-300 hover:bg-white/10 active:bg-white/20 active:rotate-180"
            style={{ bottom: "max(40px, calc(env(safe-area-inset-bottom) + 16px))" }}
            aria-label="카메라 전환"
          >
            <Icon name="repeat" />
          </button>
        </div>
      </div>
      </div>

      <canvas ref={canvasRef} className="hidden" />
    </div>
  )
}
