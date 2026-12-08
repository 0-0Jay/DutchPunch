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
 * 카톡 공유 메시지 크기 — 텍스트 템플릿 {object_type, text, link:{web_url, mobile_web_url}, button_title} 을
 * JSON 으로 만들어 URL 인코딩한 길이.
 * 카카오 SDK(2.8.5) 모바일 공유는 서버가 펼친 메시지(링크가 본문·버튼에 여러 번 들어감)에 앱 정보를 붙여
 * JSON 길이가 10,000자를 넘으면 보내지 않는다. 템플릿에는 링크가 두 번 들어가므로 그 절반쯤인 6,000 을 한도로 둔다.
 */
export const KAKAO_SHARE_LIMIT = 6000

export function kakaoShareSize(text: string, link: string): number {
  const tpl = {
    object_type: 'text',
    text,
    link: { web_url: link, mobile_web_url: link },
    button_title: BUTTON_TITLE,
  }
  return encodeURIComponent(JSON.stringify(tpl)).length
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
