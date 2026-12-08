// 정산표 이미지(PNG)를 기기 안에서 canvas 로 그린다 — 서버 없음
import type { Meeting } from '../types'
import { settlePayoff, type MeetingResult } from './settle'
import { fmtDateRange, fmtShort, num, signedWon, won } from './format'

const FONT = '"Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR","Noto Sans CJK KR",sans-serif'
const C = {
  bg: '#F6F8FB',
  card: '#FFFFFF',
  line: '#E6ECF2',
  head: '#EAF6FE',
  zebra: '#F9FBFD',
  foot: '#F1F8FE',
  text: '#1B2128',
  sub: '#5B6672',
  faint: '#9AA4AF',
  brand: '#1B78B5',
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath()
  g.moveTo(x + r, y)
  g.arcTo(x + w, y, x + w, y + h, r)
  g.arcTo(x + w, y + h, x, y + h, r)
  g.arcTo(x, y + h, x, y, r)
  g.arcTo(x, y, x + w, y, r)
  g.closePath()
}

export async function renderSettlementPng(meeting: Meeting, result: MeetingResult): Promise<Blob> {
  const PX = 14
  const ROW_H = 38
  const HEAD_H = 54
  const M = 24
  const TITLE_H = 96
  const FOOT_H = 34

  const meas = document.createElement('canvas').getContext('2d')!
  const tw = (t: string, weight: number, size: number) => {
    meas.font = `${weight} ${size}px ${FONT}`
    return meas.measureText(t).width
  }
  const clip = (t: string, max = 10) => (t.length > max ? t.slice(0, max - 1) + '…' : t)

  const members = meeting.members
  let nameW = Math.max(84, tw('합계', 800, 14) + PX * 2, ...members.map((m) => tw(m.name, 600, 14) + PX * 2))
  const cols = result.rows.map(({ schedule, result: r }) => {
    const title = clip(schedule.title)
    const sub = fmtShort(schedule.datetime)
    const vals = members.map((m) => (r.shares[m.id] ? num(r.shares[m.id].amount) : '-'))
    const foot = num(r.collected)
    const width = Math.max(
      84,
      tw(title, 700, 13) + PX * 2,
      tw(sub, 400, 11) + PX * 2,
      tw(foot, 800, 14) + PX * 2,
      ...vals.map((v) => tw(v, 500, 14) + PX * 2),
    )
    return { title, sub, vals, foot, width }
  })
  // 끝전 정리 열 (정산표 SettleMatrix 와 같은 값)
  if (Object.values(result.adjust).some((v) => v !== 0)) {
    const signed = (v: number) => (v ? signedWon(v).replace('원', '') : '-')
    const vals = members.map((m) => signed(result.adjust[m.id] ?? 0))
    const foot = signed(Object.values(result.adjust).reduce((a, v) => a + v, 0))
    const title = '끝전 정리'
    const width = Math.max(
      84,
      tw(title, 700, 13) + PX * 2,
      tw(foot, 800, 14) + PX * 2,
      ...vals.map((v) => tw(v, 500, 14) + PX * 2),
    )
    cols.push({ title, sub: '', vals, foot, width })
  }
  const totVals = members.map((m) => num(result.memberTotals[m.id] ?? 0))
  const totFoot = num(result.collected)
  const totW = Math.max(100, tw(totFoot, 800, 15) + PX * 2, ...totVals.map((v) => tw(v, 800, 15) + PX * 2))

  // 총무가 있으면 합계 뒤에 낸 돈·보낼 돈·받을 돈 칸을 붙인다 (정산표 SettleMatrix 와 같은 값)
  const payoff = settlePayoff(meeting, result)
  const cellv = (v: number) => (v ? num(v) : '-')
  const extra = (
    payoff
      ? [
          { title: '낸 돈', get: (id: string) => payoff.rows[id].paid, strong: false },
          { title: '보낼 돈', get: (id: string) => Math.max(payoff.rows[id].send, 0), strong: true },
          { title: '받을 돈', get: (id: string) => Math.max(-payoff.rows[id].send, 0), strong: true },
        ]
      : []
  ).map(({ title, get, strong }) => {
    const vals = members.map((m) => cellv(get(m.id)))
    const foot = num(members.reduce((a, m) => a + get(m.id), 0))
    const width = Math.max(
      84,
      tw(title, 700, 13) + PX * 2,
      tw(foot, 800, 14) + PX * 2,
      ...vals.map((v) => tw(v, 800, 15) + PX * 2),
    )
    return { title, vals, foot, width, strong }
  })
  const extraW = extra.reduce((a, c) => a + c.width, 0)

  const title = meeting.name
  const sub = `${fmtDateRange(meeting.startDate, meeting.endDate)} · ${members.length}명`
  let tableW = nameW + cols.reduce((a, c) => a + c.width, 0) + totW + extraW
  const W = Math.ceil(Math.max(360, tableW + M * 2, tw(title, 800, 22) + M * 2, tw(sub, 500, 13) + M * 2))
  nameW += W - M * 2 - tableW
  tableW = W - M * 2
  const tableH = HEAD_H + ROW_H * (members.length + 1)
  const H = Math.ceil(M + TITLE_H + tableH + FOOT_H + M / 2)

  const S = Math.min(2, 16000 / W, 16000 / H)
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(W * S)
  canvas.height = Math.ceil(H * S)
  const g = canvas.getContext('2d')!
  g.scale(S, S)
  g.fillStyle = C.bg
  g.fillRect(0, 0, W, H)

  // 제목
  g.textBaseline = 'alphabetic'
  g.textAlign = 'left'
  g.fillStyle = C.text
  g.font = `800 22px ${FONT}`
  g.fillText(title, M, M + 26)
  g.fillStyle = C.sub
  g.font = `500 13px ${FONT}`
  g.fillText(sub, M, M + 50)
  g.fillStyle = C.brand
  g.font = `800 17px ${FONT}`
  g.fillText(`총 ${won(result.total)}`, M, M + 78)

  // 표
  const x0 = M
  const y0 = M + TITLE_H
  g.save()
  roundRect(g, x0, y0, tableW, tableH, 12)
  g.fillStyle = C.card
  g.fill()
  g.clip()
  g.fillStyle = C.head
  g.fillRect(x0, y0, tableW, HEAD_H)
  members.forEach((_, i) => {
    if (i % 2 === 1) {
      g.fillStyle = C.zebra
      g.fillRect(x0, y0 + HEAD_H + ROW_H * i, tableW, ROW_H)
    }
  })
  g.fillStyle = C.foot
  g.fillRect(x0, y0 + HEAD_H + ROW_H * members.length, tableW, ROW_H)

  g.strokeStyle = C.line
  g.lineWidth = 1
  const hline = (y: number) => {
    g.beginPath()
    g.moveTo(x0, y + 0.5)
    g.lineTo(x0 + tableW, y + 0.5)
    g.stroke()
  }
  const vline = (x: number) => {
    g.beginPath()
    g.moveTo(x + 0.5, y0)
    g.lineTo(x + 0.5, y0 + tableH)
    g.stroke()
  }
  hline(y0 + HEAD_H)
  for (let i = 1; i <= members.length; i++) hline(y0 + HEAD_H + ROW_H * i)
  vline(x0 + nameW)
  vline(x0 + tableW - extraW - totW)
  if (extraW) vline(x0 + tableW - extraW)
  g.restore()
  g.strokeStyle = C.line
  roundRect(g, x0 + 0.5, y0 + 0.5, tableW - 1, tableH - 1, 12)
  g.stroke()

  // 머리글
  const midHead = y0 + HEAD_H / 2
  g.fillStyle = C.sub
  g.font = `700 13px ${FONT}`
  g.textBaseline = 'middle'
  g.fillText('이름', x0 + PX, midHead)
  let cx = x0 + nameW
  for (const c of cols) {
    g.textAlign = 'center'
    g.fillStyle = C.text
    g.font = `700 13px ${FONT}`
    g.fillText(c.title, cx + c.width / 2, c.sub ? midHead - 8 : midHead)
    g.fillStyle = C.faint
    g.font = `400 11px ${FONT}`
    g.fillText(c.sub, cx + c.width / 2, midHead + 11)
    cx += c.width
  }
  g.fillStyle = C.brand
  g.font = `800 13px ${FONT}`
  g.fillText('합계', cx + totW / 2, midHead)
  let ex = cx + totW
  for (const c of extra) {
    g.fillStyle = c.strong ? C.brand : C.text
    g.font = `700 13px ${FONT}`
    g.fillText(c.title, ex + c.width / 2, midHead)
    ex += c.width
  }

  // 본문
  const rowY = (i: number) => y0 + HEAD_H + ROW_H * i + ROW_H / 2
  members.forEach((m, i) => {
    g.textAlign = 'left'
    g.fillStyle = C.text
    g.font = `600 14px ${FONT}`
    g.fillText(m.name, x0 + PX, rowY(i))
    let x = x0 + nameW
    g.textAlign = 'right'
    for (const c of cols) {
      const v = c.vals[i]
      g.fillStyle = v === '-' ? C.faint : C.text
      g.font = `500 14px ${FONT}`
      g.fillText(v, x + c.width - PX, rowY(i))
      x += c.width
    }
    g.fillStyle = C.brand
    g.font = `800 15px ${FONT}`
    g.fillText(totVals[i], x + totW - PX, rowY(i))
    x += totW
    for (const c of extra) {
      const v = c.vals[i]
      g.fillStyle = v === '-' ? C.faint : c.strong ? C.brand : C.text
      g.font = c.strong && v !== '-' ? `800 15px ${FONT}` : `500 14px ${FONT}`
      g.fillText(v, x + c.width - PX, rowY(i))
      x += c.width
    }
  })
  const fi = members.length
  g.textAlign = 'left'
  g.fillStyle = C.text
  g.font = `800 14px ${FONT}`
  g.fillText('합계', x0 + PX, rowY(fi))
  let x = x0 + nameW
  g.textAlign = 'right'
  for (const c of cols) {
    g.fillStyle = C.text
    g.font = `800 14px ${FONT}`
    g.fillText(c.foot, x + c.width - PX, rowY(fi))
    x += c.width
  }
  g.fillStyle = C.brand
  g.font = `800 15px ${FONT}`
  g.fillText(totFoot, x + totW - PX, rowY(fi))
  x += totW
  for (const c of extra) {
    g.fillStyle = C.text
    g.font = `800 14px ${FONT}`
    g.fillText(c.foot, x + c.width - PX, rowY(fi))
    x += c.width
  }

  g.textAlign = 'right'
  g.fillStyle = C.faint
  g.font = `600 12px ${FONT}`
  g.fillText('더치펀치', W - M, y0 + tableH + FOOT_H / 2 + 4)

  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('이미지 생성 실패'))), 'image/png'),
  )
}
