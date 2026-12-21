// Bulk email design presets.
// Each preset carries its own colors/layout defaults AND industry-appropriate
// starter copy (subject/intro/body/cta) written for a candidate applying —
// not generic product marketing. Every preset is fully overridable in the
// designer controls (colors, spacing, header/button style, section toggles).

export const SPACING_OPTIONS = [
  { id: 'compact', label: 'Compact', padding: 16 },
  { id: 'normal', label: 'Normal', padding: 24 },
  { id: 'air', label: 'Airy', padding: 36 },
]

export const HEADER_STYLES = [
  { id: 'band', label: 'Color band' },
  { id: 'leftbar', label: 'Left bar' },
  { id: 'line', label: 'Underline' },
  { id: 'centered', label: 'Centered' },
]

export const BUTTON_STYLES = [
  { id: 'solid', label: 'Solid button' },
  { id: 'outline', label: 'Outline button' },
  { id: 'link', label: 'Text link' },
]

export const defaultDesign = (preset) => ({
  primary: preset.defaults.primary,
  accent: preset.defaults.accent,
  bg: preset.defaults.bg,
  spacing: preset.defaults.spacing,
  headerStyle: preset.defaults.headerStyle,
  buttonStyle: preset.defaults.buttonStyle,
  showHeader: true,
  showCta: true,
  showFooter: true,
})

export const BULK_EMAIL_PRESETS = [
  {
    id: 'telecom-pro', name: 'Telecom Pro', icon: 'fa-tower-broadcast', industry: 'Telecom & Networks',
    defaults: { primary: '#0f2a44', accent: '#0ea5e9', bg: '#eef4f9', spacing: 'normal', headerStyle: 'band', buttonStyle: 'solid' },
    starter: {
      subject: 'Candidature PFE — Réseaux & Télécommunications — {{sender_name}}',
      intro: 'Bonjour {{person_name}},',
      body: 'Étudiant en dernière année d\'ingénierie réseau et télécommunications, je me permets de vous adresser ma candidature pour un stage de fin d\'études au sein de {{company_name}}.\n\nMon parcours associe formation technique et projets concrets en réseaux, automatisation et administration systèmes. Je serais honoré de mettre ces compétences au service de vos équipes à {{city}} et de contribuer à vos projets en {{domain}}.',
      cta_text: 'Voir mon profil',
      cta_link: '{{portfolio_url}}',
    },
  },
  {
    id: 'network-engineering', name: 'Network Engineering', icon: 'fa-network-wired', industry: 'Network Engineering',
    defaults: { primary: '#111827', accent: '#10b981', bg: '#f0fdf4', spacing: 'normal', headerStyle: 'leftbar', buttonStyle: 'solid' },
    starter: {
      subject: 'Network Engineering Internship Application — {{sender_name}}',
      intro: 'Hello {{person_name}},',
      body: 'I am a final-year network and telecommunications engineering student, and I would like to apply for an internship opportunity at {{company_name}}.\n\nThrough my studies and projects I have worked on routing, switching, network automation and infrastructure administration. I would welcome the opportunity to bring that hands-on experience to your team in {{city}}.',
      cta_text: 'View my portfolio',
      cta_link: '{{portfolio_url}}',
    },
  },
  {
    id: 'cybersecurity', name: 'Cybersecurity', icon: 'fa-shield-halved', industry: 'Cybersecurity',
    defaults: { primary: '#111827', accent: '#dc2626', bg: '#fef2f2', spacing: 'compact', headerStyle: 'band', buttonStyle: 'solid' },
    starter: {
      subject: 'Candidature stage cybersécurité — {{sender_name}}',
      intro: 'Bonjour {{person_name}},',
      body: 'Étudiant en ingénierie réseau et télécommunications, je candidate pour un stage en cybersécurité chez {{company_name}}.\n\nMa formation et mes projets couvrent l\'administration sécurisée, l\'automatisation des contrôles de conformité et la supervision d\'infrastructures. Je souhaite approfondir ces compétences au sein de votre équipe à {{city}}.',
      cta_text: 'Découvrir mon parcours',
      cta_link: '{{portfolio_url}}',
    },
  },
  {
    id: 'medicine-health', name: 'Medicine & Health', icon: 'fa-heart-pulse', industry: 'Medicine & Health',
    defaults: { primary: '#0f766e', accent: '#14b8a6', bg: '#effaf8', spacing: 'air', headerStyle: 'centered', buttonStyle: 'solid' },
    starter: {
      subject: 'Candidature — {{field}} — {{sender_name}}',
      intro: 'Bonjour {{person_name}},',
      body: 'Je me permets de vous adresser ma candidature concernant {{company_name}}. Rigoureux et motivé, je souhaite mettre mes compétences au service de votre établissement à {{city}}.\n\nJe reste à votre disposition pour un entretien à votre convenance.',
      cta_text: 'Consulter mon CV',
      cta_link: '{{portfolio_url}}',
    },
  },
  {
    id: 'mechanical-engineering', name: 'Mechanical Engineering', icon: 'fa-gears', industry: 'Mechanical Engineering',
    defaults: { primary: '#374151', accent: '#f97316', bg: '#f7f5f2', spacing: 'normal', headerStyle: 'leftbar', buttonStyle: 'solid' },
    starter: {
      subject: 'Candidature stage mécanique — {{sender_name}}',
      intro: 'Bonjour {{person_name}},',
      body: 'Étudiant en ingénierie mécanique, je vous adresse ma candidature pour un stage au sein de {{company_name}}.\n\nMa formation allie conception, analyse et travaux pratiques, et je serais heureux de contribuer à vos projets à {{city}} avec rigueur et engagement.',
      cta_text: 'Voir mon parcours',
      cta_link: '{{portfolio_url}}',
    },
  },
  {
    id: 'economy-finance', name: 'Economy & Finance', icon: 'fa-chart-line', industry: 'Economy & Finance',
    defaults: { primary: '#1e3a5f', accent: '#c9a227', bg: '#f4f6f9', spacing: 'normal', headerStyle: 'line', buttonStyle: 'outline' },
    starter: {
      subject: 'Candidature — {{field}} — {{sender_name}}',
      intro: 'Madame, Monsieur,',
      body: 'Diplômé en économie et finance, je me permets de postuler chez {{company_name}} au poste de {{field}}.\n\nMon parcours m\'a permis de développer une solide maîtrise de l\'analyse de données et des outils bureautiques et financiers. Je serais honoré de rejoindre vos équipes à {{city}}.',
      cta_text: 'Télécharger mon CV',
      cta_link: '{{portfolio_url}}',
    },
  },
  {
    id: 'software-it', name: 'Software & IT', icon: 'fa-code', industry: 'Software & IT',
    defaults: { primary: '#312e81', accent: '#818cf8', bg: '#eef2ff', spacing: 'compact', headerStyle: 'band', buttonStyle: 'solid' },
    starter: {
      subject: '{{sender_name}} — {{field}} application',
      intro: 'Hi {{person_name}},',
      body: 'I am writing to apply for the {{field}} opportunity at {{company_name}}. My background combines software development and systems work, with projects shipped end-to-end.\n\nI would love to discuss how my experience could contribute to your team in {{city}}.',
      cta_text: 'See my work',
      cta_link: '{{portfolio_url}}',
    },
  },
  {
    id: 'construction-btp', name: 'Construction & BTP', icon: 'fa-helmet-safety', industry: 'Construction & BTP',
    defaults: { primary: '#292524', accent: '#d97706', bg: '#faf7f0', spacing: 'normal', headerStyle: 'line', buttonStyle: 'solid' },
    starter: {
      subject: 'Candidature — {{field}} — {{sender_name}}',
      intro: 'Bonjour {{person_name}},',
      body: 'Je vous adresse ma candidature pour un poste en {{field}} chez {{company_name}}.\n\nFormé aux réalités du terrain comme aux outils de suivi de chantier, je souhaite rejoindre vos équipes à {{city}} et contribuer à la réussite de vos projets.',
      cta_text: 'Mon parcours en détail',
      cta_link: '{{portfolio_url}}',
    },
  },
  {
    id: 'marketing-creative', name: 'Marketing & Creative', icon: 'fa-bullhorn', industry: 'Marketing & Creative',
    defaults: { primary: '#7c3aed', accent: '#ec4899', bg: '#faf5ff', spacing: 'air', headerStyle: 'centered', buttonStyle: 'solid' },
    starter: {
      subject: '{{sender_name}} — candidature {{field}}',
      intro: 'Bonjour {{person_name}},',
      body: 'Passionné par la création et la communication, je candidate pour {{company_name}}.\n\nMon parcours mêle contenu, design et stratégie digitale. Je serais ravi d\'apporter cette créativité à vos projets à {{city}} — portfolio en pièce jointe via le lien ci-dessous.',
      cta_text: 'Voir mon portfolio',
      cta_link: '{{portfolio_url}}',
    },
  },
  {
    id: 'education', name: 'Education', icon: 'fa-book-open', industry: 'Education & Training',
    defaults: { primary: '#15803d', accent: '#84cc16', bg: '#f2f9ec', spacing: 'normal', headerStyle: 'leftbar', buttonStyle: 'outline' },
    starter: {
      subject: 'Candidature — {{field}} — {{sender_name}}',
      intro: 'Bonjour {{person_name}},',
      body: 'Je vous adresse ma candidature pour {{company_name}}. Attentif à la transmission et à l\'accompagnement, je souhaite contribuer à vos missions à {{city}}.\n\nJe reste disponible pour en discuter lors d\'un entretien.',
      cta_text: 'En savoir plus',
      cta_link: '{{portfolio_url}}',
    },
  },
  {
    id: 'minimal', name: 'Minimal Clean', icon: 'fa-minus', industry: 'General / Any field',
    defaults: { primary: '#111827', accent: '#f97316', bg: '#f5f0eb', spacing: 'normal', headerStyle: 'line', buttonStyle: 'link' },
    starter: {
      subject: '{{sender_name}} — {{field}} — {{company_name}}',
      intro: 'Hello {{person_name}},',
      body: 'I am writing regarding {{company_name}} and the {{field}} opportunity.\n\nMy background and experience are detailed in the attached document. I would welcome a conversation at your convenience.',
      cta_text: 'My profile',
      cta_link: '{{portfolio_url}}',
    },
  },
]

// ── L darker tier: "Larper" presets ──────────────────────────────────────
// Portfolio-style spectacle layouts (hero typography, stats strips, skill
// pills, highlight cards) built from email-safe tables. Same sections data
// as Basic plus optional headline/stats/skills/highlight fields. Starter
// copy contains NO invented facts — stats and highlights start empty for
// the user to fill with their own real numbers.
export const LARPER_PRESETS = [
  {
    id: 'larper-network-telecom', tier: 'larper', layout: 'network', name: 'Network Op Center', icon: 'fa-network-wired', industry: 'Network & Telecom',
    defaults: { primary: '#0b1220', accent: '#22d3ee', bg: '#eff6ff', spacing: 'normal', headerStyle: 'band', buttonStyle: 'solid' },
    starter: {
      subject: '{{sender_name}} — {{field}} @ {{company_name}}',
      headline: '{{field}} · {{company_name}}',
      intro: 'Bonjour {{person_name}},',
      body: 'Étudiant en dernière année d’ingénierie réseau et télécommunications, je candidate pour un stage de fin d’études chez {{company_name}}.\n\nAdministration, automatisation et supervision d’infrastructures : je souhaite mettre mes compétences réseau au service de vos équipes à {{city}}.',
      cta_text: 'Découvrir mon portfolio',
      cta_link: '{{portfolio_url}}',
      stats: [],
      skills: '',
      highlight_title: '',
      highlight_text: '',
    },
  },
  {
    id: 'larper-hero', tier: 'larper', layout: 'hero', name: 'Portfolio Hero', icon: 'fa-fire', industry: 'Telecom & Networks',
    defaults: { primary: '#0f2a44', accent: '#38bdf8', bg: '#dbeafe', spacing: 'normal', headerStyle: 'band', buttonStyle: 'solid' },
    starter: {
      subject: '{{sender_name}} — {{field}} — {{company_name}}',
      headline: '{{field}} · {{company_name}}',
      intro: 'Bonjour {{person_name}},',
      body: 'Étudiant en dernière année d\'ingénierie réseau et télécommunications, je me permets de vous adresser ma candidature pour un stage de fin d\'études au sein de {{company_name}}.\n\nMon parcours associe formation technique et projets concrets — automatisation, administration systèmes et réseaux, supervision. Je serais honoré de mettre ces compétences au service de vos équipes à {{city}}.',
      cta_text: 'Découvrir mon portfolio',
      cta_link: '{{portfolio_url}}',
      stats: [],
      skills: '',
      highlight_title: '',
      highlight_text: '',
    },
  },
  {
    id: 'larper-editorial', tier: 'larper', layout: 'editorial', name: 'Editorial Magazine', icon: 'fa-newspaper', industry: 'General / Professional',
    defaults: { primary: '#1c1917', accent: '#b45309', bg: '#faf7f2', spacing: 'air', headerStyle: 'centered', buttonStyle: 'outline' },
    starter: {
      subject: '{{sender_name}} — {{field}}',
      headline: '{{field}} à {{city}}',
      intro: 'Bonjour {{person_name}}, je suis {{sender_name}}.',
      body: 'Je vous adresse ma candidature pour {{company_name}}. Mon parcours en {{domain}} m\'a donné le goût du travail rigoureux et bien fait, au service d\'équipes exigeantes.\n\nJe serais ravi de vous rencontrer pour vous en parler de vive voix.',
      cta_text: 'Lire mon parcours',
      cta_link: '{{portfolio_url}}',
      stats: [],
      skills: '',
      highlight_title: '',
      highlight_text: '',
    },
  },
  {
    id: 'larper-terminal', tier: 'larper', layout: 'terminal', name: 'Terminal Developer', icon: 'fa-terminal', industry: 'Software & Systems',
    defaults: { primary: '#111827', accent: '#34d399', bg: '#030712', spacing: 'compact', headerStyle: 'band', buttonStyle: 'solid' },
    starter: {
      subject: '{{sender_name}} — {{field}} — {{company_name}}',
      headline: '',
      intro: 'Hi {{person_name}},',
      body: 'I am applying for the {{field}} opportunity at {{company_name}}. My work spans systems, automation and networking — building pipelines, hardening infrastructure and shipping reliable tooling.\n\nI would love to bring that to your team in {{city}}.',
      cta_text: 'cat portfolio.url',
      cta_link: '{{portfolio_url}}',
      stats: [],
      skills: '',
      highlight_title: '',
      highlight_text: '',
    },
  },
  {
    id: 'larper-swiss', tier: 'larper', layout: 'swiss', name: 'Swiss Poster', icon: 'fa-shapes', industry: 'Design & Engineering',
    defaults: { primary: '#111111', accent: '#dc2626', bg: '#f5f5f4', spacing: 'normal', headerStyle: 'band', buttonStyle: 'link' },
    starter: {
      subject: '{{sender_name}} — {{field}}',
      headline: '{{field}} — {{company_name}} — {{city}}',
      intro: 'Bonjour {{person_name}},',
      body: 'Je candidate pour {{company_name}}. Formation solide, projets concrets, et une conviction : le travail bien fait se voit.\n\nDisponible pour en discuter quand vous voulez.',
      cta_text: 'Voir le portfolio',
      cta_link: '{{portfolio_url}}',
      stats: [],
      skills: '',
      highlight_title: '',
      highlight_text: '',
    },
  },
  {
    id: 'larper-timeline', tier: 'larper', layout: 'timeline', name: 'Career Timeline', icon: 'fa-route', industry: 'General / Any field',
    defaults: { primary: '#1e3a5f', accent: '#f97316', bg: '#eff6ff', spacing: 'normal', headerStyle: 'leftbar', buttonStyle: 'solid' },
    starter: {
      subject: '{{sender_name}} — {{field}} — {{company_name}}',
      headline: '',
      intro: 'Bonjour {{person_name}},',
      body: 'Mon parcours à {{company_name}} commence ici : une formation en {{domain}}, des projets construits pas à pas, et l\'envie de continuer à apprendre à vos côtés à {{city}}.\n\nChaque étape m\'a rapproché du métier que je veux exercer : {{field}}.',
      cta_text: 'Voir mon parcours complet',
      cta_link: '{{portfolio_url}}',
      stats: [],
      skills: '',
      highlight_title: '',
      highlight_text: '',
    },
  },
  {
    id: 'larper-split', tier: 'larper', layout: 'split', name: 'Split Statement', icon: 'fa-table-columns', industry: 'Telecom & IT',
    defaults: { primary: '#0f2a44', accent: '#f97316', bg: '#fff7ed', spacing: 'normal', headerStyle: 'band', buttonStyle: 'solid' },
    starter: {
      subject: '{{sender_name}} — {{field}} @ {{company_name}}',
      headline: '{{field}}',
      intro: 'Bonjour {{person_name}},',
      body: 'Je me permets de postuler chez {{company_name}} pour {{field}}. Curieux, rigoureux et autonome, je cherche un stage où je pourrai contribuer dès le premier jour.\n\nMerci de l\'attention portée à ma candidature.',
      cta_text: 'Mon portfolio',
      cta_link: '{{portfolio_url}}',
      stats: [],
      skills: '',
      highlight_title: '',
      highlight_text: '',
    },
  },
]

export const ALL_BULK_PRESETS = [...BULK_EMAIL_PRESETS, ...LARPER_PRESETS]

const esc = (s) => String(s ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')

export function substituteTokens(text, values) {
  if (!values) return text
  const subbed = String(text ?? '').replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (m, k) => {
    const v = values[k]
    return v === undefined || v === null ? m : String(v)
  })
  // Mirror backend cleanup: no space before punctuation after substitution.
  return subbed.replace(/\s+([,.!?;:])/g, '$1')
}

// Build the designed email HTML. When `values` is null the {{tokens}} are
// kept verbatim (this is the template sent to the backend); for preview the
// caller passes sample recipient values and tokens get substituted (escaped).
export function buildDesignedHtml({ design, sections, industry, values = null }) {
  const d = design
  const pad = (SPACING_OPTIONS.find(s => s.id === d.spacing) || SPACING_OPTIONS[1]).padding
  // Escape user text first (tokens contain no escapable chars), then swap
  // tokens for escaped sample values when previewing.
  const renderText = (t) => {
    let out = esc(t)
    if (values) {
      out = out.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (m, k) => {
        const v = values[k]
        return v === undefined || v === null ? m : esc(String(v))
      })
    }
    return out
  }
  const paras = (t) => String(t ?? '')
    .split(/\n{2,}/)
    .map(p => p.trim())
    .filter(Boolean)
    .map(p => `<p style="margin:0 0 14px 0;font-size:15px;line-height:1.65;color:#222222;">${renderText(p)}</p>`)
    .join('')

  let header = ''
  if (d.showHeader) {
    const name = renderText('{{sender_name}}')
    if (d.headerStyle === 'band') {
      header = `<tr><td style="background:${d.primary};padding:22px 28px;"><div style="font-size:19px;font-weight:bold;color:#ffffff;">${name}</div><div style="font-size:12px;color:${d.accent};margin-top:3px;letter-spacing:1px;text-transform:uppercase;">${esc(industry || '')}</div></td></tr>`
    } else if (d.headerStyle === 'leftbar') {
      header = `<tr><td style="border-left:6px solid ${d.accent};padding:18px 24px;"><div style="font-size:18px;font-weight:bold;color:${d.primary};">${name}</div><div style="font-size:11px;color:#666666;margin-top:2px;letter-spacing:1px;text-transform:uppercase;">${esc(industry || '')}</div></td></tr>`
    } else if (d.headerStyle === 'centered') {
      header = `<tr><td align="center" style="padding:26px 24px 4px 24px;"><div style="font-size:19px;font-weight:bold;color:${d.primary};">${name}</div><div style="font-size:11px;color:${d.accent};margin-top:3px;letter-spacing:1px;text-transform:uppercase;">${esc(industry || '')}</div></td></tr>`
    } else {
      header = `<tr><td style="border-bottom:3px solid ${d.primary};padding:20px 24px 12px 24px;"><div style="font-size:18px;font-weight:bold;color:${d.primary};">${name}</div><div style="font-size:11px;color:#666666;margin-top:2px;letter-spacing:1px;text-transform:uppercase;">${esc(industry || '')}</div></td></tr>`
    }
  }

  let cta = ''
  if (d.showCta && (sections.cta_text || '').trim()) {
    const link = renderText(sections.cta_link || '{{portfolio_url}}')
    const label = renderText(sections.cta_text)
    if (d.buttonStyle === 'outline') {
      cta = `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:6px 0 4px 0;"><tr><td style="border:2px solid ${d.primary};border-radius:4px;"><a href="${link}" style="display:inline-block;padding:10px 22px;font-size:14px;font-weight:bold;color:${d.primary};text-decoration:none;">${label}</a></td></tr></table>`
    } else if (d.buttonStyle === 'link') {
      cta = `<p style="margin:10px 0 4px 0;"><a href="${link}" style="font-size:14px;font-weight:bold;color:${d.accent};text-decoration:underline;">${label}</a></p>`
    } else {
      cta = `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:6px 0 4px 0;"><tr><td style="background:${d.primary};border-radius:4px;"><a href="${link}" style="display:inline-block;padding:11px 24px;font-size:14px;font-weight:bold;color:#ffffff;text-decoration:none;">${label}</a></td></tr></table>`
    }
  }

  let footer = ''
  if (d.showFooter) {
    footer = `<tr><td style="border-top:1px solid #dddddd;padding:14px 24px;font-size:12px;color:#777777;">${renderText('{{sender_name}}')} · ${renderText('{{sender_email}}')} · ${renderText('{{year}}')}</td></tr>`
  }

  return (
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${d.bg};margin:0;padding:24px 0;">` +
    `<tr><td align="center">` +
    `<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:600px;max-width:600px;background:#ffffff;border:1px solid #e5e5e5;">` +
    header +
    `<tr><td style="padding:${pad}px 28px;">${paras(sections.intro)}${paras(sections.body)}${cta}</td></tr>` +
    footer +
    `</table></td></tr></table>`
  )
}

// ── Larper builder ────────────────────────────────────────────────────────
// Portfolio-style layouts from email-safe tables. Shares the Basic sections
// model (intro/body/cta) plus Larper fields: headline, stats[]
// ({value,label}), skills (comma string), highlight_title/text.
export function buildLarperHtml({ preset, design, sections, values = null }) {
  const d = design
  const layout = preset?.layout || 'hero'
  const industry = preset?.industry || ''
  const pad = (SPACING_OPTIONS.find(s => s.id === d.spacing) || SPACING_OPTIONS[1]).padding
  const RT = (t) => {
    let out = esc(t)
    if (values) {
      out = out.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (m, k) => {
        const v = values[k]
        return v === undefined || v === null ? m : esc(String(v))
      })
    }
    return out
  }
  const paras = (t, style) => String(t ?? '')
    .split(/\n{2,}/).map(p => p.trim()).filter(Boolean)
    .map(p => `<p style="margin:0 0 14px 0;${style}">${RT(p)}</p>`).join('')
  const stats = (sections.stats || []).filter(s => (s.value || '').trim() || (s.label || '').trim())

  const ctaBlock = (darkHero = false) => {
    if (!d.showCta || !(sections.cta_text || '').trim()) return ''
    const link = RT(sections.cta_link || '{{portfolio_url}}')
    const label = RT(sections.cta_text)
    if (d.buttonStyle === 'link') {
      return `<p style="margin:14px 0 2px 0;"><a href="${link}" style="font-size:15px;font-weight:bold;color:${darkHero ? d.accent : d.primary};text-decoration:underline;">${label}</a></p>`
    }
    if (d.buttonStyle === 'outline') {
      return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:14px 0 4px 0;"><tr><td style="border:2px solid ${darkHero ? d.accent : d.primary};border-radius:4px;"><a href="${link}" style="display:inline-block;padding:11px 24px;font-size:14px;font-weight:bold;color:${darkHero ? d.accent : d.primary};text-decoration:none;">${label}</a></td></tr></table>`
    }
    return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:14px 0 4px 0;"><tr><td style="background:${d.accent};border-radius:4px;"><a href="${link}" style="display:inline-block;padding:12px 26px;font-size:14px;font-weight:bold;color:#ffffff;text-decoration:none;">${label}</a></td></tr></table>`
  }

  const pills = (darkHero = false) => {
    const list = String(sections.skills || '').split(',').map(s => s.trim()).filter(Boolean).slice(0, 12)
    if (!list.length) return ''
    const style = darkHero
      ? `border:1px solid ${d.accent};color:#ffffff;border-radius:999px;padding:4px 12px;font-size:12px;font-weight:bold;`
      : `border:1px solid ${d.primary};color:${d.primary};border-radius:999px;padding:4px 12px;font-size:12px;font-weight:bold;`
    const cells = list.map(s => `<td style="padding:0 6px 8px 0;"><span style="display:inline-block;${style}">${RT(s)}</span></td>`).join('')
    return `<table role="presentation" cellpadding="0" cellspacing="0"><tr>${cells}</tr></table>`
  }

  const highlight = (dark = false) => {
    if (!(sections.highlight_title || '').trim() && !(sections.highlight_text || '').trim()) return ''
    const bg = dark ? '#1f2937' : '#f8fafc'
    const tc = dark ? '#e5e7eb' : '#222222'
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:16px 0;"><tr><td style="background:${bg};border-left:5px solid ${d.accent};padding:16px 18px;">`
      + ((sections.highlight_title || '').trim() ? `<div style="font-size:15px;font-weight:bold;color:${dark ? '#ffffff' : d.primary};margin-bottom:6px;">${RT(sections.highlight_title)}</div>` : '')
      + ((sections.highlight_text || '').trim() ? `<div style="font-size:14px;line-height:1.6;color:${tc};">${RT(sections.highlight_text)}</div>` : '')
      + `</td></tr></table>`
  }

  const footer = (dark = false) => d.showFooter
    ? `<tr><td style="padding:16px 24px;border-top:${dark ? `1px solid #374151` : '1px solid #e5e5e5'};font-size:12px;color:${dark ? '#9ca3af' : '#777777'};">${RT('{{sender_name}}')} · ${RT('{{sender_email}}')} · ${RT('{{year}}')}</td></tr>` : ''

  const shell = (inner, containerStyle = '') =>
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${d.bg};margin:0;padding:24px 0;"><tr><td align="center">` +
    `<table role="presentation" width="640" cellpadding="0" cellspacing="0" style="width:640px;max-width:640px;${containerStyle}">${inner}</table>` +
    `</td></tr></table>`

  const bodyParas = (style) => paras(sections.body, style)

  if (layout === 'terminal') {
    const mono = "font-family:'Courier New',Courier,monospace;"
    const statsHtml = stats.length ? `<tr><td colspan="3" style="padding-top:14px;">${stats.map(s => `<span style="${mono}color:${d.accent};font-size:13px;">$ stat ${esc(s.value || '')} ${esc(s.label || '')}</span><br/>`).join('')}</td></tr>` : ''
    const inner =
      `<tr><td style="background:#1f2937;padding:10px 16px;"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="width:12px;height:12px;border-radius:50%;background:#ef4444;"></td><td style="width:12px;"></td><td style="width:12px;height:12px;border-radius:50%;background:#f59e0b;"></td><td style="width:12px;"></td><td style="width:12px;height:12px;border-radius:50%;background:#22c55e;"></td><td style="padding-left:14px;${mono}font-size:12px;color:#9ca3af;">~/{{sender_name}}</td></tr></table></td></tr>`
      + `<tr><td style="padding:${pad}px 28px;background:#111827;"><div style="${mono}font-size:14px;color:${d.accent};">$ whoami</div>`
      + `<div style="${mono}font-size:30px;font-weight:bold;color:#ffffff;margin:4px 0 8px 0;">${RT('{{sender_name}}')}</div>`
      + ((sections.headline || '').trim() ? `<div style="${mono}font-size:14px;color:#d1d5db;">$ cat headline.txt — ${RT(sections.headline)}</div>` : '')
      + `<div style="margin-top:16px;">${paras(sections.intro, `${mono}font-size:14px;line-height:1.7;color:#d1d5db;`)}</div>`
      + `<div style="margin-top:6px;">${paras(sections.body, `${mono}font-size:14px;line-height:1.7;color:#d1d5db;`)}</div>`
      + ((sections.skills || '').trim() ? `<div style="${mono}font-size:13px;color:${d.accent};margin:14px 0 6px 0;">$ ls ./skills</div>${pills(true)}` : '')
      + highlight(true) + ctaBlock(true)
      + `</td></tr>` + footer(true)
    return shell(inner, `background:#111827;border:1px solid ${d.accent};`)
  }

  if (layout === 'editorial') {
    const statsCol = stats.length
      ? `<div style="font-size:10px;font-weight:bold;letter-spacing:2px;color:${d.accent};text-transform:uppercase;margin-bottom:10px;">En chiffres</div>` +
        stats.map(s => `<div style="margin-bottom:14px;"><div style="font-size:28px;font-weight:bold;color:${d.primary};line-height:1;">${RT(s.value)}</div><div style="font-size:11px;color:#666666;margin-top:2px;">${RT(s.label)}</div></div>`).join('')
      : ''
    const skillsCol = (sections.skills || '').trim()
      ? `<div style="font-size:10px;font-weight:bold;letter-spacing:2px;color:${d.accent};text-transform:uppercase;margin:16px 0 8px 0;">Compétences</div>` +
        String(sections.skills).split(',').map(s => s.trim()).filter(Boolean).slice(0, 10)
          .map(s => `<div style="font-size:13px;color:#333333;padding:5px 0;border-bottom:1px solid #eeeeee;">${RT(s)}</div>`).join('')
      : ''
    const inner =
      `<tr><td align="center" style="padding:${pad + 8}px 32px 4px 32px;"><div style="font-size:11px;font-weight:bold;letter-spacing:3px;color:${d.accent};text-transform:uppercase;">${esc(industry)}</div>`
      + `<div style="font-family:Georgia,'Times New Roman',serif;font-size:38px;font-weight:bold;color:${d.primary};margin-top:6px;line-height:1.15;">${RT('{{sender_name}}')}</div>`
      + ((sections.headline || '').trim() ? `<div style="font-family:Georgia,'Times New Roman',serif;font-style:italic;font-size:17px;color:#555555;margin-top:6px;">${RT(sections.headline)}</div>` : '')
      + `<table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:16px auto 0 auto;"><tr><td style="width:64px;height:3px;background:${d.accent};font-size:0;">&nbsp;</td></tr></table></td></tr>`
      + `<tr><td style="padding:${pad}px 32px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>`
      + `<td valign="top" style="width:62%;padding-right:22px;">${paras(sections.intro, "font-family:Georgia,'Times New Roman',serif;font-size:17px;line-height:1.6;color:#222222;")}${paras(sections.body, "font-family:Georgia,'Times New Roman',serif;font-size:15px;line-height:1.7;color:#333333;")}</td>`
      + `<td valign="top" style="width:38%;background:#f8fafc;border-left:1px solid #eeeeee;padding:16px;">${statsCol}${skillsCol}</td>`
      + `</tr></table>${highlight(false)}${ctaBlock(false)}</td></tr>` + footer(false)
    return shell(inner, 'background:#ffffff;border:1px solid #e5e5e5;')
  }

  if (layout === 'swiss') {
    const statsRow = stats.length
      ? `<tr><td style="padding:0 28px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>` +
        stats.map(s => `<td style="border-top:4px solid ${d.primary};padding:10px 12px 4px 0;"><div style="font-size:30px;font-weight:bold;color:${d.primary};line-height:1;">${RT(s.value)}</div><div style="font-size:11px;font-weight:bold;color:#555555;text-transform:uppercase;letter-spacing:1px;margin-top:3px;">${RT(s.label)}</div></td>`).join('') +
        `</tr></table></td></tr>` : ''
    const inner =
      `<tr><td style="background:${d.primary};padding:0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="padding:20px 26px;color:#ffffff;font-size:27px;font-weight:bold;letter-spacing:1px;text-transform:uppercase;">${RT('{{sender_name}}')}</td><td align="right" style="width:76px;background:${d.accent};"></td></tr></table></td></tr>`
      + `<tr><td style="padding:${pad}px 28px 2px 28px;"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td valign="top" style="font-size:44px;font-weight:bold;color:${d.accent};line-height:1;padding-right:14px;">01</td><td valign="middle"><div style="font-size:11px;font-weight:bold;letter-spacing:2px;color:#777777;text-transform:uppercase;">${esc(industry)}\)</div><div style="font-size:21px;font-weight:bold;color:${d.primary};margin-top:2px;">${RT(sections.headline || '{{field}}')}</div></td></tr></table></td></tr>`
      + statsRow
      + `<tr><td style="padding:${stats.length ? '8px' : pad + 'px'} 28px;">${paras(sections.intro, 'font-size:16px;line-height:1.6;color:#222222;')}${paras(sections.body, 'font-size:15px;line-height:1.65;color:#333333;')}${pills(false)}${highlight(false)}${ctaBlock(false)}</td></tr>`
      + footer(false)
    return shell(inner, 'background:#ffffff;border:2px solid #111111;')
  }

  if (layout === 'timeline') {
    const paraRows = (t, style) => String(t ?? '').split(/\n{2,}/).map(p => p.trim()).filter(Boolean)
      .map(p => `<table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tr><td valign="top" style="width:26px;"><div style="width:12px;height:12px;border-radius:50%;background:${d.accent};margin-top:5px;"></div></td><td valign="top" style="border-left:2px solid #e5e7eb;padding-left:16px;margin-left:5px;"><p style="margin:0 0 16px 0;${style}">${RT(p)}</p></td></tr></table>`).join('')
    const statsRow = stats.length
      ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:14px 0;"><tr>` +
        stats.map(s => `<td style="background:${d.primary};padding:14px;text-align:center;"><div style="font-size:24px;font-weight:bold;color:#ffffff;line-height:1;">${RT(s.value)}</div><div style="font-size:10px;color:${d.accent};text-transform:uppercase;letter-spacing:1px;margin-top:3px;">${RT(s.label)}</div></td><td style="width:8px;"></td>`).join('') +
        `</tr></table>` : ''
    const inner =
      `<tr><td style="border-left:6px solid ${d.accent};padding:${pad}px 28px 4px 28px;"><div style="font-size:11px;font-weight:bold;letter-spacing:2px;color:${d.accent};text-transform:uppercase;">${esc(industry)}</div><div style="font-size:30px;font-weight:bold;color:${d.primary};margin-top:4px;">${RT('{{sender_name}}')}</div>${(sections.headline || '').trim() ? `<div style="font-size:16px;color:#555555;margin-top:3px;">${RT(sections.headline)}</div>` : ''}</td></tr>`
      + `<tr><td style="padding:6px 28px;">${paras(sections.intro, 'font-size:16px;line-height:1.6;color:#222222;')}${paraRows(sections.body, 'font-size:15px;line-height:1.65;color:#333333;')}${statsRow}${pills(false)}${highlight(false)}${ctaBlock(false)}</td></tr>`
      + footer(false)
    return shell(inner, 'background:#ffffff;border:1px solid #e5e5e5;')
  }

  if (layout === 'split') {
    const statsCol = stats.length
      ? stats.map(s => `<div style="margin-bottom:16px;"><div style="font-size:30px;font-weight:bold;color:#ffffff;line-height:1;">${RT(s.value)}</div><div style="font-size:11px;color:#ffffff;text-transform:uppercase;letter-spacing:1px;margin-top:3px;">${RT(s.label)}</div></div>`).join('')
      : ''
    const inner =
      `<tr><td style="padding:0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>`
      + `<td valign="top" style="width:58%;background:${d.primary};padding:30px 28px;"><div style="font-size:11px;font-weight:bold;letter-spacing:2px;color:${d.accent};text-transform:uppercase;">${esc(industry)}</div><div style="font-size:32px;font-weight:bold;color:#ffffff;margin-top:6px;line-height:1.15;">${RT('{{sender_name}}')}</div>${(sections.headline || '').trim() ? `<div style="font-size:17px;color:${d.accent};margin-top:6px;font-weight:bold;">${RT(sections.headline)}</div>` : ''}<div style="margin-top:14px;">${paras(sections.intro, 'font-size:14px;line-height:1.65;color:#e5e7eb;')}</div></td>`
      + `<td valign="top" style="width:42%;background:${d.accent};padding:30px 24px;">${statsCol}</td>`
      + `</tr></table></td></tr>`
      + `<tr><td style="padding:${pad}px 28px;">${paras(sections.body, 'font-size:15px;line-height:1.65;color:#222222;')}${pills(false)}${highlight(false)}${ctaBlock(false)}</td></tr>`
      + footer(false)
    return shell(inner, 'background:#ffffff;border:1px solid #e5e5e5;')
  }

  if (layout === 'network') {
    const mono = "font-family:'Courier New',Courier,monospace;"
    const rings =
      `<table role="presentation" align="center" cellpadding="0" cellspacing="0"><tr><td align="center" style="width:118px;height:118px;border:2px solid ${d.accent};border-radius:50%;">` +
      `<table role="presentation" align="center" cellpadding="0" cellspacing="0"><tr><td align="center" style="width:78px;height:78px;border:2px solid ${d.accent};border-radius:50%;">` +
      `<table role="presentation" align="center" cellpadding="0" cellspacing="0"><tr><td style="width:36px;height:36px;border-radius:50%;background:${d.accent};">&nbsp;</td></tr></table>` +
      `</td></tr></table></td></tr></table>`
    const hero = d.showHeader ? (
      `<tr><td align="center" style="background:${d.primary};padding:36px 32px 26px 32px;">${rings}`
      + `<div style="font-size:11px;font-weight:bold;letter-spacing:3px;color:${d.accent};text-transform:uppercase;margin-top:18px;">${esc(industry)}</div>`
      + `<div style="font-size:40px;font-weight:bold;color:#ffffff;line-height:1.1;margin-top:6px;">${RT('{{sender_name}}')}</div>`
      + ((sections.headline || '').trim() ? `<div style="font-size:18px;font-weight:bold;color:${d.accent};margin-top:8px;">${RT(sections.headline)}</div>` : '')
      + `<div style="margin-top:14px;">${paras(sections.intro, 'font-size:15px;line-height:1.65;color:#dbeafe;text-align:center;')}</div>`
      + `</td></tr>`
    ) : ''

    const topologyLines = [
      '        ┌──────────────┐',
      '        │     CORE     │',
      '        └──────┬───────┘',
      '               │',
      '        ┌──────┴───────┐',
      '   ┌────┴───┐    ┌───┴────┐',
      '   │ EDGE-A │    │ EDGE-B │',
      '   └────────┘    └────────┘',
      '     LAN · WAN · 5G · FTTH',
    ]
    const topology =
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:18px 0;"><tr><td style="background:#f8fafc;border:1px solid ${d.accent};padding:20px 18px;">`
      + `<div style="${mono}font-size:13px;font-weight:bold;color:${d.primary};margin-bottom:8px;">$ show topology</div>`
      + `<div style="${mono}font-size:13px;line-height:1.5;color:${d.primary};white-space:pre;">${topologyLines.map(l => RT(l)).join('<br/>')}</div>`
      + `<div style="${mono}font-size:12px;color:${d.accent};margin-top:12px;">$ traceroute {{company_name}}</div>`
      + `<div style="${mono}font-size:12px;color:#64748b;">1 hop · {{city}} · delivered</div>`
      + `</td></tr></table>`

    const journeyNodes = ['SOURCE', 'ROUTER', 'CORE', 'DESTINATION']
    const journey =
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 18px 0;"><tr>` +
      journeyNodes.map((n, i) => {
        const last = i === journeyNodes.length - 1
        const cell = last
          ? `<td align="center" style="background:${d.accent};border-radius:8px;padding:10px 6px;font-size:12px;font-weight:bold;color:#ffffff;letter-spacing:1px;">${n}</td>`
          : `<td align="center" style="border:2px solid ${d.primary};border-radius:8px;padding:10px 6px;font-size:12px;font-weight:bold;color:${d.primary};letter-spacing:1px;">${n}</td>`
        const arrow = last ? '' : `<td align="center" style="width:30px;font-size:18px;font-weight:bold;color:${d.accent};">→</td>`
        return cell + arrow
      }).join('') +
      `</tr></table>`

    const statsRow = stats.length
      ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 16px 0;"><tr>` +
        stats.map(s => `<td align="center" style="background:#f0f9ff;border:1px solid #bae6fd;padding:16px 8px;"><div style="font-size:28px;font-weight:bold;color:${d.primary};line-height:1;">${RT(s.value)}</div><div style="font-size:10px;font-weight:bold;color:${d.accent};text-transform:uppercase;letter-spacing:1px;margin-top:4px;">${RT(s.label)}</div></td>`).join('') +
        `</tr></table>` : ''

    const inner =
      hero
      + `<tr><td style="padding:${pad}px 32px;">${topology}${journey}${statsRow}`
      + paras(sections.body, 'font-size:15px;line-height:1.65;color:#222222;')
      + pills(false) + highlight(false) + ctaBlock(false)
      + `</td></tr>`
      + (d.showFooter
        ? `<tr><td style="background:${d.primary};padding:16px 28px;font-size:12px;color:#94a3b8;">${RT('{{sender_name}}')} · ${RT('{{sender_email}}')} · ${RT('{{year}}')}</td></tr>` : '')
    return shell(inner, `background:#ffffff;border:1px solid #bae6fd;`)
  }

  // layout === 'hero' (default)
  const statsRow = stats.length
    ? `<tr><td colspan="3" style="border-top:1px solid ${d.accent};padding-top:16px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>` +
      stats.map(s => `<td style="padding-right:18px;"><div style="font-size:28px;font-weight:bold;color:${d.accent};line-height:1;">${RT(s.value)}</div><div style="font-size:11px;color:#cbd5e1;text-transform:uppercase;letter-spacing:1px;margin-top:3px;">${RT(s.label)}</div></td>`).join('') +
      `</tr></table></td></tr>` : ''
  const inner =
    `<tr><td style="background:${d.primary};padding:34px 32px 6px 32px;"><div style="font-size:11px;font-weight:bold;letter-spacing:3px;color:${d.accent};text-transform:uppercase;">${esc(industry)}</div>`
    + `<div style="font-size:42px;font-weight:bold;color:#ffffff;line-height:1.1;margin-top:8px;">${RT('{{sender_name}}')}</div>`
    + ((sections.headline || '').trim() ? `<div style="font-size:19px;font-weight:bold;color:${d.accent};margin-top:8px;">${RT(sections.headline)}</div>` : '')
    + `<div style="margin-top:14px;">${paras(sections.intro, 'font-size:15px;line-height:1.65;color:#e5e7eb;')}</div>`
    + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${statsRow}</table></td></tr>`
    + `<tr><td style="padding:${pad}px 32px;">${paras(sections.body, 'font-size:15px;line-height:1.65;color:#222222;')}${pills(false)}${highlight(false)}${ctaBlock(false)}</td></tr>`
    + footer(false)
  return shell(inner, 'background:#ffffff;border:1px solid #e5e5e5;')
}

// Extract a usable palette from arbitrary user HTML: most frequent saturated
// colors become primary/accent (near-whites/grays excluded), the most frequent
// light color becomes the page background. Deterministic, no AI cost.
export function extractColorsFromHtml(html) {
  const counts = new Map()
  const raw = String(html || '').toLowerCase().match(/#(?:[0-9a-f]{6}|[0-9a-f]{3})\b/g) || []
  for (let c of raw) {
    if (c.length === 4) c = '#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3]
    counts.set(c, (counts.get(c) || 0) + 1)
  }
  const rgb = (hex) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)]
  const saturation = (hex) => {
    const [r, g, b] = rgb(hex).map(v => v / 255)
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b)
    if (mx === mn) return 0
    return (mx - mn) / (1 - Math.abs(2 * ((mx + mn) / 2) - 1))
  }
  const hue = (hex) => {
    const [r, g, b] = rgb(hex).map(v => v / 255)
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b)
    if (mx === mn) return 0
    let h = 0
    if (mx === r) h = ((g - b) / (mx - mn)) % 6
    else if (mx === g) h = (b - r) / (mx - mn) + 2
    else h = (r - g) / (mx - mn) + 4
    h *= 60
    return h < 0 ? h + 360 : h
  }
  const isNearWhite = (hex) => rgb(hex).every(v => v > 240)
  const isGrayish = (hex) => { const [r, g, b] = rgb(hex); return Math.max(r, g, b) - Math.min(r, g, b) < 18 }
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c)
  const saturated = sorted.filter(c => !isNearWhite(c) && !isGrayish(c) && saturation(c) >= 0.22)
  const primary = saturated[0] || '#111827'
  const accent = saturated.find(c => c !== primary && Math.abs(hue(c) - hue(primary)) > 24)
    || saturated.find(c => c !== primary) || '#f97316'
  const bg = sorted.find(c => {
    const [r, g, b] = rgb(c)
    return (r + g + b) / 3 > 225
  }) || '#ffffff'
  return { primary, accent, bg }
}

export function sectionsToPlainText(sections, senderNameToken = '{{sender_name}}') {
  const parts = []
  if ((sections.headline || '').trim()) parts.push(sections.headline.trim())
  if ((sections.intro || '').trim()) parts.push(sections.intro.trim())
  if ((sections.body || '').trim()) parts.push(sections.body.trim())
  const statLine = (sections.stats || []).filter(s => (s.value || '').trim()).map(s => `${s.value} ${s.label || ''}`.trim()).join(' · ')
  if (statLine) parts.push(statLine)
  if ((sections.skills || '').trim()) parts.push(`Skills: ${sections.skills.trim()}`)
  if ((sections.highlight_title || '').trim() || (sections.highlight_text || '').trim()) {
    parts.push([sections.highlight_title, sections.highlight_text].filter(Boolean).join(' — '))
  }
  if ((sections.cta_text || '').trim()) parts.push(`${sections.cta_text.trim()}: ${sections.cta_link || '{{portfolio_url}}'}`)
  parts.push(senderNameToken)
  return parts.filter(Boolean).join('\n\n')
}
