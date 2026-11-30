import { describe, expect, it } from 'vitest'
import { correctItemName } from './itemDict'
import { parseReceipt } from './receipt'

describe('품목명 사전 보정', () => {
  it('OCR 이 헷갈리는 자모만 달라 사전 단어가 되면 고친다', () => {
    expect(correctItemName('깬잎')).toBe('깻잎') // 받침 ㄴ↔ㅅ
    expect(correctItemName('챗잎')).toBe('깻잎') // 초성 ㅊ↔ㄲ
    expect(correctItemName('뺏잎')).toBe('깻잎') // 초성 ㅃ↔ㄲ
    expect(correctItemName('깨잎')).toBe('깻잎') // 받침 빠짐
    expect(correctItemName('긋모닝우유 900ML')).toBe('굿모닝우유 900ML') // 모음 ㅡ↔ㅜ
    expect(correctItemName('하선정 바로먹기좋은장아씨 150g')).toBe('하선정 바로먹기좋은장아찌 150g')
    expect(correctItemName('하선정 바로먹기좋은장아지')).toBe('하선정 바로먹기좋은장아찌')
  })

  it('사전에 없는 낱말은 가까운 사전 단어가 하나뿐일 때 그 단어로 고친다', () => {
    expect(correctItemName('왕파')).toBe('양파') // 사전에 없음 → 가까운 사전 단어는 양파 하나
  })

  it('사전에 있는 낱말은 다른 사전 단어로 바꾸지 않는다', () => {
    expect(correctItemName('대파')).toBe('대파')
    expect(correctItemName('양파')).toBe('양파')
    expect(correctItemName('왕만두')).toBe('왕만두')
    expect(correctItemName('왕갈비')).toBe('왕갈비')
  })

  it('맞게 읽은 이름·사전에 없고 가까운 후보도 없는 이름은 그대로 둔다', () => {
    expect(correctItemName('왕꼬막')).toBe('왕꼬막')
    expect(correctItemName('무')).toBe('무')
    expect(correctItemName('브로커리')).toBe('브로커리')
    expect(correctItemName('하선정 바로먹기좋은장아찌 150g')).toBe('하선정 바로먹기좋은장아찌 150g')
    expect(correctItemName('CASS 500ml')).toBe('CASS 500ml')
  })

  it('차이가 너무 많으면 고치지 않는다', () => {
    expect(correctItemName('깨앞')).toBe('깨앞') // 두 글자 낱말에 자모 두 개 차이
    expect(correctItemName('곳못님운유')).toBe('곳못님운유')
  })

  it('두 글자 낱말은 긴 이름 속에서는 고치지 않는다', () => {
    expect(correctItemName('깬잎무침')).toBe('깬잎무침')
  })

  it('가까운 후보가 둘 이상이면 고치지 않는다', () => {
    expect(correctItemName('그추', ['고추', '구추'])).toBe('그추')
    expect(correctItemName('그추', ['고추'])).toBe('고추')
  })
})

describe('PaddleOCR 결과 → 품목', () => {
  it('줄 번호·표시 글자를 떼고, 이름 속 용량은 남기고, 이름을 사전으로 고친다', () => {
    const r = parseReceipt(`상품(코드) 단가 수량 금액
001P긋모닝우유 900ML [2,150]
8801104210645 1,350 1 1,350
002P왕파
231973 3,300 1 3,300
003P무
231913 500 1 500
004 P깬잎
231967 750 1 750
005 P하선정 바로먹기좋은장아찌 150g
8801007265889 1,380 1 1,380
006P브로커리
232285 1,280 1 1,280
판 매 총 액: 8,560
받을금액: 8,560`)
    expect(r.items.map((i) => [i.name, i.amount])).toEqual([
      ['굿모닝우유 900ML', 1350],
      ['양파', 3300],
      ['무', 500],
      ['깻잎', 750],
      ['하선정 바로먹기좋은장아찌 150g', 1380],
      ['브로커리', 1280],
    ])
    expect(r.receiptTotal).toBe(8560)
  })

  it('줄 번호를 글자로 잘못 읽은 토막(O05, 0이)을 이름에서 뺀다', () => {
    const r = parseReceipt(`0이 P굿모닝우유 900ML
8801104210645 1,350 1 1,350
002P양파
231973 3,300 1 3,300
004P챗잎
231967 750 1 750
O05 P하선정 바로먹기좋은장아씨 150g
8801007265889 1,380 1 1,380
O06P브로커리
232285 1,280 1 1,280`)
    expect(r.items.map((i) => i.name)).toEqual([
      '굿모닝우유 900ML',
      '양파',
      '깻잎',
      '하선정 바로먹기좋은장아찌 150g',
      '브로커리',
    ])
  })
})
