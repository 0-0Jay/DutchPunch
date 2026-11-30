import Sheet from './Sheet'
import type { Meeting, Schedule } from '../types'
import { settleSchedule } from '../lib/settle'
import PerMemberTable from './PerMemberTable'

interface Props {
  meeting: Meeting
  schedule: Schedule
  onClose: () => void
}

/** 일정(컨텐츠)별 멤버 인당 금액 */
export default function PerMemberModal({ meeting, schedule, onClose }: Props) {
  const r = settleSchedule(meeting, schedule)

  return (
    <Sheet
      title={`${schedule.title} 인당 금액`}
      onClose={onClose}
      footer={
        <button type="button" className="btn primary grow" onClick={onClose}>
          확인
        </button>
      }
    >
      <PerMemberTable result={r} />
    </Sheet>
  )
}
