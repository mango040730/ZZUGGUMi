"use client"

import { useState, useEffect, useRef } from "react"
import Image from "next/image"
import { Header } from "@/components/home/header"
import { Icon } from "@/components/common/icon"
import { Button } from "@/components/common/button"
import { Modal, ModalActions, ModalTitle } from "@/components/common/modal"

export interface PollOption {
  text: string
  votes: number
}

export interface Post {
  id: string
  imageData: string
  questionText: string
  createdAt: number
  poll?: PollOption[]
  upCount?: number
  downCount?: number
}

interface FloatingCardsProps {
  userPosts?: Post[]
  onVote?: (postId: string, optionIndex: number, updatedPoll: PollOption[]) => void
  onReaction?: (postId: string, upCount: number, downCount: number) => void
}

// 홈 3D 터널 설정
//  step: 카드 사이 각도, radius: 원통 반지름(px), viewerOffset: 보는 위치(원통 중심보다 앞쪽, 반지름 비율)
//  gap: 가운데 기준 사진 사이 간격(px), margin: 상단바·카메라 버튼과의 여백(px), minDepth: 이보다 가까우면 숨김
const TUNNEL = { step: 9, radius: 1000, viewerOffset: 0.616, gap: 16, margin: 20, minDepth: 0.03, rows: 3, aspect: 1.5, radiusPx: 8 }

// 3줄 묶음이 화면 양 끝(가장 크게 보이는 곳)에서도 band 높이 안에 들어오도록 원근 거리를 찾는다
function fitTunnel(width: number, bandH: number) {
  const { radius: R, step, viewerOffset: off, gap, rows, aspect } = TUNNEL
  const chord = 2 * R * Math.sin(((step / 2) * Math.PI) / 180)
  const layout = (P: number) => {
    const g = (gap * R * (1 - off)) / P // 가운데에서 gap(px)로 보이는 실제 간격
    const cardW = Math.max(1, chord - g)
    const cardH = cardW * aspect
    const stackH = rows * cardH + (rows - 1) * g
    // 화면 끝(x = width/2)에 오는 각도
    let lo = 0, hi = Math.acos(off) - 1e-4
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2
      if ((P * Math.sin(mid)) / (Math.cos(mid) - off) < width / 2) lo = mid
      else hi = mid
    }
    const edgeH = (stackH * P) / (R * (Math.cos(lo) - off))
    return { P, g, cardW, cardH, edgeH }
  }
  let lo = 5, hi = 5000
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2
    if (layout(mid).edgeH < bandH) lo = mid
    else hi = mid
  }
  return layout(lo)
}
// 가만히 있을 때 줄마다 흐르는 속도 (도/프레임): 위는 오른쪽, 가운데는 왼쪽, 아래는 오른쪽으로 조금 빠르게
const ROW_DRIFT = [0.012, -0.008, 0.018]
// 손을 뗀 뒤 자동으로 다시 흐르기까지 기다리는 시간
const AUTO_RESUME_MS = 3000
// 사진이 들어갈 줄 (0 위, 1 가운데, 2 아래): id의 숫자로 정해서 항상 같은 줄에 있게 한다
function rowOfPost(id: string) {
  const digits = id.match(/\d+/g)
  const n = digits ? Number(digits[digits.length - 1].slice(-6)) : [...id].reduce((a, c) => a + c.charCodeAt(0), 0)
  return n % TUNNEL.rows
}

// 사진이 적어도 띠가 끊겨 보이지 않도록 최소 칸 수 (같은 사진 반복)
const MIN_SLOTS = 16

// 피드 카드 내용: 사진 + 왼쪽 위 질문 칩 (Figma "Frame 92")
function FeedCardContent({ post, alt }: { post: Post; alt: string }) {
  return (
    <>
      <Image src={post.imageData} alt={alt} fill className="object-cover pointer-events-none" unoptimized />
      {post.questionText && (
        <div className="absolute left-4 top-4 max-w-[calc(100%-32px)] px-3 py-1 rounded bg-line/70 z-20">
          <p className="type-title-sm text-black line-clamp-2 break-words">{post.questionText}</p>
        </div>
      )}
    </>
  )
}

function ReactionCount({ icon, count }: { icon: "thumbs-up-sm" | "thumbs-down-sm"; count: number }) {
  return (
    <div className="flex items-center gap-1">
      <Icon name={icon} />
      <span className="type-label-sm text-ink">{count}개</span>
    </div>
  )
}

export function FloatingCards({ userPosts = [], onVote, onReaction }: FloatingCardsProps) {
  // 줄마다 따로 움직인다 (위·가운데·아래)
  const [rowAngles, setRowAngles] = useState<number[]>([0, 0, 0])
  const rowAnglesRef = useRef<number[]>([0, 0, 0])
  const rowVelocityRef = useRef<number[]>([0, 0, 0])
  const dragRowRef = useRef(1)
  // 줄마다 마지막으로 손댄 시각: 그 줄만 3초 동안 자동 흐름을 멈추고 사용자가 조절한다
  const lastInteractionRef = useRef<number[]>([0, 0, 0])
  const containerRef = useRef<HTMLDivElement>(null)
  const [containerWidth, setContainerWidth] = useState(390)
  // 상단바 아래 20px ~ 카메라 버튼 위 20px 영역
  const [band, setBand] = useState({ top: 20, height: 500 })
  
  const [tick, setTick] = useState(0)
  const userPostsRef = useRef(userPosts)

  useEffect(() => {
    userPostsRef.current = userPosts
  }, [userPosts])

  const [selectedPost, setSelectedPost] = useState<Post | null>(null)
  const [feedbackQueue, setFeedbackQueue] = useState<Post[]>([])
  const [currentQueueIndex, setCurrentQueueIndex] = useState(0)
  const [showTutorial, setShowTutorial] = useState(true)

  const [dragStartY, setDragStartY] = useState(0)
  const [swipeOffset, setSwipeOffset] = useState(0)
  const [isDragging, setIsDragging] = useState(false)
  const [swipeOutDirection, setSwipeOutDirection] = useState<"up" | "down" | null>(null)

  const [isResetting, setIsResetting] = useState(false)
  const [showExitModal, setShowExitModal] = useState(false)

  const [showStampToast, setShowStampToast] = useState(false)
  // 투표 모달: 투표하지 않은 게시물이 나오면 한 번 띄운다
  const [dismissedPolls, setDismissedPolls] = useState<Set<string>>(new Set())
  const [pendingVote, setPendingVote] = useState<number | null>(null)
  const toastTimerRef = useRef<NodeJS.Timeout | null>(null)
  const imageContainerRef = useRef<HTMLDivElement>(null)

  const votedOptionsRef = useRef<Record<string, number>>(
    typeof window !== 'undefined'
      ? (() => { try { return JSON.parse(localStorage.getItem('zzuggumi_votes') || '{}') } catch { return {} } })()
      : {}
  )
  const [votedOptions, setVotedOptions] = useState<Record<string, number>>(votedOptionsRef.current)

  const [reviewedPosts, setReviewedPosts] = useState<Set<string>>(() => {
    if (typeof window === 'undefined') return new Set()
    try { return new Set(JSON.parse(localStorage.getItem('zzuggumi_reviewed') || '[]')) } catch { return new Set() }
  })

  const activeQueuePost = selectedPost && currentQueueIndex < feedbackQueue.length ? feedbackQueue[currentQueueIndex] : null
  const isPollModalOpen =
    !!activeQueuePost?.poll?.length &&
    !showTutorial &&
    !showExitModal &&
    !swipeOutDirection &&
    votedOptions[activeQueuePost.id] === undefined &&
    !dismissedPolls.has(activeQueuePost.id)

  const closePollModal = () => {
    if (!activeQueuePost) return
    setDismissedPolls(prev => new Set(prev).add(activeQueuePost.id))
    setPendingVote(null)
  }

  const submitPollModal = () => {
    if (!activeQueuePost || pendingVote === null) return
    handleVote(activeQueuePost.id, pendingVote)
    setPendingVote(null)
  }

  const isSwipingRef = useRef(false)
  const carouselDragRef = useRef(false)
  const carouselLastXRef = useRef(0)
  const carouselTotalDragRef = useRef(0)
  const carouselWasDraggedRef = useRef(false)

  const handleVote = (postId: string, optionIndex: number) => {
    const prevVote = votedOptionsRef.current[postId]
    if (prevVote === optionIndex) return

    votedOptionsRef.current = { ...votedOptionsRef.current, [postId]: optionIndex }

    const post = feedbackQueue.find(p => p.id === postId)
    if (!post?.poll) return

    const poll = post.poll.map((opt, i) => {
      if (i === prevVote) return { ...opt, votes: Math.max(0, opt.votes - 1) }
      if (i === optionIndex) return { ...opt, votes: opt.votes + 1 }
      return opt
    })

    setFeedbackQueue(prev => prev.map(p => p.id === postId ? { ...p, poll } : p))
    setVotedOptions({ ...votedOptionsRef.current })
    try { localStorage.setItem('zzuggumi_votes', JSON.stringify(votedOptionsRef.current)) } catch {}
    onVote?.(postId, optionIndex, poll)
  }

  // 🔄 띠 관성 감속 & 정중앙 타겟 추적 로직
  useEffect(() => {
    let animationFrameId: number

    const rotate = () => {
      // 줄마다: 손을 떼면 관성으로 미끄러지고, 3초간 손대지 않으면 줄마다 다른 방향·속도로 다시 흐른다
      const now = Date.now()
      for (let r = 0; r < TUNNEL.rows; r++) {
        const isDraggingRow = carouselDragRef.current && dragRowRef.current === r
        if (isDraggingRow) continue
        // 손댄 줄만 멈춘다. 3초가 지나면 1초에 걸쳐 부드럽게 다시 흐르기 시작
        const idleMs = now - lastInteractionRef.current[r]
        const driftScale = Math.min(1, Math.max(0, (idleMs - AUTO_RESUME_MS) / 1000))
        const v = rowVelocityRef.current[r]
        if (Math.abs(v) > 0.01) {
          rowVelocityRef.current[r] = v * 0.92
          rowAnglesRef.current[r] += rowVelocityRef.current[r]
        } else {
          rowAnglesRef.current[r] += ROW_DRIFT[r] * driftScale
        }
      }
      setRowAngles([...rowAnglesRef.current])
      setTick(Date.now())

      const posts = userPostsRef.current
      if (posts.length > 0 && typeof window !== 'undefined') {
        // 가운데 줄에서 화면 정중앙에 가장 가까운 사진 = 새 사진이 들어갈 자리
        let middle = posts.map((p, i) => ({ p, i })).filter(({ p }) => rowOfPost(p.id) === 1).map(({ i }) => i)
        if (middle.length === 0) middle = posts.map((_, i) => i)
        const slots = middle.length * Math.ceil(MIN_SLOTS / middle.length)
        const nearest = Math.round(-rowAnglesRef.current[1] / TUNNEL.step)
        ;(window as unknown as { zzuggumiInsertIndex?: number }).zzuggumiInsertIndex = middle[(((nearest % slots) + slots) % slots) % middle.length]
      }

      animationFrameId = requestAnimationFrame(rotate)
    }

    if (!selectedPost) {
      animationFrameId = requestAnimationFrame(rotate)
    }

    return () => cancelAnimationFrame(animationFrameId)
  }, [selectedPost])

  // 화면 폭에 맞춰 원근감을 조절한다
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const measure = () => {
      const rect = el.getBoundingClientRect()
      setContainerWidth(rect.width)
      const camera = document.querySelector('[aria-label="사진 찍기"]')
      const bottom = camera ? camera.getBoundingClientRect().top - rect.top : rect.height
      const top = TUNNEL.margin
      setBand({ top, height: Math.max(100, bottom - TUNNEL.margin - top) })
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [selectedPost])

  useEffect(() => {
    const hideTutorial = localStorage.getItem("hide_feedback_tutorial_v2")
    if (hideTutorial === "true") {
      setShowTutorial(false)
    }
  }, [])

  useEffect(() => {
    if (isResetting) {
      const raf = requestAnimationFrame(() => setIsResetting(false))
      return () => cancelAnimationFrame(raf)
    }
  }, [isResetting])

  useEffect(() => {
    if (currentQueueIndex > 0 && currentQueueIndex % 4 === 0) {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
      setShowStampToast(true)
      toastTimerRef.current = setTimeout(() => setShowStampToast(false), 3000)
    }
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    }
  }, [currentQueueIndex])

  const handleCarouselPointerDown = (e: React.PointerEvent) => {
    // 누른 위치로 어느 줄을 움직일지 정한다 (가운데 기준 한 줄 높이로 구분)
    const rect = e.currentTarget.getBoundingClientRect()
    const { P, g, cardH } = fitTunnel(containerWidth, band.height)
    const rowH = ((cardH + g) * P) / (TUNNEL.radius * (1 - TUNNEL.viewerOffset))
    const offset = e.clientY - rect.top - band.top - band.height / 2
    dragRowRef.current = offset < -rowH / 2 ? 0 : offset > rowH / 2 ? 2 : 1
    rowVelocityRef.current[dragRowRef.current] = 0
    lastInteractionRef.current[dragRowRef.current] = Date.now()
    carouselDragRef.current = true
    carouselLastXRef.current = e.clientX
    carouselTotalDragRef.current = 0
    carouselWasDraggedRef.current = false
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  const handleCarouselPointerMove = (e: React.PointerEvent) => {
    if (!carouselDragRef.current) return
    const deltaX = e.clientX - carouselLastXRef.current
    carouselLastXRef.current = e.clientX
    carouselTotalDragRef.current += Math.abs(deltaX)
    if (carouselTotalDragRef.current > 5) {
      carouselWasDraggedRef.current = true
    }
    // 가운데 사진이 손가락을 그대로 따라오도록 px → 각도 변환
    const { P } = fitTunnel(containerWidth, band.height)
    const angleDelta = (deltaX * (1 - TUNNEL.viewerOffset) * 180) / (Math.PI * P)
    const r = dragRowRef.current
    lastInteractionRef.current[r] = Date.now()
    rowAnglesRef.current[r] += angleDelta
    rowVelocityRef.current[r] = angleDelta
    setRowAngles([...rowAnglesRef.current])
  }

  const handleCarouselPointerUp = (e: React.PointerEvent) => {
    lastInteractionRef.current[dragRowRef.current] = Date.now()
    carouselDragRef.current = false
    // 드래그 없이 탭했으면 그 자리의 사진을 열어 쭈업/쭈따 화면으로 이동
    // (드래그용 포인터 캡처 때문에 사진의 onClick 이 불리지 않으므로 좌표로 찾는다)
    if (e.type === "pointerup" && !carouselWasDraggedRef.current) {
      const card = document
        .elementsFromPoint(e.clientX, e.clientY)
        .map(el => el.closest<HTMLElement>("[data-post-index]"))
        .find(Boolean)
      if (card) handleCardClick(Number(card.dataset.postIndex))
    }
  }

  const handleCardClick = (startIndex: number) => {
    const allPosts = [
      ...userPosts.slice(startIndex),
      ...userPosts.slice(0, startIndex),
    ]
    const seen = new Set<string>()
    const queue = allPosts.filter(post => {
      if (reviewedPosts.has(post.id) || seen.has(post.id)) return false
      seen.add(post.id)
      return true
    })
    setFeedbackQueue(queue)
    setCurrentQueueIndex(0)
    setSelectedPost(userPosts[startIndex])
    setSwipeOffset(0)
    setSwipeOutDirection(null)
    setShowExitModal(false)
    setShowStampToast(false)

    if (queue.length > 0) {
      const hideTutorial = localStorage.getItem("hide_feedback_tutorial_v2")
      setShowTutorial(hideTutorial !== "true")
    }
  }

  const handleCloseFeedback = () => setShowExitModal(true)
  const handleConfirmTutorial = () => setShowTutorial(false)
  
  const handleSwipeStart = (clientY: number) => {
    if (showTutorial || showExitModal || isPollModalOpen) return
    setIsDragging(true)
    setDragStartY(clientY)
  }

  const handleSwipeMove = (clientY: number) => {
    if (!isDragging || showTutorial || showExitModal || isPollModalOpen) return
    const currentOffset = clientY - dragStartY
    setSwipeOffset(currentOffset)
  }

  const handleSwipeEnd = () => {
    if (!isDragging) return
    setIsDragging(false)

    if (swipeOffset > 130) triggerSwipeOut("down")
    else if (swipeOffset < -130) triggerSwipeOut("up")
    else setSwipeOffset(0)
  }

  const triggerSwipeOut = (direction: "up" | "down") => {
    if (isSwipingRef.current) return
    isSwipingRef.current = true

    const currentPost = feedbackQueue[currentQueueIndex]
    if (currentPost) {
      const upCount = (currentPost.upCount ?? 0) + (direction === "up" ? 1 : 0)
      const downCount = (currentPost.downCount ?? 0) + (direction === "down" ? 1 : 0)
      setFeedbackQueue(prev => prev.map(p => p.id === currentPost.id ? { ...p, upCount, downCount } : p))
      onReaction?.(currentPost.id, upCount, downCount)

      const newReviewed = new Set(reviewedPosts)
      newReviewed.add(currentPost.id)
      setReviewedPosts(newReviewed)
      try { localStorage.setItem('zzuggumi_reviewed', JSON.stringify([...newReviewed])) } catch {}
    }

    setSwipeOutDirection(direction)
    setSwipeOffset(direction === "down" ? 800 : -800)

    setTimeout(() => {
      isSwipingRef.current = false
      const nextIndex = currentQueueIndex + 1
      if (nextIndex < feedbackQueue.length) {
        setIsResetting(true)
        setCurrentQueueIndex(nextIndex)
        setSwipeOffset(0)
        setSwipeOutDirection(null)
      } else {
        setCurrentQueueIndex(nextIndex)
        setShowExitModal(true)
      }
    }, 320)
  }

  const handleContinueFeedback = () => {
    setShowExitModal(false)
    if (currentQueueIndex >= feedbackQueue.length) {
      setSelectedPost(null)
    }
  }

  const handleExitFeedback = () => {
    feedbackQueue.forEach(post => {
      const votedIdx = votedOptionsRef.current[post.id]
      if (votedIdx !== undefined && post.poll) {
        const poll = post.poll.map((opt, i) =>
          i === votedIdx ? { ...opt, votes: Math.max(0, opt.votes - 1) } : opt
        )
        onVote?.(post.id, votedIdx, poll)
      }
      delete votedOptionsRef.current[post.id]
    })
    setVotedOptions({ ...votedOptionsRef.current })
    try { localStorage.setItem('zzuggumi_votes', JSON.stringify(votedOptionsRef.current)) } catch {}

    setShowExitModal(false)
    setSelectedPost(null)
  }

  if (userPosts.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full w-full bg-white gap-1">
        <div className="w-16 h-16 rounded-full bg-line/50 flex items-center justify-center mb-2">📸</div>
        <p className="type-title-sm text-ink">아직 업로드된 스타일이 없습니다.</p>
        <p className="type-body-md text-subtle">하단 카메라 버튼을 눌러 첫 사진을 올려보세요!</p>
      </div>
    )
  }

  // -------------------------------------------------------------
  // 📱 [1] 스와이프 피드백 모드 레이아웃 (Figma 2-1)
  // -------------------------------------------------------------
  if (selectedPost) {
    if (feedbackQueue.length === 0 && !showExitModal) {
      return (
        <div className="fixed inset-0 bg-white z-50 flex flex-col">
          <Header variant="sub" onClose={handleExitFeedback} />
          <div className="flex-1 flex flex-col items-center justify-center gap-1">
            <div className="w-16 h-16 rounded-full bg-line/50 flex items-center justify-center mb-2">✅</div>
            <p className="type-title-sm text-ink">피드백할 사진이 없어요.</p>
            <p className="type-body-md text-subtle text-center">새로운 사진이 올라오면 다시 확인해보세요.</p>
          </div>
        </div>
      )
    }

    const activePost = currentQueueIndex < feedbackQueue.length ? feedbackQueue[currentQueueIndex] : feedbackQueue[feedbackQueue.length - 1]
    const nextPost = currentQueueIndex + 1 < feedbackQueue.length ? feedbackQueue[currentQueueIndex + 1] : null
    const completedCount = currentQueueIndex
    const stampsEarned = Math.floor(completedCount / 4)

    const nextCardScale = Math.min(1, 0.95 + (Math.abs(swipeOffset) / 300) * 0.05)
    const nextCardOpacity = Math.min(1, 0.8 + (Math.abs(swipeOffset) / 300) * 0.2)
    const upOpacity = swipeOffset < -20 ? Math.min(1, Math.abs(swipeOffset) / 100) : 0
    const downOpacity = swipeOffset > 20 ? Math.min(1, swipeOffset / 100) : 0

    return (
      <div className="fixed inset-0 bg-white z-50 flex flex-col overflow-hidden">
        <Header variant="sub" onClose={handleCloseFeedback} closeDisabled={showTutorial} />

        {/* 알림형 토스트 (Figma "알림형") */}
        <div
          className={`absolute left-1/2 -translate-x-1/2 w-[calc(100%-40px)] max-w-[350px] z-[60] transition-all duration-300 ease-out ${
            showStampToast ? "opacity-100 translate-y-0 pointer-events-auto" : "opacity-0 -translate-y-4 pointer-events-none"
          }`}
          style={{ top: "calc(max(16px, env(safe-area-inset-top)) + 40px)" }}
        >
          <button
            type="button"
            onClick={() => setShowStampToast(false)}
            className="w-full text-left flex flex-col gap-2 px-5 py-3 rounded-xl bg-brand-soft shadow-[0_0_6px_rgba(0,0,0,0.25)] leading-[1.25] transition-[filter,transform] duration-150 hover:brightness-[0.98] active:scale-[0.98]"
          >
            <span className="text-[15px] font-bold text-black">🎉 쭈탬프 1개 획득</span>
            <span className="text-[13px] font-medium text-ink-soft">현재 {completedCount}명의 쭈꾸미에게 피드백을 전달했어요</span>
          </button>
        </div>

        <div
          className="flex-1 min-h-0 flex px-5 pt-8"
          style={{ paddingBottom: "max(24px, env(safe-area-inset-bottom))" }}
        >
          {/* Figma "Frame 65": 개수 줄(16) + 간격 12 + 사진 카드 (좌우 20px 여백에 꽉, 세로는 남는 공간) */}
          <div className="flex flex-col gap-3 w-full h-full">
            <div className="flex items-center gap-3 h-4 shrink-0">
              <ReactionCount icon="thumbs-up-sm" count={activePost.upCount ?? 0} />
              <ReactionCount icon="thumbs-down-sm" count={activePost.downCount ?? 0} />
            </div>

            <div
              ref={imageContainerRef}
              className="relative flex-1 min-h-0 w-full select-none"
              style={{ touchAction: "none" }}
              onMouseDown={(e) => handleSwipeStart(e.clientY)}
              onMouseMove={(e) => handleSwipeMove(e.clientY)}
              onMouseUp={handleSwipeEnd}
              onMouseLeave={handleSwipeEnd}
              onTouchStart={(e) => handleSwipeStart(e.touches[0].clientY)}
              onTouchMove={(e) => handleSwipeMove(e.touches[0].clientY)}
              onTouchEnd={handleSwipeEnd}
            >
              {nextPost && !showExitModal && (
                <div
                  className="absolute inset-0 rounded-xl overflow-hidden bg-line pointer-events-none origin-center"
                  style={{
                    transform: `scale(${nextCardScale}) translateY(${(1 - nextCardScale) * 120}px)`,
                    opacity: nextCardOpacity,
                    transition: (isDragging || isResetting) ? "none" : "transform 0.3s ease-out, opacity 0.3s ease-out",
                    zIndex: 5,
                  }}
                >
                  <FeedCardContent post={nextPost} alt="다음 스타일" />
                </div>
              )}

              <div
                className="absolute inset-0 rounded-xl overflow-hidden bg-line"
                style={{
                  transform: `translate3d(0, ${swipeOffset}px, 0)`,
                  transition: (isDragging || isResetting) ? "none" : "transform 0.3s cubic-bezier(0.16, 1, 0.3, 1)",
                  willChange: "transform",
                  zIndex: 10,
                }}
              >
                <FeedCardContent post={activePost} alt="현재 스타일" />

                {/* 위로 밀기: 쭈업 (Figma "쭈업") */}
                {upOpacity > 0 && (
                  <div
                    className="absolute inset-0 z-30 flex items-center justify-center px-6 py-20 bg-gradient-to-b from-brand to-brand/20 pointer-events-none"
                    style={{ opacity: upOpacity }}
                  >
                    <div className="flex items-center gap-1">
                      <span className="type-title-md text-white">쭈업</span>
                      <Icon name="thumbs-up-white" />
                    </div>
                  </div>
                )}

                {/* 아래로 밀기: 쭈따 (Figma "쭈따") */}
                {downOpacity > 0 && (
                  <div
                    className="absolute inset-0 z-30 flex items-center justify-center px-6 py-20 bg-gradient-to-t from-black to-black/20 pointer-events-none"
                    style={{ opacity: downOpacity }}
                  >
                    <div className="flex items-center gap-1">
                      <span className="type-title-md text-white">쭈따</span>
                      <Icon name="thumbs-down-white" />
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* 안내 모달 (Figma "안내 모달") */}
        {showTutorial && !showExitModal && (
          <Modal spacing="gap-10 pt-10 pb-6 items-center">
            <div className="flex flex-col items-center gap-6 w-full">
              <Icon name="thumbs-up-lg" />
              <p className="type-label-md text-black text-center w-[207px]">
                쭈업은 위, 쭈따는 아래
                <br />
                상하로 화면을 밀어주세요
              </p>
              <Icon name="thumbs-down-lg" />
            </div>
            <ModalActions>
              <Button
                variant="secondary"
                onClick={() => {
                  try { localStorage.setItem("hide_feedback_tutorial_v2", "true") } catch {}
                  handleConfirmTutorial()
                }}
              >
                다시 보지 않기
              </Button>
              <Button onClick={handleConfirmTutorial}>확인</Button>
            </ModalActions>
          </Modal>
        )}

        {/* 투표 모달 (Figma "투표 모달") */}
        {isPollModalOpen && activeQueuePost?.poll && (
          <Modal>
            <ModalTitle title="투표해요" />
            <div className="flex flex-col gap-2 w-full" role="radiogroup">
              {activeQueuePost.poll.map((opt, idx) => {
                const selected = pendingVote === idx
                return (
                  <button
                    key={idx}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setPendingVote(idx)}
                    className={`w-full px-4 py-3 rounded-lg border border-brand text-left type-body-md text-black transition-[background-color,transform] duration-150 active:scale-[0.98] outline-none focus-visible:ring-2 focus-visible:ring-brand/40 ${
                      selected ? "bg-brand-soft font-semibold" : "bg-white hover:bg-brand-soft/50"
                    }`}
                  >
                    <span className="block truncate">{opt.text}</span>
                  </button>
                )
              })}
            </div>
            <ModalActions>
              <Button variant="secondary" onClick={closePollModal}>취소</Button>
              <Button onClick={submitPollModal} disabled={pendingVote === null}>등록</Button>
            </ModalActions>
          </Modal>
        )}

        {/* 나가기 모달 (Figma "나가기 모달") */}
        {showExitModal && (
          <Modal>
            <ModalTitle
              title={`쭈탬프 ${stampsEarned}개 획득`}
              description={`총 ${completedCount}명의 쭈꾸미에게 피드백을 전달했어요`}
            />
            <ModalActions>
              <Button variant="secondary" onClick={handleExitFeedback}>나가기</Button>
              <Button onClick={handleContinueFeedback}>계속 진행 하기</Button>
            </ModalActions>
          </Modal>
        )}
      </div>
    )
  }

  // -------------------------------------------------------------
  // 🌌 [2] 3D 터널(안쪽에서 보는 원통) 레이아웃
  //   가운데 카드는 멀리 작게, 양옆 카드는 가까이 크게 보이며 안쪽으로 휘어진다
  // -------------------------------------------------------------
  // 줄마다 다른 사진만 쓰도록 사진을 3줄에 나눈다 (사진 id 기준이라 새 사진이 올라와도 줄이 바뀌지 않음)
  const rowItems: number[][] = Array.from({ length: TUNNEL.rows }, () => [])
  userPosts.forEach((post, i) => rowItems[rowOfPost(post.id)].push(i))
  // 사진이 아주 적어 비는 줄이 생기면 전체 사진으로 채운다
  for (const items of rowItems) {
    if (items.length === 0) items.push(...userPosts.map((_, i) => i))
  }
  const { radius: R, step, viewerOffset } = TUNNEL
  const { P: perspective, g: gapWorld, cardW, cardH } = fitTunnel(containerWidth, band.height)

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full overflow-hidden bg-white touch-none"
      onPointerDown={handleCarouselPointerDown}
      onPointerMove={handleCarouselPointerMove}
      onPointerUp={handleCarouselPointerUp}
      onPointerCancel={handleCarouselPointerUp}
    >
      <div
        className="absolute inset-x-0 pointer-events-none flex items-center justify-center"
        style={{ top: band.top, height: band.height, perspective: `${perspective}px`, transformStyle: "preserve-3d" }}
      >
        {userPosts.length > 0 && rowItems.flatMap((items, rowIdx) => {
          // 3줄: 위(-1)·가운데(0)·아래(1). 위아래 줄은 반 칸 어긋나게
          const row = rowIdx - Math.floor(TUNNEL.rows / 2)
          const slots = items.length * Math.ceil(MIN_SLOTS / items.length)
          const span = slots * step
          return Array.from({ length: slots }, (_, k) => {
          const postIndex = items[k % items.length]
          const post = userPosts[postIndex]
          const rowY = row * (cardH + gapWorld)

          // 띠가 끝없이 이어지도록 -span/2 ~ span/2 범위로 감싼다
          let theta = (k * step + row * (step / 2) + rowAngles[row + 1]) % span
          if (theta < -span / 2) theta += span
          if (theta >= span / 2) theta -= span

          const cos = Math.cos((theta * Math.PI) / 180)
          // 보는 사람과의 거리 (반지름 기준). 너무 가까우면 화면 밖이라 숨긴다
          const depth = cos - viewerOffset
          // 사진의 가장 가까운 모서리(반 칸 바깥)까지 보는 사람 앞에 있어야 보여준다 (원근이 뒤집혀 화면을 덮는 것 방지)
          const nearEdgeDepth = Math.cos(((Math.abs(theta) + step / 2) * Math.PI) / 180) - viewerOffset
          const visible = depth > TUNNEL.minDepth && nearEdgeDepth > 0.01

          const age = tick - post.createdAt
          const isNewUpload = post.createdAt > 0 && age < 2700

          // e: 0 = 화면 앞 가운데(새 업로드 등장), 1 = 터널 벽의 제자리
          let e = 1
          let opacityVal = visible ? Math.min(1, (depth - TUNNEL.minDepth) / 0.02) : 0
          if (isNewUpload) {
            if (age < 1500) {
              e = 0
              opacityVal = Math.min(1, age / 400)
            } else {
              const t = Math.min(1, (age - 1500) / 1200)
              e = 1 - Math.pow(1 - t, 3)
              opacityVal = 1 + (opacityVal - 1) * e
            }
          }
          if (!visible && !isNewUpload) return null

          // 등장 위치: 화면 폭의 60% 정도로 크게
          const introDepth = (cardW * perspective) / Math.max(1, containerWidth * 0.6)
          const z = perspective + viewerOffset * R * e - introDepth * (1 - e)
          const transformStr = `translateY(${rowY * e}px) translateZ(${z}px) rotateY(${-theta * e}deg) translateZ(${-R * e}px)`
          const zIndexVal = isNewUpload ? 2000 : Math.round((2 - depth) * 100)

          return (
            <div
              key={`${post.id}-${row}-${k}`}
              data-post-index={postIndex}
              className="absolute origin-center pointer-events-auto cursor-pointer"
              style={{
                width: cardW,
                height: cardH,
                transform: transformStr,
                zIndex: zIndexVal,
                opacity: opacityVal,
              }}
            >
              <div
                className="relative w-full h-full bg-line overflow-hidden"
                // 가운데 사진 기준으로 화면에서 8px로 보이도록 (3D로 줄어드는 만큼 키워서 적용)
                style={{ borderRadius: (TUNNEL.radiusPx * R * (1 - viewerOffset)) / perspective }}
              >
                <Image
                  src={post.imageData}
                  alt="Style Space Element"
                  fill
                  sizes="300px"
                  className="object-cover"
                  unoptimized
                />
              </div>
            </div>
          )
          })
        })}
      </div>
    </div>
  )
}
