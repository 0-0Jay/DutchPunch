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
 * 카톡 공유 메시지 크기 — SDK(2.8.5) 모바일 공유 검사와 같은 기준.
 * SDK 는 /v2/api/kakaolink/talk/template/default 로 템플릿을 보내 서버가 펼친 메시지(template_msg·template_args)를 받고,
 * {appkey, appver, linkver, extras:{KA}, template_json, template_args, template_id} 를 JSON.stringify 한 길이가
 * 10,000 을 넘으면 보내지 않고 sharer 오류 페이지로 넘긴다(카톡 4002).
 * 실측(2026-12-08, 텍스트 템플릿 + 버튼 1개): 링크는 template_msg 에 5번(DID, 본문 PC·모바일, 버튼 PC·모바일),
 * template_args 에 4번(WEB_URL, MOBILE_WEB_URL, FIRST_BUTTON_WEB_URL, FIRST_BUTTON_MOBILE_WEB_URL) 모두 9번, 인코딩 없이 그대로.
 * 문구는 3번(ME, 본문 T, ${TITLE}) JSON 문자열로. 나머지 고정 부분은 1,722자(KA 145자, PC 크롬) — 휴대폰은 KA 가 더 길어 2,000 으로 둔다.
 * 링크 1,163자 · 문구 144자 모임은 실측 12,657자로 막혔다. 200자 문구면 링크 820자 남짓까지 공유된다.
 */
export const KAKAO_SHARE_LIMIT = 10000
const KAKAO_LINK_COPIES = 9
const KAKAO_TEXT_COPIES = 3
const KAKAO_FIXED = 2000

export function kakaoShareSize(text: string, link: string): number {
  return link.length * KAKAO_LINK_COPIES + JSON.stringify(text).length * KAKAO_TEXT_COPIES + KAKAO_FIXED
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
