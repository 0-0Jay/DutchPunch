// 모임·일정 복제 — 원본은 건드리지 않고 새 id 로 깊은 사본을 만든다
import type { Meeting, Payment, Schedule } from '../types'
import { uid } from './id'

export const copyName = (name: string) => `${name} (사본)`

const remap = (ids: string[], map: Map<string, string>) => ids.map((id) => map.get(id) ?? id)

/** 같은 모임 안에 둘 일정 사본 — 멤버 id 는 그대로, 일정·품목 id 만 새로 */
export function cloneSchedule(sc: Schedule, newId = uid()): Schedule {
  const itemMap = new Map(sc.items.map((it) => [it.id, uid()]))
  return {
    ...sc,
    id: newId,
    title: copyName(sc.title),
    soberMemberIds: [...sc.soberMemberIds],
    items: sc.items.map((it) => ({ ...it, id: itemMap.get(it.id)!, excludedMemberIds: [...it.excludedMemberIds] })),
    ...(sc.payments && { payments: sc.payments.map((p) => clonePayment(p, itemMap)) }),
  }
}

/** 결제 사본 — 품목과 연결된 결제는 사본 품목에 다시 잇는다 */
function clonePayment(p: Payment, itemMap: Map<string, string>, memberMap?: Map<string, string>): Payment {
  return {
    ...p,
    id: uid(),
    memberId: memberMap?.get(p.memberId) ?? p.memberId,
    ...(p.itemId && { itemId: itemMap.get(p.itemId) ?? p.itemId }),
  }
}

/** 모임 사본 — 멤버·일정·품목 id 를 모두 새로 만들고, 서로 가리키는 id 를 새 id 로 다시 잇는다 */
export function cloneMeeting(m: Meeting, now = Date.now()): Meeting {
  const memberMap = new Map(m.members.map((x) => [x.id, uid()]))
  const scheduleMap = new Map(m.schedules.map((x) => [x.id, uid()]))
  return {
    ...m,
    id: uid(),
    name: copyName(m.name),
    ...(m.treasurerId && { treasurerId: memberMap.get(m.treasurerId) ?? m.treasurerId }),
    members: m.members.map((x) => ({
      ...x,
      id: memberMap.get(x.id)!,
      excludedScheduleIds: remap(x.excludedScheduleIds, scheduleMap),
    })),
    schedules: m.schedules.map((sc) => {
      const itemMap = new Map(sc.items.map((it) => [it.id, uid()]))
      return {
        ...sc,
        id: scheduleMap.get(sc.id)!,
        soberMemberIds: remap(sc.soberMemberIds, memberMap),
        items: sc.items.map((it) => ({
          ...it,
          id: itemMap.get(it.id)!,
          excludedMemberIds: remap(it.excludedMemberIds, memberMap),
        })),
        ...(sc.payments && { payments: sc.payments.map((p) => clonePayment(p, itemMap, memberMap)) }),
      }
    }),
    createdAt: now,
    updatedAt: now,
  }
}
