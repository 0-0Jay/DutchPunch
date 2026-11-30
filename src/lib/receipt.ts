// 영수증 OCR 글자 → 품목 목록. 순수 함수라 테스트로 검증한다 (receipt.test.ts)
import { isAlcoholName } from './alcohol'
import { withQty } from './format'
import { correctItemName } from './itemDict'

export interface ParsedItem {
  name: string
  amount: number
  isAlcohol: boolean
}

export interface ParsedReceipt {
  items: ParsedItem[]
  /** 영수증에 찍힌 합계(결제금액) — 못 찾으면 null */
  receiptTotal: number | null
}

/** [정규식, 우선순위] — 결제·받을 금액이 합계보다 우선 */
const TOTAL_RULES: [RegExp, number][] = [
  [/(받을|받은|결제|청구|승인)금액|카드결제|결제합계|^받을|^받은/, 3],
  [/총합계|합계금액|총금액|총액|합계|총계|판매금액|주문금액|매출금액/, 2],
]

const SKIP =
  /(사업자|대표|전화|tel|주소|카드|승인|일시|날짜|영수증|pos|포스|테이블|주문번호|가맹|할부|매입|거래|부가세|부가가치세|과세|면세|공급가|봉사료|현금|거스름|잔돈|포인트|적립|단말|서명|고객|감사|담당|계산원|캐셔|소계|품목수|www|http|문의|교환|환불|상호|vat|tax|번호|총수량|받을|결제|청구|신용|회원)/i
const HEADER = /(상품명|품명|메뉴|품목).*(단가|수량|금액)/
const DATE = /\d{2,4}\s?[-./년]\s?\d{1,2}\s?[-./월]\s?\d{1,2}/
const TIME = /\d{1,2}:\d{2}/
const PHONE = /\d{2,4}-\d{3,4}-\d{4}/
const HAS_WORD = /[가-힣A-Za-z]/
const DISCOUNT = /할인|쿠폰|에누리|dc/i

function normalize(line: string): string {
  let s = line
    .replace(/[|¦]/g, ' ')
    .replace(/[₩￦]/g, ' ')
    .replace(/[Ww](?=\d)/g, '')
  // "10. 000" "10.000" → "10,000"
  for (let i = 0; i < 2; i++) s = s.replace(/(\d)\s*[,.]\s*(\d{3})(?!\d)/g, '$1,$2')
  s = s.replace(/(\d)\s*원/g, '$1')
  // [2,150] (2,150) 처럼 괄호 친 참고 가격은 뺀다
  s = s.replace(/[[(]\s*-?\d[\d,]*\s*[\])]/g, ' ')
  // 칸 구분선이 글자로 읽힌 것(ㅣ ] ^ ; 등)만 있는 토막은 뺀다
  return s
    .split(/\s+/)
    .filter((t) => t && !/^[^가-힣A-Za-z0-9]+$/.test(t) && t !== 'ㅣ')
    .join(' ')
}

/** 품목 줄 번호(001)를 글자로 잘못 읽은 토막 — 숫자가 하나 이상 섞이고 0·O·I·이 로만 된 2~4 글자 (O05, 0이) */
const LINE_NO = /^(?=[\dOoI이]*\d)[\dOoI이]{2,4}$/
/** 같은 토막이 마트 표시 글자와 붙어 읽힌 것 (O05P하선정 → P하선정) */
const LINE_NO_GLUED = /^(?=[\dOoI이]*\d)[\dOoI이]{2,4}(?=[A-Z][가-힣])/

/** 바코드·상품코드처럼 보이는 첫 토막 (예: 8801104210645, *231973) */
const CODE = /^[*+#]?\d{5,}$/

/** 숫자만 있는 줄이 [단가 수량 금액] 또는 [단가 금액] 모양인지 */
function looksLikeItem(nums: number[]): boolean {
  if (nums.length >= 3) {
    const [a, b, c] = nums.slice(-3)
    if (a * b === c && Math.min(a, b) < 100) return true
  }
  if (nums.length >= 2) {
    const [a, b] = nums.slice(-2)
    if (a === b) return true
  }
  return false
}

function toNum(tok: string): number | null {
  const t = tok.replace(/^[xX×*@]/, '').replace(/(개|ea|EA|병|잔)$/, '')
  if (/^-?\d{1,3}(,\d{3})+$/.test(t) || /^-?\d+$/.test(t)) return parseInt(t.replace(/,/g, ''), 10)
  return null
}

const valid = (n: number) => Math.abs(n) >= 100 && Math.abs(n) <= 5_000_000 && n % 10 === 0

/** 줄 끝 숫자들에서 수량·금액을 고른다 */
function pick(nums: number[]): { qty: number; amount: number } | null {
  const amount = nums[nums.length - 1]
  let qty = 1
  if (nums.length >= 3) {
    const a = nums[nums.length - 3]
    const b = nums[nums.length - 2]
    if (a * b === amount) qty = Math.min(a, b)
    else if (b > 0 && b < 100 && amount % b === 0) qty = b
    else if (a > 0 && a < 100 && amount % a === 0) qty = a
  } else if (nums.length === 2) {
    const [x, y] = nums
    if (x > 0 && x < 100 && Math.abs(y) >= 100) qty = x
    else if (Math.abs(x) >= 100 && y > 0 && y < 100) {
      // [단가, 수량] 만 있는 줄
      return valid(x * y) ? { qty: y, amount: x * y } : null
    } else if (x >= 100 && y >= 100 && y % x === 0 && y / x < 100) qty = y / x
  }
  if (!valid(amount)) return null
  return { qty: qty > 0 ? qty : 1, amount }
}

function makeItem(raw: string, r: { qty: number; amount: number }): ParsedItem {
  const name = correctItemName(raw)
  const discount = DISCOUNT.test(name)
  const amount = discount ? -Math.abs(r.amount) : r.amount
  return { name: withQty(name, r.qty), amount, isAlcohol: !discount && isAlcoholName(name) }
}

export function parseReceipt(text: string): ParsedReceipt {
  const lines = text.split(/\r?\n/).map(normalize).filter(Boolean)
  const items: ParsedItem[] = []
  const totals: { v: number; p: number }[] = []
  let pendingName: string | null = null
  const missing: { at: number; name: string }[] = []
  /** 합계 줄을 지나면 결제·포인트 안내라 품목으로 받지 않는다(할인 줄만 예외) */
  let ended = false
  const push = (name: string, r: { qty: number; amount: number }) => {
    if (!ended || DISCOUNT.test(name)) items.push(makeItem(name, r))
  }
  /** [품목명 숫자 하나] 줄 — 그 숫자가 용량(150g → 1500 처럼 잘못 읽힘)일 수 있어 다음 줄을 보고 정한다 */
  let held: { name: string; r: { qty: number; amount: number } } | null = null
  const flush = () => {
    if (held) push(held.name, held.r)
    held = null
  }

  for (const line of lines) {
    const compact = line.replace(/\s/g, '')
    const tokens = line.split(' ')
    const coded = CODE.test(tokens[0])

    // 줄 끝의 숫자 묶음
    const nums: number[] = []
    let i = tokens.length
    while (i > 0) {
      const n = toNum(tokens[i - 1])
      if (n === null) break
      nums.unshift(n)
      i--
    }
    const head = tokens.slice(0, i)
    while (head.length && /^[\d*#+.\-[\]()]+$/.test(head[0])) head.shift() // 앞쪽 상품코드
    if (head.length > 1 && LINE_NO.test(head[0])) head.shift() // 잘못 읽은 줄 번호 (O05, 0이)
    const name = head
      .join(' ')
      .replace(LINE_NO_GLUED, '')
      .replace(/^[^가-힣A-Za-z(]+/, '')
      .replace(/^[A-Z](?=[가-힣])/, '') // 마트 영수증의 표시 글자 (P굿모닝우유 → 굿모닝우유)
      .replace(/[\s.,:;·*\-\]]+$/, '')
      .trim()

    const rule = TOTAL_RULES.find(([re]) => re.test(compact))
    if (held) {
      // 바로 다음 줄이 [코드 단가 수량 금액] 이면 그 금액이 진짜다
      const r = !rule && (!name || !HAS_WORD.test(name)) && looksLikeItem(nums) ? pick(nums) : null
      if (r) {
        push(held.name, r)
        held = null
        pendingName = null
        continue
      }
      flush()
    }
    if (rule) {
      if (nums.length) {
        totals.push({ v: nums[nums.length - 1], p: rule[1] })
        ended = true
      }
      pendingName = null
      continue
    }
    if (HEADER.test(compact) || SKIP.test(compact) || PHONE.test(line) || DATE.test(line) || TIME.test(line)) {
      pendingName = null
      continue
    }

    if (!name || !HAS_WORD.test(name)) {
      // 숫자만 있는 줄 → 바로 윗줄 품목명과 합친다 (2줄 영수증)
      const r = nums.length ? pick(nums) : null
      if (r && pendingName) push(pendingName, r)
      // 품목명 줄을 못 읽었어도 [코드 단가 수량 금액] 줄이면 금액은 살린다
      else if (r && coded && looksLikeItem(nums)) push(`품목 ${items.length + 1}`, r)
      // 품목명·코드 줄은 있는데 금액을 못 읽은 품목 — 끝에서 합계로 채운다
      else if (!r && coded && pendingName && !ended) missing.push({ at: items.length, name: pendingName })
      pendingName = null
      continue
    }
    if (nums.length === 0) {
      pendingName = name
      continue
    }
    const r = pick(nums)
    if (r && nums.length === 1 && !ended) held = { name, r }
    else if (r) push(name, r)
    // 끝 숫자가 금액이 아니면(150g → 15089 처럼 잘못 읽힘) 다음 줄 금액을 붙일 품목명으로 둔다
    pendingName = r ? null : name
  }
  flush()

  totals.sort((a, b) => b.p - a.p || b.v - a.v)
  let receiptTotal = totals.length ? totals[0].v : null

  // 글자가 깨져 못 알아본 합계 줄(판매총액·받을금액 등)이 끝쪽 품목으로 들어온 경우 뺀다
  // - 합계를 읽었으면: 끝에서 합계와 같은 금액인 줄들
  // - 합계를 못 읽었으면: 끝에서 같은 금액이 이름을 달리해 두 번 이상 나오고, 그 금액이 앞 품목 합 이상일 때 그것을 합계로 본다
  let last = items.length - 1
  while (last >= 0 && items[last].amount <= 0) last--
  if (last > 0) {
    const x = items[last].amount
    let k = last
    while (k > 0 && items[k - 1].amount === x) k--
    const run = items.slice(k, last + 1)
    const before = items.slice(0, k).reduce((s, i) => s + i.amount, 0)
    const isTotal =
      receiptTotal !== null
        ? x === receiptTotal
        : run.length >= 2 && new Set(run.map((i) => i.name)).size === run.length && x >= before
    if (k > 0 && isTotal) {
      items.splice(k, run.length)
      if (receiptTotal === null) receiptTotal = x
    }
  }

  // 금액을 못 읽은 품목이 하나뿐이면 합계에서 나머지 품목 합을 뺀 값으로 채운다
  if (receiptTotal !== null && missing.length === 1) {
    const diff = receiptTotal - items.reduce((s, i) => s + i.amount, 0)
    if (diff > 0 && valid(diff)) items.splice(missing[0].at, 0, makeItem(missing[0].name, { qty: 1, amount: diff }))
  }
  return { items, receiptTotal }
}

// ── 한글 전용 재인식으로 깨진 품목명 고치기 ──
// 한·영 같이 읽으면 'P왕파' 처럼 영문 표시가 붙은 짧은 한글 이름을 영문(pm})으로 읽는다.
// 한글 전용으로 읽으면 한글 이름은 잘 읽지만 영문 이름(CASS)은 망가뜨리므로, 깨진 이름만 골라 바꾼다.

const QTY_SUFFIX = /\(\d+개\)$/
const HANGUL = /[가-힣]/
const HANGUL_WORD = /^[가-힣]+$/
const PLACEHOLDER = /^품목 \d+$/

const coreName = (name: string) => name.replace(QTY_SUFFIX, '')
const isBroken = (it: ParsedItem) => {
  const core = coreName(it.name)
  return it.amount > 0 && (PLACEHOLDER.test(core) || !HANGUL.test(core))
}

/** 한글이 하나도 없는 품목명(또는 이름을 못 읽은 '품목 N')이 있으면 한글 전용으로 다시 읽을 만하다 */
export function needsKoreanPass(r: ParsedReceipt): boolean {
  return r.items.some(isBroken)
}

/** 깨진 이름 a 대신 한글 전용 결과 b 를 쓸지 — 낱말마다 '한글 없음 → 한글만' 일 때만 바꾼다 */
function betterName(a: string, b: string): string {
  const ca = coreName(a)
  const cb = coreName(b)
  const suffix = a.slice(ca.length)
  if (PLACEHOLDER.test(cb)) return a
  if (PLACEHOLDER.test(ca)) return cb.split(' ').some((t) => HANGUL_WORD.test(t)) ? cb + suffix : a
  const ta = ca.split(' ')
  const tb = cb.split(' ')
  if (ta.length === tb.length) {
    return ta.map((t, k) => (!HANGUL.test(t) && HANGUL_WORD.test(tb[k]) ? tb[k] : t)).join(' ') + suffix
  }
  return !HANGUL.test(ca) && tb.every((t) => HANGUL_WORD.test(t)) ? cb + suffix : a
}

/** 두 인식 결과의 품목을 금액 순서(최장 공통 부분열)로 짝지어, 깨진 이름만 한글 전용 결과로 바꾼다 */
export function mergeKoreanNames(base: ParsedReceipt, kor: ParsedReceipt): ParsedReceipt {
  const a = base.items
  const b = kor.items
  const L = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0))
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      L[i][j] = a[i].amount === b[j].amount ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1])
  const items = a.map((it) => ({ ...it }))
  for (let i = 0, j = 0; i < a.length && j < b.length; ) {
    if (a[i].amount === b[j].amount) {
      if (isBroken(a[i])) {
        const name = betterName(a[i].name, b[j].name)
        items[i] = { ...a[i], name, isAlcohol: a[i].isAlcohol || isAlcoholName(name) }
      }
      i++
      j++
    } else if (L[i + 1][j] >= L[i][j + 1]) i++
    else j++
  }
  return { ...base, items }
}
