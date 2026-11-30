import { describe, expect, it } from 'vitest'
import { parseReceipt } from './receipt'

describe('영수증 글자 → 품목', () => {
  it('한 줄 형식 (상품명 단가 수량 금액)', () => {
    const text = `맛있는 고깃집
사업자번호 123-45-67890
대표 홍길동 TEL 02-123-4567
2026-11-28 19:30:12
상품명 단가 수량 금액
삼겹살 15,000 3 45,000
목살 16,000 2 32,000
참이슬 5,000 4 20,000
카 스 5.000 2 10.000
공기밥 1,000 3 3,000
된장찌개 2 8,000
합계 118,000
부가세 10,727
받을금액 118,000
카드 118,000`
    const r = parseReceipt(text)
    expect(r.items.map((i) => [i.name, i.qty, i.amount, i.isAlcohol])).toEqual([
      ['삼겹살', 3, 45000, false],
      ['목살', 2, 32000, false],
      ['참이슬', 4, 20000, true],
      ['카 스', 2, 10000, true],
      ['공기밥', 3, 3000, false],
      ['된장찌개', 2, 8000, false],
    ])
    expect(r.receiptTotal).toBe(118000)
  })

  it('두 줄 형식·상품코드·할인', () => {
    const text = `[주문내역]
001 생맥주 500cc
   4,500  4  18,000
002 감자튀김
  12,000  1  12,000
003 하이볼
   7,000 2 14,000
쿠폰할인 -3,000
총 합 계 41,000`
    const r = parseReceipt(text)
    expect(r.items.map((i) => [i.name, i.qty, i.amount, i.isAlcohol])).toEqual([
      ['생맥주 500cc', 4, 18000, true],
      ['감자튀김', 1, 12000, false],
      ['하이볼', 2, 14000, true],
      ['쿠폰할인', 1, -3000, false],
    ])
    expect(r.receiptTotal).toBe(41000)
  })

  it('금액이 이상한 줄·숫자 없는 줄은 버린다', () => {
    const r = parseReceipt(`감사합니다\n테이블 7\n노래방 1시간 30,000\n서비스 0\n잡음 12,345`)
    expect(r.items.map((i) => i.name)).toEqual(['노래방 1시간'])
    expect(r.receiptTotal).toBeNull()
  })
})
