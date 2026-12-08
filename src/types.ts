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

/** 총무가 아닌 멤버가 이 일정에서 직접 낸 결제 — 남는 금액은 총무가 낸 것으로 본다 */
export interface Payment {
  id: string
  memberId: string
  /** 직접 입력한 금액 — itemId 가 있으면 품목 금액을 따른다 */
  amount: number
  /** 이 일정의 품목과 연결된 결제 — 금액은 그 품목의 현재 금액 */
  itemId?: string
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
  /** 총무 아닌 멤버의 결제 (없으면 총무가 전부 낸 것) */
  payments?: Payment[]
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
  /** 총무(주 결제자) 멤버 id — 있으면 모든 멤버가 총무하고만 주고받도록 정산한다 */
  treasurerId?: string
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
