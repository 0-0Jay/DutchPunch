// 영수증 사진 → 글자 (PaddleOCR 한국어 모델을 onnxruntime-web 으로 기기 안에서 돌린다, 서버 없음)
// 검출(DB) → 잘라내기 → 인식(CTC) → 줄 묶기. 결과 글자는 parseReceipt 가 그대로 먹는 모양(줄마다 x 순서로 공백 연결)이다.
// 모델: PaddlePaddle 공식 Hugging Face 의 ONNX — public/models/paddle (NOTICE.txt, Apache-2.0)
//   det.onnx = PP-OCRv6_tiny_det_onnx, rec.onnx = korean_PP-OCRv5_mobile_rec_onnx, dict.txt = 그 inference.yml 의 character_dict
// 엔진(wasm)은 CDN 에서 받는다. 모델·엔진 모두 서비스 워커가 처음 한 번 받은 뒤 캐시한다 (vite.config.ts runtimeCaching).
import type { InferenceSession, Tensor } from 'onnxruntime-web'
import type { OcrProgress } from './ocr'

type Ort = typeof import('onnxruntime-web/wasm')
export type PaddleEp = 'wasm' | 'webgpu'

const ORT_VERSION = '1.31.1'

export interface PaddleModelUrls {
  det: string
  rec: string
  /** 인식 사전 — 한 줄에 한 글자 (inference.yml 의 character_dict) */
  dict: string
}

const MODEL_DIR = `${import.meta.env.BASE_URL}models/paddle/`
export const PADDLE_MODELS: PaddleModelUrls = {
  det: MODEL_DIR + 'det.onnx',
  rec: MODEL_DIR + 'rec.onnx',
  dict: MODEL_DIR + 'dict.txt',
}

export interface PaddleOptions {
  models?: PaddleModelUrls
  /** 검출에 넣을 긴 변 범위 — 작으면 키우고 크면 줄인다 */
  detMinSide?: number
  detMaxSide?: number
  /** DB 후처리 값 (PP-OCRv6_tiny_det inference.yml PostProcess) */
  thresh?: number
  boxThresh?: number
  unclipRatio?: number
  /** 인식 묶음 크기 — wasm 에서는 1 이 가장 빨랐다(묶으면 짧은 줄도 긴 줄 폭으로 채워 계산이 늘어난다) */
  recBatch?: number
  /** 실행 장치 — 생략하면 WebGPU 가 되면 webgpu, 아니면 wasm. webgpu 가 실패하면 wasm 으로 다시 돈다 */
  ep?: PaddleEp
  /** 원본 대신 넣을 그림 (예: ocr.ts 의 prepareImage 결과) */
  source?: (file: Blob) => Promise<HTMLCanvasElement>
  /** 중단 — 화면을 닫으면 남은 인식을 멈춘다 */
  signal?: AbortSignal
}

export interface PaddleBox {
  x0: number
  y0: number
  x1: number
  y1: number
  text: string
  score: number
}

export interface PaddleResult {
  text: string
  boxes: PaddleBox[]
  ep: PaddleEp
  ms: { model: number; det: number; rec: number; total: number }
}

const orts = new Map<PaddleEp, Promise<Ort>>()
const sessions = new Map<string, Promise<InferenceSession>>()
let creating: Promise<unknown> = Promise.resolve()
/** 같은 세션을 동시에 돌리면 멈추므로 인식은 한 번에 하나씩 */
let running: Promise<unknown> = Promise.resolve()
const dicts = new Map<string, Promise<string[]>>()

function loadOrt(ep: PaddleEp): Promise<Ort> {
  let p = orts.get(ep)
  if (p) return p
  p = (ep === 'webgpu' ? import('onnxruntime-web/webgpu') : import('onnxruntime-web/wasm')).then((ort) => {
    ort.env.wasm.wasmPaths = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VERSION}/dist/`
    ort.env.wasm.numThreads = globalThis.crossOriginIsolated
      ? Math.min(4, navigator.hardwareConcurrency || 1)
      : 1
    return ort as Ort
  })
  p.catch(() => orts.delete(ep))
  orts.set(ep, p)
  return p
}

type OnBytes = (loaded: number, total: number) => void

/** 모델 파일 받기 — 받은 만큼 onBytes 로 알린다 */
async function fetchBytes(url: string, onBytes: OnBytes): Promise<Uint8Array> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`모델을 받을 수 없습니다 (${res.status})`)
  const total = Number(res.headers.get('content-length')) || 0
  if (!res.body || !total) {
    const buf = new Uint8Array(await res.arrayBuffer())
    onBytes(buf.length, buf.length)
    return buf
  }
  const chunks: Uint8Array[] = []
  const reader = res.body.getReader()
  let loaded = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
    loaded += value.length
    onBytes(Math.min(loaded, total), total)
  }
  const buf = new Uint8Array(loaded)
  let at = 0
  for (const c of chunks) {
    buf.set(c, at)
    at += c.length
  }
  onBytes(total, total)
  return buf
}

function loadSession(url: string, ep: PaddleEp, onBytes: OnBytes): Promise<InferenceSession> {
  const key = `${ep} ${url}`
  let p = sessions.get(key)
  if (!p) {
    p = (async () => {
      const [ort, buf] = await Promise.all([loadOrt(ep), fetchBytes(url, onBytes)])
      // WebGPU 는 세션을 동시에 만들 수 없어 차례로 만든다
      const create = () =>
        ort.InferenceSession.create(buf, {
          executionProviders: ep === 'webgpu' ? ['webgpu'] : ['wasm'],
          graphOptimizationLevel: 'all',
        })
      const next = creating.then(create, create)
      creating = next.catch(() => undefined)
      return next
    })()
    p.catch(() => sessions.delete(key))
    sessions.set(key, p)
  } else onBytes(1, 1)
  return p
}

function loadDict(url: string): Promise<string[]> {
  let p = dicts.get(url)
  if (!p) {
    p = fetch(url)
      .then((r) => {
        if (!r.ok) throw new Error(`사전을 받을 수 없습니다 (${r.status})`)
        return r.text()
      })
      .then((t) => t.replace(/\r/g, '').split('\n'))
    p.catch(() => dicts.delete(url))
    dicts.set(url, p)
  }
  return p
}

/** WebGPU 를 쓸 수 있는지 (어댑터까지 받아 본다) */
async function hasWebGpu(): Promise<boolean> {
  const gpu = (navigator as Navigator & { gpu?: { requestAdapter(): Promise<unknown> } }).gpu
  if (!gpu) return false
  try {
    return !!(await gpu.requestAdapter())
  } catch {
    return false
  }
}

async function blobToCanvas(file: Blob): Promise<HTMLCanvasElement> {
  const bmp = await createImageBitmap(file)
  const c = document.createElement('canvas')
  c.width = bmp.width
  c.height = bmp.height
  c.getContext('2d')!.drawImage(bmp, 0, 0)
  bmp.close()
  return c
}

function resized(src: HTMLCanvasElement, w: number, h: number): ImageData {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(src, 0, 0, w, h)
  return ctx.getImageData(0, 0, w, h)
}

const DET_MEAN = [0.485, 0.456, 0.406]
const DET_STD = [0.229, 0.224, 0.225]

/** 검출 입력: BGR 순서, ImageNet 정규화, CHW */
function detTensorData(img: ImageData): Float32Array {
  const { width: w, height: h, data } = img
  const n = w * h
  const out = new Float32Array(3 * n)
  for (let i = 0; i < n; i++) {
    const r = data[i * 4] / 255
    const g = data[i * 4 + 1] / 255
    const b = data[i * 4 + 2] / 255
    out[i] = (b - DET_MEAN[0]) / DET_STD[0]
    out[n + i] = (g - DET_MEAN[1]) / DET_STD[1]
    out[2 * n + i] = (r - DET_MEAN[2]) / DET_STD[2]
  }
  return out
}

interface Rect {
  x0: number
  y0: number
  x1: number
  y1: number
  score: number
}

/** DB 후처리(축 정렬 상자): 이진화 → 연결 요소 → 점수 거르기 → 넓히기(unclip) */
function dbBoxes(prob: Float32Array, w: number, h: number, thresh: number, boxThresh: number, unclipRatio: number): Rect[] {
  const label = new Int32Array(w * h)
  const stack: number[] = []
  const out: Rect[] = []
  let id = 0
  for (let start = 0; start < w * h; start++) {
    if (label[start] || prob[start] <= thresh) continue
    id++
    let x0 = w, y0 = h, x1 = -1, y1 = -1
    label[start] = id
    stack.push(start)
    while (stack.length) {
      const p = stack.pop()!
      const x = p % w
      const y = (p - x) / w
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
      if (x > 0 && !label[p - 1] && prob[p - 1] > thresh) { label[p - 1] = id; stack.push(p - 1) }
      if (x < w - 1 && !label[p + 1] && prob[p + 1] > thresh) { label[p + 1] = id; stack.push(p + 1) }
      if (y > 0 && !label[p - w] && prob[p - w] > thresh) { label[p - w] = id; stack.push(p - w) }
      if (y < h - 1 && !label[p + w] && prob[p + w] > thresh) { label[p + w] = id; stack.push(p + w) }
    }
    const bw = x1 - x0 + 1
    const bh = y1 - y0 + 1
    if (Math.min(bw, bh) < 3) continue
    let sum = 0
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) sum += prob[y * w + x]
    const score = sum / (bw * bh)
    if (score < boxThresh) continue
    const d = (bw * bh * unclipRatio) / (2 * (bw + bh))
    out.push({
      x0: Math.max(0, x0 - d),
      y0: Math.max(0, y0 - d),
      x1: Math.min(w, x1 + 1 + d),
      y1: Math.min(h, y1 + 1 + d),
      score,
    })
  }
  return out
}

const REC_H = 48
const REC_MIN_W = 320

/** 인식 입력: 높이 48 로 맞추고 (x/255-0.5)/0.5, BGR, 오른쪽은 0 으로 채운다 */
function recCrop(src: HTMLCanvasElement, r: Rect): ImageData {
  const cw = r.x1 - r.x0
  const ch = r.y1 - r.y0
  const rw = Math.max(1, Math.min(3200, Math.ceil((REC_H * cw) / ch)))
  const c = document.createElement('canvas')
  c.width = rw
  c.height = REC_H
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(src, r.x0, r.y0, cw, ch, 0, 0, rw, REC_H)
  return ctx.getImageData(0, 0, rw, REC_H)
}

function ctcDecode(data: Float32Array, offset: number, steps: number, classes: number, dict: string[]): { text: string; score: number } {
  let text = ''
  let last = 0
  let sum = 0
  let cnt = 0
  for (let t = 0; t < steps; t++) {
    const base = offset + t * classes
    let best = 0
    let bestV = data[base]
    for (let k = 1; k < classes; k++) {
      const v = data[base + k]
      if (v > bestV) { bestV = v; best = k }
    }
    if (best !== 0 && best !== last) {
      text += best - 1 < dict.length ? dict[best - 1] : ' '
      sum += bestV
      cnt++
    }
    last = best
  }
  return { text, score: cnt ? sum / cnt : 0 }
}

/** 상자들을 y 로 줄로 묶고, 줄 안에서는 x 순서로 공백을 넣어 잇는다 */
export function boxesToText(boxes: PaddleBox[]): string {
  const sorted = boxes.filter((b) => b.text.trim()).sort((a, b) => a.y0 + a.y1 - (b.y0 + b.y1))
  const lines: { cy: number; h: number; boxes: PaddleBox[] }[] = []
  for (const b of sorted) {
    const cy = (b.y0 + b.y1) / 2
    const h = b.y1 - b.y0
    const line = lines.find((l) => Math.abs(l.cy - cy) < Math.min(l.h, h) * 0.5)
    if (line) {
      line.boxes.push(b)
      const n = line.boxes.length
      line.cy += (cy - line.cy) / n
      line.h += (h - line.h) / n
    } else lines.push({ cy, h, boxes: [b] })
  }
  return lines
    .sort((a, b) => a.cy - b.cy)
    .map((l) =>
      l.boxes
        .sort((a, b) => a.x0 - b.x0)
        .map((b) => b.text.trim())
        .join(' '),
    )
    .join('\n')
}

export async function recognizeReceiptPaddle(
  file: Blob,
  onProgress: (p: OcrProgress) => void,
  opts: PaddleOptions = {},
): Promise<PaddleResult> {
  const job = running.then(async () => {
    opts.signal?.throwIfAborted()
    const ep = opts.ep ?? ((await hasWebGpu()) ? 'webgpu' : 'wasm')
    try {
      return await run(file, onProgress, opts, ep)
    } catch (err) {
      if (ep !== 'webgpu' || opts.signal?.aborted) throw err
      console.warn('WebGPU 인식 실패, wasm 으로 다시 시도', err)
      return run(file, onProgress, opts, 'wasm')
    }
  })
  running = job.catch(() => undefined)
  return job
}

async function run(file: Blob, onProgress: (p: OcrProgress) => void, opts: PaddleOptions, ep: PaddleEp): Promise<PaddleResult> {
  const t0 = performance.now()
  const {
    models = PADDLE_MODELS,
    detMinSide = 960,
    detMaxSide = 1600,
    thresh = 0.2,
    boxThresh = 0.4,
    unclipRatio = 1.4,
    recBatch = 1,
  } = opts
  onProgress({ status: '인식 모델 받는 중', progress: 0 })
  const got = [0, 0]
  const size = [0, 0]
  const bytes = (k: number) => (loaded: number, total: number) => {
    got[k] = loaded
    size[k] = total
    if (size[0] && size[1])
      onProgress({ status: '인식 모델 받는 중', progress: Math.min(1, (got[0] + got[1]) / (size[0] + size[1])) })
  }
  const [ort, det, rec, dict, src] = await Promise.all([
    loadOrt(ep),
    loadSession(models.det, ep, bytes(0)),
    loadSession(models.rec, ep, bytes(1)),
    loadDict(models.dict),
    (opts.source ?? blobToCanvas)(file),
  ])
  const tModel = performance.now()
  opts.signal?.throwIfAborted()

  // 검출
  onProgress({ status: '글자 위치 찾는 중', progress: 0 })
  const long = Math.max(src.width, src.height)
  const s = long < detMinSide ? detMinSide / long : long > detMaxSide ? detMaxSide / long : 1
  const dw = Math.max(32, Math.round((src.width * s) / 32) * 32)
  const dh = Math.max(32, Math.round((src.height * s) / 32) * 32)
  const detIn = new ort.Tensor('float32', detTensorData(resized(src, dw, dh)), [1, 3, dh, dw])
  const detOut = (await det.run({ [det.inputNames[0]]: detIn }))[det.outputNames[0]] as Tensor
  const rects = dbBoxes(detOut.data as Float32Array, dw, dh, thresh, boxThresh, unclipRatio).map((r) => ({
    ...r,
    x0: (r.x0 * src.width) / dw,
    x1: (r.x1 * src.width) / dw,
    y0: (r.y0 * src.height) / dh,
    y1: (r.y1 * src.height) / dh,
  }))
  const tDet = performance.now()

  // 인식 — 가로세로 비율로 정렬해 비슷한 폭끼리 묶는다
  const crops = rects.map((r) => ({ r, img: recCrop(src, r) })).sort((a, b) => a.img.width - b.img.width)
  const boxes: PaddleBox[] = []
  for (let i = 0; i < crops.length; i += recBatch) {
    opts.signal?.throwIfAborted()
    onProgress({ status: '글자 인식 중', progress: i / crops.length })
    const group = crops.slice(i, i + recBatch)
    const W = Math.max(REC_MIN_W, ...group.map((g) => g.img.width))
    const plane = REC_H * W
    const data = new Float32Array(group.length * 3 * plane)
    group.forEach(({ img }, n) => {
      const base = n * 3 * plane
      for (let y = 0; y < REC_H; y++)
        for (let x = 0; x < img.width; x++) {
          const p = (y * img.width + x) * 4
          const q = y * W + x
          data[base + q] = img.data[p + 2] / 127.5 - 1
          data[base + plane + q] = img.data[p + 1] / 127.5 - 1
          data[base + 2 * plane + q] = img.data[p] / 127.5 - 1
        }
    })
    const out = (await rec.run({ [rec.inputNames[0]]: new ort.Tensor('float32', data, [group.length, 3, REC_H, W]) }))[
      rec.outputNames[0]
    ] as Tensor
    const [, steps, classes] = out.dims
    group.forEach(({ r }, n) => {
      const d = ctcDecode(out.data as Float32Array, n * steps * classes, steps, classes, dict)
      boxes.push({ x0: r.x0, y0: r.y0, x1: r.x1, y1: r.y1, text: d.text, score: d.score })
    })
  }
  const tRec = performance.now()
  onProgress({ status: '글자 인식 중', progress: 1 })
  return {
    text: boxesToText(boxes),
    boxes,
    ep,
    ms: { model: tModel - t0, det: tDet - tModel, rec: tRec - tDet, total: tRec - t0 },
  }
}
