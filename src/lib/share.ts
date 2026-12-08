import type { Meeting } from '../types'
import { settlePayoff, type MeetingResult } from './settle'
import { fmtDateRange, won } from './format'
import { Capacitor } from '@capacitor/core'

/** 안드로이드 앱(Capacitor)으로 실행 중인지 */
export const isNative = Capacitor.isNativePlatform()

/** 상세 내역 링크의 기준 주소 — 안드로이드 앱은 배포 주소, 웹은 지금 열린 주소 */
export const PUBLIC_URL = 'https://0-0jay.github.io/DutchPunch/'
export const shareLinkBase = () => (isNative ? PUBLIC_URL : location.origin + location.pathname)

/** 카카오는 [제품 링크 관리] 에 등록한 웹 도메인(배포 주소)만 받는다 — localhost·내부 IP 링크는 배포 주소로 바꾼다 */
export function toPublicLink(link: string): string {
  const pub = new URL(PUBLIC_URL)
  const u = new URL(link)
  return u.host === pub.host ? link : PUBLIC_URL + u.hash
}

const addLink = (lines: string[], link?: string) => {
  if (link) lines.push('', '상세 내역 보기', link)
}

/**
 * 공유 문구의 머리 줄과 멤버 줄.
 * 총무가 있으면 '총무 ○○에게 보낼 금액' 아래에 총무를 뺀 멤버의 보낼 돈(부담액 − 낸 돈)을,
 * 낸 돈이 더 많은 멤버는 '받을 ○원'(총무에게서 받을 돈)으로 싣는다. 총무가 없으면 멤버별 부담액.
 */
function summaryParts(meeting: Meeting, result: MeetingResult): { head: string[]; rows: string[] } {
  const head = [
    `[더치펀치] ${meeting.name}`,
    fmtDateRange(meeting.startDate, meeting.endDate),
    `총 ${won(result.total)} · ${meeting.members.length}명`,
    '',
  ]
  const payoff = settlePayoff(meeting, result)
  if (!payoff) return { head, rows: meeting.members.map((m) => `${m.name} ${won(result.memberTotals[m.id] ?? 0)}`) }
  const treasurer = meeting.members.find((m) => m.id === payoff.treasurerId)!
  head.push(`총무 ${treasurer.name}에게 보낼 금액`)
  const rows = meeting.members
    .filter((m) => m.id !== payoff.treasurerId)
    .map((m) => {
      const send = payoff.rows[m.id].send
      return send < 0 ? `${m.name} 받을 ${won(-send)}` : `${m.name} ${won(send)}`
    })
  return { head, rows }
}

export function buildSummaryText(meeting: Meeting, result: MeetingResult, link?: string): string {
  const { head, rows } = summaryParts(meeting, result)
  const lines = [...head, ...rows]
  addLink(lines, link)
  return lines.join('\n')
}

/** 카톡 공유 메시지(텍스트 템플릿 최대 200자) — 넘치면 뒤쪽 멤버를 '외 N명' 으로 줄인다 */
export function buildKakaoText(meeting: Meeting, result: MeetingResult, max = 200): string {
  const { head, rows } = summaryParts(meeting, result)
  const n = rows.length
  for (let shown = n; shown >= 0; shown--) {
    const rest = shown < n ? [`외 ${n - shown}명`] : []
    const out = [...head, ...rows.slice(0, shown), ...rest].join('\n')
    if (out.length <= max) return out
  }
  return head.join('\n').slice(0, max)
}

export async function copyText(text: string): Promise<boolean> {
  if (isNative) {
    try {
      const { Clipboard } = await import('@capacitor/clipboard')
      await Clipboard.write({ string: text })
      return true
    } catch {
      /* 아래 방식으로 다시 시도 */
    }
  }
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    /* 아래 방식으로 다시 시도 */
  }
  const ta = document.createElement('textarea')
  ta.value = text
  ta.setAttribute('readonly', '')
  ta.style.position = 'fixed'
  ta.style.top = '0'
  ta.style.opacity = '0'
  document.body.appendChild(ta)
  ta.select()
  ta.setSelectionRange(0, text.length)
  let ok = false
  try {
    ok = document.execCommand('copy')
  } catch {
    ok = false
  }
  ta.remove()
  return ok
}

export const canShareText = () => isNative || typeof navigator.share === 'function'

/** true: 공유창을 띄웠음(취소 포함), false: 공유 불가 */
export async function shareText(title: string, text: string): Promise<boolean> {
  if (isNative) {
    try {
      const { Share } = await import('@capacitor/share')
      await Share.share({ title, text, dialogTitle: title })
      return true
    } catch (e) {
      return isCancel(e)
    }
  }
  if (!canShareText()) return false
  try {
    await navigator.share({ title, text })
    return true
  } catch (e) {
    return (e as Error).name === 'AbortError'
  }
}

export function canShareFile(file: File): boolean {
  if (isNative) return true
  try {
    return typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })
  } catch {
    return false
  }
}

export async function shareFile(file: File, title: string): Promise<boolean> {
  if (isNative) {
    try {
      const [{ Filesystem, Directory }, { Share }] = await Promise.all([
        import('@capacitor/filesystem'),
        import('@capacitor/share'),
      ])
      const { uri } = await Filesystem.writeFile({
        path: file.name,
        data: await toBase64(file),
        directory: Directory.Cache,
      })
      await Share.share({ title, files: [uri], dialogTitle: title })
      return true
    } catch (e) {
      return isCancel(e)
    }
  }
  try {
    await navigator.share({ files: [file], title })
    return true
  } catch (e) {
    return (e as Error).name === 'AbortError'
  }
}

export function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

const isCancel = (e: unknown) => /cancel/i.test(String((e as Error)?.message ?? e))

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '')
    r.onerror = () => reject(r.error)
    r.readAsDataURL(blob)
  })
}
