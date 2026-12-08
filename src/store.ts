// 모든 데이터는 이 기기의 localStorage('nbbang') 에만 저장한다 — 서버 없음
// (앱 이름을 더치펀치로 바꿨지만 기존 데이터를 그대로 읽도록 키는 유지)
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { immer } from 'zustand/middleware/immer'
import type { Item, Meeting, MeetingColor, Member, Payment, Preset, PresetMember, RoundMode, RoundUnit, Schedule } from './types'
import type { Attendance } from './lib/settle'
import { uid } from './lib/id'
import { withQty } from './lib/format'
import { cloneMeeting, cloneSchedule } from './lib/duplicate'

export interface MeetingInput {
  name: string
  description: string
  startDate: string
  endDate: string
  roundUnit: RoundUnit
  roundMode: RoundMode
  color?: MeetingColor
}
export interface ScheduleInput {
  title: string
  datetime: string
  place: string
  memo: string
}
export interface ItemInput {
  name: string
  amount: number
  isAlcohol: boolean
  /** 이 품목을 부담하지 않는 멤버 id — 없으면 전원 부담 */
  excludedMemberIds?: string[]
}

interface Data {
  meetings: Meeting[]
  presets: Preset[]
}

export interface Actions {
  addMeeting(input: MeetingInput, presetId?: string): string
  updateMeeting(mid: string, patch: Partial<MeetingInput>): void
  deleteMeeting(mid: string): void
  /** 선택한 모임의 사본을 각 원본 바로 뒤에 만든다. 새 id 들을 돌려준다 */
  duplicateMeetings(mids: string[]): string[]
  deleteMeetings(mids: string[]): void

  /** 이름이 같은 멤버는 건너뛴다. 추가된 수를 돌려준다 */
  addMembers(mid: string, members: PresetMember[]): number
  updateMember(mid: string, memberId: string, patch: Partial<Pick<Member, 'name' | 'nonDrinker'>>): void
  deleteMember(mid: string, memberId: string): void
  setMemberSchedules(mid: string, memberId: string, includedScheduleIds: string[]): void
  /** 총무 지정 — undefined 면 해제 */
  setTreasurer(mid: string, memberId: string | undefined): void

  addSchedule(mid: string, input: ScheduleInput): string
  updateSchedule(mid: string, sid: string, patch: Partial<ScheduleInput>): void
  deleteSchedule(mid: string, sid: string): void
  /** 같은 모임 안에 일정 사본을 각 원본 바로 뒤에 만든다. 새 id 들을 돌려준다 */
  duplicateSchedules(mid: string, sids: string[]): string[]
  deleteSchedules(mid: string, sids: string[]): void
  setAttendance(mid: string, sid: string, memberId: string, a: Attendance): void
  setAllAttend(mid: string, sid: string): void

  /** 새 품목 id 들을 돌려준다 */
  addItems(mid: string, sid: string, items: ItemInput[]): string[]
  updateItem(mid: string, sid: string, itemId: string, patch: Partial<ItemInput>): void
  deleteItem(mid: string, sid: string, itemId: string): void
  setItemExcluded(mid: string, sid: string, itemId: string, memberId: string, excluded: boolean): void
  clearItemExcluded(mid: string, sid: string, itemId: string): void
  /** 품목 결제자 — 총무가 아니면 품목과 연결된 결제를 만들거나 바꾸고, 총무·undefined 면 연결된 결제를 지운다 */
  setItemPayer(mid: string, sid: string, itemId: string, memberId: string | undefined): void

  addPayment(mid: string, sid: string, memberId: string, amount: number): void
  updatePayment(mid: string, sid: string, paymentId: string, patch: Partial<Omit<Payment, 'id'>>): void
  deletePayment(mid: string, sid: string, paymentId: string): void

  addPreset(name: string, members: PresetMember[]): string
  updatePreset(id: string, name: string, members: PresetMember[]): void
  deletePreset(id: string): void
}

const newMember = (name: string, nonDrinker = false): Member => ({
  id: uid(),
  name,
  nonDrinker,
  excludedScheduleIds: [],
})

export const useStore = create<Data & Actions>()(
  persist(
    immer((set, get) => {
      const withMeeting = (mid: string, fn: (m: Meeting) => void) =>
        set((s) => {
          const m = s.meetings.find((x) => x.id === mid)
          if (!m) return
          fn(m)
          m.updatedAt = Date.now()
        })
      const withSchedule = (mid: string, sid: string, fn: (sc: Schedule, m: Meeting) => void) =>
        withMeeting(mid, (m) => {
          const sc = m.schedules.find((x) => x.id === sid)
          if (sc) fn(sc, m)
        })
      const withItem = (mid: string, sid: string, itemId: string, fn: (it: Item) => void) =>
        withSchedule(mid, sid, (sc) => {
          const it = sc.items.find((x) => x.id === itemId)
          if (it) fn(it)
        })

      return {
        meetings: [],
        presets: [],

        addMeeting(input, presetId) {
          const id = uid()
          const now = Date.now()
          set((s) => {
            const preset = presetId ? s.presets.find((p) => p.id === presetId) : undefined
            s.meetings.push({
              id,
              ...input,
              members: preset ? preset.members.map((pm) => newMember(pm.name, pm.nonDrinker)) : [],
              schedules: [],
              createdAt: now,
              updatedAt: now,
            })
          })
          return id
        },
        updateMeeting: (mid, patch) => withMeeting(mid, (m) => void Object.assign(m, patch)),
        deleteMeeting: (mid) => get().deleteMeetings([mid]),
        duplicateMeetings(mids) {
          const ids: string[] = []
          const now = Date.now()
          set((s) => {
            for (const mid of mids) {
              const i = s.meetings.findIndex((m) => m.id === mid)
              if (i < 0) continue
              const copy = cloneMeeting(s.meetings[i], now)
              s.meetings.splice(i + 1, 0, copy)
              ids.push(copy.id)
            }
          })
          return ids
        },
        deleteMeetings: (mids) =>
          set((s) => {
            const del = new Set(mids)
            s.meetings = s.meetings.filter((m) => !del.has(m.id))
          }),

        addMembers(mid, members) {
          const before = get().meetings.find((m) => m.id === mid)?.members.length ?? 0
          withMeeting(mid, (m) => {
            for (const pm of members) {
              const name = pm.name.trim()
              if (!name || m.members.some((x) => x.name === name)) continue
              m.members.push(newMember(name, pm.nonDrinker))
            }
          })
          return (get().meetings.find((m) => m.id === mid)?.members.length ?? 0) - before
        },
        updateMember: (mid, memberId, patch) =>
          withMeeting(mid, (m) => {
            const mem = m.members.find((x) => x.id === memberId)
            if (mem) Object.assign(mem, patch)
          }),
        deleteMember: (mid, memberId) =>
          withMeeting(mid, (m) => {
            m.members = m.members.filter((x) => x.id !== memberId)
            if (m.treasurerId === memberId) delete m.treasurerId
            for (const sc of m.schedules) {
              sc.soberMemberIds = sc.soberMemberIds.filter((id) => id !== memberId)
              if (sc.payments) sc.payments = sc.payments.filter((p) => p.memberId !== memberId)
              for (const it of sc.items) it.excludedMemberIds = it.excludedMemberIds.filter((id) => id !== memberId)
            }
          }),
        setMemberSchedules: (mid, memberId, includedScheduleIds) =>
          withMeeting(mid, (m) => {
            const mem = m.members.find((x) => x.id === memberId)
            if (!mem) return
            const inc = new Set(includedScheduleIds)
            mem.excludedScheduleIds = m.schedules.filter((sc) => !inc.has(sc.id)).map((sc) => sc.id)
          }),
        setTreasurer: (mid, memberId) =>
          withMeeting(mid, (m) => {
            if (memberId && m.members.some((x) => x.id === memberId)) m.treasurerId = memberId
            else delete m.treasurerId
          }),

        addSchedule(mid, input) {
          const id = uid()
          withMeeting(mid, (m) => {
            m.schedules.push({ id, ...input, items: [], soberMemberIds: [] })
          })
          return id
        },
        updateSchedule: (mid, sid, patch) => withSchedule(mid, sid, (sc) => void Object.assign(sc, patch)),
        deleteSchedule: (mid, sid) => get().deleteSchedules(mid, [sid]),
        duplicateSchedules(mid, sids) {
          const ids: string[] = []
          withMeeting(mid, (m) => {
            for (const sid of sids) {
              const i = m.schedules.findIndex((x) => x.id === sid)
              if (i < 0) continue
              const copy = cloneSchedule(m.schedules[i])
              m.schedules.splice(i + 1, 0, copy)
              // 원본에 불참이던 멤버는 사본에도 불참
              for (const mem of m.members) if (mem.excludedScheduleIds.includes(sid)) mem.excludedScheduleIds.push(copy.id)
              ids.push(copy.id)
            }
          })
          return ids
        },
        deleteSchedules: (mid, sids) =>
          withMeeting(mid, (m) => {
            const del = new Set(sids)
            m.schedules = m.schedules.filter((x) => !del.has(x.id))
            for (const mem of m.members) mem.excludedScheduleIds = mem.excludedScheduleIds.filter((id) => !del.has(id))
          }),
        setAttendance: (mid, sid, memberId, a) =>
          withSchedule(mid, sid, (sc, m) => {
            const mem = m.members.find((x) => x.id === memberId)
            if (!mem) return
            mem.excludedScheduleIds = mem.excludedScheduleIds.filter((id) => id !== sid)
            if (a === 'absent') mem.excludedScheduleIds.push(sid)
            sc.soberMemberIds = sc.soberMemberIds.filter((id) => id !== memberId)
            if (a === 'sober' && !mem.nonDrinker) sc.soberMemberIds.push(memberId)
          }),
        setAllAttend: (mid, sid) =>
          withMeeting(mid, (m) => {
            for (const mem of m.members) mem.excludedScheduleIds = mem.excludedScheduleIds.filter((id) => id !== sid)
          }),

        addItems(mid, sid, items) {
          const ids = items.map(() => uid())
          withSchedule(mid, sid, (sc) => {
            items.forEach((it, i) =>
              sc.items.push({ ...it, id: ids[i], excludedMemberIds: [...(it.excludedMemberIds ?? [])] }),
            )
          })
          return ids
        },
        updateItem: (mid, sid, itemId, patch) =>
          withSchedule(mid, sid, (sc) => {
            const it = sc.items.find((x) => x.id === itemId)
            if (!it) return
            Object.assign(it, patch)
            // 품목과 연결된 결제 금액도 품목 금액을 따른다
            for (const p of sc.payments ?? []) if (p.itemId === itemId) p.amount = it.amount
          }),
        deleteItem: (mid, sid, itemId) =>
          withSchedule(mid, sid, (sc) => {
            sc.items = sc.items.filter((x) => x.id !== itemId)
            if (!sc.payments) return
            sc.payments = sc.payments.filter((p) => p.itemId !== itemId)
            if (!sc.payments.length) delete sc.payments
          }),
        setItemExcluded: (mid, sid, itemId, memberId, excluded) =>
          withItem(mid, sid, itemId, (it) => {
            it.excludedMemberIds = it.excludedMemberIds.filter((id) => id !== memberId)
            if (excluded) it.excludedMemberIds.push(memberId)
          }),
        clearItemExcluded: (mid, sid, itemId) =>
          withItem(mid, sid, itemId, (it) => {
            it.excludedMemberIds = []
          }),
        setItemPayer: (mid, sid, itemId, memberId) =>
          withSchedule(mid, sid, (sc, m) => {
            const it = sc.items.find((x) => x.id === itemId)
            if (!it) return
            const linked = (sc.payments ?? []).filter((p) => p.itemId === itemId)
            if (!memberId || memberId === m.treasurerId || !m.members.some((x) => x.id === memberId)) {
              if (!linked.length) return
              sc.payments = sc.payments!.filter((p) => p.itemId !== itemId)
              if (!sc.payments.length) delete sc.payments
              return
            }
            const [first, ...extra] = linked
            if (first) Object.assign(first, { memberId, amount: it.amount })
            else (sc.payments ??= []).push({ id: uid(), memberId, amount: it.amount, itemId })
            if (extra.length) sc.payments = sc.payments!.filter((p) => !extra.includes(p))
          }),

        addPayment: (mid, sid, memberId, amount) =>
          withSchedule(mid, sid, (sc) => {
            ;(sc.payments ??= []).push({ id: uid(), memberId, amount })
          }),
        updatePayment: (mid, sid, paymentId, patch) =>
          withSchedule(mid, sid, (sc) => {
            const p = sc.payments?.find((x) => x.id === paymentId)
            if (!p) return
            Object.assign(p, patch)
            if ('itemId' in patch) {
              const it = patch.itemId ? sc.items.find((x) => x.id === patch.itemId) : undefined
              if (it) {
                // 한 품목에는 결제 하나만 잇는다
                sc.payments = sc.payments!.filter((x) => x === p || x.itemId !== it.id)
                p.amount = it.amount
              } else delete p.itemId
            }
          }),
        deletePayment: (mid, sid, paymentId) =>
          withSchedule(mid, sid, (sc) => {
            sc.payments = (sc.payments ?? []).filter((x) => x.id !== paymentId)
            if (!sc.payments.length) delete sc.payments
          }),

        addPreset(name, members) {
          const id = uid()
          set((s) => {
            s.presets.push({ id, name, members })
          })
          return id
        },
        updatePreset: (id, name, members) =>
          set((s) => {
            const p = s.presets.find((x) => x.id === id)
            if (p) {
              p.name = name
              p.members = members
            }
          }),
        deletePreset: (id) =>
          set((s) => {
            s.presets = s.presets.filter((p) => p.id !== id)
          }),
      }
    }),
    {
      name: 'nbbang',
      version: 2,
      partialize: (s) => ({ meetings: s.meetings, presets: s.presets }),
      // v1 → v2: 품목 수량(qty)을 없앴다. 2개 이상이던 품목은 이름 뒤 '(n개)' 로 남긴다
      migrate: (persisted, version) => {
        const s = persisted as Data
        if (version < 2)
          for (const m of s.meetings ?? [])
            for (const sc of m.schedules ?? [])
              for (const it of sc.items ?? []) {
                const old = it as Item & { qty?: number }
                if (old.qty) old.name = withQty(old.name, old.qty)
                delete old.qty
              }
        return s
      },
    },
  ),
)

/** 액션 함수는 만들어진 뒤 바뀌지 않는다 */
export const actions: Actions = useStore.getState()

export const useMeeting = (mid: string | undefined) => useStore((s) => s.meetings.find((m) => m.id === mid))
