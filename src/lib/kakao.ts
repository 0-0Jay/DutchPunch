// 카카오톡 공유 — 메시지 안에 '상세 내역 보기' 버튼이 붙는 텍스트 템플릿 (Kakao JavaScript SDK)
// JS_KEY 는 화면 코드에 그대로 들어가는 공개용 'JavaScript 키'다. Kakao Developers 에 등록한 도메인에서만 동작한다.
// 어드민 키·REST API 키는 여기에 넣지 않는다.
import type { Meeting } from '../types'
import type { MeetingResult } from './settle'
import { buildKakaoText, isNative, toPublicLink } from './share'

const JS_KEY = '148a2dd17abec52f29261eb66d957d25'
const SDK_SRC = 'https://t1.kakaocdn.net/kakao_js_sdk/2.8.5/kakao.min.js'
const SDK_INTEGRITY = 'sha384-v6JKY3z4FUkWq21oZDHZe74YvuPk/WUrVLrDHTBojHXClOSa3iXy7sCXPY1jkFbj'

interface KakaoSdk {
  init(key: string): void
  isInitialized(): boolean
  Share: { sendDefault(settings: Record<string, unknown>): void }
}
type W = Window & { Kakao?: KakaoSdk }

const sdk = () => (window as W).Kakao

const BUTTON_TITLE = '상세 내역 보기'

/**
 * 카톡 공유 메시지 크기 — SDK(2.8.5) 모바일 공유 검사와 같은 기준으로 어림한다.
 * SDK 는 /v2/api/kakaolink/talk/template/default 로 템플릿을 보내 서버가 펼친 메시지(template_msg)를 받고,
 * {appkey, appver, linkver, extras:{KA: sdk/os/lang/device/origin/app_key}, template_json: template_msg} 를
 * JSON.stringify 한 길이가 10,000 을 넘으면 보내지 않고 오류 페이지로 넘긴다(카톡 4002).
 * 텍스트 템플릿을 펼치면 링크가 본문 링크(web·mobile)와 버튼 링크(web·mobile)로 네 번 들어간다.
 * 앱 정보·고정 키·KA 문자열 등 고정 부분은 확인할 수 없어 2,000자로 넉넉히 잡는다.
 * 크기 = 텍스트 JSON 길이 + 링크 길이 × 4 + 2,000 ≤ 10,000 → 200자 문구면 링크 1,900자 남짓부터 막힌다.
 */
export const KAKAO_SHARE_LIMIT = 10000
const KAKAO_LINK_COPIES = 4
const KAKAO_FIXED = 2000

export function kakaoShareSize(text: string, link: string): number {
  return JSON.stringify(text).length + link.length * KAKAO_LINK_COPIES + KAKAO_FIXED
}

/** 이 모임을 카톡으로 공유할 수 있는 크기인지 (링크는 카카오에 실제로 넘길 배포 주소 기준) */
export function fitsKakaoShare(meeting: Meeting, result: MeetingResult, link: string): boolean {
  return kakaoShareSize(buildKakaoText(meeting, result), toPublicLink(link)) <= KAKAO_SHARE_LIMIT
}

function ready(): boolean {
  try {
    const K = sdk()
    if (!K) return false
    if (!K.isInitialized()) K.init(JS_KEY)
    return K.isInitialized()
  } catch {
    return false
  }
}

let loading: Promise<boolean> | null = null

/** SDK 를 한 번만 읽어 초기화한다 — 안드로이드 앱(WebView)에서는 쓰지 않는다 */
export function loadKakao(): Promise<boolean> {
  if (isNative) return Promise.resolve(false)
  if (!loading) {
    loading = new Promise<boolean>((resolve) => {
      if (sdk()) return resolve(ready())
      const s = document.createElement('script')
      s.src = SDK_SRC
      s.integrity = SDK_INTEGRITY
      s.crossOrigin = 'anonymous'
      s.async = true
      s.onload = () => resolve(ready())
      s.onerror = () => {
        s.remove()
        loading = null
        resolve(false)
      }
      document.head.appendChild(s)
    })
  }
  return loading
}

/** 카톡 공유 창을 연다 — 팝업이 막히지 않도록 버튼을 누른 그 순간에 부른다 */
export function shareKakao(meeting: Meeting, result: MeetingResult, link: string): boolean {
  const K = sdk()
  if (!K || !ready()) return false
  try {
    link = toPublicLink(link)
    K.Share.sendDefault({
      objectType: 'text',
      text: buildKakaoText(meeting, result),
      link: { mobileWebUrl: link, webUrl: link },
      buttonTitle: BUTTON_TITLE,
    })
    return true
  } catch {
    return false
  }
}
