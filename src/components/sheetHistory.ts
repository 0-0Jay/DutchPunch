/**
 * 팝업(Sheet)과 브라우저 기록 연결 — 기기 뒤로가기로 팝업만 닫히게 한다.
 *
 * - 팝업이 하나라도 열려 있으면 같은 주소의 기록 하나(KEY 표시)를 쌓아 둔다.
 * - 뒤로가기로 그 기록이 빠지면 맨 위 팝업만 닫는다. 아래에 팝업이 남아 있으면 기록을 다시 쌓는다.
 * - [취소]·[X]·저장처럼 코드로 닫히면 쌓아 둔 기록을 되돌린다(그 popstate 는 라우터에 넘기지 않는다).
 * - 팝업이 열린 채 화면을 옮기는 경우(만들기 후 이동, 삭제 후 뒤로)는 history 함수를 감싸서 처리한다.
 *   · pushState    : 팝업 기록 자리를 새 화면 기록으로 바꿔 쓴다
 *   · replaceState : 팝업 기록을 빼고 그 아래 화면 기록을 바꿔 쓴다
 *   · go(-n)       : 팝업 기록만큼 한 칸 더 뒤로 간다 (라우터의 navigate(-1))
 * react-router(HashRouter)는 window.history 의 함수를 부를 때마다 찾으므로 감싼 함수를 그대로 쓴다.
 * 이 모듈의 popstate 는 capture 로 걸어 라우터보다 먼저 받는다.
 */

const KEY = '__sheet'

type HState = { key?: string; [KEY]?: 1 } | null

interface Entry {
  pageKey: string | undefined
  close: () => void
}

interface SheetHistory {
  /** 팝업이 열릴 때 부른다. 돌려준 함수는 팝업이 사라질 때 부른다 */
  open(close: () => void): () => void
}

function install(): SheetHistory {
  const h = window.history
  const orig = {
    push: h.pushState.bind(h),
    replace: h.replaceState.bind(h),
    go: h.go.bind(h),
  }

  const stack: Entry[] = []
  let pending = false // 우리가 일으킨 기록 이동이 끝나지 않음
  let swallow = false // 다음 popstate 는 팝업 기록 정리용 — 라우터에 넘기지 않음
  let deferred: { data: unknown; url?: string | URL | null } | null = null
  let timer = 0

  const cur = () => h.state as HState
  const onSheetEntry = () => !!cur()?.[KEY]

  const finishTraversal = () => {
    window.clearTimeout(timer)
    pending = false
  }

  const traverse = (delta: number) => {
    pending = true
    window.clearTimeout(timer)
    // popstate 가 오지 않는 경우(이동할 기록이 없음)에 대비
    timer = window.setTimeout(() => {
      pending = false
      swallow = false
      if (deferred) {
        orig.replace(deferred.data, '', deferred.url)
        deferred = null
      }
      sync()
    }, 1000)
    orig.go(delta)
  }

  /** 열린 팝업 수와 기록을 맞춘다 */
  function sync() {
    if (pending) return
    const st = cur()
    const want = stack.some((s) => s.pageKey === st?.key)
    if (want && !st?.[KEY]) {
      orig.push({ ...st, [KEY]: 1 }, '')
    } else if (!want && st?.[KEY]) {
      swallow = true
      traverse(-1)
    }
  }

  const closeAt = (i: number) => {
    const [s] = stack.splice(i, 1)
    s.close()
  }

  window.addEventListener(
    'popstate',
    (e) => {
      finishTraversal()
      if (deferred) {
        const d = deferred
        deferred = null
        swallow = false
        orig.replace(d.data, '', d.url)
        e.stopImmediatePropagation()
        sync()
        return
      }
      if (swallow) {
        swallow = false
        e.stopImmediatePropagation()
        sync()
        return
      }
      const st = cur()
      if (!st?.[KEY]) {
        // 다른 화면으로 나갔으면 그 화면의 팝업은 모두, 같은 화면이면 맨 위 팝업 하나만 닫는다
        for (let i = stack.length - 1; i >= 0; i--) if (stack[i].pageKey !== st?.key) closeAt(i)
        if (stack.length) closeAt(stack.length - 1)
      }
      sync()
    },
    true,
  )

  h.pushState = function (data: unknown, unused: string, url?: string | URL | null) {
    if (onSheetEntry()) orig.replace(data, unused, url)
    else orig.push(data, unused, url)
  }

  h.replaceState = function (data: unknown, unused: string, url?: string | URL | null) {
    if (stack.length && onSheetEntry() && !pending) {
      deferred = { data, url }
      traverse(-1)
    } else {
      orig.replace(data, unused, url)
    }
  }

  h.go = function (delta?: number) {
    if (delta && delta < 0 && onSheetEntry() && !pending) traverse(delta - 1)
    else orig.go(delta)
  }
  // history.back() 은 감싸지 않는다 — 라우터는 go() 만 쓰고, back() 은 기기 뒤로가기와 같은 뜻으로 남긴다

  return {
    open(close) {
      const entry: Entry = { pageKey: cur()?.key, close }
      stack.push(entry)
      queueMicrotask(sync)
      return () => {
        const i = stack.indexOf(entry)
        if (i >= 0) stack.splice(i, 1)
        queueMicrotask(sync)
      }
    },
  }
}

const noop: SheetHistory = { open: () => () => {} }

type W = Window & { __sheetHistory?: SheetHistory }

/** 개발 중 모듈이 다시 읽혀도 history 를 두 번 감싸지 않도록 window 에 하나만 둔다 */
export const sheetHistory: SheetHistory =
  typeof window === 'undefined' ? noop : ((window as W).__sheetHistory ??= install())
