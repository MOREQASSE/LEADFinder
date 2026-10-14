import React from 'react'
import api from '../../services/api'
import toast from 'react-hot-toast'

const EMPLOYMENT_TYPES = [
  { value: 'job', label: 'Job' },
  { value: 'internship', label: 'Internship' },
  { value: 'freelance', label: 'Freelance' },
]

const TYPE_STYLES = {
  job: 'bg-blue-100 text-blue-800 border-blue-800',
  internship: 'bg-green-100 text-green-800 border-green-800',
  freelance: 'bg-purple-100 text-purple-800 border-purple-800',
}

const EMPTY_FORM = { role: '', company: '', location: '', start_date: '', end_date: '', is_current: false, employment_type: 'job', description: '' }

function NeoInput({ label, value, onChange, placeholder, type = 'text' }) {
  return (
    <div>
      <label className="block text-[10px] font-black text-gray-500 uppercase tracking-widest mb-1.5">{label}</label>
      {type === 'textarea' ? (
        <textarea
          className="w-full bg-[#f5f0eb] border-[3px] border-black px-4 py-3 text-sm font-medium focus:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] focus:translate-x-[1px] focus:translate-y-[1px] transition-all outline-none min-h-[60px]"
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
        />
      ) : type === 'checkbox' ? (
        <input
          type="checkbox"
          className="w-5 h-5 border-[3px] border-black accent-orange-500"
          checked={!!value}
          onChange={(e) => onChange(e.target.checked)}
        />
      ) : type === 'select' ? (
        <select
          className="w-full bg-[#f5f0eb] border-[3px] border-black px-4 py-3 text-sm font-medium outline-none"
          value={value || 'job'}
          onChange={(e) => onChange(e.target.value)}>
          {EMPLOYMENT_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
      ) : (
        <input
          type={type}
          className="w-full bg-[#f5f0eb] border-[3px] border-black px-4 py-3 text-sm font-medium focus:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] focus:translate-x-[1px] focus:translate-y-[1px] transition-all outline-none"
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
        />
      )}
    </div>
  )
}

function periodLabel(exp) {
  const s = exp.start_date || ''
  const e = exp.is_current ? 'Present' : (exp.end_date || '')
  if (!s && !e) return ''
  return s && e ? `${s} – ${e}` : (s || e)
}

function ExpForm({ form, setForm }) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <NeoInput label="Role *" value={form.role} onChange={v => setForm({ ...form, role: v })} placeholder="e.g. Network Engineer" />
        <NeoInput label="Company *" value={form.company} onChange={v => setForm({ ...form, company: v })} placeholder="e.g. Huawei Technologies" />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <NeoInput label="Location" value={form.location || ''} onChange={v => setForm({ ...form, location: v })} placeholder="City, Country" />
        <NeoInput label="Type" type="select" value={form.employment_type || 'job'} onChange={v => setForm({ ...form, employment_type: v })} />
      </div>
      <div className="grid grid-cols-3 gap-4 items-end">
        <NeoInput label="Start" value={form.start_date || ''} onChange={v => setForm({ ...form, start_date: v })} placeholder="Jan 2020" />
        <NeoInput label="End" value={form.end_date || ''} onChange={v => setForm({ ...form, end_date: v, is_current: false })} placeholder="Dec 2023" />
        <div className="flex items-center gap-2 pb-3">
          <NeoInput label="" type="checkbox" value={form.is_current} onChange={v => setForm({ ...form, is_current: v, end_date: v ? '' : form.end_date })} />
          <span className="text-xs font-black text-gray-600 uppercase tracking-wider">Current</span>
        </div>
      </div>
      <NeoInput label="Description" type="textarea" value={form.description || ''} onChange={v => setForm({ ...form, description: v })} placeholder="Duties, achievements…" />
    </div>
  )
}

function ExperienceCard({ exp, onUpdate, onDelete }) {
  const [editing, setEditing] = React.useState(false)
  const [form, setForm] = React.useState({ ...exp })
  const [saving, setSaving] = React.useState(false)

  const handleSave = async () => {
    if (!form.role.trim() && !form.company.trim()) return
    setSaving(true)
    try {
      const res = await api.put(`/experience/${exp.id}`, form)
      onUpdate(res.data)
      toast.success('Experience updated')
      setEditing(false)
    } catch (e) {
      toast.error('Failed to save: ' + (e.response?.data?.detail || e.message))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!window.confirm('Delete this experience?')) return
    try {
      await api.delete(`/experience/${exp.id}`)
      onDelete(exp.id)
      toast.success('Experience deleted')
    } catch (e) {
      toast.error('Failed to delete')
    }
  }

  if (editing) {
    return (
      <div className="bg-[#f5f0eb] border-[3px] border-black p-5 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] space-y-4">
        <ExpForm form={form} setForm={setForm} />
        <div className="flex gap-2 justify-end pt-2">
          <button onClick={() => setEditing(false)} className="bg-white border-[3px] border-black text-gray-700 font-black text-xs uppercase tracking-wider px-4 py-2 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-[-1px] hover:translate-y-[-1px] transition-all">Cancel</button>
          <button onClick={handleSave} disabled={saving} className="bg-orange-500 border-[3px] border-black text-white font-black text-xs uppercase tracking-wider px-5 py-2 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-[-1px] hover:translate-y-[-1px] transition-all disabled:opacity-50">
            {saving ? 'Saving...' : 'Save'}
          </button>
        </div>
      </div>
    )
  }

  const period = periodLabel(exp)
  return (
    <div className="bg-white border-[3px] border-black p-5 shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] hover:shadow-[5px_5px_0px_0px_rgba(0,0,0,1)] hover:translate-x-[-1px] hover:translate-y-[-1px] transition-all">
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h4 className="font-black text-gray-900 uppercase tracking-tight">{exp.role || 'Untitled role'}</h4>
            {exp.company && <span className="text-xs font-bold text-gray-500">@ {exp.company}</span>}
            <span className={`text-[10px] font-black px-2 py-0.5 uppercase tracking-wider border-[2px] ${TYPE_STYLES[exp.employment_type] || TYPE_STYLES.job}`}>
              {exp.employment_type || 'job'}
            </span>
          </div>
          <div className="flex items-center gap-2 flex-wrap mt-1">
            {period && <span className="text-xs font-bold text-gray-400">{period}</span>}
            {exp.location && <span className="text-xs font-bold text-gray-400">· {exp.location}</span>}
            {exp.is_current && <span className="text-[10px] font-black text-emerald-600 uppercase">· Current</span>}
          </div>
          {exp.description && <p className="text-sm font-medium text-gray-600 mt-1.5 whitespace-pre-line">{exp.description}</p>}
        </div>
        <div className="flex gap-1 flex-shrink-0">
          <button onClick={() => setEditing(true)} className="border-[2px] border-black p-1.5 bg-white shadow-[1px_1px_0px_0px_rgba(0,0,0,1)] hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:translate-x-[-1px] hover:translate-y-[-1px] transition-all text-gray-500 hover:text-orange-500">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
          </button>
          <button onClick={handleDelete} className="border-[2px] border-black p-1.5 bg-white shadow-[1px_1px_0px_0px_rgba(0,0,0,1)] hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:translate-x-[-1px] hover:translate-y-[-1px] transition-all text-gray-500 hover:text-red-500">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
          </button>
        </div>
      </div>
    </div>
  )
}

export default function ExperienceManager() {
  const [items, setItems] = React.useState([])
  const [loading, setLoading] = React.useState(true)
  const [extracting, setExtracting] = React.useState(false)
  const [showAdd, setShowAdd] = React.useState(false)
  const [newExp, setNewExp] = React.useState({ ...EMPTY_FORM })
  const [saving, setSaving] = React.useState(false)

  const load = async () => {
    try {
      const res = await api.get('/experience/')
      setItems(res.data)
    } catch (e) {
      console.error('Failed to load experiences', e)
    } finally {
      setLoading(false)
    }
  }

  React.useEffect(() => { load() }, [])

  const handleExtract = async () => {
    setExtracting(true)
    try {
      const res = await api.post('/experience/extract')
      setItems(prev => [...res.data, ...prev])
      toast.success(`Extracted ${res.data.length} experience(s)`)
    } catch (e) {
      toast.error('Extraction failed: ' + (e.response?.data?.detail || e.message))
    } finally {
      setExtracting(false)
    }
  }

  const handleAdd = async () => {
    if (!newExp.role.trim() && !newExp.company.trim()) return
    setSaving(true)
    try {
      const res = await api.post('/experience/', { ...newExp })
      setItems(prev => [res.data, ...prev])
      setNewExp({ ...EMPTY_FORM })
      setShowAdd(false)
      toast.success('Experience added')
    } catch (e) {
      toast.error('Failed to add: ' + (e.response?.data?.detail || e.message))
    } finally {
      setSaving(false)
    }
  }

  const handleUpdate = (updated) => {
    setItems(prev => prev.map(p => p.id === updated.id ? updated : p))
  }

  const handleDelete = (id) => {
    setItems(prev => prev.filter(p => p.id !== id))
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <p className="text-sm font-bold text-gray-600">Jobs, internships & freelance work. Used to tailor applications.</p>
        <div className="flex gap-2">
          <button onClick={handleExtract} disabled={extracting}
            className="bg-white border-[3px] border-black text-gray-700 font-black text-xs uppercase tracking-wider px-4 py-2.5 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-[-1px] hover:translate-y-[-1px] transition-all disabled:opacity-50 flex items-center gap-2">
            {extracting ? (
              <div className="w-4 h-4 border-[3px] border-gray-400 border-t-gray-800 rounded-full animate-spin"></div>
            ) : (
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" /></svg>
            )}
            {extracting ? 'Extracting...' : 'Auto-extract'}
          </button>
          <button onClick={() => setShowAdd(true)}
            className="bg-orange-500 border-[3px] border-black text-white font-black text-xs uppercase tracking-wider px-5 py-2.5 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-[-1px] hover:translate-y-[-1px] transition-all flex items-center gap-2">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
            Add Experience
          </button>
        </div>
      </div>

      {showAdd && (
        <div className="bg-[#f5f0eb] border-[3px] border-black p-5 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] space-y-4 mb-6">
          <ExpForm form={newExp} setForm={setNewExp} />
          <div className="flex gap-2 justify-end pt-2">
            <button onClick={() => setShowAdd(false)} className="bg-white border-[3px] border-black text-gray-700 font-black text-xs uppercase tracking-wider px-4 py-2 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-[-1px] hover:translate-y-[-1px] transition-all">Cancel</button>
            <button onClick={handleAdd} disabled={saving || (!newExp.role.trim() && !newExp.company.trim())} className="bg-orange-500 border-[3px] border-black text-white font-black text-xs uppercase tracking-wider px-5 py-2 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-[-1px] hover:translate-y-[-1px] transition-all disabled:opacity-50">
              {saving ? 'Saving...' : 'Add Experience'}
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <div className="w-6 h-6 border-[3px] border-orange-300 border-t-orange-600 rounded-full animate-spin"></div>
        </div>
      ) : items.length === 0 ? (
        <div className="text-center py-12">
          <div className="w-16 h-16 bg-orange-500 border-[3px] border-black flex items-center justify-center mx-auto mb-4">
            <svg className="w-8 h-8 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg>
          </div>
          <p className="text-sm font-bold text-gray-500">No experience yet. Add one manually or click "Auto-extract" to pull it from your resume.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {items.map(x => (
            <ExperienceCard key={x.id} exp={x} onUpdate={handleUpdate} onDelete={handleDelete} />
          ))}
        </div>
      )}
    </div>
  )
}
