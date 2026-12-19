import React from 'react'
import api from '../../services/api'
import KeywordChips from './KeywordChips'
import ModeSelector, { MODES } from './ModeSelector'

const GOALS = [
  { id: 'clients', label: 'Find clients for my business', sub: 'People looking to buy a service', icon: 'fa-users' },
  { id: 'job', label: 'Find a job', sub: 'Full-time, contract or freelance roles', icon: 'fa-briefcase' },
  { id: 'internship', label: 'Find an internship', sub: 'PFE, summer, pre-hire, traineeships', icon: 'fa-graduation-cap' },
  { id: 'other', label: 'Something else', sub: 'Describe it in your own words', icon: 'fa-lightbulb' },
]

const FORMS = {
  internship: ['PFE end of studies', 'Pre-hire internship', 'Summer internship', 'Any internship'],
  job: ['Any level', 'Junior / entry level', 'Confirmed', 'Senior', 'Freelance / contract'],
  clients: ['One-off project', 'Ongoing service', 'Any project'],
}

const FIELD_PLACEHOLDERS = {
  internship: 'e.g. telecom network engineering, cybersecurity, marketing...',
  job: 'e.g. network engineer, backend developer, accountant...',
  clients: 'e.g. website development, logo design, SEO...',
  other: 'Describe what you are looking for, in one line...',
}

const PLACES = [
  { label: 'Morocco', sub: 'French · Arabic · English', icon: 'fa-location-dot' },
  { label: 'Morocco', sub: 'French only', icon: 'fa-location-dot' },
  { label: 'Remote', sub: 'English', icon: 'fa-earth-americas' },
  { label: 'France', sub: 'French', icon: 'fa-location-dot' },
  { label: 'Worldwide', sub: 'English', icon: 'fa-globe' },
]

const ALL_PLATFORMS = ['Reddit', 'Craigslist', 'Mastodon', 'Indeed', 'HackerNews', 'Google Alerts', 'LinkedIn', 'Lionbridge', 'Joblia', 'Stagiaires']
const STEP_LABELS = ['Goal', 'Field', 'Form', 'Place']

const btnBase = "font-black text-xs uppercase tracking-wider px-5 py-2.5 border-[3px] border-black transition-all flex items-center gap-2"

export default function KeywordBuilder({ open, onClose, onUse }) {
  const [step, setStep] = React.useState(0)
  const [goal, setGoal] = React.useState('')
  const [field, setField] = React.useState('')
  const [extra, setExtra] = React.useState('')
  const [form, setForm] = React.useState('')
  const [place, setPlace] = React.useState('')
  const [loading, setLoading] = React.useState(false)
  const [error, setError] = React.useState('')
  const [editName, setEditName] = React.useState('')
  const [editMode, setEditMode] = React.useState('')
  const [editPlatforms, setEditPlatforms] = React.useState([])
  const [incStr, setIncStr] = React.useState('')
  const [excStr, setExcStr] = React.useState('')

  React.useEffect(() => {
    if (open) {
      setStep(0); setGoal(''); setField(''); setExtra(''); setForm('')
      setPlace(''); setLoading(false); setError('')
      setEditName(''); setEditMode(''); setEditPlatforms([])
      setIncStr(''); setExcStr('')
    }
  }, [open])

  if (!open) return null

  const includeCount = incStr.split(',').map(t => t.trim()).filter(Boolean).length
  const excludeCount = excStr.split(',').map(t => t.trim()).filter(Boolean).length

  const canNext = () => {
    if (step === 0) return !!goal
    if (step === 1) return field.trim().length >= 2
    if (step === 2) return goal === 'other' ? true : !!form
    if (step === 3) return !!place
    return false
  }

  const generate = async () => {
    setLoading(true)
    setError('')
    try {
      const resp = await api.post('/ai/generate-keywords', { goal, field: field.trim(), form, place, extra: extra.trim() })
      const r = resp.data
      setEditName(r.name || '')
      setEditMode(r.mode || '')
      setEditPlatforms(r.platforms || [])
      setIncStr((r.include || []).join(', '))
      setExcStr((r.exclude || []).join(', '))
      setStep(4)
    } catch (err) {
      setError(err.response?.data?.detail || 'AI generation failed. Check Settings > AI Model, then try again.')
    } finally {
      setLoading(false)
    }
  }

  const pickGoal = (id) => { setGoal(id); setForm('') }
  const togglePlatform = (p) => {
    setEditPlatforms(prev => prev.includes(p) ? prev.filter(x => x !== p) : [...prev, p])
  }

  const useResult = () => {
    onUse({
      name: editName.trim(),
      mode: editMode,
      platforms: editPlatforms,
      include: incStr.split(',').map(t => t.trim()).filter(Boolean),
      exclude: excStr.split(',').map(t => t.trim()).filter(Boolean),
    })
    onClose()
  }

  const selectedMode = MODES.find(m => m.id === editMode)

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-[60] p-4">
      <div className="bg-white border-[4px] border-black shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] w-full max-w-xl flex flex-col max-h-[92vh]">
        <div className="px-6 py-4 border-b-[3px] border-black bg-[#f5f0eb] flex items-center gap-3 shrink-0">
          <div className="w-8 h-8 bg-orange-500 border-[2px] border-black flex items-center justify-center shrink-0">
            <i className="fa-solid fa-wand-magic-sparkles text-white text-sm"></i>
          </div>
          <h3 className="text-base font-black uppercase tracking-wider flex-1" style={{ fontFamily: "'Bebas Neue', cursive" }}>
            AI Keyword Builder
          </h3>
          <button onClick={onClose} className="text-gray-600 hover:text-red-500" title="Close">
            <i className="fa-solid fa-xmark"></i>
          </button>
        </div>

        <div className="px-6 pt-4 shrink-0">
          <div className="flex gap-1.5">
            {STEP_LABELS.map((label, i) => (
              <div key={label} className="flex-1">
                <div className={`h-2.5 border-2 border-black ${step > i || step === 4 ? 'bg-orange-500' : 'bg-white'}`}></div>
                <div className={`text-[9px] font-black uppercase tracking-wider mt-1 ${step === i ? 'text-orange-600' : 'text-gray-400'}`}>{label}</div>
              </div>
            ))}
            <div className="flex-1">
              <div className={`h-2.5 border-2 border-black ${step === 4 ? 'bg-orange-500' : 'bg-white'}`}></div>
              <div className={`text-[9px] font-black uppercase tracking-wider mt-1 ${step === 4 ? 'text-orange-600' : 'text-gray-400'}`}>Review</div>
            </div>
          </div>
        </div>

        <div className="px-6 py-5 space-y-5 overflow-y-auto flex-1">
          {loading ? (
            <div className="py-14 flex flex-col items-center gap-4 text-center">
              <i className="fa-solid fa-circle-notch fa-spin text-3xl text-orange-500"></i>
              <p className="text-sm font-black uppercase tracking-wider text-gray-700">Building your keywords...</p>
              <p className="text-xs font-bold text-gray-400 max-w-sm">
                The AI writes at least 50 variants of the same intent (FR + EN, abbreviations, word order). This can take 20-60 seconds.
              </p>
            </div>
          ) : step === 0 ? (
            <div>
              <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-2">1 · What are you looking for?</p>
              <div className="space-y-2">
                {GOALS.map(g => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => pickGoal(g.id)}
                    className={`w-full flex items-center gap-3 px-4 py-3 border-[3px] border-black text-left transition-all ${
                      goal === g.id
                        ? 'bg-orange-500 text-white shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] -translate-x-[1px] -translate-y-[1px]'
                        : 'bg-white text-gray-700 hover:shadow-[3px_3px_0px_0px_rgba(0,0,0,1)]'
                    }`}
                  >
                    <i className={`fa-solid ${g.icon} text-lg w-6 text-center`}></i>
                    <span className="flex-1">
                      <span className="block text-sm font-black uppercase tracking-wide">{g.label}</span>
                      <span className={`block text-[11px] font-bold ${goal === g.id ? 'text-orange-100' : 'text-gray-400'}`}>{g.sub}</span>
                    </span>
                    {goal === g.id && <i className="fa-solid fa-check"></i>}
                  </button>
                ))}
              </div>
            </div>
          ) : step === 1 ? (
            <div>
              <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-2">
                2 · {goal === 'clients' ? 'What service do you sell?' : goal === 'other' ? 'Describe it in one line' : 'Which field / role?'}
              </p>
              <input
                type="text"
                value={field}
                onChange={(e) => setField(e.target.value)}
                placeholder={FIELD_PLACEHOLDERS[goal] || FIELD_PLACEHOLDERS.other}
                className="w-full bg-[#f5f0eb] border-[3px] border-black px-4 py-3 text-sm font-medium focus:shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] outline-none"
                autoFocus
              />
              <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest mt-5 mb-2">Anything else? <span className="text-gray-400 normal-case">(optional)</span></p>
              <input
                type="text"
                value={extra}
                onChange={(e) => setExtra(e.target.value)}
                placeholder="e.g. tools (CCNA, FTTH), companies to avoid, remote only..."
                className="w-full bg-[#f5f0eb] border-[3px] border-black px-4 py-3 text-sm font-medium focus:shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] outline-none"
              />
              <p className="text-[11px] font-bold text-gray-400 mt-3">
                <i className="fa-solid fa-lightbulb text-orange-500 mr-1"></i>
                Be specific: “telecom network engineering” works better than “engineering”.
              </p>
            </div>
          ) : step === 2 ? (
            <div>
              <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-2">
                3 · {goal === 'internship' ? 'What type of internship?' : goal === 'job' ? 'What level?' : goal === 'clients' ? 'What kind of work?' : 'What form should it take? (optional)'}
              </p>
              {goal === 'other' ? (
                <input
                  type="text"
                  value={form}
                  onChange={(e) => setForm(e.target.value)}
                  placeholder="e.g. freelance missions from France, weekend work..."
                  className="w-full bg-[#f5f0eb] border-[3px] border-black px-4 py-3 text-sm font-medium focus:shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] outline-none"
                  autoFocus
                />
              ) : (
                <div className="flex flex-wrap gap-2">
                  {(FORMS[goal] || []).map(f => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setForm(f)}
                      className={`px-4 py-2.5 border-[3px] border-black text-xs font-black uppercase tracking-wider transition-all ${
                        form === f
                          ? 'bg-orange-500 text-white shadow-[3px_3px_0px_0px_rgba(0,0,0,1)]'
                          : 'bg-white text-gray-600 hover:shadow-[3px_3px_0px_0px_rgba(0,0,0,1)]'
                      }`}
                    >
                      {form === f && <i className="fa-solid fa-check mr-2"></i>}{f}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : step === 3 ? (
            <div>
              <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-2">4 · Where, and in which languages?</p>
              <div className="grid grid-cols-2 gap-2">
                {PLACES.map(p => {
                  const value = `${p.label} (${p.sub})`
                  const active = place === value
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setPlace(value)}
                      className={`flex items-center gap-3 px-4 py-3 border-[3px] border-black text-left transition-all ${
                        active
                          ? 'bg-orange-500 text-white shadow-[3px_3px_0px_0px_rgba(0,0,0,1)]'
                          : 'bg-white text-gray-700 hover:shadow-[3px_3px_0px_0px_rgba(0,0,0,1)]'
                      }`}
                    >
                      <i className={`fa-solid ${p.icon} ${active ? 'text-white' : 'text-orange-500'}`}></i>
                      <span>
                        <span className="block text-xs font-black uppercase tracking-wide">{p.label}</span>
                        <span className={`block text-[10px] font-bold ${active ? 'text-orange-100' : 'text-gray-400'}`}>{p.sub}</span>
                      </span>
                    </button>
                  )
                })}
              </div>
              <p className="text-[11px] font-bold text-gray-400 mt-3">
                <i className="fa-solid fa-language text-orange-500 mr-1"></i>
                Languages matter: Moroccan offers are written in French, English and sometimes Arabic.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              <div>
                <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-1.5">Preset name</p>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full bg-[#f5f0eb] border-[3px] border-black px-4 py-2.5 text-sm font-bold focus:shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] outline-none"
                />
              </div>
              <div>
                <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-1.5">Search mode</p>
                <ModeSelector value={editMode} onChange={setEditMode} compact />
                {selectedMode && <p className="text-[10px] font-bold text-gray-400 mt-1.5">{selectedMode.description}</p>}
              </div>
              <div>
                <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-1.5 flex items-center gap-2">
                  Platforms
                  <span className="bg-orange-500 text-white px-1.5 py-0.5 text-[9px]">{editPlatforms.length} selected</span>
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {ALL_PLATFORMS.map(p => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => togglePlatform(p)}
                      className={`px-2.5 py-1.5 border-2 border-black text-[11px] font-black uppercase tracking-wider transition-all ${
                        editPlatforms.includes(p) ? 'bg-orange-500 text-white' : 'bg-white text-gray-500'
                      }`}
                    >
                      {editPlatforms.includes(p) && <i className="fa-solid fa-check mr-1"></i>}{p}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-1.5 flex items-center gap-2 flex-wrap">
                  Include keywords
                  <span className={`px-1.5 py-0.5 text-[9px] text-white ${includeCount >= 50 ? 'bg-orange-500' : 'bg-red-500'}`}>
                    {includeCount >= 50 ? <><i className="fa-solid fa-check mr-1"></i>{includeCount} terms</> : <><i className="fa-solid fa-triangle-exclamation mr-1"></i>{includeCount} / 50 minimum</>}
                  </span>
                </p>
                <KeywordChips value={incStr} onChange={setIncStr} placeholder="Add a keyword variant..." />
                <p className="text-[10px] font-bold text-gray-400 mt-1">Remove chips that don't fit. Add your own variants below.</p>
              </div>
              <div>
                <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-1.5 flex items-center gap-2">
                  Exclude keywords
                  <span className="bg-black text-white px-1.5 py-0.5 text-[9px]">{excludeCount} terms</span>
                </p>
                <KeywordChips value={excStr} onChange={setExcStr} placeholder="Add an exclude term..." small />
              </div>
            </div>
          )}

          {error && step !== 4 && (
            <div className="border-[3px] border-black bg-red-50 px-4 py-3 flex items-start gap-2.5">
              <i className="fa-solid fa-triangle-exclamation text-red-600 mt-0.5"></i>
              <p className="text-xs font-bold text-red-700">{error}</p>
            </div>
          )}
          {error && step === 4 && (
            <div className="border-[3px] border-black bg-red-50 px-4 py-3 flex items-start gap-2.5">
              <i className="fa-solid fa-triangle-exclamation text-red-600 mt-0.5"></i>
              <p className="text-xs font-bold text-red-700">{error}</p>
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t-[3px] border-black bg-[#f5f0eb] flex justify-between gap-3 shrink-0">
          <div>
            {step > 0 && (
              <button type="button" onClick={() => { setStep(s => Math.max(0, s - 1)); setError('') }} disabled={loading}
                className={`${btnBase} bg-white text-gray-700 hover:text-orange-500 disabled:opacity-50`}>
                <i className="fa-solid fa-arrow-left"></i> Back
              </button>
            )}
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} disabled={loading}
              className={`${btnBase} bg-white text-gray-600 hover:text-red-500 disabled:opacity-50`}>
              Cancel
            </button>
            {step < 3 && (
              <button type="button" onClick={() => setStep(s => s + 1)} disabled={!canNext() || loading}
                className={`${btnBase} bg-orange-500 text-white hover:bg-orange-600 disabled:opacity-50`}>
                Next <i className="fa-solid fa-arrow-right"></i>
              </button>
            )}
            {step === 3 && (
              <button type="button" onClick={generate} disabled={!canNext() || loading}
                className={`${btnBase} bg-orange-500 text-white hover:bg-orange-600 disabled:opacity-50`}>
                <i className="fa-solid fa-robot"></i> Generate keywords
              </button>
            )}
            {step === 4 && (
              <>
                <button type="button" onClick={generate} disabled={loading}
                  className={`${btnBase} bg-white text-gray-700 hover:text-orange-500 disabled:opacity-50`}>
                  <i className="fa-solid fa-rotate"></i> Regenerate
                </button>
                <button type="button" onClick={useResult} disabled={loading || includeCount < 50}
                  className={`${btnBase} bg-orange-500 text-white hover:bg-orange-600 disabled:opacity-50`}
                  title={includeCount < 50 ? 'At least 50 keywords required' : 'Fill the preset editor with these keywords'}>
                  <i className="fa-solid fa-check"></i> Use keywords
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
