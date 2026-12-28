import type { Post } from "@/components/home/floating-cards"

// 홈 화면 데모용 사진 (Unsplash 무료 이미지, public/demo)
// 데모를 빼려면 SHOW_DEMO_POSTS 를 false 로 바꾸면 된다.
export const SHOW_DEMO_POSTS = true

const questions = [
  "아이보리 니트에 부츠 어때요?",
  "흰 티에 베이지 바지 괜찮나요?",
  "오늘 데일리룩 어때요?",
  "트렌치코트 핏 괜찮아요?",
  "가디건 레이어드 어때요?",
  "출근룩으로 괜찮을까요?",
  "크롭티에 청바지 어때요?",
  "와이드 데님 핏 어때요?",
  "니트 색 잘 어울려요?",
  "이 조합 괜찮나요?",
  "레더 자켓 과한가요?",
  "흰 티에 부츠 조합 어때요?",
  "베레모 포인트 과한가요?",
  "이 가방 매치 괜찮나요?",
  "베이지 셋업 어때요?",
  "데님에 자켓 조합 어때요?",
  "가을 코디 어때요?",
  "거울샷 코디 어때요?",
]

export const isDemoPost = (id: string) => id.startsWith("demo-")

export const DEMO_POSTS: Post[] = questions.map((questionText, i) => ({
  id: `demo-${i + 1}`,
  imageData: `/demo/demo-${String(i + 1).padStart(2, "0")}.jpg`,
  questionText,
  createdAt: 0,
  upCount: 0,
  downCount: 0,
  poll: i % 4 === 1
    ? [{ text: "좋아요", votes: 0 }, { text: "다른 게 나아요", votes: 0 }]
    : undefined,
}))
