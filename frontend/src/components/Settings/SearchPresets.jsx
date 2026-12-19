import React from 'react'
import { useSettings } from '../../hooks/useSettings'
import ModeSelector, { MODES } from './ModeSelector'
import SystemPromptEditor from './SystemPromptEditor'
import KeywordBuilder from './KeywordBuilder'
import KeywordChips from './KeywordChips'

const RECOMMENDED_PLATFORMS = {
  job_hunter: 'Joblia,Stagiaires,LinkedIn,Indeed',
  internship_scout: 'Joblia,Stagiaires,LinkedIn,Indeed',
  clients_excavator: 'Reddit,Craigslist,Mastodon,HackerNews',
}

const MODE_LABELS = {
  job_hunter: { label: 'Job Hunter', color: 'text-blue-600 bg-blue-50' },
  internship_scout: { label: 'Internship Scout', color: 'text-green-600 bg-green-50' },
  clients_excavator: { label: 'Clients Excavator', color: 'text-amber-600 bg-amber-50' },
}

const BUILT_IN_PRESETS = {
  websites: {
    name: 'Website Development',
    icon: "\uD83C\uDF10",
    description: 'Find clients looking for website development services',
    mode: 'clients_excavator',
    keywords: {
      search_terms: 'need a website, looking for web developer, website design, build a website, web development, hire web developer, need web designer, ecommerce website, wordpress developer, shopify developer',
      platforms: 'Reddit,Craigslist,Mastodon,Indeed,HackerNews',
      exclude_terms: 'free,cheap,budget,beginner,student project'
    }
  },
  network_telecom_jobs: {
    name: 'Network & Telecom - Jobs',
    icon: "\uD83D\uDCE1",
    description: 'Network and telecommunications engineering positions',
    mode: 'job_hunter',
    keywords: {
      search_terms: 'network engineer,telecom engineer,network administrator,CCNA,CCNP,network security,VoIP,telecommunications,networking jobs,cisco engineer',
      platforms: 'Indeed,HackerNews,Reddit,Joblia,Stagiaires',
      exclude_terms: 'intern,internship,student,junior,entry level'
    }
  },
  network_telecom_internship: {
    name: 'Network & Telecom - Internships',
    icon: "\uD83D\uDCE1",
    description: 'Network and telecommunications internships',
    mode: 'internship_scout',
    keywords: {
      search_terms: 'network engineer internship,telecom internship,network admin intern,CCNA intern,telecommunications internship,networking intern,stage telecom,offre de stage telecom,stage PFE reseau,stagiaire telecom,stage PFA',
      platforms: 'Indeed,Reddit,Joblia,Stagiaires',
      exclude_terms: 'senior,lead,manager,principal,5+ years,10 years'
    }
  },
  cybersecurity_jobs: {
    name: 'Cybersecurity - Jobs',
    icon: "\uD83D\uDD12",
    description: 'Cybersecurity engineering positions',
    mode: 'job_hunter',
    keywords: {
      search_terms: 'cybersecurity engineer,security engineer,penetration tester,ethical hacker,security analyst,infosec engineer,CISO,security architect,blue team,red team,SIEM,soc analyst',
      platforms: 'Indeed,HackerNews,Reddit,Joblia,Stagiaires',
      exclude_terms: 'intern,internship,student,junior,entry level'
    }
  },
  cybersecurity_internship: {
    name: 'Cybersecurity - Internships',
    icon: "\uD83D\uDD12",
    description: 'Cybersecurity engineering internships',
    mode: 'internship_scout',
    keywords: {
      search_terms: 'cybersecurity internship,security engineer intern,penetration testing intern,security analyst intern,ethical hacker intern,infosec internship,stage cybersecurite,offre de stage securite,stage PFE securite,stagiaire securite',
      platforms: 'Indeed,Reddit,Joblia,Stagiaires',
      exclude_terms: 'senior,lead,manager,principal,5+ years,CISSP required'
    }
  },
  high_ticket_agency: {
    name: 'High-Ticket Tech Agency',
    icon: "\uD83D\uDC8E",
    description: 'Target high-value, specialized agency contracts',
    mode: 'clients_excavator',
    keywords: {
      search_terms: 'custom software,headless cms,nextjs,react native,mobile app development,automation,cloud architecture,aws consultant,Fractional CTO,devops engineer',
      platforms: 'Reddit,Craigslist,HackerNews',
      exclude_terms: 'free,cheap,intern,student,beginner,$15/hr'
    }
  },
  broad_freelance: {
    name: 'Broad Freelance Discovery',
    icon: "\uD83D\uDE80",
    description: 'Cast a massive net for any tech-related needs',
    keywords: {
      search_terms: 'need help,hire,looking for,developer,designer,programmer,coder,website,app,tech,support',
      platforms: 'Reddit,Craigslist,Indeed,HackerNews,Joblia',
      exclude_terms: 'free,scam,spam'
    }
  }
}

const MODE_SHORT = {
  job_hunter: { icon: 'fa-briefcase', color: 'text-blue-600' },
  internship_scout: { icon: 'fa-graduation-cap', color: 'text-green-600' },
  clients_excavator: { icon: 'fa-users', color: 'text-amber-600' },
}

export default function SearchPresets() {
  const { getValue, setValue, saveAll, saving, loading } = useSettings()
  const [activePreset, setActivePreset] = React.useState('websites')
  const [customPresets, setCustomPresets] = React.useState([])

  const [isEditorOpen, setIsEditorOpen] = React.useState(false)
  const [editingId, setEditingId] = React.useState(null)
  const [presetName, setPresetName] = React.useState('')
  const [customKeywords, setCustomKeywords] = React.useState('')
  const [customPlatforms, setCustomPlatforms] = React.useState('')
  const [customExclude, setCustomExclude] = React.useState('')
  const [customMode, setCustomMode] = React.useState('')
  const [showBuilder, setShowBuilder] = React.useState(false)
  const [confirmPresetId, setConfirmPresetId] = React.useState(null)
  const [undoInfo, setUndoInfo] = React.useState(null)

  React.useEffect(() => {
    if (loading) return
    const active = getValue('search_preset_active') || 'websites'
    setActivePreset(active)
    const savedPresets = getValue('search_presets_list')
    if (savedPresets) {
      try { setCustomPresets(JSON.parse(savedPresets)) } catch (e) {}
    }
  }, [loading])

  const loadPreset = (presetId) => {
    setActivePreset(presetId)
    let preset = BUILT_IN_PRESETS[presetId]
    if (!preset) preset = customPresets.find(p => p.id === presetId)
    if (preset) {
      const snapshot = {
        search_preset_active: getValue('search_preset_active'),
        search_keywords: getValue('search_keywords'),
        search_platforms: getValue('search_platforms'),
        search_exclude: getValue('search_exclude'),
        search_mode: getValue('search_mode'),
      }
      const updates = {
        search_preset_active: presetId,
        search_keywords: preset.keywords.search_terms,
        search_platforms: preset.keywords.platforms,
        search_exclude: preset.keywords.exclude_terms
      }
      if (preset.mode) updates.search_mode = preset.mode
      Object.entries(updates).forEach(([k, v]) => setValue(k, v))
      setUndoInfo({ label: preset.name, snapshot })
      setTimeout(() => setUndoInfo(cur => (cur && cur.label === preset.name ? null : cur)), 20000)
      return updates
    }
    return {}
  }

  const openEditor = (preset = null, fork = false) => {
    if (preset) {
      setEditingId(fork ? null : preset.id)
      setPresetName(preset.name)
      setCustomKeywords(preset.keywords.search_terms)
      setCustomPlatforms(preset.keywords.platforms)
      setCustomExclude(preset.keywords.exclude_terms)
      setCustomMode(preset.mode || '')
    } else {
      setEditingId(null)
      setPresetName('')
      setCustomKeywords('')
      setCustomPlatforms('')
      setCustomExclude('')
      setCustomMode('')
    }
    setIsEditorOpen(true)
  }

  const saveCustomPreset = () => {
    const newPreset = {
      id: editingId || `custom_${Date.now()}`,
      name: presetName || 'Untitled Preset',
      icon: "\u2699\uFE0F",
      description: 'User defined search configuration',
      mode: customMode || undefined,
      keywords: {
        search_terms: customKeywords,
        platforms: customPlatforms,
        exclude_terms: customExclude
      }
    }
    let updatedPresets
    if (editingId) {
      updatedPresets = customPresets.map(p => p.id === editingId ? newPreset : p)
    } else {
      updatedPresets = [...customPresets, newPreset]
    }
    setCustomPresets(updatedPresets)
    const updates = {
      search_presets_list: JSON.stringify(updatedPresets),
      search_preset_active: newPreset.id,
      search_keywords: newPreset.keywords.search_terms,
      search_platforms: newPreset.keywords.platforms,
      search_exclude: newPreset.keywords.exclude_terms
    }
    saveAll(updates)
    setActivePreset(newPreset.id)
    setIsEditorOpen(false)
  }

  const undoApply = () => {
    if (!undoInfo) return
    saveAll(undoInfo.snapshot)
    setActivePreset(undoInfo.snapshot.search_preset_active || 'websites')
    setUndoInfo(null)
  }

  const applyPreset = (e, presetId) => {
    e.stopPropagation()
    if (confirmPresetId !== presetId) {
      setConfirmPresetId(presetId)
      setTimeout(() => setConfirmPresetId(cur => (cur === presetId ? null : cur)), 3000)
      return
    }
    setConfirmPresetId(null)
    loadPreset(presetId)
  }

  const deletePreset = (e, presetId) => {
    e.stopPropagation()
    if (!window.confirm('Are you sure you want to delete this preset?')) return
    const updatedPresets = customPresets.filter(p => p.id !== presetId)
    setCustomPresets(updatedPresets)
    const updates = { search_presets_list: JSON.stringify(updatedPresets) }
    if (activePreset === presetId) {
      Object.assign(updates, loadPreset('websites'))
    }
    saveAll(updates)
  }

  const allPlatforms = ['Reddit', 'Craigslist', 'Mastodon', 'Indeed', 'HackerNews', 'Google Alerts', 'LinkedIn', 'Lionbridge', 'Joblia', 'Stagiaires']

  const togglePlatform = (platform) => {
    const current = customPlatforms.split(',').filter(p => p.trim())
    if (current.includes(platform)) {
      setCustomPlatforms(current.filter(p => p !== platform).join(','))
    } else {
      setCustomPlatforms([...current, platform].join(','))
    }
  }

  const keywordPreview = (searchTerms) => {
    const terms = (searchTerms || '').split(',').map(t => t.trim()).filter(Boolean)
    if (terms.length === 0) return '—'
    return terms.length <= 3 ? terms.join(' · ') : `${terms.slice(0, 3).join(' · ')} +${terms.length - 3}`
  }

  const platformCount = (platforms) => {
    const n = (platforms || '').split(',').map(p => p.trim()).filter(Boolean).length
    return `${n} platform${n === 1 ? '' : 's'}`
  }

  const renderModeBadge = (mode) => {
    if (!mode || !MODE_SHORT[mode]) return null
    const m = MODE_SHORT[mode]
    return <i className={`fa-solid ${m.icon} ${m.color} text-xs`} title={MODE_LABELS[mode]?.label}></i>
  }

  const renderActiveBadge = () => (
    <span className="bg-orange-500 border-[2px] border-black text-white text-[10px] font-black px-2 py-0.5 uppercase tracking-wider">Active</span>
  )

  const actionBtn = "bg-white border-[2px] border-black text-gray-500 font-black text-[10px] uppercase tracking-wider px-2.5 py-1 hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:translate-x-[-0.5px] hover:translate-y-[-0.5px] transition-all"

  const renderPresetRow = (preset, id, custom) => {
    const active = activePreset === id
    return (
      <div key={id}
        className={`border-[3px] border-black transition-all flex items-center gap-3 px-3 py-2.5 ${
          active
            ? 'bg-orange-50 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] translate-x-[-1px] translate-y-[-1px]'
            : 'bg-white shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-[-1px] hover:translate-y-[-1px]'
        }`}>
        <span className="text-lg leading-none shrink-0">{preset.icon || "\u2699\uFE0F"}</span>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`text-xs font-black uppercase tracking-wider truncate ${active ? 'text-orange-700' : 'text-gray-800'}`}>
              {preset.name}
            </span>
            {renderModeBadge(preset.mode)}
            {active && renderActiveBadge()}
            {custom && (
              <span className="bg-white border-[2px] border-black text-gray-500 text-[10px] font-black px-1.5 py-0 uppercase tracking-wider">Custom</span>
            )}
          </div>
          <p className="text-[10px] font-bold text-gray-400 truncate mt-0.5">
            {keywordPreview(preset.keywords?.search_terms)} &nbsp;·&nbsp; {platformCount(preset.keywords?.platforms)}
          </p>
        </div>
        <div className="flex gap-1 shrink-0">
          {!active && (confirmPresetId === id ? (
            <button
              onClick={(e) => applyPreset(e, id)}
              className="bg-orange-500 border-[2px] border-black text-white font-black text-[10px] uppercase tracking-wider px-2.5 py-1 hover:bg-orange-600"
              title="Confirm: replaces your current keywords, platforms, exclude and mode">
              <i className="fa-solid fa-check mr-1"></i>Confirm?
            </button>
          ) : (
            <button
              onClick={(e) => applyPreset(e, id)}
              className={`${actionBtn} hover:text-orange-500`}
              title="Apply this preset (replaces current keywords)">
              Apply
            </button>
          ))}
          {custom ? (
            <>
              <button
                onClick={(e) => { e.stopPropagation(); openEditor(preset); }}
                className={`${actionBtn} hover:text-orange-500`}
                title="Edit preset">
                <i className="fa-solid fa-pen-to-square"></i> Edit
              </button>
              <button
                onClick={(e) => deletePreset(e, preset.id)}
                className={`${actionBtn} hover:text-red-500`}
                title="Delete preset">
                <i className="fa-solid fa-trash-can"></i> Del
              </button>
            </>
          ) : (
            <button
              onClick={(e) => { e.stopPropagation(); openEditor({ ...preset, id, mode: preset.mode || '' }, true); }}
              className={`${actionBtn} hover:text-orange-500`}
              title="Fork as custom preset">
              <i className="fa-solid fa-code-fork"></i> Fork
            </button>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="bg-white border-[4px] border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] overflow-hidden">
      <div className="h-2 bg-orange-500 border-b-[3px] border-black" />
      <div className="px-6 py-5 border-b-[3px] border-black bg-[#f5f0eb] flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-orange-500 border-[2px] border-black flex items-center justify-center shrink-0">
            <i className="fa-solid fa-magnifying-glass text-white text-sm"></i>
          </div>
          <h2 className="text-lg font-black uppercase tracking-wider" style={{ fontFamily: "'Bebas Neue', cursive" }}>Search Presets</h2>
        </div>
        <div className="flex gap-2">
          <button onClick={() => { openEditor(); setTimeout(() => setShowBuilder(true), 60) }}
            className="bg-orange-500 border-[3px] border-black text-white font-black text-xs uppercase tracking-wider px-4 py-2.5 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-[-1px] hover:translate-y-[-1px] transition-all flex items-center gap-2"
            title="Answer 4 questions, AI writes 50+ keywords">
            <i className="fa-solid fa-wand-magic-sparkles text-xs"></i> AI Build
          </button>
          <button onClick={() => openEditor()}
            className="bg-white border-[3px] border-black text-gray-700 font-black text-xs uppercase tracking-wider px-4 py-2.5 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-[-1px] hover:translate-y-[-1px] hover:text-orange-500 transition-all flex items-center gap-2">
            <i className="fa-solid fa-plus text-xs"></i> Create
          </button>
        </div>
      </div>
      <div className="p-6 space-y-6">
        {undoInfo && (
          <div className="bg-orange-500 border-[3px] border-black shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] px-4 py-2.5 flex items-center justify-between gap-3">
            <span className="text-white text-xs font-black uppercase tracking-wider">
              <i className="fa-solid fa-check mr-2"></i>Applied “{undoInfo.label}”
            </span>
            <button onClick={undoApply} className="bg-white border-2 border-black text-gray-800 text-[11px] font-black uppercase tracking-wider px-3 py-1.5 hover:text-orange-600">
              <i className="fa-solid fa-rotate-left mr-1.5"></i>Undo
            </button>
          </div>
        )}
        {/* Preset rows (built-in + custom, compact) */}
        <div className="space-y-2">
          {Object.entries(BUILT_IN_PRESETS).map(([id, preset]) => renderPresetRow(preset, id, false))}
          {customPresets.map((preset) => renderPresetRow(preset, preset.id, true))}
        </div>

        {/* Auto-Apply Config */}
        <div className="border-[3px] border-black bg-white">
          <div className="h-2 bg-orange-500 border-b-[3px] border-black" />
          <div className="p-4">
            <div className="flex items-center gap-2.5 mb-3">
              <div className="w-6 h-6 bg-orange-500 border-[2px] border-black flex items-center justify-center shrink-0">
                <i className="fa-solid fa-robot text-white text-xs"></i>
              </div>
              <h3 className="text-sm font-black uppercase tracking-wider text-gray-700">
                Auto-Apply (LinkedIn)
              </h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-3">
              <div>
                <label className="block text-[10px] font-black text-gray-500 uppercase tracking-widest mb-1.5">Mode</label>
                <div className="flex gap-2">
                  <button
                    onClick={() => setValue('auto_apply_mode', 'review')}
                    className={`flex-1 px-3 py-2 border-[3px] border-black text-xs font-black uppercase tracking-wider transition-all ${
                      getValue('auto_apply_mode') !== 'autonomous'
                        ? 'bg-orange-500 text-white shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]'
                        : 'bg-white text-gray-600 hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:translate-x-[-0.5px] hover:translate-y-[-0.5px]'
                    }`}>
                    <i className="fa-solid fa-eye mr-1"></i> Review
                  </button>
                  <button
                    onClick={() => setValue('auto_apply_mode', 'autonomous')}
                    className={`flex-1 px-3 py-2 border-[3px] border-black text-xs font-black uppercase tracking-wider transition-all ${
                      getValue('auto_apply_mode') === 'autonomous'
                        ? 'bg-orange-500 text-white shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]'
                        : 'bg-white text-gray-600 hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:translate-x-[-0.5px] hover:translate-y-[-0.5px]'
                    }`}>
                    <i className="fa-solid fa-rocket mr-1"></i> Autonomous
                  </button>
                </div>
                <p className="text-[10px] font-bold text-gray-400 mt-1">
                  {getValue('auto_apply_mode') === 'autonomous'
                    ? 'Agent submits automatically. Browser may run headless.'
                    : 'Agent pauses before final submit for your review.'}
                </p>
              </div>
              <div>
                <label className="block text-[10px] font-black text-gray-500 uppercase tracking-widest mb-1.5">Browser</label>
                <div className="flex gap-2">
                  <button
                    onClick={() => setValue('auto_apply_headless', 'false')}
                    className={`flex-1 px-3 py-2 border-[3px] border-black text-xs font-black uppercase tracking-wider transition-all ${
                      getValue('auto_apply_headless') !== 'true'
                        ? 'bg-orange-500 text-white shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]'
                        : 'bg-white text-gray-600 hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:translate-x-[-0.5px] hover:translate-y-[-0.5px]'
                    }`}>
                    <i className="fa-solid fa-desktop mr-1"></i> Visible
                  </button>
                  <button
                    onClick={() => setValue('auto_apply_headless', 'true')}
                    className={`flex-1 px-3 py-2 border-[3px] border-black text-xs font-black uppercase tracking-wider transition-all ${
                      getValue('auto_apply_headless') === 'true'
                        ? 'bg-orange-500 text-white shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]'
                        : 'bg-white text-gray-600 hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:translate-x-[-0.5px] hover:translate-y-[-0.5px]'
                    }`}>
                    <i className="fa-solid fa-eye-slash mr-1"></i> Headless
                  </button>
                </div>
                <p className="text-[10px] font-bold text-gray-400 mt-1">
                  Visible browser shows you what the agent is doing.
                </p>
              </div>
            </div>
            <div className="border-[2px] border-black bg-[#f5f0eb] p-3 text-[11px] font-bold text-gray-600">
              <span className="text-orange-600 font-black">Note:</span> Requires a LinkedIn session in{' '}
              <code className="bg-white border-[2px] border-black px-1.5 py-0.5 text-[10px]">linkedin_profile/</code>.
              Log in to LinkedIn once in the visible browser, then the session is reused for all auto-apply runs.
            </div>
          </div>
        </div>

        {/* System Prompts */}
        <div className="border-[3px] border-black bg-white">
          <div className="h-2 bg-orange-500 border-b-[3px] border-black" />
          <div className="p-4">
            <div className="flex items-center gap-2.5 mb-3">
              <div className="w-6 h-6 bg-orange-500 border-[2px] border-black flex items-center justify-center shrink-0">
                <i className="fa-solid fa-message text-white text-xs"></i>
              </div>
              <h3 className="text-sm font-black uppercase tracking-wider text-gray-700">
                System Prompts
              </h3>
              <span className="ml-auto text-[10px] font-black text-gray-400 uppercase tracking-wider">Settings → Presets</span>
            </div>
            <SystemPromptEditor />
          </div>
        </div>

        {/* Active settings summary */}
        {activePreset && (() => {
          const p = BUILT_IN_PRESETS[activePreset] || customPresets.find(p => p.id === activePreset)
          if (!p) return null
          return (
            <div className="border-[3px] border-black bg-[#f5f0eb] p-4">
              <h3 className="text-xs font-black uppercase tracking-wider text-gray-700 mb-2">
                Active: {p.name}
              </h3>
              <div className="text-[11px] font-bold text-gray-600 space-y-1">
                <div><span className="text-gray-800">Keywords:</span> {(p.keywords.search_terms || '').split(',').map(t => t.trim()).filter(Boolean).length} terms</div>
                <div><span className="text-gray-800">Platforms:</span> {p.keywords.platforms}</div>
                <div><span className="text-gray-800">Exclude:</span> {(p.keywords.exclude_terms || '').split(',').map(t => t.trim()).filter(Boolean).length} terms</div>
                {p.mode && MODE_LABELS[p.mode] && (
                  <div><span className="text-gray-800">Mode:</span> <span className={`inline-block text-[10px] font-medium px-1.5 py-0.5 rounded ${MODE_LABELS[p.mode].color}`}>{MODE_LABELS[p.mode].label}</span></div>
                )}
              </div>
            </div>
          )
        })()}
      </div>

      {/* Editor Modal */}
      {isEditorOpen && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="bg-white border-[4px] border-black shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] w-full max-w-lg">
            <div className="flex items-center justify-between px-6 py-4 border-b-[3px] border-black bg-[#f5f0eb]">
              <h3 className="text-sm font-black uppercase tracking-wider text-gray-800">
                {editingId ? 'Edit Preset' : 'Create Preset'}
              </h3>
              <button onClick={() => setIsEditorOpen(false)}
                className="w-8 h-8 bg-white border-[3px] border-black flex items-center justify-center text-gray-600 font-black hover:text-orange-500 transition-all">
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>
            <div className="p-6 space-y-5 max-h-[70vh] overflow-y-auto">
              <div>
                <label className="block text-[10px] font-black text-gray-500 uppercase tracking-widest mb-1.5">Preset Name</label>
                <input type="text"
                  className="w-full bg-[#f5f0eb] border-[3px] border-black px-4 py-3 text-sm font-medium focus:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] focus:translate-x-[1px] focus:translate-y-[1px] transition-all outline-none"
                  placeholder="e.g. My Custom Search"
                  value={presetName}
                  onChange={e => setPresetName(e.target.value)} />
              </div>
              <div>
                <label className="block text-[10px] font-black text-gray-500 uppercase tracking-widest mb-1.5">Search Mode</label>
                <ModeSelector value={customMode} onChange={setCustomMode} compact />
                <p className="text-[10px] font-bold text-gray-400 mt-1.5">
                  {MODES.find(m => m.id === customMode)?.description || 'Pick what you are looking for. The AI builder below fills this in for you.'}
                </p>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest flex items-center gap-2">
                    Search Keywords
                    <span className={`px-1.5 py-0.5 text-[9px] text-white ${(customKeywords.split(',').map(t => t.trim()).filter(Boolean).length >= 50) ? 'bg-orange-500' : 'bg-black'}`}>
                      {customKeywords.split(',').map(t => t.trim()).filter(Boolean).length} terms
                    </span>
                  </label>
                  <button type="button" onClick={() => setShowBuilder(true)}
                    className="bg-orange-500 border-2 border-black text-white text-[10px] font-black uppercase tracking-wider px-2.5 py-1.5 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:shadow-none hover:translate-x-[1px] hover:translate-y-[1px] transition-all flex items-center gap-1.5"
                    title="Answer 4 questions, AI writes 50+ keywords for this preset">
                    <i className="fa-solid fa-wand-magic-sparkles"></i> Build with AI
                  </button>
                </div>
                <KeywordChips value={customKeywords} onChange={setCustomKeywords} placeholder="network intern, stage reseau, PFE telecom..." />
                <p className="text-[10px] font-bold text-gray-400 mt-1.5">Type a term, press Enter. Aim for 50+ variants (FR + EN, abbreviations, word order) — or let AI build them.</p>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Platforms</label>
                  {customMode && RECOMMENDED_PLATFORMS[customMode] && (
                    <button type="button" onClick={() => setCustomPlatforms(RECOMMENDED_PLATFORMS[customMode])}
                      className="bg-white border-2 border-black text-[10px] font-black uppercase tracking-wider px-2.5 py-1 hover:text-orange-600 flex items-center gap-1.5"
                      title={`Recommended for ${MODE_LABELS[customMode]?.label || customMode}`}>
                      <i className="fa-solid fa-bolt"></i> Use recommended
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {allPlatforms.map(platform => {
                    const selected = customPlatforms.split(',').map(p => p.trim()).includes(platform)
                    return (
                      <button key={platform} onClick={() => togglePlatform(platform)}
                        className={`px-3 py-1.5 border-[3px] border-black text-xs font-black uppercase tracking-wider transition-all ${
                          selected
                            ? 'bg-orange-500 text-white shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]'
                            : 'bg-white text-gray-600 hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:translate-x-[-0.5px] hover:translate-y-[-0.5px]'
                        }`}>
                        {platform}
                      </button>
                    )
                  })}
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-black text-gray-500 uppercase tracking-widest mb-1.5">Exclude Terms (optional)</label>
                <KeywordChips value={customExclude} onChange={setCustomExclude} placeholder="senior, CDI, manager..." small />
                <p className="text-[10px] font-bold text-gray-400 mt-1.5">Any offer containing one of these is skipped.</p>
              </div>
            </div>
            <div className="px-6 py-4 border-t-[3px] border-black bg-[#f5f0eb] flex justify-end gap-3">
              <button onClick={() => setIsEditorOpen(false)}
                className="bg-white border-[3px] border-black text-gray-600 font-black text-xs uppercase tracking-wider px-5 py-2.5 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-[-1px] hover:translate-y-[-1px] transition-all">
                Cancel
              </button>
              <button onClick={saveCustomPreset} disabled={saving || !presetName.trim() || !customKeywords.trim()}
                className="bg-orange-500 border-[3px] border-black text-white font-black text-xs uppercase tracking-wider px-6 py-2.5 shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] hover:shadow-[5px_5px_0px_0px_rgba(0,0,0,1)] hover:translate-x-[-1px] hover:translate-y-[-1px] transition-all disabled:opacity-50">
                {saving ? 'Saving...' : (editingId ? 'Update' : 'Save')}
              </button>
            </div>
          </div>
        </div>
      )}

      <KeywordBuilder
        open={showBuilder}
        onClose={() => setShowBuilder(false)}
        onUse={(r) => {
          if (r.name) setPresetName(r.name)
          setCustomKeywords((r.include || []).join(', '))
          setCustomExclude((r.exclude || []).join(', '))
          if (r.mode) setCustomMode(r.mode)
          if (r.platforms && r.platforms.length) setCustomPlatforms(r.platforms.join(','))
        }}
      />
    </div>
  )
}
