import { describe, expect, it } from 'vitest'
import { mergeKoreanNames, needsKoreanPass, parseReceipt } from './receipt'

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
    expect(r.items.map((i) => [i.name, i.amount, i.isAlcohol])).toEqual([
      ['삼겹살(3개)', 45000, false],
      ['목살(2개)', 32000, false],
      ['참이슬(4개)', 20000, true],
      ['카 스(2개)', 10000, true],
      ['공기밥(3개)', 3000, false],
      ['된장찌개(2개)', 8000, false],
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
    expect(r.items.map((i) => [i.name, i.amount, i.isAlcohol])).toEqual([
      ['생맥주 500cc(4개)', 18000, true],
      ['감자튀김', 12000, false],
      ['하이볼(2개)', 14000, true],
      ['쿠폰할인', -3000, false],
    ])
    expect(r.receiptTotal).toBe(41000)
  })

  it('작은 마트 영수증 사진의 실제 인식 결과 (품목명·코드 두 줄, 구분선 잡음)', () => {
    const text = `주소: ‘30  의정부시
대표; 최영*
홈페이지 http://www. nonahyue.comn/
영수증 미지창시 교환/환불 WO! (308 Lh)
김갑순    2015-11-03 16:31:53 0002-00085
상품(코드)       단가 aw    금액
00] PRY SR 9004         (2.150)
+8801 104210645    1,350   |    1,350
*231973 ^      3,300   ]    3,300
003 PR,
+231913          500   ㅣ     500
004 PRAY |
+231308               |
005 ?하선정 gr 0) @ Emon 15089
8801007265889     1,380        1,380
006 PENS |
1232285         1.280   1    1.280
판 매총액;       8,560
* 받을 굽액:      8.560
신 용 액|;      8.560
뿌가세면세물품가액;       7,180
부 과 AM:        125
잔 여포인트:     14,198
함부 :0000 &      매출금액      8.
S2/No: 75513401 IH 20000007495`
    const r = parseReceipt(text)
    expect(r.items.map((i) => i.amount)).toEqual([1350, 3300, 500, 750, 1380, 1280])
    expect(r.items[1].name).toBe('품목 2')
    expect(r.items[3].name).toBe('PRAY')
    expect(r.items[4].name.startsWith('하선정')).toBe(true)
    expect(r.receiptTotal).toBe(8560)
  })

  it('합계 줄이 모두 깨져도 끝의 같은 금액 줄들을 합계로 본다', () => {
    const text = `001 PRILEYFR 00M.         (2,150)
+8801104210645     1.350    |     1,350
002 Put
4231973          3,300    ㅣ     3,300
003 PR ，
+231913          500   ㅣ     500
004 PRR ，
+231308                 |
005 『?하선정 gre e018 wor 1508
8801007265889     +380            1,380
006 『?쁘로커리 |
1232285         1.280   1    1.280
EH Of:       8,560
o Eau:      8.560
****1* 슨!용카드 애출전표(고객용) *+#****#`
    const r = parseReceipt(text)
    expect(r.items.map((i) => [i.name, i.amount])).toEqual([
      ['PRILEYFR 00M', 1350],
      ['Put', 3300],
      ['PR', 500],
      ['PRR', 750],
      ['하선정 gre e018 wor', 1380],
      ['쁘로커리', 1280],
    ])
    expect(r.receiptTotal).toBe(8560)
  })

  it('끝에 같은 품목이 두 줄 있어도 합계로 오해하지 않는다', () => {
    const r = parseReceipt(`공기밥 1,000\n삼겹살 45,000\n삼겹살 45,000`)
    expect(r.items.map((i) => i.amount)).toEqual([1000, 45000, 45000])
    expect(r.receiptTotal).toBeNull()
  })

  it('합계 줄 글자가 깨져도 품목으로 넣지 않는다', () => {
    const text = `001 굿모닝우유 900ML [2,150]
*880] 104210645     1.350    1     1,350
002 양파 |,
+231873         3.300    ]     3,300
BH Of & 24:       8.560
 받을 3 WN:      8.560
우수고객포인트:     40`
    const r = parseReceipt(text)
    expect(r.items.map((i) => [i.name, i.amount])).toEqual([
      ['굿모닝우유 900ML', 1350],
      ['양파', 3300],
    ])
    expect(r.receiptTotal).toBe(8560)
  })

  it('품목명 끝 용량이 숫자로 읽혀도 다음 줄 [코드 단가 수량 금액] 의 금액을 쓴다', () => {
    const r = parseReceipt(`005 하선정 바로먹기좋은장아찌 1500
8801007265889      1,380     1      1,380
006 브로커리
*232285             1,280     1      1,280`)
    expect(r.items.map((i) => [i.name, i.amount])).toEqual([
      ['하선정 바로먹기좋은장아찌', 1380],
      ['브로커리', 1280],
    ])
  })

  it('한·영 인식에서 깨진 한글 이름만 한글 전용 인식 결과로 바꾼다', () => {
    const base = parseReceipt(`001 『?굿모닝우유 900ML              [2,150]
*8801104210645      1,350     1      1,350
002 pm}
*231973             3.300     1      3.300
003 PR
*231913               500     1        500
CASS 500ml     4,500 2 9,000`)
    const kor = parseReceipt(`001 『?굿모닝우유 9004ㄴＬ              [2,150]
*8801104210645      1,350     1      1,350
002 『?왕파
*231973             3,300     1      3,300
003 『무
*231913               500     1        500
0^&5565 50007     4,500 2 9,000`)
    expect(needsKoreanPass(base)).toBe(true)
    expect(mergeKoreanNames(base, kor).items.map((i) => [i.name, i.amount])).toEqual([
      ['굿모닝우유 900ML', 1350],
      ['양파', 3300], // 왕파는 사전 보정으로 양파
      ['무', 500],
      ['CASS 500ml(2개)', 9000],
    ])
  })

  it('품목명이 모두 한글로 읽혔으면 다시 읽지 않는다', () => {
    expect(needsKoreanPass(parseReceipt(`삼겹살 15,000 3 45,000\n공기밥 1,000 2 2,000`))).toBe(false)
  })

  it('금액이 이상한 줄·숫자 없는 줄은 버린다', () => {
    const r = parseReceipt(`감사합니다\n테이블 7\n노래방 1시간 30,000\n서비스 0\n잡음 12,345`)
    expect(r.items.map((i) => i.name)).toEqual(['노래방 1시간'])
    expect(r.receiptTotal).toBeNull()
  })
})
