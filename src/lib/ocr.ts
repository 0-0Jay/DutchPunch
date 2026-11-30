// 영수증 사진 → 글자 (기기 안에서 tesseract.js 로 인식, 서버 없음)
// 인식 엔진·한글 데이터는 처음 한 번 CDN 에서 받고 이후에는 캐시를 쓴다.

export interface OcrProgress {
  status: string
  progress: number
}

const STATUS: Record<string, string> = {
  'loading tesseract core': '엔진 불러오는 중',
  'initializing tesseract': '엔진 준비 중',
  'initialized tesseract': '엔진 준비 중',
  'loading language traineddata': '한글 데이터 받는 중',
  'loaded language traineddata': '한글 데이터 받는 중',
  'initializing api': '인식 준비 중',
  'initialized api': '인식 준비 중',
  'recognizing text': '글자 인식 중',
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('이미지를 열 수 없습니다'))
    img.src = src
  })
}

/** 크기 맞추기 + 흑백 + 명암 늘리기 */
export async function prepareImage(file: Blob): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(file)
  try {
    const img = await loadImage(url)
    const w = img.naturalWidth
    const h = img.naturalHeight
    let scale = w > 1600 ? 1600 / w : w < 1000 ? 1000 / w : 1
    const MAX_PX = 9_000_000
    if (w * h * scale * scale > MAX_PX) scale = Math.sqrt(MAX_PX / (w * h))
    const c = document.createElement('canvas')
    c.width = Math.max(1, Math.round(w * scale))
    c.height = Math.max(1, Math.round(h * scale))
    const ctx = c.getContext('2d', { willReadFrequently: true })!
    ctx.drawImage(img, 0, 0, c.width, c.height)

    const data = ctx.getImageData(0, 0, c.width, c.height)
    const px = data.data
    const gray = new Uint8ClampedArray(c.width * c.height)
    const hist = new Uint32Array(256)
    for (let i = 0, j = 0; i < px.length; i += 4, j++) {
      const v = (px[i] * 299 + px[i + 1] * 587 + px[i + 2] * 114) / 1000
      gray[j] = v
      hist[gray[j]]++
    }
    const cut = gray.length * 0.02
    let lo = 0
    let hi = 255
    for (let v = 0, acc = 0; v < 256; v++) if ((acc += hist[v]) > cut) { lo = v; break }
    for (let v = 255, acc = 0; v >= 0; v--) if ((acc += hist[v]) > cut) { hi = v; break }
    const range = Math.max(1, hi - lo)
    for (let i = 0, j = 0; i < px.length; i += 4, j++) {
      const v = ((gray[j] - lo) * 255) / range
      px[i] = px[i + 1] = px[i + 2] = v
    }
    ctx.putImageData(data, 0, 0)
    return c
  } finally {
    URL.revokeObjectURL(url)
  }
}

type TesseractModule = typeof import('tesseract.js')

export interface OcrResult {
  text: string
  /** 한글 전용으로 다시 읽은 글자 — 다시 읽지 않았으면 null */
  korText: string | null
}

/**
 * 한·영으로 읽고, needKorean(글자) 가 참이면 같은 그림을 한글 전용으로 한 번 더 읽는다.
 * (한·영으로는 'P왕파' 같은 짧은 한글 이름이 영문으로 읽히고, 한글 전용으로는 영문 이름이 망가진다)
 */
export async function recognizeReceipt(
  file: Blob,
  onProgress: (p: OcrProgress) => void,
  needKorean: (text: string) => boolean = () => false,
): Promise<OcrResult> {
  onProgress({ status: '이미지 준비 중', progress: 0 })
  const canvas = await prepareImage(file)
  const mod = (await import('tesseract.js')) as TesseractModule & { default?: TesseractModule }
  const T = typeof mod.createWorker === 'function' ? mod : mod.default!
  let second = false
  const worker = await T.createWorker(['kor', 'eng'], 1, {
    logger: (m) =>
      onProgress({
        status: second ? '이름 다시 읽는 중' : (STATUS[m.status] ?? '준비 중'),
        progress: m.status === 'recognizing text' ? m.progress : 0,
      }),
  })
  const setup = () =>
    worker.setParameters({
      tessedit_pageseg_mode: T.PSM.SINGLE_COLUMN,
      preserve_interword_spaces: '1',
    })
  try {
    await setup()
    const { data } = await worker.recognize(canvas)
    if (!needKorean(data.text)) return { text: data.text, korText: null }
    second = true
    await worker.reinitialize('kor')
    await setup()
    const kor = await worker.recognize(canvas)
    return { text: data.text, korText: kor.data.text }
  } finally {
    await worker.terminate()
  }
}
