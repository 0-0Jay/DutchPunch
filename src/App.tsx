import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import MeetingList from './pages/MeetingList'
import PresetPage from './pages/PresetPage'
import MeetingDetail from './pages/MeetingDetail'
import ScheduleDetail from './pages/ScheduleDetail'
import SharedView from './pages/SharedView'
import { Toaster } from './components/Toast'

export default function App() {
  return (
    <HashRouter>
      <Routes>
        <Route path="/" element={<MeetingList />} />
        <Route path="/presets" element={<PresetPage />} />
        <Route path="/m/:mid" element={<MeetingDetail />} />
        <Route path="/m/:mid/s/:sid" element={<ScheduleDetail />} />
        <Route path="/v/:data" element={<SharedView />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <Toaster />
    </HashRouter>
  )
}
