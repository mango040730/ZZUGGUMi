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
  const [autoAngle, setAutoAngle] = useState(0)
  const angleRef = useRef(0)
  const containerRef = useRef<HTMLDivElement>(null)
  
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
  const carouselVelocityRef = useRef(0)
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
      if (!carouselDragRef.current && Math.abs(carouselVelocityRef.current) > 0.01) {
        carouselVelocityRef.current *= 0.92
        angleRef.current += carouselVelocityRef.current
      }

      setAutoAngle(angleRef.current)
      setTick(Date.now())

      const totalCards = userPostsRef.current.length
      if (totalCards > 0) {
        const CARD_WIDTH = 132
        const GAP = 62
        const HALF_CHORD = (CARD_WIDTH + GAP) / 2
        let radius = 800
        if (totalCards > 14) {
          radius = HALF_CHORD / Math.sin(Math.PI / totalCards)
        }
        const anglePerCard = 2 * Math.asin(HALF_CHORD / radius) * (180 / Math.PI)

        let bestIndex = 0
        let minDiff = 9999
        for (let i = 0; i <= totalCards; i++) {
          let visualAngle = (i * anglePerCard + angleRef.current) % 360
          if (visualAngle < -180) visualAngle += 360
          if (visualAngle > 180) visualAngle -= 360
          if (Math.abs(visualAngle) < minDiff) {
            minDiff = Math.abs(visualAngle)
            bestIndex = i
          }
        }
        if (typeof window !== 'undefined') {
          (window as any).zzuggumiInsertIndex = bestIndex
        }
      }

      animationFrameId = requestAnimationFrame(rotate)
    }

    if (!selectedPost) {
      animationFrameId = requestAnimationFrame(rotate)
    }

    return () => cancelAnimationFrame(animationFrameId)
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
    carouselDragRef.current = true
    carouselLastXRef.current = e.clientX
    carouselTotalDragRef.current = 0
    carouselWasDraggedRef.current = false
    carouselVelocityRef.current = 0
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
    const angleDelta = deltaX * 0.12
    angleRef.current += angleDelta
    carouselVelocityRef.current = angleDelta
    setAutoAngle(angleRef.current)
  }

  const handleCarouselPointerUp = () => {
    carouselDragRef.current = false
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
          className="flex-1 min-h-0 flex items-start justify-center px-5 pt-8"
          style={{ paddingBottom: "max(24px, env(safe-area-inset-bottom))" }}
        >
          {/* Figma "Frame 65": 개수 줄(16) + 간격 12 + 사진 카드(350×640) */}
          <div className="flex flex-col gap-3 h-full max-h-[668px] aspect-[350/668] max-w-full">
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
                    className="absolute inset-0 z-30 flex items-start justify-center px-6 py-20 bg-gradient-to-b from-brand to-brand/20 pointer-events-none"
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
                    className="absolute inset-0 z-30 flex items-end justify-center px-6 py-20 bg-gradient-to-t from-black to-black/20 pointer-events-none"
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
  // 🌌 [2] 3D 원형 띠(Carousel) 레이아웃
  // -------------------------------------------------------------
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
        className="absolute inset-0 w-full h-full pointer-events-none flex items-center justify-center -translate-y-[10%]"
        style={{ 
          perspective: "1200px",
          transformStyle: "preserve-3d"
        }}
      >

        {userPosts.map((post, i) => {
          const totalCards = userPosts.length
          
          const CARD_WIDTH = 263
          const GAP = 31
          const CHORD = CARD_WIDTH + GAP
          const HALF_CHORD = CHORD / 2

          let radius = 800

          if (totalCards > 14) {
            radius = HALF_CHORD / Math.sin(Math.PI / totalCards)
          }

          const anglePerCard = totalCards > 0 ? 2 * Math.asin(HALF_CHORD / radius) * (180 / Math.PI) : 360
          
          const cardBaseAngle = anglePerCard * i
          const currentAngle = cardBaseAngle + autoAngle
          
          const radian = (currentAngle * Math.PI) / 180
          const cosVal = Math.cos(radian)

          const age = tick - post.createdAt
          
          const isNewUpload = age < 3000

          let transformStr = `translateZ(-${radius}px) rotateY(${currentAngle}deg) translateZ(${radius}px)`
          let zIndexVal = Math.round(cosVal * 100)
          
          let opacityVal = cosVal > 0.6 ? 1 : 0.2 + ((cosVal + 1) / 1.6) * 0.8
          opacityVal = Math.max(0.2, Math.min(1, opacityVal))

          let transitionStr = "none"

          if (isNewUpload) {
            transitionStr = "none"

            if (age < 1500) {
              const introProgress = Math.min(1, age / 400)
              const ease = 1 - Math.pow(1 - introProgress, 3)
              const currentScale = 0.85 + (1.0 - 0.85) * ease

              transformStr = `translateZ(0px) rotateY(0deg) translateZ(180px) scale(${currentScale})`
              zIndexVal = 2000
              opacityVal = introProgress
            } else {
              const progress = Math.min(1, (age - 1500) / 1200)
              const ease = 1 - Math.pow(1 - progress, 3)

              const targetRadiusNeg = -radius
              const currentRadiusNeg = 0 + (targetRadiusNeg - 0) * ease

              const targetRadiusPos = radius
              const currentRadiusPos = 180 + (targetRadiusPos - 180) * ease

              const currentScale = 1.0 + (1 - 1.0) * ease

              let targetRot = currentAngle % 360
              if (targetRot > 180) targetRot -= 360
              if (targetRot < -180) targetRot += 360
              
              const currentRotateY = 0 + (targetRot - 0) * ease

              transformStr = `translateZ(${currentRadiusNeg}px) rotateY(${currentRotateY}deg) translateZ(${currentRadiusPos}px) scale(${currentScale})`
              
              const targetZIndex = Math.round(cosVal * 100)
              zIndexVal = Math.round(2000 + (targetZIndex - 2000) * ease)
              
              const targetOp = Math.max(0.2, Math.min(1, cosVal > 0.6 ? 1 : 0.2 + ((cosVal + 1) / 1.6) * 0.8))
              opacityVal = 1 + (targetOp - 1) * ease
            }
          }

          return (
            <div
              key={post.id}
              onClick={() => {
                if (carouselWasDraggedRef.current) return
                if (cosVal > 0.8 || isNewUpload) handleCardClick(i)
              }}
              className="absolute w-[263px] h-[347px] origin-center pointer-events-auto cursor-pointer"
              style={{
                transform: transformStr,
                transition: transitionStr,
                zIndex: zIndexVal,
                opacity: opacityVal,
                willChange: "transform, opacity"
              }}
            >
              <div className="relative w-full h-full bg-white rounded-[12px] overflow-hidden border border-zinc-200/40 shadow-none">
                <Image 
                  src={post.imageData} 
                  alt="Style Space Element" 
                  fill 
                  className="object-cover" 
                  unoptimized 
                />

                {post.questionText && (
                  <>
                    <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/65 to-transparent pointer-events-none z-10" />
                    <p className="absolute top-3 left-3 right-3 text-[13px] text-white font-semibold leading-snug line-clamp-2 z-20 drop-shadow">
                      {post.questionText}
                    </p>
                  </>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}