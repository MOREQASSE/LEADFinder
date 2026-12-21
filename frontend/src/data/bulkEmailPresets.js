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

export function sectionsToPlainText(sections, senderNameToken = '{{sender_name}}') {
  const parts = []
  if ((sections.intro || '').trim()) parts.push(sections.intro.trim())
  if ((sections.body || '').trim()) parts.push(sections.body.trim())
  if ((sections.cta_text || '').trim()) parts.push(`${sections.cta_text.trim()}: ${sections.cta_link || '{{portfolio_url}}'}`)
  parts.push(senderNameToken)
  return parts.filter(Boolean).join('\n\n')
}
