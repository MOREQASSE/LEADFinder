import React from 'react'
import api from '../../services/api'
import toast from 'react-hot-toast'
import LeadList from './LeadList'
import KanbanBoard from './KanbanBoard'
import SplitView from './SplitView'

const VIEWS = [
  { id: 'list', label: 'List', icon: 'fa-list' },
  { id: 'kanban', label: 'Kanban', icon: 'fa-columns' },
  { id: 'split', label: 'Split', icon: 'fa-arrows-left-right' },
]

export default function LeadsPage() {
  const [view, setView] = React.useState('list')
  const [reclassifying, setReclassifying] = React.useState(false)
  const [reclassifyResult, setReclassifyResult] = React.useState(null)

  const [delOpen, setDelOpen] = React.useState(false)
  const [delArmed, setDelArmed] = React.useState(null)
  const [deleting, setDeleting] = React.useState(false)
  const [ageCounts, setAgeCounts] = React.useState(null)
  const [undoInfo, setUndoInfo] = React.useState(null)

  const AGE_OPTIONS = [
    { key: 'today', label: 'Before today', icon: 'fa-calendar-day' },
    { key: 'week', label: 'Before this week', icon: 'fa-calendar-week' },
    { key: 'month', label: 'Before this month', icon: 'fa-calendar-range' },
    { key: 'all', label: 'Everything', icon: 'fa-trash-can', danger: true },
  ]

  const loadAgeCounts = React.useCallback(() => {
    api.get('/leads/age-counts')
      .then(r => setAgeCounts(r.data))
      .catch(() => setAgeCounts(prev => (prev?.error ? prev : { total: 0, today: 0, week: 0, month: 0, error: true })))
  }, [])

  React.useEffect(() => { loadAgeCounts() }, [loadAgeCounts])

  React.useEffect(() => {
    if (!undoInfo) return undefined
    const timer = setInterval(() => {
      setUndoInfo(cur => {
        if (!cur) return cur
        if (cur.seconds <= 1) { clearInterval(timer); return null }
        return { ...cur, seconds: cur.seconds - 1 }
      })
    }, 1000)
    return () => clearInterval(timer)
  }, [undoInfo?.batch_id]) // eslint-disable-line react-hooks/exhaustive-deps

  const refreshLeads = () => window.dispatchEvent(new Event('leadfinder:refresh-leads'))

  const executeAgeDelete = async (opt) => {
    setDeleting(true)
    try {
      const res = await api.delete('/leads/', { params: { older_than: opt.key } })
      const { count, batch_id } = res.data || {}
      setDelOpen(false)
      setDelArmed(null)
      refreshLeads()
      loadAgeCounts()
      if (count > 0 && batch_id) {
        setUndoInfo({ batch_id, count, label: opt.label, seconds: 5 })
      } else {
        toast.success('No leads matched that age range')
      }
    } catch (e) {
      toast.error('Delete failed: ' + (e.response?.data?.detail || e.message))
    } finally {
      setDeleting(false)
      setDelArmed(null)
    }
  }

  const handleUndoDelete = async () => {
    if (!undoInfo) return
    try {
      const res = await api.post('/leads/undo-delete', { batch_id: undoInfo.batch_id })
      toast.success(`${res.data.count} leads restored`)
      setUndoInfo(null)
      refreshLeads()
      loadAgeCounts()
    } catch (e) {
      toast.error('Undo failed: ' + (e.response?.data?.detail || e.message))
      setUndoInfo(null)
    }
  }

  const handleReclassify = async () => {
    setReclassifying(true)
    setReclassifyResult(null)
    try {
      const res = await api.post('/leads/reclassify')
      setReclassifyResult(res.data)
    } catch {
      setReclassifyResult({ error: 'Reclassification failed' })
    } finally {
      setReclassifying(false)
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-1 bg-white border-[4px] border-black shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] p-1 w-fit" data-tour="leads-view-switcher">
          {VIEWS.map(v => (
            <button key={v.id} onClick={() => setView(v.id)}
              className={`flex items-center gap-2 px-4 py-2 text-sm font-black uppercase tracking-wider transition-all duration-200 ${
                view === v.id
                  ? 'bg-orange-500 text-white border-[2px] border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]'
                  : 'text-gray-500 hover:text-gray-700 hover:bg-gray-100'
              }`}
            >
              <i className={`fa-solid ${v.icon}`}></i>
              {v.label}
            </button>
          ))}
        </div>
        <div className="flex items-start gap-2">
          <div className="relative">
            <button onClick={() => { setDelOpen(o => !o); setDelArmed(null); loadAgeCounts() }} disabled={deleting}
              className="bg-white border-[3px] border-black text-gray-600 font-black text-xs uppercase tracking-wider px-4 py-2 shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] hover:shadow-[5px_5px_0px_0px_rgba(0,0,0,1)] hover:translate-x-[-1px] hover:translate-y-[-1px] hover:text-red-500 transition-all disabled:opacity-40 flex items-center gap-2"
              title="Delete leads by age — undoable for 5 seconds"
            >
              <i className={`fa-solid ${deleting ? 'fa-circle-notch fa-spin text-red-500' : 'fa-trash-can text-red-500'}`}></i>
              {deleting ? 'Deleting…' : 'Delete old'}
              <i className={`fa-solid fa-chevron-down text-[9px] transition-transform ${delOpen ? 'rotate-180' : ''}`}></i>
            </button>
            {delOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => { setDelOpen(false); setDelArmed(null) }} role="presentation" />
                <div className="absolute right-0 top-full mt-2 w-80 max-w-[90vw] bg-white border-[3px] border-black shadow-[5px_5px_0px_0px_rgba(0,0,0,1)] z-50">
                  <div className="px-4 py-2.5 border-b-[3px] border-black bg-[#f5f0eb] flex items-center gap-2">
                    <i className="fa-solid fa-trash-can text-red-500"></i>
                    <span className="text-[11px] font-black uppercase tracking-widest text-gray-900 flex-1">Delete leads by age</span>
                    <span className="text-[10px] font-bold text-gray-400">undo 5s</span>
                  </div>
                  {!delArmed ? (
                    <div className="p-1.5">
                      {AGE_OPTIONS.map(opt => {
                        const count = ageCounts ? (opt.key === 'all' ? ageCounts.total : ageCounts[opt.key]) : null
                        const disabled = count === 0
                        return (
                          <button
                            key={opt.key}
                            type="button"
                            disabled={disabled || deleting}
                            onClick={() => setDelArmed(opt)}
                            className={`w-full flex items-center gap-3 px-3 py-2.5 text-left transition-colors ${disabled ? 'opacity-40 cursor-not-allowed' : 'hover:bg-red-50'} ${opt.danger ? 'border-t-2 border-gray-200 mt-1 pt-3' : ''}`}
                          >
                            <span className={`w-8 h-8 border-2 border-black flex items-center justify-center shrink-0 ${opt.danger ? 'bg-red-500 text-white' : 'bg-white text-red-500'}`}>
                              <i className={`fa-solid ${opt.icon} text-xs`}></i>
                            </span>
                            <span className="flex-1 min-w-0">
                              <span className={`block text-xs font-black uppercase tracking-wider ${opt.danger ? 'text-red-600' : 'text-gray-900'}`}>{opt.label}</span>
                              <span className="block text-[11px] font-bold text-gray-400">
                                {ageCounts?.error ? 'counts unavailable' : count === null ? 'counting...' : `${count.toLocaleString()} lead${count === 1 ? '' : 's'}`}
                              </span>
                            </span>
                            {!disabled && <i className="fa-solid fa-chevron-right text-[10px] text-gray-300"></i>}
                          </button>
                        )
                      })}
                    </div>
                  ) : (
                    <div className="p-4 bg-red-50">
                      <p className="text-xs font-black text-red-700 uppercase tracking-wider flex items-start gap-2">
                        <i className="fa-solid fa-triangle-exclamation mt-0.5 shrink-0"></i>
                        <span>
                          Delete {(delArmed.key === 'all' ? ageCounts?.total : ageCounts?.[delArmed.key])?.toLocaleString()} leads — {delArmed.label.toLowerCase()}?
                        </span>
                      </p>
                      <p className="text-[11px] font-bold text-red-500 mt-1.5 ml-6">Undoable for 5 seconds right after.</p>
                      <div className="flex gap-2 mt-3 ml-6">
                        <button type="button" onClick={() => executeAgeDelete(delArmed)} disabled={deleting}
                          className="bg-red-500 text-white border-2 border-black text-[11px] font-black uppercase tracking-wider px-3.5 py-2 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:bg-red-600 disabled:opacity-50 flex items-center gap-1.5">
                          {deleting ? <><i className="fa-solid fa-circle-notch fa-spin"></i>Deleting...</> : <><i className="fa-solid fa-trash-can"></i>Confirm delete</>}
                        </button>
                        <button type="button" onClick={() => setDelArmed(null)} disabled={deleting}
                          className="bg-white border-2 border-black text-gray-700 text-[11px] font-black uppercase tracking-wider px-3.5 py-2 hover:text-orange-600 disabled:opacity-50">
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
          <button onClick={handleReclassify} disabled={reclassifying}
            className="bg-white border-[3px] border-black text-gray-600 font-black text-xs uppercase tracking-wider px-4 py-2 shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] hover:shadow-[5px_5px_0px_0px_rgba(0,0,0,1)] hover:translate-x-[-1px] hover:translate-y-[-1px] hover:text-orange-500 transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] disabled:hover:translate-x-0 disabled:hover:translate-y-0 flex items-center gap-2"
            data-tour="leads-reclassify"
          >
            <i className={`fa-solid ${reclassifying ? 'fa-spinner fa-spin' : 'fa-robot'}`}></i>
            {reclassifying ? 'Reclassifying…' : 'Reclassify'}
          </button>
        </div>
      </div>

      {undoInfo && (
        <div className="mb-6 bg-orange-500 border-[3px] border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] px-4 py-3 flex items-center justify-between gap-3">
          <span className="text-white text-xs font-black uppercase tracking-wider flex items-center gap-2 min-w-0">
            <i className="fa-solid fa-trash-can shrink-0"></i>
            <span className="truncate">Deleted {undoInfo.count.toLocaleString()} leads ({undoInfo.label.toLowerCase()})</span>
            <span className="bg-black text-orange-400 px-1.5 py-0.5 text-[10px] shrink-0">{undoInfo.seconds}s</span>
          </span>
          <button onClick={handleUndoDelete} className="bg-white border-2 border-black text-gray-800 text-[11px] font-black uppercase tracking-wider px-3.5 py-1.5 hover:text-orange-600 shrink-0 flex items-center gap-1.5">
            <i className="fa-solid fa-rotate-left"></i>Undo
          </button>
        </div>
      )}

      {reclassifyResult && (
        <div className={`mb-6 p-4 border-[3px] border-black shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] flex items-center gap-3 text-sm font-bold ${
          reclassifyResult.error
            ? 'bg-red-50 text-red-700'
            : 'bg-emerald-50 text-emerald-700'
        }`}>
          <i className={`fa-solid ${reclassifyResult.error ? 'fa-circle-exclamation' : 'fa-check-circle'}`}></i>
          {reclassifyResult.error
            ? reclassifyResult.error
            : `Reclassified ${reclassifyResult.updated} of ${reclassifyResult.total} leads`
          }
          <button onClick={() => setReclassifyResult(null)} className="ml-auto opacity-50 hover:opacity-100">
            <i className="fa-solid fa-xmark text-lg"></i>
          </button>
        </div>
      )}

      {view === 'list' && <LeadList compact />}
      {view === 'kanban' && <KanbanBoard />}
      {view === 'split' && <SplitView />}
    </div>
  )
}
