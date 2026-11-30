// 영수증 품목명 사전 보정 — OCR 이 헷갈리는 모양의 자모끼리만 바꿔서 사전 단어와 같아질 때 고친다.
// 예) 깬잎·챗잎·깨잎 → 깻잎, 긋모닝 → 굿모닝, 장아씨·장아지 → 장아찌
// 늘 사전과 비교해서만 고친다 — 글자만 따로 바꾸는 규칙은 없다. 읽은 낱말이 사전에 있으면(대파·왕만두) 그대로 두고,
// 사전에 없을 때(왕파) 헷갈리는 짝으로만 다른 사전 단어(양파)가 하나뿐이면 그 단어로 고친다.
// 잘못 고치지 않도록: 사전 단어는 두 글자 이상, 후보가 둘 이상이거나 이미 사전 단어와 똑같이 읽힌 부분과 겹치면
// 바꾸지 않는다. 한글 토막만 보고 숫자·영문(900ML, 150g)은 건드리지 않는다.

const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'
const JUNG = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ'
const JONG = ' ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ'

/** OCR 이 서로 헷갈리는 자모 짝 (영수증 시험에서 실제로 나온 것 + 모양이 거의 같은 것) */
const CHO_PAIRS = ['ㄱㄲ', 'ㄷㄸ', 'ㅂㅃ', 'ㅅㅆ', 'ㅈㅉ', 'ㅆㅉ', 'ㅈㅊ', 'ㄲㅊ', 'ㄲㅃ', 'ㅁㅇ', 'ㄱㅋ', 'ㄷㅌ']
const JUNG_PAIRS = ['ㅜㅡ', 'ㅗㅜ', 'ㅗㅡ', 'ㅓㅕ', 'ㅐㅔ', 'ㅏㅣ', 'ㅓㅣ', 'ㅘㅑ']
const JONG_PAIRS = ['ㄴㅅ', 'ㅁㅇ', 'ㄴㅇ', 'ㅅㅆ', 'ㄴ ', 'ㅅ ', 'ㅇ ']

const pairSet = (pairs: string[]) => new Set(pairs.flatMap((p) => [p, p[1] + p[0]]))
const CHO_OK = pairSet(CHO_PAIRS)
const JUNG_OK = pairSet(JUNG_PAIRS)
const JONG_OK = pairSet(JONG_PAIRS)

/** 자주 나오는 마트·식당 품목 낱말 (두 글자 이상) */
export const ITEM_WORDS: readonly string[] = `
깻잎 양파 대파 쪽파 실파 배추 알배추 양배추 브로콜리 시금치 상추 오이 당근 감자 고구마 애호박 호박 단호박 가지 고추
청양고추 풋고추 꽈리고추 피망 파프리카 마늘 다진마늘 깐마늘 생강 콩나물 숙주 부추 미나리 버섯 팽이버섯 새송이
표고버섯 느타리 양송이 연근 우엉 도라지 고사리 열무 얼갈이 청경채 양상추 토마토 방울토마토 쌈채소
사과 바나나 딸기 포도 샤인머스캣 수박 참외 복숭아 자두 키위 레몬 오렌지 한라봉 감귤 블루베리 망고 파인애플
삼겹살 목살 앞다리 뒷다리 항정살 돼지고기 소고기 한우 차돌박이 불고기 닭가슴살 닭다리 생닭 오징어 고등어 갈치
새우 바지락 홍합 연어 참치 멸치 북어 황태
왕만두 왕갈비 왕새우 왕꼬치 왕돈까스
두부 순두부 계란 달걀 우유 굿모닝 요구르트 요거트 치즈 버터 식빵 라면 햇반 즉석밥 김치 배추김치 깍두기 장아찌
단무지 어묵 만두 소시지 비엔나 스팸 베이컨 떡국떡 떡볶이 국수 소면 당면 냉면 우동 쫄면 과자 아이스크림 초콜릿
시리얼 견과
간장 된장 고추장 쌈장 고춧가루 식용유 참기름 들기름 설탕 소금 후추 밀가루 부침가루 튀김가루 케첩 마요네즈 식초
물엿 올리고당 맛술 굴소스
휴지 물티슈 키친타월 종량제봉투 봉투 쇼핑백 세제 주방세제 샴푸 치약 칫솔 생수
콜라 사이다 탄산수 주스 커피 아메리카노 카페라떼 라떼 녹차 소주 맥주 막걸리 와인 하이볼 생맥주
공기밥 김밥 볶음밥 비빔밥 국밥 순대국 해장국 김치찌개 된장찌개 부대찌개 순두부찌개 제육볶음 오징어볶음 갈비
갈비탕 삼계탕 설렁탕 곰탕 칼국수 수제비 짜장면 짬뽕 탕수육 군만두 파전 해물파전 김치전 계란말이 계란찜 오뎅
닭발 곱창 막창 족발 보쌈 치킨 양념치킨 후라이드 피자 햄버거 감자튀김 샐러드 샌드위치 돈까스 떡갈비
`
  .split(/\s+/)
  .filter((w) => w.length >= 2)

const DICT = new Set(ITEM_WORDS)

function jamo(ch: string): [string, string, string] {
  const c = ch.charCodeAt(0) - 0xac00
  return [CHO[Math.floor(c / 588)], JUNG[Math.floor((c % 588) / 28)], JONG[c % 28]]
}

/** 두 낱말이 헷갈리는 자모 짝으로만 다를 때 다른 자모 수, 아니면 -1 */
function confusableDiff(a: string, b: string): number {
  let diff = 0
  for (let i = 0; i < a.length; i++) {
    if (a[i] === b[i]) continue
    const x = jamo(a[i])
    const y = jamo(b[i])
    const ok = [CHO_OK, JUNG_OK, JONG_OK]
    for (let k = 0; k < 3; k++) {
      if (x[k] === y[k]) continue
      if (!ok[k].has(x[k] + y[k])) return -1
      diff++
    }
  }
  return diff
}

interface Fix {
  at: number
  len: number
  word: string
}

function correctRun(run: string, dict: readonly string[]): string {
  const exact: Fix[] = []
  const cands: Fix[] = []
  for (const w of dict) {
    if (w.length > run.length) continue
    // 두 글자 낱말은 토막 전체일 때만 고친다 (긴 이름 속 아무 두 글자와 우연히 비슷해지는 것을 막는다)
    if (w.length <= 2 && w.length !== run.length) continue
    const max = w.length <= 2 ? 1 : 2
    for (let at = 0; at + w.length <= run.length; at++) {
      const sub = run.slice(at, at + w.length)
      if (sub === w) exact.push({ at, len: w.length, word: w })
      else {
        const d = confusableDiff(sub, w)
        if (d > 0 && d <= max) cands.push({ at, len: w.length, word: w })
      }
    }
  }
  const overlaps = (a: Fix, b: Fix) => a.at < b.at + b.len && b.at < a.at + a.len
  // 이미 사전 단어로 읽힌 곳과 겹치면 안 바꾼다. 서로 겹치는 후보가 다른 결과를 내면(모호) 모두 버린다
  const live = cands.filter((c) => !exact.some((e) => overlaps(c, e)))
  const fixes = live.filter(
    (c) => !live.some((o) => o !== c && overlaps(o, c) && !(o.at === c.at && o.len === c.len && o.word === c.word)),
  )
  let out = run
  for (const f of fixes.sort((a, b) => b.at - a.at)) out = out.slice(0, f.at) + f.word + out.slice(f.at + f.len)
  return out
}

/** 품목명 속 한글 토막을 사전으로 보정한다 */
export function correctItemName(name: string, dict: readonly string[] = ITEM_WORDS): string {
  return name.replace(/[가-힣]{2,}/g, (run) => (dict === ITEM_WORDS && DICT.has(run) ? run : correctRun(run, dict)))
}
