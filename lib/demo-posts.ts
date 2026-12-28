import type { Post } from "@/components/home/floating-cards"

// 홈 화면 데모용 사진 (Unsplash 무료 이미지, public/demo)
// 데모를 빼려면 SHOW_DEMO_POSTS 를 false 로 바꾸면 된다.
export const SHOW_DEMO_POSTS = true

const questions = [
  "이 니트 어때요?",
  "오늘 출근룩 괜찮나요?",
  "코트 색 잘 어울려요?",
  "옷장 정리 중인데 뭐부터 입을까요?",
  "여름 원피스 어때요?",
  "티셔츠 핏 괜찮아요?",
  "바지 실루엣 어때요?",
  "올 옐로 코디 괜찮나요?",
  "후드에 청자켓 조합 어때요?",
  "오늘 스타일 어때요?",
  "레드 포인트 과한가요?",
  "여행룩 어때요?",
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
