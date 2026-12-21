import React from 'react'
import { Link } from 'react-router-dom'
import api from '../../services/api'
import toast from 'react-hot-toast'
import RecipientGroups from './RecipientGroups'
import VariableInserter from './VariableInserter'
import {
  BULK_EMAIL_PRESETS, LARPER_PRESETS, SPACING_OPTIONS, HEADER_STYLES, BUTTON_STYLES,
  defaultDesign, buildDesignedHtml, buildLarperHtml, sectionsToPlainText, substituteTokens,
  extractColorsFromHtml,
} from '../../data/bulkEmailPresets'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const NULL_LIKE = new Set(['', 'null', 'none', 'n/a', 'na', '-', '_', '\u2014', '\u2013', 'nil', 'undefined'])
const isMissingValue = (v) => NULL_LIKE.has(String(v ?? '').trim().toLowerCase())

const SMART_FALLBACKS = {
  en: { person_name: 'Sir or Madam', first_name: '', last_name: '', company_name: 'your company', city: '', field: '', domain: '', role: '', phone: '' },
  fr: { person_name: 'Madame, Monsieur', first_name: '', last_name: '', company_name: 'votre entreprise', city: '', field: '', domain: '', role: '', phone: '' },
  ar: { person_name: 'السيد أو السيدة', first_name: '', last_name: '', company_name: 'شركتكم', city: '', field: '', domain: '', role: '', phone: '' },
}
const FALLBACK_SETTING_KEY = 'bulk_variable_fallbacks'
const LANG_SETTING_KEY = 'cv_generation_language'
const DOC_LANGUAGES = [
  { code: 'en', label: 'ENG' },
  { code: 'fr', label: 'FRA' },
  { code: 'ar', label: 'AR' },
]

const RECIPIENT_VAR_OPTIONS = [
  { value: 'email', label: 'Email (required)' },
  { value: 'first_name', label: 'First name' },
  { value: 'last_name', label: 'Last name' },
  { value: 'person_name', label: 'Person name (full)' },
  { value: 'company_name', label: 'Company name' },
  { value: 'city', label: 'City' },
  { value: 'field', label: 'Field' },
  { value: 'domain', label: 'Domain' },
  { value: 'role', label: 'Role / Job title' },
  { value: 'phone', label: 'Phone' },
]

const BUILTIN_GROUPS = [
  {
    key: 'recipient', title: 'Recipient', icon: 'fa-user',
    vars: [
      { token: 'email', label: 'Email address' },
      { token: 'first_name', label: 'First name' },
      { token: 'last_name', label: 'Last name' },
      { token: 'person_name', label: 'Full person name' },
      { token: 'company_name', label: 'Company name' },
      { token: 'city', label: 'City' },
      { token: 'field', label: 'Field' },
      { token: 'domain', label: 'Domain' },
      { token: 'role', label: 'Role / job title' },
      { token: 'phone', label: 'Phone' },
    ],
  },
  {
    key: 'sender', title: 'Sender (from your profile)', icon: 'fa-paper-plane',
    vars: [
      { token: 'sender_name', label: 'Your name' },
      { token: 'sender_email', label: 'Your email' },
      { token: 'sender_phone', label: 'Your phone' },
      { token: 'portfolio_url', label: 'Portfolio URL' },
    ],
  },
  {
    key: 'fixed', title: 'Automatic', icon: 'fa-wand-magic-sparkles',
    vars: [
      { token: 'year', label: 'Current year', hint: 'filled automatically at send time' },
      { token: 'date', label: 'Today\'s date', hint: 'filled automatically at send time' },
    ],
  },
]

function slugify(s) {
  return String(s || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')
}

function foldKey(s) {
  return slugify(s)
}

function formatWhen(d) {
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
    + ' · ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
}

// Pixel position of the caret inside a textarea/input, via a mirror div
// copying the field's typography so wrapped lines measure correctly.
function getCaretXY(el) {
  const mirror = document.createElement('div')
  const cs = getComputedStyle(el)
  const props = ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'lineHeight', 'letterSpacing',
    'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
    'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth']
  props.forEach(p => { mirror.style[p] = cs[p] })
  mirror.style.width = `${el.clientWidth}px`
  mirror.style.whiteSpace = 'pre-wrap'
  mirror.style.wordWrap = 'break-word'
  mirror.style.overflowWrap = 'break-word'
  mirror.style.position = 'absolute'
  mirror.style.visibility = 'hidden'
  mirror.style.top = '0'
  mirror.style.left = '0'
  mirror.textContent = (el.value || '').substring(0, el.selectionStart || 0)
  const span = document.createElement('span')
  span.textContent = '\u200b'
  mirror.appendChild(span)
  document.body.appendChild(mirror)
  const xy = { x: span.offsetLeft, y: span.offsetTop }
  document.body.removeChild(mirror)
  return xy
}

function parseCsv(text) {
  const rows = []
  let row = []
  let field = ''
  let inQuotes = false
  const src = String(text || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n')
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') { field += '"'; i++ } else { inQuotes = false }
      } else { field += ch }
    } else if (ch === '"') {
      inQuotes = true
    } else if (ch === ',') {
      row.push(field); field = ''
    } else if (ch === '\n') {
      row.push(field); field = ''
      rows.push(row); row = []
    } else {
      field += ch
    }
  }
  if (field.length || row.length) { row.push(field); rows.push(row) }
  return rows.filter(r => r.some(c => String(c).trim() !== ''))
}

function StepCard({ num, title, icon, done, locked, lockNote, right, children }) {
  return (
    <section className="bg-white border-[4px] border-black shadow-[5px_5px_0px_0px_rgba(0,0,0,1)]">
      <div className="flex items-center gap-3 px-5 py-3.5 border-b-[3px] border-black bg-[#f5f0eb]">
        <div className={`w-8 h-8 border-[2px] border-black flex items-center justify-center font-black text-sm shrink-0 ${done ? 'bg-emerald-500 text-white' : 'bg-orange-500 text-white'}`}>
          {done ? <i className="fa-solid fa-check"></i> : num}
        </div>
        <i className={`fa-solid ${icon} text-orange-500`}></i>
        <h3 className="text-sm font-black uppercase tracking-wider text-gray-900 flex-1">{title}</h3>
        {right}
      </div>
      <div className="p-5">
        {locked
          ? <p className="text-sm font-bold text-gray-400 flex items-center gap-2"><i className="fa-solid fa-lock text-orange-500"></i>{lockNote}</p>
          : children}
      </div>
    </section>
  )
}

export default function BulkEmailPage() {
  const idRef = React.useRef(1)
  const nextId = () => `r${idRef.current++}`
  const groupSeqRef = React.useRef(1)

  const [ready, setReady] = React.useState(null)
  const [senderInfo, setSenderInfo] = React.useState({ name: '', email: '', phone: '', portfolio_url: '' })
  const [language, setLanguage] = React.useState(() => {
    const saved = localStorage.getItem(`leadfinder_${LANG_SETTING_KEY}`)
    return DOC_LANGUAGES.some(l => l.code === saved) ? saved : 'en'
  })

  const [groups, setGroups] = React.useState([])
  const [pasteText, setPasteText] = React.useState('')
  const [leadsImport, setLeadsImport] = React.useState({ status: 'idle', message: '' })
  const [pendingImport, setPendingImport] = React.useState(null) // {filename, headers, rows}
  const [mappings, setMappings] = React.useState({})
  const [dragOver, setDragOver] = React.useState(false)

  const [customVars, setCustomVars] = React.useState([])
  const [customPresets, setCustomPresets] = React.useState([])
  const [customPresetName, setCustomPresetName] = React.useState('')
  const [fallbacks, setFallbacks] = React.useState({})
  const [attachments, setAttachments] = React.useState([]) // [{id,name,size,type,base64}]
  const attachInputRef = React.useRef(null)
  const [mode, setMode] = React.useState('plain')
  const [subject, setSubject] = React.useState('')
  const [plainBody, setPlainBody] = React.useState('')
  const [sections, setSections] = React.useState({
    intro: '', body: '', cta_text: '', cta_link: '{{portfolio_url}}',
    headline: '', stats: [{ value: '', label: '' }, { value: '', label: '' }, { value: '', label: '' }],
    skills: '', highlight_title: '', highlight_text: '',
  })
  const [presetTier, setPresetTier] = React.useState(() => (
    localStorage.getItem('leadfinder_preset_tier') === 'larper' ? 'larper' : 'basic'
  ))
  const [customHtml, setCustomHtml] = React.useState('')
  const [presetId, setPresetId] = React.useState(BULK_EMAIL_PRESETS[0].id)
  const [design, setDesign] = React.useState(() => defaultDesign(BULK_EMAIL_PRESETS[0]))
  const [activeField, setActiveField] = React.useState('body')
  const [caretPos, setCaretPos] = React.useState({ x: 0, y: 0, visible: false, wrapId: null })
  const fieldRefs = React.useRef({})
  const registerRef = (name) => (el) => { fieldRefs.current[name] = el }

  const updateCaret = (field) => {
    const el = fieldRefs.current[field]
    if (!el) return
    requestAnimationFrame(() => {
      if (document.activeElement !== el) return
      const wrap = el.closest('[data-caret-wrap]')
      if (!wrap) return
      const xy = getCaretXY(el)
      const wr = wrap.getBoundingClientRect()
      const er = el.getBoundingClientRect()
      setCaretPos({
        x: er.left - wr.left + xy.x - el.scrollLeft,
        y: er.top - wr.top + xy.y - el.scrollTop,
        visible: true,
        wrapId: wrap.dataset.caretWrap,
      })
    })
  }
  const caretProps = (name) => ({
    onFocus: () => { setActiveField(name); updateCaret(name) },
    onKeyUp: () => updateCaret(name),
    onClick: () => updateCaret(name),
    onSelect: () => updateCaret(name),
    onBlur: () => {
      setTimeout(() => {
        if (!Object.values(fieldRefs.current).includes(document.activeElement)) {
          setCaretPos(p => ({ ...p, visible: false }))
        }
      }, 150)
    },
  })

  const [aiOpen, setAiOpen] = React.useState(false)
  const [aiPurpose, setAiPurpose] = React.useState('Internship application')
  const [aiTone, setAiTone] = React.useState('Professional')
  const [aiExtra, setAiExtra] = React.useState('')
  const [aiLoading, setAiLoading] = React.useState(false)
  const [pendingAi, setPendingAi] = React.useState(null)

  const [testTo, setTestTo] = React.useState('')
  const [testSending, setTestSending] = React.useState(false)
  const [testSent, setTestSent] = React.useState(false)
  const [skipTest, setSkipTest] = React.useState(false)
  const [confirmSend, setConfirmSend] = React.useState(false)
  const [campaignName, setCampaignName] = React.useState('')

  const [campaign, setCampaign] = React.useState(null)
  const [campaignRecipients, setCampaignRecipients] = React.useState([])
  const [history, setHistory] = React.useState([])
  const [expandedCampaign, setExpandedCampaign] = React.useState(null)

  // ---------- load readiness, sender, custom vars, language, history ----------
  const loadReadiness = React.useCallback(() => {
    api.get('/bulk-email/readiness').then(r => {
      setReady(r.data)
      if (r.data.gmail_email) setTestTo(prev => prev || r.data.gmail_email)
    }).catch(() => setReady({ gmail_configured: false }))
  }, [])

  React.useEffect(() => {
    loadReadiness()
    api.get('/ai/resume').then(r => {
      const d = r.data || {}
      setSenderInfo({
        name: d.name || '', email: d.email || '', phone: d.phone || '', portfolio_url: d.portfolio_url || '',
      })
    }).catch(() => {})
    api.get(`/settings/${LANG_SETTING_KEY}`).then(r => {
      const code = r.data?.value
      if (DOC_LANGUAGES.some(l => l.code === code)) {
        setLanguage(code)
        localStorage.setItem(`leadfinder_${LANG_SETTING_KEY}`, code)
      }
    }).catch(() => {})
    api.get('/settings/bulk_custom_variables').then(r => {
      try {
        const parsed = JSON.parse(r.data?.value || '[]')
        if (Array.isArray(parsed)) setCustomVars(parsed)
      } catch (e) { /* keep empty */ }
    }).catch(() => {})
    api.get('/settings/bulk_custom_presets').then(r => {
      try {
        const parsed = JSON.parse(r.data?.value || '[]')
        if (Array.isArray(parsed)) setCustomPresets(parsed.filter(p => p && p.customHtml))
      } catch (e) { /* keep empty */ }
    }).catch(() => {})
    api.get(`/settings/${FALLBACK_SETTING_KEY}`).then(r => {
      try {
        const parsed = JSON.parse(r.data?.value || '{}')
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) setFallbacks(parsed)
      } catch (e) { /* keep empty */ }
    }).catch(() => {})
    loadHistory()
  }, [loadReadiness])

  const loadHistory = () => {
    api.get('/bulk-email/campaigns').then(r => setHistory(r.data || [])).catch(() => {})
  }

  const selectLanguage = (code) => {
    setLanguage(code)
    localStorage.setItem(`leadfinder_${LANG_SETTING_KEY}`, code)
    api.post('/settings/bulk-update', { settings: { [LANG_SETTING_KEY]: code } }).catch(() => {})
  }

  const persistCustomVars = (next) => {
    setCustomVars(next)
    api.post('/settings/bulk-update', { settings: { bulk_custom_variables: JSON.stringify(next) } }).catch(() => {})
  }
  const addCustomVar = (v) => {
    if (customVars.some(c => c.key === v.key)) return
    persistCustomVars([...customVars, v])
    toast.success(`Variable {{${v.key}}} saved`)
  }
  const deleteCustomVar = (key) => persistCustomVars(customVars.filter(c => c.key !== key))

  const persistCustomPresets = (list) => {
    setCustomPresets(list)
    api.post('/settings/bulk-update', { settings: { bulk_custom_presets: JSON.stringify(list) } }).catch(() => {})
  }

  const selectCustomPreset = (p) => {
    setPresetId(p.id)
    setMode('html')
    setCustomHtml(p.customHtml || '')
    setDesign({ ...defaultDesign(p), showHeader: true, showCta: true, showFooter: true })
    toast.success(`Preset "${p.name}" loaded into the HTML editor`)
  }

  const deleteCustomPreset = (id) => {
    persistCustomPresets(customPresets.filter(p => p.id !== id))
    if (presetId === id) setPresetId(BULK_EMAIL_PRESETS[0].id)
    toast.success('Preset deleted')
  }

  const saveCustomPresetFromHtml = () => {
    const name = customPresetName.trim()
    if (!name) { toast.error('Give your preset a name first.'); return }
    if (!customHtml.trim()) { toast.error('Write or paste your HTML first, then save it as a preset.'); return }
    const colors = extractColorsFromHtml(customHtml)
    const newPreset = {
      id: `custom_${Date.now()}`,
      name,
      tier: 'custom',
      layout: 'custom',
      icon: 'fa-code',
      industry: 'My design',
      customHtml,
      defaults: { primary: colors.primary, accent: colors.accent, bg: colors.bg, spacing: 'normal', headerStyle: 'band', buttonStyle: 'solid' },
      starter: {
        subject: '', intro: '', body: '', cta_text: '', cta_link: '{{portfolio_url}}',
        headline: '', stats: [], skills: '', highlight_title: '', highlight_text: '',
      },
    }
    persistCustomPresets([...customPresets, newPreset])
    setPresetId(newPreset.id)
    setCustomPresetName('')
    toast.success(`Preset "${name}" saved — colors extracted: main ${colors.primary}, accent ${colors.accent}`)
  }

  const renderMyPresets = () => {
    if (!customPresets.length) return null
    return (
      <div>
        <p className="text-[10px] font-black uppercase tracking-widest text-gray-500 mb-2 flex items-center gap-2">
          <i className="fa-solid fa-bookmark text-orange-500"></i>
          My presets — your saved HTML designs
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2.5">
          {customPresets.map(p => (
            <div
              key={p.id}
              className={`relative text-left border-[3px] border-black p-3 transition-all bg-white shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] ${presetId === p.id ? 'bg-orange-50 shadow-[3px_3px_0px_0px_rgba(0,0,0,1)]' : ''}`}
            >
              <button type="button" onClick={() => selectCustomPreset(p)} className="w-full text-left">
                <div className="flex items-center gap-2 mb-1.5 pr-5">
                  <span className="w-7 h-7 border-2 border-black flex items-center justify-center shrink-0" style={{ background: p.defaults.primary }}>
                    <i className="fa-solid fa-code text-white text-[11px]"></i>
                  </span>
                  <span className="text-xs font-black text-gray-900 leading-tight truncate">{p.name}</span>
                  {presetId === p.id && <i className="fa-solid fa-check text-orange-500 ml-auto shrink-0"></i>}
                </div>
                <p className="text-[10px] font-bold text-gray-400 leading-tight">Custom HTML design</p>
                <div className="flex gap-1 mt-2">
                  {[p.defaults.primary, p.defaults.accent, p.defaults.bg].map((c, i) => (
                    <span key={i} className="w-4 h-4 border-2 border-black" style={{ background: c }}></span>
                  ))}
                </div>
              </button>
              <button
                type="button"
                onClick={() => deleteCustomPreset(p.id)}
                className="absolute top-2 right-2 text-gray-300 hover:text-red-500 px-1 py-0.5"
                title={`Delete preset ${p.name}`}
              >
                <i className="fa-solid fa-trash-can text-[11px]"></i>
              </button>
            </div>
          ))}
        </div>
      </div>
    )
  }

  const effectiveFallback = (key) => {
    const userVal = String(fallbacks[key] || '').trim()
    if (userVal) return userVal
    const custom = customVars.find(v => v.key === key)
    if (custom?.default_value) return custom.default_value
    return (SMART_FALLBACKS[language] || SMART_FALLBACKS.en)[key] || ''
  }

  const updateFallback = (key, val) => {
    const next = { ...fallbacks, [key]: val }
    setFallbacks(next)
    api.post('/settings/bulk-update', { settings: { [FALLBACK_SETTING_KEY]: JSON.stringify(next) } }).catch(() => {})
  }

  // Substitute fallbacks for missing/null-like values at import time, so
  // previews and the sent payload already contain the final values.
  const normalizeVars = (vars) => {
    const out = {}
    const applied = []
    const keys = new Set([
      ...Object.keys(vars || {}),
      ...RECIPIENT_VAR_OPTIONS.map(o => o.value).filter(v => v !== 'email'),
      ...customVars.map(v => v.key),
      ...Object.keys(fallbacks),
    ])
    for (const key of keys) {
      const raw = vars?.[key]
      if (!isMissingValue(raw)) {
        out[key] = String(raw).trim()
      } else {
        const fb = effectiveFallback(key)
        if (fb) { out[key] = fb; applied.push(key) }
      }
    }
    return { vars: out, fallbackKeys: applied }
  }

  // ---------- groups ----------
  const normalizeGroups = (list) => {
    const seen = new Set()
    return list.map(g => ({
      ...g,
      recipients: g.recipients.map(r => {
        const key = foldKey(r.email)
        const valid = EMAIL_RE.test(r.email || '')
        const duplicate = valid && seen.has(key)
        if (valid && !duplicate) seen.add(key)
        return { ...r, valid, duplicate, selected: duplicate ? false : r.selected }
      }),
    }))
  }

  const addGroup = (kind, label, recipients) => {
    const now = new Date()
    const group = {
      id: `g${groupSeqRef.current++}`,
      kind,
      label,
      sublabel: `${formatWhen(now)} · ${recipients.length} recipient${recipients.length === 1 ? '' : 's'}`,
      recipients: recipients.map(r => ({ id: nextId(), selected: true, duplicate: false, ...r })),
    }
    setGroups(prev => normalizeGroups([group, ...prev]))
  }

  const toggleRecipient = (gid, rid) => {
    setGroups(prev => prev.map(g => g.id !== gid ? g : {
      ...g,
      recipients: g.recipients.map(r => (r.id === rid ? { ...r, selected: !r.selected } : r)),
    }))
  }
  const toggleGroup = (gid, selectAll) => {
    setGroups(prev => prev.map(g => g.id !== gid ? g : {
      ...g,
      recipients: g.recipients.map(r => ({ ...r, selected: selectAll && r.valid && !r.duplicate })),
    }))
  }
  const removeRecipient = (gid, rid) => {
    setGroups(prev => normalizeGroups(prev.map(g => g.id !== gid ? g : {
      ...g, recipients: g.recipients.filter(r => r.id !== rid),
    })))
  }
  const removeGroup = (gid) => {
    setGroups(prev => normalizeGroups(prev.filter(g => g.id !== gid)))
  }

  const allRecipients = groups.flatMap(g => g.recipients)
  const selectedRecipients = allRecipients.filter(r => r.selected && r.valid && !r.duplicate)
  const invalidCount = allRecipients.filter(r => !r.valid).length
  const duplicateCount = allRecipients.filter(r => r.duplicate).length

  // ---------- CSV import + mapper ----------
  const suggestMapping = (header) => {
    const h = foldKey(header)
    if (h.includes('mail') || h === 'email' || h.includes('courriel')) return 'email'
    if (h.includes('prenom') || h.includes('first')) return 'first_name'
    if (h.includes('nom') && !h.includes('company') && !h.includes('societe')) return 'last_name'
    if (h === 'name' || h === 'nom' || h === 'fullname' || h.includes('full')) return 'person_name'
    if (h.includes('company') || h.includes('societe') || h.includes('entreprise') || h.includes('organization') || h.includes('organisme')) return 'company_name'
    if (h.includes('city') || h.includes('ville') || h.includes('location')) return 'city'
    if (h.includes('domain') || h.includes('domaine')) return 'domain'
    if (h.includes('field') || h.includes('secteur') || h.includes('sector')) return 'field'
    if (h.includes('role') || h.includes('poste') || h.includes('job') || h.includes('title')) return 'role'
    if (h.includes('phone') || h.includes('tel')) return 'phone'
    return '__keep'
  }

  const handleCsvFile = async (file) => {
    if (!file) return
    const text = await file.text()
    const rows = parseCsv(text)
    if (rows.length < 2) { toast.error('CSV looks empty — need a header row plus data rows.'); return }
    const headers = rows[0].map((h, i) => String(h).trim() || `column_${i + 1}`)
    const suggested = {}
    headers.forEach(h => { suggested[h] = suggestMapping(h) })
    setPendingImport({ filename: file.name, headers, rows: rows.slice(1) })
    setMappings(suggested)
  }

  const applyMapping = () => {
    if (!pendingImport) return
    const emailHeaders = pendingImport.headers.filter(h => mappings[h] === 'email')
    if (emailHeaders.length !== 1) {
      toast.error(emailHeaders.length === 0 ? 'Map exactly one column to Email.' : 'Map only ONE column to Email.')
      return
    }
    const emailIdx = pendingImport.headers.indexOf(emailHeaders[0])
    const recipients = pendingImport.rows.map(cells => {
      const vars = {}
      pendingImport.headers.forEach((h, i) => {
        const v = String(cells[i] ?? '').trim()
        if (!v) return
        const m = mappings[h]
        if (m === 'email' || m === '__ignore') return
        if (m === '__keep') {
          const key = slugify(h)
          if (key) vars[key] = v
        } else {
          vars[m] = v
        }
      })
      if (!vars.person_name && (vars.first_name || vars.last_name)) {
        vars.person_name = [vars.first_name, vars.last_name].filter(Boolean).join(' ')
      }
      const normalized = normalizeVars(vars)
      return { email: String(cells[emailIdx] ?? '').trim(), vars: normalized.vars, fallbackKeys: normalized.fallbackKeys }
    }).filter(r => r.email)
    if (!recipients.length) { toast.error('No rows with an email value found.'); return }
    addGroup('csv', pendingImport.filename, recipients)
    setPendingImport(null)
    setMappings({})
    toast.success(`${recipients.length} recipients imported from ${pendingImport.filename}`)
  }

  const importPaste = () => {
    const emails = pasteText.split(/[\n,;]+/).map(s => s.trim()).filter(Boolean)
    if (!emails.length) { toast.error('Paste at least one email address.'); return }
    addGroup('paste', 'Pasted emails', emails.map(email => {
      const n = normalizeVars({})
      return { email, vars: n.vars, fallbackKeys: n.fallbackKeys }
    }))
    setPasteText('')
    toast.success(`${emails.length} emails added`)
  }

  const importLeads = async () => {
    if (leadsImport.status === 'loading') return
    setLeadsImport({ status: 'loading', message: 'Loading your leads...' })
    try {
      const res = await api.get('/leads/?limit=500')
      const all = res.data || []
      const leads = all.filter(l => EMAIL_RE.test(l.contact_email || ''))
      if (!leads.length) {
        setLeadsImport({ status: 'error', message: 'No leads with a contact email yet — use Extract-contact on leads first.' })
        return
      }
      const recipients = leads.map(l => {
        const locM = (l.description || '').match(/Location:\s*([^\n|]+)/)
        const rawVars = {
          ...(l.author ? { company_name: l.author, person_name: l.author } : {}),
          ...(locM ? { city: locM[1].trim() } : {}),
          ...(l.title ? { field: l.title, role: l.title } : {}),
        }
        const n = normalizeVars(rawVars)
        return { email: l.contact_email, vars: n.vars, fallbackKeys: n.fallbackKeys }
      })
      addGroup('leads', 'From my leads', recipients)
      const skipped = all.length - leads.length
      setLeadsImport({
        status: 'success',
        message: `Imported ${recipients.length} lead${recipients.length === 1 ? '' : 's'} with emails${skipped > 0 ? ` · ${skipped} skipped (no email)` : ''}`,
      })
    } catch (e) {
      setLeadsImport({ status: 'error', message: 'Failed to load leads: ' + (e.response?.data?.detail || e.message) })
    }
  }

  // ---------- attachments ----------
  const MAX_ATTACHMENTS = 10
  const MAX_FILE_BYTES = 8 * 1024 * 1024
  const MAX_TOTAL_BYTES = 20 * 1024 * 1024

  const formatSize = (bytes) => {
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  }
  const attachmentIcon = (name, type) => {
    const ext = (name.split('.').pop() || '').toLowerCase()
    if (ext === 'pdf' || type === 'application/pdf') return 'fa-file-pdf'
    if (['doc', 'docx'].includes(ext)) return 'fa-file-word'
    if (['xls', 'xlsx', 'csv'].includes(ext)) return 'fa-file-excel'
    if (type.startsWith('image/')) return 'fa-file-image'
    if (type.startsWith('text/')) return 'fa-file-lines'
    return 'fa-file'
  }
  const readAsBase64 = (file) => new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',', 2)[1] || '')
    reader.onerror = () => reject(new Error('read failed'))
    reader.readAsDataURL(file)
  })
  const addAttachments = async (fileList) => {
    const files = [...(fileList || [])]
    if (!files.length) return
    if (attachments.length + files.length > MAX_ATTACHMENTS) {
      toast.error(`Maximum ${MAX_ATTACHMENTS} attachments per email.`)
      return
    }
    const currentTotal = attachments.reduce((s, a) => s + a.size, 0)
    const newTotal = files.reduce((s, f) => s + f.size, 0)
    for (const f of files) {
      if (f.size > MAX_FILE_BYTES) { toast.error(`"${f.name}" exceeds 8 MB.`); return }
    }
    if (currentTotal + newTotal > MAX_TOTAL_BYTES) { toast.error('Total attachments exceed 20 MB.'); return }
    try {
      const loaded = []
      for (const f of files) {
        loaded.push({ id: nextId(), name: f.name, size: f.size, type: f.type || '', base64: await readAsBase64(f) })
      }
      setAttachments(prev => [...prev, ...loaded])
      toast.success(`${loaded.length} attachment${loaded.length === 1 ? '' : 's'} added`)
    } catch (e) {
      toast.error('Failed to read attachment file(s).')
    }
  }
  const removeAttachment = (id) => setAttachments(prev => prev.filter(a => a.id !== id))
  const attachmentPayload = () => attachments.map(a => ({ filename: a.name, content_base64: a.base64, content_type: a.type }))

  // ---------- variable values / rendering ----------
  const customDefaults = React.useMemo(() => {
    const o = {}
    customVars.forEach(v => { if (v.default_value) o[v.key] = v.default_value })
    return o
  }, [customVars])

  const sampleRecipient = selectedRecipients[0] || allRecipients.find(r => r.valid && !r.duplicate)
  const sampleValues = React.useMemo(() => {
    const now = new Date()
    return {
      ...customDefaults,
      ...((sampleRecipient && sampleRecipient.vars) || {}),
      email: sampleRecipient?.email || '',
      sender_name: senderInfo.name || '',
      sender_email: ready?.gmail_email || senderInfo.email || '',
      sender_phone: senderInfo.phone || '',
      portfolio_url: senderInfo.portfolio_url || '',
      year: String(now.getFullYear()),
      date: now.toLocaleDateString('en-GB'),
    }
  }, [sampleRecipient, customDefaults, senderInfo, ready])

  const ALL_PRESETS = [...BULK_EMAIL_PRESETS, ...LARPER_PRESETS, ...customPresets]
  const preset = ALL_PRESETS.find(p => p.id === presetId) || BULK_EMAIL_PRESETS[0]
  const isLarper = preset.tier === 'larper'

  const selectTier = (tier) => {
    setPresetTier(tier)
    localStorage.setItem('leadfinder_preset_tier', tier)
    const list = tier === 'larper' ? LARPER_PRESETS : BULK_EMAIL_PRESETS
    if (!list.some(p => p.id === presetId)) applyPreset(list[0], false)
  }

  const effectiveText = () => {
    if (mode === 'plain') return plainBody
    if (mode === 'designed') return sectionsToPlainText(sections)
    const tmp = document.createElement('div')
    tmp.innerHTML = customHtml
    return (tmp.textContent || '').trim()
  }

  const effectiveHtml = () => {
    if (mode === 'designed') {
      if (preset.customHtml) return preset.customHtml
      return isLarper
        ? buildLarperHtml({ preset, design, sections, values: null })
        : buildDesignedHtml({ design, sections, industry: preset.industry, values: null })
    }
    if (mode === 'html') return customHtml
    return ''
  }

  const designedPreviewHtml = React.useMemo(
    () => (isLarper
      ? buildLarperHtml({ preset, design, sections, values: sampleValues })
      : buildDesignedHtml({ design, sections, industry: preset.industry, values: sampleValues })),
    [design, sections, preset, sampleValues, isLarper]
  )
  const customPreviewHtml = React.useMemo(() => {
    const escapedVals = {}
    Object.entries(sampleValues).forEach(([k, v]) => {
      escapedVals[k] = String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    })
    return substituteTokens(customHtml, escapedVals)
  }, [customHtml, sampleValues])

  const plainPreview = React.useMemo(() => {
    const src = mode === 'plain' ? plainBody : effectiveText()
    return substituteTokens(src, sampleValues)
  }, [mode, plainBody, sections, customHtml, sampleValues])

  const subjectPreview = React.useMemo(() => substituteTokens(subject, sampleValues), [subject, sampleValues])

  // ---------- variable inserter ----------
  const fieldSetters = {
    subject: setSubject,
    plainBody: setPlainBody,
    intro: (v) => setSections(s => ({ ...s, intro: v })),
    body: (v) => setSections(s => ({ ...s, body: v })),
    cta_text: (v) => setSections(s => ({ ...s, cta_text: v })),
    cta_link: (v) => setSections(s => ({ ...s, cta_link: v })),
    headline: (v) => setSections(s => ({ ...s, headline: v })),
    skills: (v) => setSections(s => ({ ...s, skills: v })),
    highlight_title: (v) => setSections(s => ({ ...s, highlight_title: v })),
    highlight_text: (v) => setSections(s => ({ ...s, highlight_text: v })),
    customHtml: setCustomHtml,
  }
  const insertToken = (token) => {
    const el = fieldRefs.current[activeField]
    const setter = fieldSetters[activeField]
    if (!setter) return
    if (el && typeof el.selectionStart === 'number') {
      const start = el.selectionStart
      const end = el.selectionEnd ?? start
      const cur = el.value || ''
      const next = cur.slice(0, start) + token + cur.slice(end)
      setter(next)
      requestAnimationFrame(() => {
        el.focus()
        const pos = start + token.length
        try { el.setSelectionRange(pos, pos) } catch (e) { /* noop */ }
      })
    } else {
      setter((prev) => (prev || '') + token)
    }
  }

  const availableVariableKeys = React.useMemo(() => {
    const keys = new Set()
    BUILTIN_GROUPS.forEach(g => g.vars.forEach(v => keys.add(v.token)))
    customVars.forEach(v => keys.add(v.key))
    allRecipients.forEach(r => Object.keys(r.vars || {}).forEach(k => keys.add(k)))
    return [...keys]
  }, [customVars, allRecipients])

  const inserterGroups = React.useMemo(() => {
    const fromRows = new Map()
    allRecipients.forEach(r => Object.keys(r.vars || {}).forEach(k => {
      if (!fromRows.has(k)) fromRows.set(k, { token: k, label: k.replace(/_/g, ' '), hint: 'from your recipients data' })
    }))
    const builtinTokens = new Set(BUILTIN_GROUPS.flatMap(g => g.vars.map(v => v.token)))
    const extra = [...fromRows.values()].filter(v => !builtinTokens.has(v.token))
    return extra.length ? [...BUILTIN_GROUPS, { key: 'data', title: 'From your data', icon: 'fa-database', vars: extra }] : BUILTIN_GROUPS
  }, [allRecipients])

  // ---------- presets / modes ----------
  const starterSections = (p) => ({
    intro: p.starter.intro, body: p.starter.body,
    cta_text: p.starter.cta_text, cta_link: p.starter.cta_link,
    headline: p.starter.headline || '',
    stats: (p.starter.stats && p.starter.stats.length ? p.starter.stats : [{ value: '', label: '' }, { value: '', label: '' }, { value: '', label: '' }]),
    skills: p.starter.skills || '',
    highlight_title: p.starter.highlight_title || '',
    highlight_text: p.starter.highlight_text || '',
  })

  const applyPreset = (p, fillCopy) => {
    setPresetId(p.id)
    setDesign(defaultDesign(p))
    if (fillCopy) {
      setSections(prev => ({ ...starterSections(p), intro: p.starter.intro, body: p.starter.body }))
      if (!subject.trim()) setSubject(p.starter.subject)
    }
    toast.success(fillCopy ? `Preset "${p.name}" applied with its starter text` : `Preset "${p.name}" look applied — your text is kept`)
  }

  const selectMode = (m) => {
    setMode(m)
    if (m === 'designed' && preset.customHtml) {
      // Custom HTML presets live in HTML mode; back in Designed, pick the tier's first preset.
      applyPreset(presetTier === 'larper' ? LARPER_PRESETS[0] : BULK_EMAIL_PRESETS[0], false)
      return
    }
    if (m === 'designed' && !sections.intro && !sections.body) {
      const p = preset
      setSections(starterSections(p))
      if (!subject.trim()) setSubject(p.starter.subject)
    }
  }

  // ---------- AI ----------
  const generateWithAi = async () => {
    setAiLoading(true)
    try {
      const res = await api.post('/bulk-email/generate', {
        mode, purpose: aiPurpose, tone: aiTone, language, preset_id: presetId,
        variable_keys: availableVariableKeys, extra: aiExtra,
      })
      setPendingAi(res.data)
    } catch (e) {
      toast.error('AI generation failed: ' + (e.response?.data?.detail || e.message))
    } finally {
      setAiLoading(false)
    }
  }

  const applyAi = () => {
    if (!pendingAi) return
    if (pendingAi.subject) setSubject(pendingAi.subject)
    if (mode === 'plain') setPlainBody(pendingAi.text || '')
    else if (mode === 'designed') {
      setSections(s => ({
        ...s,
        intro: pendingAi.intro ?? s.intro,
        body: pendingAi.body ?? s.body,
        cta_text: pendingAi.cta_text ?? s.cta_text,
      }))
    } else if (mode === 'html') setCustomHtml(pendingAi.html || '')
    setPendingAi(null)
    toast.success('AI email applied — edit it freely before sending')
  }

  // ---------- test + send ----------
  const recipientPayload = (r) => ({
    email: r.email,
    vars: { ...customDefaults, ...(r.vars || {}) },
    source: groups.find(g => g.recipients.includes(r))?.label || '',
  })

  const handleTestSend = async () => {
    if (!EMAIL_RE.test(testTo || '')) { toast.error('Enter a valid test email address.'); return }
    setTestSending(true)
    try {
      await api.post('/bulk-email/test', {
        to: testTo,
        subject_template: subject,
        text_template: effectiveText(),
        html_template: effectiveHtml(),
        sample_vars: sampleRecipient ? sampleRecipient.vars : {},
        attachments: attachmentPayload(),
      })
      setTestSent(true)
      toast.success(`Test email sent to ${testTo} — check your inbox`)
    } catch (e) {
      toast.error('Test failed: ' + (e.response?.data?.detail || e.message))
    } finally {
      setTestSending(false)
    }
  }

  const handleSend = async () => {
    try {
      const res = await api.post('/bulk-email/campaigns', {
        name: campaignName.trim() || `Campaign ${new Date().toLocaleDateString('en-GB')}`,
        mode,
        preset_id: mode === 'designed' ? presetId : '',
        subject_template: subject,
        text_template: effectiveText(),
        html_template: effectiveHtml(),
        attachments: attachmentPayload(),
        recipients: selectedRecipients.map(recipientPayload),
      })
      setCampaign(res.data)
      setCampaignRecipients([])
      toast.success(`Campaign started — ${res.data.total} recipients`)
      loadReadiness()
    } catch (e) {
      toast.error('Send failed: ' + (e.response?.data?.detail || e.message))
    }
  }

  React.useEffect(() => {
    if (!campaign || !['queued', 'sending'].includes(campaign.status)) return undefined
    const timer = setInterval(() => {
      api.get(`/bulk-email/campaigns/${campaign.id}`).then(r => {
        setCampaign(r.data)
        setCampaignRecipients(r.data.recipients || [])
        if (['done', 'rate_limited', 'cancelled', 'failed'].includes(r.data.status)) {
          loadHistory()
          loadReadiness()
        }
      }).catch(() => {})
    }, 3000)
    return () => clearInterval(timer)
  }, [campaign?.id, campaign?.status]) // eslint-disable-line react-hooks/exhaustive-deps

  const cancelCampaign = async () => {
    try {
      const res = await api.post(`/bulk-email/campaigns/${campaign.id}/cancel`)
      setCampaign(res.data)
      toast.success('Campaign stopped — already-sent emails stay sent')
    } catch (e) { toast.error('Stop failed: ' + (e.response?.data?.detail || e.message)) }
  }

  const resumeCampaign = async () => {
    try {
      const res = await api.post(`/bulk-email/campaigns/${campaign.id}/resume`)
      setCampaign(res.data)
      toast.success('Campaign resumed for remaining recipients')
    } catch (e) { toast.error('Resume failed: ' + (e.response?.data?.detail || e.message)) }
  }

  const openHistory = (id) => {
    if (expandedCampaign?.id === id) { setExpandedCampaign(null); return }
    api.get(`/bulk-email/campaigns/${id}`).then(r => setExpandedCampaign(r.data)).catch(() => {})
  }

  // ---------- derived ----------
  const composeDone = subject.trim().length > 0 && (
    mode === 'plain' ? plainBody.trim().length > 0
      : mode === 'designed' ? (sections.intro.trim() || sections.body.trim())
        : customHtml.trim().length > 0
  )
  const recipientsDone = selectedRecipients.length > 0
  const estHours = ready?.hourly_limit ? Math.ceil(selectedRecipients.length / Math.max(1, ready.hourly_limit)) : 0

  const fieldInputCls = "w-full bg-[#f5f0eb] border-[3px] border-black px-4 py-3 text-sm font-medium focus:shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] focus:translate-x-[-1px] focus:translate-y-[-1px] transition-all outline-none"

  if (ready === null) {
    return <p className="text-sm font-black uppercase tracking-wider text-gray-400 flex items-center gap-2"><i className="fa-solid fa-circle-notch fa-spin text-orange-500"></i>Checking Gmail connection...</p>
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-10">
      <div>
        <h2 className="text-2xl font-black uppercase tracking-wider text-gray-900" style={{ fontFamily: "'Bebas Neue', cursive" }}>
          <i className="fa-solid fa-paper-plane text-orange-500 mr-2"></i>Bulk Email
        </h2>
        <p className="text-xs font-bold text-gray-500 mt-1">Personalized emails to many people, sent through your own Gmail — one by one, with their details filled in.</p>
      </div>

      {/* Readiness */}
      <div className={`border-[4px] border-black px-5 py-4 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] flex items-center gap-4 flex-wrap ${ready.gmail_configured ? 'bg-emerald-50' : 'bg-red-50'}`}>
        <div className={`w-10 h-10 border-[3px] border-black flex items-center justify-center shrink-0 ${ready.gmail_configured ? 'bg-emerald-500' : 'bg-red-500'}`}>
          <i className={`fa-solid ${ready.gmail_configured ? 'fa-check' : 'fa-triangle-exclamation'} text-white`}></i>
        </div>
        <div className="flex-1 min-w-[220px]">
          <p className="text-sm font-black uppercase tracking-wider text-gray-900">
            {ready.gmail_configured ? `Gmail connected — ${ready.gmail_email}` : 'Gmail is not connected yet'}
          </p>
          <p className="text-[11px] font-bold text-gray-500 mt-0.5">
            {ready.gmail_configured
              ? `Sending budget: ${ready.daily_used}/${ready.daily_limit} today · ${ready.hourly_used}/${ready.hourly_limit} this hour${senderInfo.name ? ` · from ${senderInfo.name}` : ''}`
              : 'Add your Gmail address and its 16-character app password in Settings, then come back here.'}
          </p>
        </div>
        {!ready.gmail_configured && (
          <Link to="/settings" className="bg-orange-500 text-white border-[3px] border-black font-black text-xs uppercase tracking-wider px-4 py-2.5 shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] hover:shadow-none hover:translate-x-[1px] hover:translate-y-[1px] transition-all flex items-center gap-2">
            <i className="fa-solid fa-gear"></i> Open Settings
          </Link>
        )}
        <button type="button" onClick={loadReadiness} className="bg-white border-[3px] border-black text-gray-700 font-black text-[11px] uppercase tracking-wider px-3 py-2 hover:text-orange-600 flex items-center gap-1.5">
          <i className="fa-solid fa-rotate"></i> Refresh
        </button>
      </div>

      {/* Step 1: Recipients */}
      <StepCard num="1" title="Recipients" icon="fa-users" done={recipientsDone}>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 mb-5">
          <div
            onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => { e.preventDefault(); setDragOver(false); handleCsvFile(e.dataTransfer.files[0]) }}
            className={`border-[3px] border-dashed border-black p-4 text-center transition-all ${dragOver ? 'bg-orange-100' : 'bg-[#f5f0eb]'} flex flex-col items-center justify-center gap-1.5`}
          >
            <i className="fa-solid fa-file-csv text-2xl text-orange-500"></i>
            <p className="text-xs font-black uppercase tracking-wider text-gray-800">Drop a CSV file here</p>
            <p className="text-[11px] font-bold text-gray-400">Any column names — you match them next</p>
            <label className="mt-1 bg-white border-2 border-black text-[11px] font-black uppercase tracking-wider px-3 py-1.5 cursor-pointer hover:text-orange-600 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]">
              <i className="fa-solid fa-upload mr-1.5"></i>Choose file
              <input type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => handleCsvFile(e.target.files[0])} />
            </label>
          </div>
          <div className="border-[3px] border-black bg-[#f5f0eb] p-4">
            <p className="text-xs font-black uppercase tracking-wider text-gray-800 flex items-center gap-2 mb-2">
              <i className="fa-solid fa-paste text-orange-500"></i> Paste emails
            </p>
            <textarea
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder={"one email per line, or separated by commas\nsara@company.ma\nkarim@agency.com"}
              className={`${fieldInputCls} min-h-[74px] text-xs`}
            />
            <button type="button" onClick={importPaste} disabled={!pasteText.trim()}
              className="mt-2 bg-white border-2 border-black text-[11px] font-black uppercase tracking-wider px-3 py-1.5 hover:text-orange-600 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] disabled:opacity-50">
              <i className="fa-solid fa-plus mr-1.5"></i>Add pasted emails
            </button>
          </div>
          <div className="border-[3px] border-black bg-[#f5f0eb] p-4 flex flex-col items-start gap-2">
            <p className="text-xs font-black uppercase tracking-wider text-gray-800 flex items-center gap-2">
              <i className="fa-solid fa-users text-orange-500"></i> From my leads
            </p>
            <p className="text-[11px] font-bold text-gray-500 flex-1">Imports leads that already have a contact email, with their company, city and job title filled in.</p>
            <button type="button" onClick={importLeads} disabled={leadsImport.status === 'loading'}
              className="bg-white border-2 border-black text-[11px] font-black uppercase tracking-wider px-3 py-1.5 hover:text-orange-600 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] disabled:opacity-60 disabled:cursor-wait flex items-center gap-1.5">
              {leadsImport.status === 'loading'
                ? <><i className="fa-solid fa-circle-notch fa-spin text-orange-500"></i>Importing...</>
                : <><i className="fa-solid fa-download"></i>Import leads with emails</>}
            </button>
            {leadsImport.status === 'success' && (
              <p className="text-[11px] font-bold text-emerald-700 flex items-center gap-1.5">
                <i className="fa-solid fa-circle-check"></i>{leadsImport.message}
              </p>
            )}
            {leadsImport.status === 'error' && (
              <p className="text-[11px] font-bold text-red-600 flex items-start gap-1.5">
                <i className="fa-solid fa-triangle-exclamation mt-0.5 shrink-0"></i><span>{leadsImport.message}</span>
              </p>
            )}
          </div>
        </div>

        {pendingImport && (
          <div className="border-[3px] border-black bg-orange-50 p-4 mb-5 shadow-[3px_3px_0px_0px_rgba(0,0,0,1)]">
            <div className="flex items-center justify-between gap-3 flex-wrap mb-3">
              <p className="text-xs font-black uppercase tracking-wider text-gray-900 flex items-center gap-2">
                <i className="fa-solid fa-arrows-left-right text-orange-500"></i>
                Match columns — {pendingImport.filename} ({pendingImport.rows.length} rows)
              </p>
              <button type="button" onClick={() => setPendingImport(null)} className="text-gray-400 hover:text-red-500" title="Cancel import">
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>
            <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
              {pendingImport.headers.map((h) => {
                const colIdx = pendingImport.headers.indexOf(h)
                const missing = pendingImport.rows.filter(r => isMissingValue(r[colIdx])).length
                const mapped = mappings[h] || '__keep'
                const fallbackKey = mapped === '__keep' ? slugify(h) : mapped
                const showFallback = mapped !== 'email' && mapped !== '__ignore'
                return (
                <div key={h} className="flex flex-col lg:flex-row lg:items-center gap-2 bg-white border-2 border-black px-3 py-2">
                  <div className="flex-1 min-w-0">
                    <span className="text-xs font-black text-gray-900">{h}</span>
                    <span className="block text-[11px] font-bold text-gray-400 truncate">
                      e.g. {pendingImport.rows.slice(0, 3).map(r => r[colIdx] || '').filter(Boolean).join(' · ') || '(empty)'}
                    </span>
                    {missing > 0 && (
                      <span className="block text-[10px] font-bold text-orange-600">
                        <i className="fa-solid fa-triangle-exclamation mr-1"></i>Empty/null in {missing}/{pendingImport.rows.length} rows
                      </span>
                    )}
                  </div>
                  <i className="fa-solid fa-arrow-right text-orange-500 hidden lg:block"></i>
                  <select
                    value={mapped}
                    onChange={(e) => setMappings(prev => ({ ...prev, [h]: e.target.value }))}
                    className="bg-[#f5f0eb] border-2 border-black px-2.5 py-1.5 text-xs font-bold outline-none lg:w-52 shrink-0"
                  >
                    <option value="email">Email (required)</option>
                    {RECIPIENT_VAR_OPTIONS.filter(o => o.value !== 'email').map(o => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                    {customVars.map(v => (
                      <option key={v.key} value={v.key}>{v.label || v.key} (my variable)</option>
                    ))}
                    <option value="__keep">Keep as variable {`{{${slugify(h)}}}`}</option>
                    <option value="__ignore">Ignore column</option>
                  </select>
                  {showFallback && (
                    <div className="shrink-0 lg:w-52">
                      <input
                        type="text"
                        value={fallbacks[fallbackKey] || ''}
                        onChange={(e) => updateFallback(fallbackKey, e.target.value)}
                        placeholder={`If empty use: ${(SMART_FALLBACKS[language] || {})[fallbackKey] || customVars.find(v => v.key === fallbackKey)?.default_value || 'leave blank'}`}
                        className="w-full bg-white border-2 border-dashed border-gray-400 px-2.5 py-1.5 text-xs font-bold outline-none focus:border-orange-500"
                        title={`Fallback for ${fallbackKey} when the cell is empty or null-like`}
                      />
                    </div>
                  )}
                </div>
                )
              })}
            </div>
            <div className="flex items-center justify-between gap-3 mt-3 flex-wrap">
              <p className="text-[11px] font-bold text-gray-500">
                <i className="fa-solid fa-circle-info text-orange-500 mr-1"></i>
                Exactly one column must be the email. Unmatched columns stay available as variables.
              </p>
              <button type="button" onClick={applyMapping}
                className="bg-orange-500 text-white border-[3px] border-black text-[11px] font-black uppercase tracking-wider px-4 py-2 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:shadow-none hover:translate-x-[1px] hover:translate-y-[1px] transition-all">
                <i className="fa-solid fa-check mr-1.5"></i>Import recipients
              </button>
            </div>
          </div>
        )}

        {groups.length === 0 ? (
          <p className="text-center text-sm font-bold text-gray-400 py-6">
            <i className="fa-solid fa-users text-2xl text-gray-300 block mb-2"></i>
            No recipients yet — upload a CSV, paste emails, or import from your leads above.
          </p>
        ) : (
          <>
            <RecipientGroups
              groups={groups}
              onToggleRecipient={toggleRecipient}
              onToggleGroup={toggleGroup}
              onRemoveRecipient={removeRecipient}
              onRemoveGroup={removeGroup}
            />
            <div className="flex items-center justify-between gap-3 mt-3 flex-wrap">
              <p className="text-[11px] font-bold text-gray-500">
                {selectedRecipients.length} selected
                {invalidCount > 0 && <> · {invalidCount} invalid</>}
                {duplicateCount > 0 && <> · {duplicateCount} duplicate{duplicateCount === 1 ? '' : 's'} skipped</>}
              </p>
              <div className="flex gap-2">
                <button type="button" onClick={() => setGroups(prev => normalizeGroups(prev.map(g => ({ ...g, recipients: g.recipients.map(r => ({ ...r, selected: r.valid && !r.duplicate })) }))))}
                  className="bg-white border-2 border-black text-[11px] font-black uppercase tracking-wider px-3 py-1.5 hover:text-orange-600">
                  <i className="fa-solid fa-check-double mr-1.5"></i>Select all valid
                </button>
                <button type="button" onClick={() => setGroups(prev => prev.map(g => ({ ...g, recipients: g.recipients.map(r => ({ ...r, selected: false })) })))}
                  className="bg-white border-2 border-black text-[11px] font-black uppercase tracking-wider px-3 py-1.5 hover:text-red-500">
                  <i className="fa-solid fa-ban mr-1.5"></i>Clear selection
                </button>
              </div>
            </div>
          </>
        )}

        <div className="mt-5 border-[3px] border-black bg-[#f5f0eb] p-4">
          <div className="flex items-center justify-between gap-3 flex-wrap mb-3">
            <p className="text-xs font-black uppercase tracking-wider text-gray-900 flex items-center gap-2">
              <i className="fa-solid fa-reply text-orange-500"></i>
              Variable defaults
              <span className="normal-case font-bold text-gray-400 tracking-normal">— used when a row's value is empty or null-like (empty, “null”, “-”, “_”, “n/a”…)</span>
            </p>
            <button
              type="button"
              onClick={() => {
                let appliedTotal = 0
                setGroups(prev => normalizeGroups(prev.map(g => ({
                  ...g,
                  recipients: g.recipients.map(r => {
                    const n = normalizeVars(r.vars)
                    appliedTotal += n.fallbackKeys.filter(k => !r.fallbackKeys?.includes(k)).length
                    return { ...r, vars: n.vars, fallbackKeys: n.fallbackKeys }
                  }),
                }))))
                toast.success('Defaults applied to current recipients')
              }}
              className="bg-white border-2 border-black text-[11px] font-black uppercase tracking-wider px-3 py-1.5 hover:text-orange-600 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]"
            >
              <i className="fa-solid fa-wand-magic-sparkles mr-1.5"></i>Apply to current recipients
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-2.5">
            {[...RECIPIENT_VAR_OPTIONS.filter(o => o.value !== 'email'), ...customVars.map(v => ({ value: v.key, label: v.label || v.key }))].map(o => (
              <label key={o.value} className="flex items-center gap-2 min-w-0">
                <span className="bg-white border-2 border-black px-1.5 py-0.5 text-[11px] font-black text-orange-600 whitespace-nowrap shrink-0">{`{{${o.value}}}`}</span>
                <input
                  type="text"
                  value={fallbacks[o.value] || ''}
                  onChange={(e) => updateFallback(o.value, e.target.value)}
                  placeholder={(SMART_FALLBACKS[language] || {})[o.value] || customVars.find(v => v.key === o.value)?.default_value || 'leave empty'}
                  className="flex-1 min-w-0 bg-white border-2 border-dashed border-gray-400 px-2.5 py-1.5 text-xs font-bold outline-none focus:border-orange-500"
                />
              </label>
            ))}
          </div>
          <p className="text-[11px] font-bold text-gray-400 mt-2.5">
            <i className="fa-solid fa-circle-info text-orange-500 mr-1"></i>
            Saved automatically. Applies at import time — use “Apply to current recipients” after changing a default.
          </p>
        </div>
      </StepCard>

      {/* Step 2: Compose */}
      <StepCard
        num="2" title="Write your email" icon="fa-pen-to-square" done={composeDone}
        locked={!recipientsDone} lockNote="Select at least one recipient above first."
        right={(
          <div className="flex items-center gap-1.5" title="Language the AI writes in (remembered)">
            <i className="fa-solid fa-language text-orange-500"></i>
            {DOC_LANGUAGES.map(l => (
              <button key={l.code} type="button" onClick={() => selectLanguage(l.code)}
                className={`text-[10px] font-black tracking-wider px-2.5 py-1.5 border-2 border-black transition-all ${language === l.code ? 'bg-orange-500 text-white shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]' : 'bg-white text-gray-600 hover:text-orange-600'}`}>
                {l.label}
              </button>
            ))}
          </div>
        )}
      >
        <div className="flex flex-wrap gap-2 mb-4">
          {[
            { id: 'plain', label: 'Plain text', icon: 'fa-align-left' },
            { id: 'designed', label: 'Designed', icon: 'fa-paintbrush' },
            { id: 'html', label: 'My own HTML', icon: 'fa-code' },
          ].map(m => (
            <button key={m.id} type="button" onClick={() => selectMode(m.id)}
              className={`flex items-center gap-2 px-4 py-2.5 border-[3px] border-black text-xs font-black uppercase tracking-wider transition-all ${mode === m.id ? 'bg-orange-500 text-white shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] -translate-x-[1px] -translate-y-[1px]' : 'bg-white text-gray-700 hover:shadow-[3px_3px_0px_0px_rgba(0,0,0,1)]'}`}>
              <i className={`fa-solid ${m.icon}`}></i>{m.label}
            </button>
          ))}
          <button type="button" onClick={() => setAiOpen(o => !o)}
            className={`ml-auto flex items-center gap-2 px-4 py-2.5 border-[3px] border-black text-xs font-black uppercase tracking-wider transition-all ${aiOpen ? 'bg-black text-orange-400' : 'bg-white text-gray-700 hover:text-orange-600 shadow-[3px_3px_0px_0px_rgba(0,0,0,1)]'}`}>
            <i className="fa-solid fa-wand-magic-sparkles"></i> Write with AI
          </button>
        </div>

        {aiOpen && (
          <div className="border-[3px] border-black bg-orange-50 p-4 mb-4 shadow-[3px_3px_0px_0px_rgba(0,0,0,1)]">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-gray-500 mb-1.5">Purpose</label>
                <select value={aiPurpose} onChange={(e) => setAiPurpose(e.target.value)} className="w-full bg-white border-2 border-black px-2.5 py-2 text-xs font-bold outline-none">
                  {['Internship application', 'Job application', 'Service introduction', 'Follow-up'].map(p => <option key={p}>{p}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-gray-500 mb-1.5">Tone</label>
                <select value={aiTone} onChange={(e) => setAiTone(e.target.value)} className="w-full bg-white border-2 border-black px-2.5 py-2 text-xs font-bold outline-none">
                  {['Professional', 'Friendly', 'Direct', 'Formal'].map(t => <option key={t}>{t}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-gray-500 mb-1.5">Anything specific? (optional)</label>
                <input type="text" value={aiExtra} onChange={(e) => setAiExtra(e.target.value)} placeholder="e.g. mention my OCP internship" className="w-full bg-white border-2 border-black px-2.5 py-2 text-xs font-medium outline-none" />
              </div>
            </div>
            <div className="flex items-center gap-3 mt-3 flex-wrap">
              <button type="button" onClick={generateWithAi} disabled={aiLoading}
                className="bg-orange-500 text-white border-[3px] border-black text-[11px] font-black uppercase tracking-wider px-4 py-2 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:shadow-none hover:translate-x-[1px] hover:translate-y-[1px] transition-all disabled:opacity-50 flex items-center gap-2">
                {aiLoading ? <><i className="fa-solid fa-circle-notch fa-spin"></i> Writing...</> : <><i className="fa-solid fa-robot"></i> Generate draft</>}
              </button>
              <span className="text-[11px] font-bold text-gray-500">Uses your profile + your variable tags exactly as written. You review before anything is sent.</span>
            </div>
            {pendingAi && (
              <div className="mt-3 bg-white border-2 border-black px-3.5 py-3 flex items-center justify-between gap-3 flex-wrap">
                <p className="text-xs font-bold text-gray-700 flex items-center gap-2 min-w-0">
                  <i className="fa-solid fa-wand-magic-sparkles text-orange-500 shrink-0"></i>
                  <span className="truncate">AI draft ready — “{pendingAi.subject}”</span>
                </p>
                <span className="flex gap-2 shrink-0">
                  <button type="button" onClick={applyAi} className="bg-orange-500 text-white border-2 border-black text-[11px] font-black uppercase tracking-wider px-3 py-1.5 hover:bg-orange-600">
                    <i className="fa-solid fa-check mr-1.5"></i>Use this draft
                  </button>
                  <button type="button" onClick={() => setPendingAi(null)} className="bg-white border-2 border-black text-gray-600 text-[11px] font-black uppercase tracking-wider px-3 py-1.5 hover:text-red-500">
                    Discard
                  </button>
                </span>
              </div>
            )}
          </div>
        )}

        <div className="relative" data-caret-wrap="compose">
          <VariableInserter
            groups={inserterGroups}
            customVars={customVars}
            onInsert={insertToken}
            onAddCustom={addCustomVar}
            onDeleteCustom={deleteCustomVar}
            caretPos={caretPos.wrapId === 'compose' ? caretPos : null}
          />
          <div className="space-y-4 pr-2">
            <div>
              <label className="block text-[10px] font-black uppercase tracking-widest text-gray-500 mb-1.5">Subject line</label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                {...caretProps('subject')}
                ref={registerRef('subject')}
                placeholder="e.g. Candidature {{field}} — {{sender_name}}"
                className={fieldInputCls}
              />
              {subject.trim() && (
                <p className="text-[11px] font-bold text-gray-400 mt-1.5 truncate">
                  <i className="fa-solid fa-eye text-orange-500 mr-1"></i>Preview: {subjectPreview || subject}
                </p>
              )}
            </div>

            {mode === 'plain' && (
              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-gray-500 mb-1.5">Email text</label>
                <textarea
                  value={plainBody}
                  onChange={(e) => setPlainBody(e.target.value)}
                  {...caretProps('plainBody')}
                  ref={registerRef('plainBody')}
                  placeholder={"Bonjour {{person_name}},\n\nVotre texte ici... utilisez le bouton + pour insérer des variables."}
                  className={`${fieldInputCls} min-h-[220px]`}
                />
              </div>
            )}

            {mode === 'designed' && (
              <div className="space-y-4">
                <div>
                  <label className="block text-[10px] font-black uppercase tracking-widest text-gray-500 mb-1.5">Opening line</label>
                  <input type="text" value={sections.intro} onChange={(e) => setSections(s => ({ ...s, intro: e.target.value }))}
                    {...caretProps('intro')} ref={registerRef('intro')}
                    placeholder="Bonjour {{person_name}}," className={fieldInputCls} />
                </div>
                <div>
                  <label className="block text-[10px] font-black uppercase tracking-widest text-gray-500 mb-1.5">Body — blank line between paragraphs</label>
                  <textarea value={sections.body} onChange={(e) => setSections(s => ({ ...s, body: e.target.value }))}
                    {...caretProps('body')} ref={registerRef('body')}
                    placeholder="Votre texte ici..." className={`${fieldInputCls} min-h-[170px]`} />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[10px] font-black uppercase tracking-widest text-gray-500 mb-1.5">Button text</label>
                    <input type="text" value={sections.cta_text} onChange={(e) => setSections(s => ({ ...s, cta_text: e.target.value }))}
                      {...caretProps('cta_text')} ref={registerRef('cta_text')}
                      placeholder="Voir mon profil" className={fieldInputCls} />
                  </div>
                  <div>
                    <label className="block text-[10px] font-black uppercase tracking-widest text-gray-500 mb-1.5">Button link (variable or URL)</label>
                    <input type="text" value={sections.cta_link} onChange={(e) => setSections(s => ({ ...s, cta_link: e.target.value }))}
                      {...caretProps('cta_link')} ref={registerRef('cta_link')}
                      placeholder="{{portfolio_url}}" className={fieldInputCls} />
                  </div>
                </div>
              </div>
            )}

            {mode === 'html' && (
              <p className="text-xs font-bold text-gray-500 flex items-center gap-2 bg-[#f5f0eb] border-2 border-black px-3.5 py-2.5">
                <i className="fa-solid fa-circle-info text-orange-500"></i>
                Your HTML editor and live preview are in Step 3 (Design). The subject above still applies, and a plain-text version is built automatically from your HTML.
              </p>
            )}
          </div>
        </div>

        {/* Attachments */}
        <div className="mt-5 border-t-[3px] border-black pt-4">
          <div className="flex items-center justify-between gap-3 flex-wrap mb-2.5">
            <p className="text-[11px] font-black uppercase tracking-widest text-gray-800 flex items-center gap-2">
              <i className="fa-solid fa-paperclip text-orange-500"></i>
              Attachments
              <span className="normal-case font-bold text-gray-400 tracking-normal">— sent with every email (e.g. your CV)</span>
              {attachments.length > 0 && (
                <span className="bg-orange-500 text-white px-1.5 py-0.5 text-[9px]">{attachments.length} file{attachments.length === 1 ? '' : 's'}</span>
              )}
            </p>
            <label className="bg-white border-2 border-black text-[11px] font-black uppercase tracking-wider px-3 py-1.5 hover:text-orange-600 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] cursor-pointer flex items-center gap-1.5">
              <i className="fa-solid fa-plus"></i>Add files
              <input
                ref={attachInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={(e) => { addAttachments(e.target.files); e.target.value = '' }}
              />
            </label>
          </div>
          {attachments.length === 0 ? (
            <p className="text-[11px] font-bold text-gray-400">
              No attachments yet. PDFs, Word documents and images work — up to 10 files, 8 MB each, 20 MB total.
            </p>
          ) : (
            <div className="space-y-1.5">
              {attachments.map(a => (
                <div key={a.id} className="flex items-center gap-2.5 bg-[#f5f0eb] border-2 border-black px-3 py-2">
                  <span className="w-8 h-8 bg-white border-2 border-black flex items-center justify-center shrink-0">
                    <i className={`fa-solid ${attachmentIcon(a.name, a.type)} text-orange-500`}></i>
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-xs font-bold text-gray-900 truncate">{a.name}</span>
                    <span className="block text-[10px] font-bold text-gray-400">{formatSize(a.size)}{a.type ? ` · ${a.type}` : ''}</span>
                  </span>
                  <button type="button" onClick={() => removeAttachment(a.id)}
                    className="text-gray-400 hover:text-red-500 px-1.5 py-1 shrink-0" title="Remove attachment">
                    <i className="fa-solid fa-xmark"></i>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </StepCard>

      {/* Step 3: Design */}
      <StepCard num="3" title="Design" icon="fa-paintbrush" done={mode !== 'designed' && mode !== 'html'} locked={mode === 'plain'} lockNote="Switch the email type above to “Designed” or “My own HTML” to style it here.">
        {mode === 'designed' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex gap-2">
                <button type="button" onClick={() => selectTier('basic')}
                  className={`flex items-center gap-2 px-4 py-2.5 border-[3px] border-black text-xs font-black uppercase tracking-wider transition-all ${presetTier === 'basic' ? 'bg-orange-500 text-white shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] -translate-x-[1px] -translate-y-[1px]' : 'bg-white text-gray-700 hover:shadow-[3px_3px_0px_0px_rgba(0,0,0,1)]'}`}>
                  <i className="fa-solid fa-layer-group"></i>Basic
                </button>
                <button type="button" onClick={() => selectTier('larper')}
                  className={`flex items-center gap-2 px-4 py-2.5 border-[3px] border-black text-xs font-black uppercase tracking-wider transition-all ${presetTier === 'larper' ? 'bg-black text-orange-400 shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] -translate-x-[1px] -translate-y-[1px]' : 'bg-white text-gray-700 hover:shadow-[3px_3px_0px_0px_rgba(0,0,0,1)]'}`}>
                  <i className="fa-solid fa-fire"></i>Larper
                </button>
              </div>
              <p className="text-[11px] font-bold text-gray-400">
                {presetTier === 'basic'
                  ? 'Clean colored emails — simple, safe, fast to scan. Your Basic presets are all still here.'
                  : 'Portfolio-style spectacle — hero name, stats, skill pills and highlight cards. Same text fields, bigger stage. Your choice is remembered.'}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-gray-500 mb-2">
                {presetTier === 'larper' ? 'Larper look — picking one applies its layout; every color, spacing and section stays editable below' : 'Preset look — picking one applies its colors and starter text style; every bit stays editable'}
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2.5">
                {(presetTier === 'larper' ? LARPER_PRESETS : BULK_EMAIL_PRESETS).map(p => (
                  <button key={p.id} type="button" onClick={() => applyPreset(p, !sections.intro && !sections.body)}
                    className={`text-left border-[3px] border-black p-3 transition-all ${presetId === p.id ? 'bg-orange-50 shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] -translate-x-[1px] -translate-y-[1px]' : 'bg-white shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:shadow-[3px_3px_0px_0px_rgba(0,0,0,1)]'}`}>
                    {presetTier === 'larper' ? (
                      <div className="h-16 border-2 border-black mb-2 relative overflow-hidden" style={{ background: p.defaults.bg }}>
                        <div className="absolute inset-x-0 top-0 h-9 px-2 flex items-center" style={{ background: p.defaults.primary }}>
                          <span className="text-white text-[10px] font-black uppercase tracking-wide truncate">Your Name</span>
                          <span className="ml-auto w-5 h-5 shrink-0" style={{ background: p.defaults.accent }}></span>
                        </div>
                        <div className="absolute left-2 top-11 h-1.5 w-16" style={{ background: p.defaults.accent }}></div>
                        <div className="absolute left-2 top-[52px] h-1.5 w-24 bg-gray-300"></div>
                        <div className="absolute left-2 top-[60px] h-1.5 w-12 bg-gray-200"></div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 mb-1.5">
                        <span className="w-7 h-7 border-2 border-black flex items-center justify-center shrink-0" style={{ background: p.defaults.primary }}>
                          <i className={`fa-solid ${p.icon} text-white text-[11px]`}></i>
                        </span>
                        <span className="text-xs font-black text-gray-900 leading-tight">{p.name}</span>
                        {presetId === p.id && <i className="fa-solid fa-check text-orange-500 ml-auto"></i>}
                      </div>
                    )}
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-black text-gray-900 leading-tight">{p.name}</span>
                      {presetId === p.id && <i className="fa-solid fa-check text-orange-500 ml-auto"></i>}
                    </div>
                    <p className="text-[10px] font-bold text-gray-400 leading-tight mt-0.5">{p.industry}</p>
                    <div className="flex gap-1 mt-2">
                      {[p.defaults.primary, p.defaults.accent, p.defaults.bg].map((c, i) => (
                        <span key={i} className="w-4 h-4 border-2 border-black" style={{ background: c }}></span>
                      ))}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {renderMyPresets()}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-4">
                <div className="grid grid-cols-3 gap-3">
                  {[
                    { key: 'primary', label: 'Main color' },
                    { key: 'accent', label: 'Accent' },
                    { key: 'bg', label: 'Background' },
                  ].map(c => (
                    <div key={c.key}>
                      <label className="block text-[10px] font-black uppercase tracking-widest text-gray-500 mb-1.5">{c.label}</label>
                      <div className="flex items-center gap-2 bg-[#f5f0eb] border-[3px] border-black px-2 py-1.5">
                        <input type="color" value={design[c.key]} onChange={(e) => setDesign(d => ({ ...d, [c.key]: e.target.value }))}
                          className="w-8 h-8 bg-transparent cursor-pointer shrink-0" />
                        <input type="text" value={design[c.key]} onChange={(e) => setDesign(d => ({ ...d, [c.key]: e.target.value }))}
                          className="flex-1 min-w-0 bg-transparent text-xs font-bold outline-none uppercase" />
                      </div>
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[10px] font-black uppercase tracking-widest text-gray-500 mb-1.5">Spacing</label>
                    <div className="flex gap-1.5 flex-wrap">
                      {SPACING_OPTIONS.map(o => (
                        <button key={o.id} type="button" onClick={() => setDesign(d => ({ ...d, spacing: o.id }))}
                          className={`text-[11px] font-black uppercase tracking-wider px-2.5 py-1.5 border-2 border-black ${design.spacing === o.id ? 'bg-orange-500 text-white' : 'bg-white text-gray-600'}`}>{o.label}</button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10px] font-black uppercase tracking-widest text-gray-500 mb-1.5">Header style</label>
                    <div className="flex gap-1.5 flex-wrap">
                      {HEADER_STYLES.map(o => (
                        <button key={o.id} type="button" onClick={() => setDesign(d => ({ ...d, headerStyle: o.id }))}
                          className={`text-[11px] font-black uppercase tracking-wider px-2.5 py-1.5 border-2 border-black ${design.headerStyle === o.id ? 'bg-orange-500 text-white' : 'bg-white text-gray-600'}`}>{o.label}</button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10px] font-black uppercase tracking-widest text-gray-500 mb-1.5">Button style</label>
                    <div className="flex gap-1.5 flex-wrap">
                      {BUTTON_STYLES.map(o => (
                        <button key={o.id} type="button" onClick={() => setDesign(d => ({ ...d, buttonStyle: o.id }))}
                          className={`text-[11px] font-black uppercase tracking-wider px-2.5 py-1.5 border-2 border-black ${design.buttonStyle === o.id ? 'bg-orange-500 text-white' : 'bg-white text-gray-600'}`}>{o.label}</button>
                      ))}
                    </div>
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] font-black uppercase tracking-widest text-gray-500 mb-1.5">Sections</label>
                  <div className="flex gap-2 flex-wrap">
                    {[
                      { key: 'showHeader', label: 'Header with your name', icon: 'fa-heading' },
                      { key: 'showCta', label: 'Button', icon: 'fa-arrow-pointer' },
                      { key: 'showFooter', label: 'Footer signature', icon: 'fa-signature' },
                    ].map(s => (
                      <button key={s.key} type="button" onClick={() => setDesign(d => ({ ...d, [s.key]: !d[s.key] }))}
                        className={`flex items-center gap-2 text-[11px] font-black uppercase tracking-wider px-3 py-2 border-2 border-black transition-all ${design[s.key] ? 'bg-orange-500 text-white shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]' : 'bg-white text-gray-500'}`}>
                        <i className={`fa-solid ${design[s.key] ? 'fa-check' : s.icon}`}></i>{s.label}
                      </button>
                    ))}
                  </div>
                </div>
                {isLarper && (
                  <div className="border-[3px] border-black bg-orange-50 p-3.5 space-y-3">
                    <p className="text-[10px] font-black uppercase tracking-widest text-gray-800 flex items-center gap-2">
                      <i className="fa-solid fa-fire text-orange-500"></i> Larper extras — hero elements (leave empty to hide)
                    </p>
                    <div>
                      <label className="block text-[10px] font-black uppercase tracking-widest text-gray-500 mb-1">Headline under your name</label>
                      <input type="text" value={sections.headline || ''} onChange={(e) => setSections(s => ({ ...s, headline: e.target.value }))}
                        {...caretProps('headline')} ref={registerRef('headline')}
                        placeholder="{{field}} · {{company_name}}" className={fieldInputCls} />
                    </div>
                    <div>
                      <label className="block text-[10px] font-black uppercase tracking-widest text-gray-500 mb-1.5">Big numbers (value + label)</label>
                      <div className="space-y-1.5">
                        {(sections.stats || []).map((st, i) => (
                          <div key={i} className="flex gap-2">
                            <input type="text" value={st.value} placeholder="20+" onChange={(e) => setSections(s => ({ ...s, stats: s.stats.map((x, j) => j === i ? { ...x, value: e.target.value } : x) }))}
                              className="w-24 bg-white border-2 border-black px-2.5 py-1.5 text-xs font-black outline-none text-center" />
                            <input type="text" value={st.label} placeholder="projets livrés" onChange={(e) => setSections(s => ({ ...s, stats: s.stats.map((x, j) => j === i ? { ...x, label: e.target.value } : x) }))}
                              className="flex-1 min-w-0 bg-white border-2 border-black px-2.5 py-1.5 text-xs font-medium outline-none" />
                          </div>
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className="block text-[10px] font-black uppercase tracking-widest text-gray-500 mb-1">Skill pills (comma separated)</label>
                      <input type="text" value={sections.skills || ''} onChange={(e) => setSections(s => ({ ...s, skills: e.target.value }))}
                        {...caretProps('skills')} ref={registerRef('skills')}
                        placeholder="Cisco, OSPF, Python, Wireshark" className={fieldInputCls} />
                    </div>
                    <div>
                      <label className="block text-[10px] font-black uppercase tracking-widest text-gray-500 mb-1">Highlight card (your strongest proof)</label>
                      <input type="text" value={sections.highlight_title || ''} onChange={(e) => setSections(s => ({ ...s, highlight_title: e.target.value }))}
                        {...caretProps('highlight_title')} ref={registerRef('highlight_title')}
                        placeholder="Title e.g. Pipeline d'automatisation réseau — OCP Group" className={`${fieldInputCls} mb-2`} />
                      <textarea value={sections.highlight_text || ''} onChange={(e) => setSections(s => ({ ...s, highlight_text: e.target.value }))}
                        {...caretProps('highlight_text')} ref={registerRef('highlight_text')}
                        placeholder="One or two lines with the real result (numbers from your experience only)..."
                        className={`${fieldInputCls} min-h-[64px]`} />
                    </div>
                  </div>
                )}
                <p className="text-[11px] font-bold text-gray-400 flex items-center gap-2">
                  <i className="fa-solid fa-lightbulb text-orange-500"></i>
                  The preview below uses {sampleRecipient ? `“${sampleRecipient.email}”` : 'sample values'} so you see exactly what they receive. Switching presets never deletes your written text.
                </p>
              </div>
              <div>
                <p className="text-[10px] font-black uppercase tracking-widest text-gray-500 mb-1.5 flex items-center gap-2">
                  <i className="fa-solid fa-eye text-orange-500"></i>Live preview
                </p>
                <iframe title="Email preview" sandbox="" srcDoc={designedPreviewHtml} className="w-full h-[520px] border-[3px] border-black bg-white" />
              </div>
            </div>
          </div>
        )}

        {mode === 'html' && (
          <div className="space-y-4">
            <div className="relative" data-caret-wrap="html">
              <VariableInserter
                groups={inserterGroups}
                customVars={customVars}
                onInsert={insertToken}
                onAddCustom={addCustomVar}
                onDeleteCustom={deleteCustomVar}
                caretPos={caretPos.wrapId === 'html' ? caretPos : null}
              />
              <label className="block text-[10px] font-black uppercase tracking-widest text-gray-500 mb-1.5">Your HTML email code</label>
              <textarea
                value={customHtml}
                onChange={(e) => setCustomHtml(e.target.value)}
                {...caretProps('customHtml')}
                ref={registerRef('customHtml')}
                spellCheck={false}
                placeholder={'<table ...>votre email HTML avec {{company_name}}...</table>'}
                className="w-full bg-[#111827] text-emerald-200 border-[3px] border-black px-4 py-3 text-xs font-mono min-h-[280px] outline-none placeholder:text-emerald-200/40"
              />
            </div>
            <p className="text-[11px] font-bold text-gray-500 flex items-center gap-2">
              <i className="fa-solid fa-triangle-exclamation text-orange-500"></i>
              Sent exactly as written (variables filled in per recipient). A plain-text version is built automatically from your HTML — check the preview.
            </p>
            <div className="border-[3px] border-black bg-[#f5f0eb] px-3.5 py-3 flex flex-col sm:flex-row sm:items-center gap-2.5">
              <i className="fa-solid fa-floppy-disk text-orange-500 text-base shrink-0"></i>
              <input
                type="text"
                value={customPresetName}
                onChange={(e) => setCustomPresetName(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); saveCustomPresetFromHtml() } }}
                placeholder="Name this design — e.g. Mon design resto"
                className="flex-1 min-w-0 bg-white border-2 border-black px-3 py-2 text-xs font-bold outline-none"
              />
              <button
                type="button"
                onClick={saveCustomPresetFromHtml}
                disabled={!customHtml.trim() || !customPresetName.trim()}
                className="bg-orange-500 text-white border-2 border-black text-[11px] font-black uppercase tracking-wider px-4 py-2 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:shadow-none hover:translate-x-[1px] hover:translate-y-[1px] transition-all disabled:opacity-50 shrink-0 flex items-center gap-1.5"
              >
                <i className="fa-solid fa-bookmark"></i>Save as preset
              </button>
            </div>
            <p className="text-[11px] font-bold text-gray-400 -mt-1">
              <i className="fa-solid fa-palette text-orange-500 mr-1"></i>
              Main and accent colors are extracted automatically from your HTML. Saved presets appear below and stay available for your next campaigns.
            </p>
            {renderMyPresets()}
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-gray-500 mb-1.5 flex items-center gap-2">
                <i className="fa-solid fa-eye text-orange-500"></i>Live preview {sampleRecipient && <>— as {sampleRecipient.email} will see it</>}
              </p>
              <iframe title="Custom HTML preview" sandbox="" srcDoc={customPreviewHtml} className="w-full h-[520px] border-[3px] border-black bg-white" />
            </div>
          </div>
        )}
      </StepCard>

      {/* Step 4: Test */}
      <StepCard num="4" title="Test send" icon="fa-flask" done={testSent} locked={!composeDone} lockNote="Write your email first (step 2), then test it on yourself.">
        <div className="flex flex-col sm:flex-row gap-3 sm:items-end">
          <div className="flex-1">
            <label className="block text-[10px] font-black uppercase tracking-widest text-gray-500 mb-1.5">Send the test to</label>
            <input type="email" value={testTo} onChange={(e) => { setTestTo(e.target.value); setTestSent(false) }}
              placeholder="your@email.com" className={fieldInputCls} />
          </div>
          <button type="button" onClick={handleTestSend} disabled={testSending || !testTo.trim()}
            className="bg-white border-[3px] border-black text-gray-800 text-xs font-black uppercase tracking-wider px-5 py-3 shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] hover:shadow-none hover:translate-x-[1px] hover:translate-y-[1px] transition-all disabled:opacity-50 flex items-center gap-2 shrink-0">
            {testSending ? <><i className="fa-solid fa-circle-notch fa-spin text-orange-500"></i>Sending...</> : <><i className="fa-solid fa-paper-plane text-orange-500"></i>Send test email</>}
          </button>
        </div>
        <p className="text-[11px] font-bold text-gray-400 mt-2.5">
          Uses {sampleRecipient ? <span className="text-gray-700">{sampleRecipient.email}'s details</span> : 'sample details'} so variable mistakes show up in your own inbox, not theirs.
          {testSent && <span className="text-emerald-600 ml-2"><i className="fa-solid fa-check mr-1"></i>Test received — check your inbox, then continue.</span>}
        </p>
        {!testSent && (
          <label className="flex items-center gap-2.5 mt-3 cursor-pointer text-xs font-bold text-gray-600">
            <input type="checkbox" checked={skipTest} onChange={(e) => setSkipTest(e.target.checked)} className="w-4 h-4 accent-orange-500" />
            Skip the test (not recommended)
          </label>
        )}
      </StepCard>

      {/* Step 5: Review & send */}
      <StepCard num="5" title="Review & send" icon="fa-list-check" done={campaign && campaign.status === 'done'} locked={!recipientsDone || !composeDone} lockNote="Select recipients and finish your email first.">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
          {[
            { label: 'Will receive', value: selectedRecipients.length, icon: 'fa-users' },
            { label: 'Skipped (invalid/duplicate)', value: invalidCount + duplicateCount, icon: 'fa-ban' },
            { label: 'Format', value: mode === 'plain' ? 'Plain text' : mode === 'designed' ? preset.name : 'Custom HTML', icon: mode === 'plain' ? 'fa-align-left' : 'fa-paintbrush' },
            { label: 'Estimated time', value: estHours > 0 ? `~${estHours}h at your Gmail limit` : '—', icon: 'fa-clock' },
          ].map((s) => (
            <div key={s.label} className="border-[3px] border-black bg-[#f5f0eb] px-4 py-3">
              <p className="text-[10px] font-black uppercase tracking-widest text-gray-500 flex items-center gap-1.5"><i className={`fa-solid ${s.icon} text-orange-500`}></i>{s.label}</p>
              <p className="text-lg font-black text-gray-900 mt-1 truncate">{s.value}</p>
            </div>
          ))}
        </div>
        <div className="border-2 border-black bg-[#f5f0eb] px-4 py-3 mb-4">
          <p className="text-[11px] font-bold text-gray-600 truncate"><span className="font-black text-gray-800">Subject preview:</span> {subjectPreview || '(empty)'}</p>
          <p className="text-[11px] font-bold text-gray-500 truncate mt-1"><span className="font-black text-gray-800">First recipient:</span> {sampleValues.email || '—'} · {sampleValues.company_name || sampleValues.person_name || 'no company/person data'}</p>
          {attachments.length > 0 && (
            <p className="text-[11px] font-bold text-gray-600 truncate mt-1">
              <i className="fa-solid fa-paperclip text-orange-500 mr-1.5"></i>
              {attachments.length} attachment{attachments.length === 1 ? '' : 's'}: {attachments.map(a => `${a.name} (${formatSize(a.size)})`).join(' · ')}
            </p>
          )}
        </div>
        <div className="flex flex-col sm:flex-row gap-3 sm:items-end">
          <div className="flex-1">
            <label className="block text-[10px] font-black uppercase tracking-widest text-gray-500 mb-1.5">Campaign name (optional)</label>
            <input type="text" value={campaignName} onChange={(e) => setCampaignName(e.target.value)}
              placeholder="e.g. PFE Telecom — December batch" className={fieldInputCls} />
          </div>
          <label className="flex items-center gap-2.5 cursor-pointer text-xs font-bold text-gray-700 pb-2">
            <input type="checkbox" checked={confirmSend} onChange={(e) => setConfirmSend(e.target.checked)} className="w-4 h-4 accent-orange-500" />
            I checked the test email (or chose to skip it)
          </label>
          <button type="button" onClick={handleSend}
            disabled={!confirmSend || (!testSent && !skipTest) || selectedRecipients.length === 0}
            className="bg-orange-500 text-white border-[3px] border-black text-xs font-black uppercase tracking-wider px-6 py-3.5 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:shadow-none hover:translate-x-[1px] hover:translate-y-[1px] transition-all disabled:opacity-50 flex items-center gap-2 shrink-0">
            <i className="fa-solid fa-paper-plane"></i> Send to {selectedRecipients.length} people
          </button>
        </div>

        {campaign && (
          <div className="mt-5 border-[3px] border-black bg-[#f5f0eb] p-4">
            <div className="flex items-center justify-between gap-3 flex-wrap mb-2">
              <p className="text-xs font-black uppercase tracking-wider text-gray-900 flex items-center gap-2">
                <i className="fa-solid fa-tower-broadcast text-orange-500"></i>
                {campaign.name || 'Campaign'} — <span className="text-orange-600">{campaign.status}</span>
              </p>
              <span className="flex gap-2">
                {['queued', 'sending'].includes(campaign.status) && (
                  <button type="button" onClick={cancelCampaign} className="bg-white border-2 border-black text-[11px] font-black uppercase tracking-wider px-3 py-1.5 hover:text-red-500">
                    <i className="fa-solid fa-stop mr-1.5"></i>Stop
                  </button>
                )}
                {['rate_limited', 'cancelled'].includes(campaign.status) && (
                  <button type="button" onClick={resumeCampaign} className="bg-orange-500 text-white border-2 border-black text-[11px] font-black uppercase tracking-wider px-3 py-1.5 hover:bg-orange-600">
                    <i className="fa-solid fa-play mr-1.5"></i>Resume remaining
                  </button>
                )}
              </span>
            </div>
            <div className="h-4 border-2 border-black bg-white overflow-hidden mb-2">
              <div className="h-full bg-orange-500 transition-all duration-500"
                style={{ width: `${campaign.total ? Math.round(((campaign.sent_count + campaign.failed_count) / campaign.total) * 100) : 0}%` }} />
            </div>
            <p className="text-[11px] font-bold text-gray-500">
              {campaign.sent_count} sent · {campaign.failed_count} failed · {campaign.total} total
              {campaign.status === 'rate_limited' && <> — Gmail budget reached ({campaign.error}). Resume later from here or History.</>}
              {campaign.error && campaign.status !== 'rate_limited' && <> — {campaign.error}</>}
            </p>
            {campaignRecipients.length > 0 && (
              <div className="mt-3 max-h-[220px] overflow-y-auto divide-y divide-gray-200 border-2 border-black bg-white">
                {campaignRecipients.map(r => (
                  <div key={r.id} className="flex items-center gap-2.5 px-3 py-1.5 text-xs">
                    <i className={`fa-solid ${r.status === 'sent' ? 'fa-check text-emerald-500' : r.status === 'failed' ? 'fa-xmark text-red-500' : r.status === 'skipped' ? 'fa-ban text-gray-400' : 'fa-clock text-gray-300'}`}></i>
                    <span className="font-bold text-gray-800 flex-1 truncate">{r.email}</span>
                    <span className="text-[10px] font-black uppercase text-gray-400">{r.status}</span>
                    {r.error && <span className="text-[10px] font-bold text-red-500 truncate max-w-[220px]" title={r.error}>{r.error}</span>}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </StepCard>

      {/* History */}
      <section className="bg-white border-[4px] border-black shadow-[5px_5px_0px_0px_rgba(0,0,0,1)]">
        <div className="flex items-center gap-3 px-5 py-3.5 border-b-[3px] border-black bg-[#f5f0eb]">
          <div className="w-8 h-8 bg-black border-[2px] border-black flex items-center justify-center shrink-0">
            <i className="fa-solid fa-clock-rotate-left text-orange-400 text-sm"></i>
          </div>
          <h3 className="text-sm font-black uppercase tracking-wider text-gray-900 flex-1">History</h3>
          <button type="button" onClick={loadHistory} className="bg-white border-2 border-black text-[11px] font-black uppercase tracking-wider px-3 py-1.5 hover:text-orange-600">
            <i className="fa-solid fa-rotate mr-1.5"></i>Refresh
          </button>
        </div>
        <div className="p-5 space-y-2.5">
          {!history.length && <p className="text-sm font-bold text-gray-400 text-center py-4">No campaigns yet — your sends will appear here.</p>}
          {history.map(c => (
            <div key={c.id} className="border-[3px] border-black bg-[#f5f0eb]">
              <button type="button" onClick={() => openHistory(c.id)} className="w-full flex items-center gap-3 px-4 py-3 text-left">
                <i className={`fa-solid fa-chevron-${expandedCampaign?.id === c.id ? 'down' : 'right'} text-[10px] text-gray-400`}></i>
                <span className="flex-1 min-w-0">
                  <span className="block text-xs font-black text-gray-900 truncate">{c.name || 'Untitled campaign'}</span>
                  <span className="block text-[11px] font-bold text-gray-400">
                    {c.created_at ? new Date(c.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : ''} · {c.mode} · {c.sent_count}/{c.total} sent{c.failed_count ? ` · ${c.failed_count} failed` : ''}
                  </span>
                </span>
                <span className={`text-[10px] font-black uppercase px-2 py-1 border-2 border-black ${
                  c.status === 'done' ? 'bg-emerald-500 text-white' : c.status === 'sending' || c.status === 'queued' ? 'bg-orange-500 text-white' : c.status === 'rate_limited' ? 'bg-amber-400 text-black' : 'bg-white text-gray-500'
                }`}>{c.status}</span>
              </button>
              {expandedCampaign?.id === c.id && (
                <div className="border-t-2 border-black divide-y divide-gray-200 max-h-[240px] overflow-y-auto bg-white">
                  {(expandedCampaign.recipients || []).map(r => (
                    <div key={r.id} className="flex items-center gap-2.5 px-4 py-1.5 text-xs">
                      <i className={`fa-solid ${r.status === 'sent' ? 'fa-check text-emerald-500' : r.status === 'failed' ? 'fa-xmark text-red-500' : r.status === 'skipped' ? 'fa-ban text-gray-400' : 'fa-clock text-gray-300'}`}></i>
                      <span className="font-bold text-gray-800 flex-1 truncate">{r.email}</span>
                      {r.source && <span className="text-[10px] font-bold text-gray-400 truncate max-w-[160px]">{r.source}</span>}
                      <span className="text-[10px] font-black uppercase text-gray-400">{r.status}</span>
                      {r.error && <span className="text-[10px] font-bold text-red-500 truncate max-w-[200px]" title={r.error}>{r.error}</span>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
