import { useEffect, useState, type InputHTMLAttributes } from 'react'

type Props = {
  value: number
  onChange: (n: number) => void
  allowNegative?: boolean
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>

const fmt = (n: number) => (n ? n.toLocaleString('ko-KR') : '')

/** 숫자만 받고 천 단위 쉼표를 붙여 보여 준다 */
export default function AmountInput({ value, onChange, allowNegative, ...rest }: Props) {
  const [text, setText] = useState(fmt(value))

  useEffect(() => {
    const cur = parseInt(text.replace(/[^\d-]/g, ''), 10) || 0
    if (cur !== value) setText(fmt(value))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])

  return (
    <input
      {...rest}
      inputMode={allowNegative ? 'text' : 'numeric'}
      value={text}
      onChange={(e) => {
        const raw = e.target.value
        const neg = !!allowNegative && raw.trim().startsWith('-')
        const digits = raw.replace(/\D/g, '').replace(/^0+(?=\d)/, '')
        const n = digits ? parseInt(digits, 10) * (neg ? -1 : 1) : 0
        setText(digits ? (neg ? '-' : '') + Number(digits).toLocaleString('ko-KR') : neg ? '-' : '')
        onChange(n)
      }}
    />
  )
}
