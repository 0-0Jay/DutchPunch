export type RoundUnit = 1 | 10 | 100 | 1000
export type RoundMode = 'round' | 'ceil' | 'floor'

export interface Member {
  id: string
  name: string
  /** 비음주자 — 모든 일정의 주류 품목에서 빠진다 */
  nonDrinker: boolean
  /** 참여하지 않는 일정 id (비어 있으면 전체 참여) */
  excludedScheduleIds: string[]
}

export interface Item {
  id: string
  name: string
  /** 품목 금액(합계). 할인은 음수 */
  amount: number
  isAlcohol: boolean
  /** 이 품목을 부담하지 않는 멤버 id (알레르기·안 먹음 등) */
  excludedMemberIds: string[]
}

/** 일정 = 정산 단위 컨텐츠 (고깃집, 노래방 …) */
export interface Schedule {
  id: string
  title: string
  /** YYYY-MM-DDTHH:mm (로컬) */
  datetime: string
  place: string
  memo: string
  items: Item[]
  /** 이 일정에서만 술을 안 마신 멤버 id (정산표의 □) */
  soberMemberIds: string[]
}

/** 메인 목록 카드 색 — 연분홍·연주황·연노랑·연두·하늘·연보라·연회색 */
export type MeetingColor = 'pink' | 'orange' | 'yellow' | 'green' | 'sky' | 'purple' | 'gray'

export interface Meeting {
  id: string
  name: string
  description: string
  /** YYYY-MM-DD */
  startDate: string
  /** YYYY-MM-DD, 하루짜리면 '' */
  endDate: string
  members: Member[]
  schedules: Schedule[]
  roundUnit: RoundUnit
  roundMode: RoundMode
  /** 메인 목록 카드 색 — 없으면 기본(흰색) */
  color?: MeetingColor
  createdAt: number
  updatedAt: number
}

export interface PresetMember {
  name: string
  nonDrinker: boolean
}

export interface Preset {
  id: string
  name: string
  members: PresetMember[]
}
