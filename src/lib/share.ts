import type { Meeting } from '../types'
import type { MeetingResult } from './settle'
import { fmtDateRange, fmtShort, num, won } from './format'
import { Capacitor } from '@capacitor/core'

/** 안드로이드 앱(Capacitor)으로 실행 중인지 */
export const isNative = Capacitor.isNativePlatform()

export function buildSummaryText(meeting: Meeting, result: MeetingResult): string {
  const lines = [
    `[더치펀치] ${meeting.name}`,
    fmtDateRange(meeting.startDate, meeting.endDate),
    `총 ${won(result.total)} · ${meeting.members.length}명`,
    '',
  ]
  for (const m of meeting.members) lines.push(`${m.name} ${won(result.memberTotals[m.id] ?? 0)}`)
  return lines.join('\n')
}

export function buildDetailText(meeting: Meeting, result: MeetingResult): string {
  const lines = [`[더치펀치] ${meeting.name} 상세`, fmtDateRange(meeting.startDate, meeting.endDate), '']
  for (const { schedule: s, result: r } of result.rows) {
    const alc = r.alcoholTotal ? ` (주류 ${won(r.alcoholTotal)})` : ''
    lines.push(`▶ ${fmtShort(s.datetime)} ${s.title} ${won(r.total)}${alc}`)
    const parts = r.participants.map((m) => `${m.name} ${num(r.shares[m.id].amount)}`)
    lines.push(parts.length ? parts.join(' · ') : '-')
    if (r.unassigned) lines.push(`미배분 ${won(r.unassigned)}`)
    lines.push('')
  }
  lines.push('[합계]')
  for (const m of meeting.members) lines.push(`${m.name} ${won(result.memberTotals[m.id] ?? 0)}`)
  lines.push(`총 ${won(result.total)}`)
  return lines.join('\n')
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
