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
      buttonTitle: '상세 내역 보기',
    })
    return true
  } catch {
    return false
  }
}
