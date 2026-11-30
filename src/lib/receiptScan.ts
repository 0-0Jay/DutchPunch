// 영수증 사진 → 품목. PaddleOCR(WebGPU → wasm)로 읽고, 모델·엔진을 못 불러오는 등 실패하면 Tesseract 로 다시 읽는다.
import { recognizeReceipt, type OcrProgress } from './ocr'
import { mergeKoreanNames, needsKoreanPass, parseReceipt, type ParsedReceipt } from './receipt'

export interface ScanResult {
  parsed: ParsedReceipt
  /** 인식 원문 */
  raw: string
}

export async function scanReceipt(
  file: Blob,
  onProgress: (p: OcrProgress) => void,
  signal?: AbortSignal,
): Promise<ScanResult> {
  try {
    const { recognizeReceiptPaddle } = await import('./ocrPaddle')
    const { text } = await recognizeReceiptPaddle(file, onProgress, { signal })
    return { parsed: parseReceipt(text), raw: text }
  } catch (err) {
    signal?.throwIfAborted()
    console.warn('PaddleOCR 인식 실패, Tesseract 로 다시 시도', err)
  }
  const { text, korText } = await recognizeReceipt(file, onProgress, (t) => needsKoreanPass(parseReceipt(t)))
  let parsed = parseReceipt(text)
  if (korText) parsed = mergeKoreanNames(parsed, parseReceipt(korText))
  return { parsed, raw: text }
}
