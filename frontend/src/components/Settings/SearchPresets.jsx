import React from 'react'
import { useSettings } from '../../hooks/useSettings'
import ModeSelector, { MODES } from './ModeSelector'
import SystemPromptEditor from './SystemPromptEditor'
import KeywordBuilder from './KeywordBuilder'
import KeywordChips from './KeywordChips'

const RECOMMENDED_PLATFORMS = {
  job_hunter: 'Joblia,Stagiaires,LinkedIn,Indeed,RemoteOK,Remotive,WeWorkRemotely,Rekrute,ANAPEC',
  internship_scout: 'Joblia,Stagiaires,LinkedIn,Indeed,RemoteOK,Remotive,WeWorkRemotely,Rekrute,ANAPEC',
  clients_excavator: 'Reddit,Craigslist,Mastodon,HackerNews',
}

function cleanTermsStr(str) {
  const seen = new Set()
  const out = []
  for (const raw of (str || '').split(',')) {
    const t = raw.trim().replace(/\s+/g, ' ')
    if (!t) continue
    const key = t.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(t)
  }
  return out.join(', ')
}

function termList(str) {
  return (str || '').split(',').map(t => t.trim()).filter(Boolean)
}

const MODE_LABELS = {
  job_hunter: { label: 'Job Hunter', color: 'text-blue-600 bg-blue-50' },
  internship_scout: { label: 'Internship Scout', color: 'text-green-600 bg-green-50' },
  clients_excavator: { label: 'Clients Excavator', color: 'text-amber-600 bg-amber-50' },
}

const BUILT_IN_PRESETS = {
  websites: {
    name: 'Website Development',
    icon: 'fa-solid fa-globe',
    description: 'Find clients looking for website development services',
    mode: 'clients_excavator',
    keywords: {
      search_terms: 'WordPress, WooCommerce, Shopify, PrestaShop, Magento, Webflow, Squarespace, Wix, Elementor, Divi, Drupal, Joomla, Strapi, Sanity, Contentful, Next.js, Nuxt.js, Vue.js, Node.js, Laravel, Symfony, Django, Tailwind, Bootstrap, Figma, Bubble, Framer, Ghost, Gutenberg, Vite, e-commerce, webdesign, référencement, hébergement, refonte, infogérance, responsive, multilingue, SSL, SEO, ووردبريس, شوبيفاي, ووكومرس, ويبفلو, متجر-إلكتروني, website redesign, landing page, ecommerce store, online store, booking website, portfolio website, restaurant website, booking system, clinic website, marketplace website, wordpress developer, woocommerce developer, shopify developer, webflow developer, react developer, nextjs developer, website maintenance, blog migration, headless cms, directory website, création site, site vitrine, site e-commerce, site marchand, site catalogue, site réservation, site immobilier, site restaurant, développeur web, agence web, identité visuelle, hébergement web, تصميم مواقع, إنشاء متجر, تطوير مواقع, build my landing page, need a wordpress developer, hire woocommerce developer urgently, shopify store setup and migration, booking website for my clinic, responsive website for restaurant, multilingual website for real estate agency, website redesign for law firm, real estate website listings platform, migration from wix to wordpress, je cherche un développeur wordpress, création site vitrine restaurant, refonte site internet agence, boutique en ligne avec paiement en ligne, site web multilingue pour cabinet, développeur woocommerce pour boutique, création landing page produits, تصميم موقع إلكتروني لمتجر, تطوير متجر إلكتروني مغربي, إنشاء موقع ويب لشركة',
      platforms: 'Reddit,Craigslist,Mastodon,Indeed,HackerNews',
      exclude_terms: 'free,cheap,budget,beginner,student project'
    }
  },
  network_telecom_jobs: {
    name: 'Network & Telecom - Jobs',
    icon: 'fa-solid fa-tower-broadcast',
    description: 'Network and telecommunications engineering positions',
    mode: 'job_hunter',
    keywords: {
      search_terms: 'CCNA, CCNP, CCIE, BGP, OSPF, IS-IS, MPLS, VLAN, VXLAN, SD-WAN, VoIP, SIP, PSTN, LTE, UMTS, GSM, DWDM, CWDM, ROADM, SONET, SDH, GPON, FTTH, FTTB, DSLAM, SS7, Diameter, SCTP, OpenRAN, MIMO, routage, signalisation, commutation, hertzien, hyperfréquences, multiplexage, téléphonie, satellite, faisceau-hertzien, radiocommunication, سيسكو, هواوي, نوكيا, اتصالات, ألياف-بصرية, network engineer, network administrator, telecom engineer, noc engineer, network security, network operations, transmission engineer, microwave engineer, rf engineer, fiber engineer, core network, ran engineer, transport network, ip network, optical network, packet core, gpon engineer, ftth technician, ingénieur réseau, administrateur réseau, technicien réseau, ingénieur télécom, technicien télécom, réseau informatique, réseau mobile, réseau fibre, supervision réseau, sécurité réseau, réseau optique, ingénierie télécom, exploitant réseau, technicien transmission, مهندس شبكات, تقني شبكات, مهندس اتصالات, senior network security engineer, ip network planning engineer, mobile core network engineer, noc network operations center, optical transport network engineer, ran planning optimization engineer, microwave transmission network engineer, telecom network operations technician, ingénieur réseau et télécommunications, administrateur réseau et systèmes, technicien réseau fibre optique, ingénieur déploiement réseau mobile, superviseur centre des opérations réseau, ingénieur réseau informatique et sécurité, technicien télécommunications et réseaux, ingénieur transmission optique DWDM, responsable exploitation réseau télécom, مهندس شبكات واتصالات, تقني شبكات الحاسوب, مشرف مركز عمليات الشبكة',
      platforms: 'Indeed,HackerNews,Reddit,Joblia,Stagiaires,RemoteOK,Remotive,WeWorkRemotely,Rekrute,ANAPEC',
      exclude_terms: 'intern,internship,student,junior,entry level'
    }
  },
  network_telecom_internship: {
    name: 'Network & Telecom - Internships',
    icon: 'fa-solid fa-tower-broadcast',
    description: 'Network and telecommunications internships',
    mode: 'internship_scout',
    keywords: {
      search_terms: 'CCNA, BGP, OSPF, MPLS, VLAN, VPN, VoIP, LTE, 5G, FTTH, GPON, DWDM, SDH, SONET, SIP, PacketTracer, Wireshark, MikroTik, Cisco, Huawei, Nokia, Ericsson, routage, signalisation, commutation, téléphonie, satellite, hertzien, multiplexage, radiocommunication, soutenance, mémoire, supervision, ADSL, VDSL, Ethernet, WiFi, سيسكو, هواوي, نوكيا, إريكسون, اتصالات, شبكات-الحاسوب, ألياف-بصرية, واي-فاي, networking internship, network intern, telecom intern, noc intern, ccna internship, network trainee, telecom trainee, voip intern, ftth intern, gpon intern, stage réseau, stage télécom, stagiaire réseau, stagiaire télécom, PFE réseau, PFA réseau, PFE télécom, PFA télécom, alternance réseau, alternance télécom, stage DWDM, stage GPON, stage VoIP, stage MPLS, stage routage, stage commutation, stage satellite, stage hertzien, stage WiFi, stage Ethernet, تدريب شبكات, تربص شبكات, تدريب اتصالات, متدرب شبكات, متدرب اتصالات, network engineering internship program, telecom engineering summer internship, ccna internship for students, noc internship network operations, internship in network engineering, internship in telecommunications networks, offre de stage réseau informatique, stage PFE réseaux et télécommunications, stagiaire ingénieur réseau télécom, stage PFA fibre optique FTTH, offre stage PFE supervision réseau, stage de fin études télécom, projet mémoire fin études réseau, stagiaire technicien réseau informatique, stage alternance administrateur réseau, offre alternance ingénieur télécom, stage PFE commutation et routage, تدريب عملي في الشبكات, تربص نهاية الدراسات شبكات, مشروع تخرج شبكات الحاسوب',
      platforms: 'Indeed,Reddit,Joblia,Stagiaires,RemoteOK,Remotive,WeWorkRemotely,Rekrute,ANAPEC',
      exclude_terms: 'senior,lead,manager,principal,5+ years,10 years'
    }
  },
  cybersecurity_jobs: {
    name: 'Cybersecurity - Jobs',
    icon: 'fa-solid fa-shield-halved',
    description: 'Cybersecurity engineering positions',
    mode: 'job_hunter',
    keywords: {
      search_terms: 'SIEM, SOAR, SOC, EDR, XDR, NDR, DLP, IAM, PAM, MFA, WAF, IDS, IPS, OWASP, MITRE, CVE, CVSS, malware, ransomware, phishing, pentest, honeypot, hardening, forensics, CrowdStrike, Splunk, Nessus, Metasploit, cybersécurité, cyberattaque, piratage, hameçonnage, intrusion, rançongiciel, cheval-de-troie, espionnage, vulnérabilité, antivirus, pare-feu, malveillant, أمن-سيبراني, اختراق, برمجيات-خبيثة, هجوم-سيبراني, فدية-إلكترونية, security engineer, security analyst, penetration tester, ethical hacker, soc analyst, siem engineer, threat intelligence, vulnerability analyst, incident responder, security architect, iam engineer, grc analyst, red team, blue team, purple team, application security, cloud security, ot security, ingénieur cybersécurité, analyste cybersécurité, analyste SOC, testeur intrusion, chasseur menaces, réponse incident, gouvernance sécurité, conformité sécurité, sécurité applicative, sécurité cloud, sécurité réseau, protection données, audit sécurité, durcissement système, أمن سيبراني, مختبر اختراق, محلل اختراق, senior soc analyst siem, penetration tester red team, threat intelligence analyst, vulnerability management engineer, incident response team lead, application security testing engineer, cloud security architect aws, cybersecurity operations center analyst, ingénieur cybersécurité et réseaux, analyste sécurité opérations SOC, pentest intrusion et vulnérabilité, responsable sécurité systèmes information, ingénieur réponse incident cybersécurité, chasseur menaces cyberattaque, architecte sécurité cloud et réseau, analyste menace et renseignement cyber, ingénieur durcissement et supervision sécurité, مهندس أمن سيبراني أول, محلل مركز عمليات أمنية, مختبر اختراق معتمد محترف',
      platforms: 'Indeed,HackerNews,Reddit,Joblia,Stagiaires,RemoteOK,Remotive,WeWorkRemotely,Rekrute,ANAPEC',
      exclude_terms: 'intern,internship,student,junior,entry level'
    }
  },
  cybersecurity_internship: {
    name: 'Cybersecurity - Internships',
    icon: 'fa-solid fa-shield-halved',
    description: 'Cybersecurity engineering internships',
    mode: 'internship_scout',
    keywords: {
      search_terms: 'SIEM, SOC, SOAR, EDR, malware, ransomware, phishing, pentest, OWASP, CVE, WAF, IAM, MFA, Splunk, Nessus, Metasploit, Wireshark, BurpSuite, Nmap, Kali, cybersécurité, cyberattaque, piratage, hameçonnage, intrusion, rançongiciel, cheval-de-troie, vulnérabilité, antivirus, pare-feu, soutenance, mémoire, escroquerie, usurpation, fuite-donnees, malveillant, espionnage, أمن-سيبراني, اختراق, برمجيات-خبيثة, هجوم-سيبراني, فدية-إلكترونية, تصيد-احتيالي, قرصنة, حماية-البيانات, cybersecurity intern, security intern, soc intern, pentest intern, siem intern, infosec intern, malware intern, vulnerability intern, grc intern, iam intern, stage cybersécurité, stagiaire cybersécurité, PFE cybersécurité, PFA cybersécurité, stage SOC, stage SIEM, stage pentest, stage intrusion, stage malware, alternance cybersécurité, apprenti cybersécurité, stagiaire SOC, stagiaire pentest, stage rançongiciel, stage hameçonnage, stage vulnérabilité, stage pare-feu, stage antivirus, stage piratage, stage espionnage, متدرب أمن, متدرب اختراق, تدريب قرصنة, تربص سيبراني, تدريب حماية, cybersecurity internship for students, soc analyst internship siem, penetration testing summer internship, internship in information security, threat intelligence internship program, threat analyst intern siem, offre de stage cybersécurité SOC, stage PFE sécurité et cybersécurité, stagiaire ingénieur cybersécurité réseau, stage PFA centre opérations sécurité, offre stage PFE pentest intrusion, stage de fin études cybersécurité, projet mémoire fin études sécurité, stagiaire analyste SOC sécurité, stage alternance analyste cybersécurité, offre alternance pentesteur sécurité, stage PFE réponse incident cyber, تدريب عملي في الأمن السيبراني, تربص نهاية الدراسات أمن, مشروع تخرج اختراق أخلاقي',
      platforms: 'Indeed,Reddit,Joblia,Stagiaires,RemoteOK,Remotive,WeWorkRemotely,Rekrute,ANAPEC',
      exclude_terms: 'senior,lead,manager,principal,5+ years,CISSP required'
    }
  },
  high_ticket_agency: {
    name: 'High-Ticket Tech Agency',
    icon: 'fa-solid fa-gem',
    description: 'Target high-value, specialized agency contracts',
    mode: 'clients_excavator',
    keywords: {
      search_terms: 'MVP, SaaS, Kubernetes, Docker, Terraform, Kafka, RabbitMQ, GraphQL, gRPC, WebSocket, Snowflake, dbt, Stripe, Twilio, SendGrid, Salesforce, HubSpot, Zapier, Airtable, PostgreSQL, Redis, Elasticsearch, AWS, Azure, headless, serverless, infogérance, hébergement, externalisation, sous-traitance, ESN, régie, forfait, TMA, AMOA, référencement, datawarehouse, entrepôt-données, أتمتة, ذكاء-اصطناعي, حوسبة-سحابية, تحليلات-بيانات, تكامل-أنظمة, تطوير-تطبيقات, استشارات-تقنية, fractional CTO, cloud architecture, devops engineer, crm implementation, erp implementation, data pipeline, etl pipeline, api integration, payment integration, stripe integration, hubspot implementation, salesforce implementation, marketing automation, workflow automation, chatbot development, saas development, mvp development, headless architecture, architecture cloud, ingénierie logicielle, développement applicatif, intégration API, automatisation processus, intelligence artificielle, données massives, infogérance cloud, externalisation informatique, conseil informatique, développement SaaS, plateforme SaaS, تطوير تطبيقات, استشارات تقنية, أتمتة عمليات, تحليل بيانات, تكامل أنظمة, custom saas platform development, aws cloud architecture consulting, salesforce crm implementation project, realtime data pipeline kafka, mobile app development agency, ai chatbot development company, headless commerce architecture migration, fractional cto for startups, enterprise api integration services, développement plateforme SaaS sur-mesure, architecture cloud et conteneurs, intégration CRM et ERP entreprise, automatisation workflows métier entreprise, intelligence artificielle et données, infogérance cloud managée entreprise, conseil transformation digitale entreprise, développement application mobile métier, تطوير منصة SaaS مخصصة, استشارات حوسبة سحابية للشركات, أتمتة عمليات الأعمال الذكية',
      platforms: 'Reddit,Craigslist,HackerNews',
      exclude_terms: 'free,cheap,intern,student,beginner,$15/hr'
    }
  },
  broad_freelance: {
    name: 'Broad Freelance Discovery',
    icon: 'fa-solid fa-rocket',
    description: 'Specific freelance services clients hire for: design, video, writing, marketing deliverables',
    mode: 'clients_excavator',
    keywords: {
      search_terms: 'branding, copywriting, wireframe, chatbot, dashboard, scraping, voiceover, illustration, logo-design, pitch-deck, landing-page, motion-design, ui-design, ux-research, SEO, SEM, CRO, A/B-testing, email-marketing, social-media, video-editing, subtitling, maquette, montage, sous-titrage, retouche, doublage, transcription, traduction, correction, rédaction, community-management, référencement, webdesign, charte-graphique, affiche, habillage, تصميم-شعار, مونتاج, ترجمة, تعليق-صوتي, كتابة-محتوى, تصميم-هوية, تسويق-إلكتروني, إدارة-محتوى, logo design, landing page, pitch deck, brand identity, copy writing, video editing, voice over, email marketing, content writing, resume writing, proposal writing, market research, data entry, virtual assistant, translation services, subtitling services, rédaction contenu, correction texte, traduction documents, montage vidéo, sous-titrage vidéo, retouche photo, doublage voix, design logo, identité visuelle, charte graphique, community management, création contenu, référencement SEO, habillage vidéo, تصميم شعار, ترجمة نصوص, كتابة محتوى, تعديل فيديو, تعليق صوتي, logo design for startup company, landing page design for saas, social media management services, video editing for youtube channel, copywriting for landing page, pitch deck design services, email marketing campaign management, resume writing for executives, rédaction contenu pour site web, traduction documents techniques spécialisés, montage vidéo pour réseaux sociaux, retouche photo produit e-commerce, community management pour PME, création identité visuelle entreprise, référencement SEO pour boutique en ligne, sous-titrage vidéo formation en ligne, تصميم شعار احترافي للشركات, كتابة محتوى تسويقي للمواقع, ترجمة نصوص تقنية متخصصة, إدارة محتوى منصات التواصل',
      platforms: 'Reddit,Craigslist,Indeed,HackerNews,Joblia,RemoteOK,Remotive,WeWorkRemotely',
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
  const [confirmDeleteId, setConfirmDeleteId] = React.useState(null)
  const [deleteUndo, setDeleteUndo] = React.useState(null)
  const [deleteUndoSeconds, setDeleteUndoSeconds] = React.useState(5)
  const [hiddenBuiltins, setHiddenBuiltins] = React.useState([])
  const [undoInfo, setUndoInfo] = React.useState(null)
  const [isFork, setIsFork] = React.useState(false)
  const [editorInitial, setEditorInitial] = React.useState('')
  const [showDiscard, setShowDiscard] = React.useState(false)
  const [presetsError, setPresetsError] = React.useState(false)
  const [showBuiltins, setShowBuiltins] = React.useState(true)

  React.useEffect(() => {
    if (loading) return
    const active = getValue('search_preset_active') || 'websites'
    setActivePreset(active)
    const savedPresets = getValue('search_presets_list')
    if (savedPresets) {
      try { setCustomPresets(JSON.parse(savedPresets)) } catch (e) { setPresetsError(true) }
    }
    const hiddenRaw = getValue('hidden_builtin_presets')
    if (hiddenRaw) setHiddenBuiltins(hiddenRaw.split(',').map(s => s.trim()).filter(Boolean))
  }, [loading])

  React.useEffect(() => {
    if (!deleteUndo) return undefined
    setDeleteUndoSeconds(5)
    const timer = setInterval(() => {
      setDeleteUndoSeconds(s => Math.max(0, s - 1))
    }, 1000)
    return () => clearInterval(timer)
  }, [deleteUndo])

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
        search_presets_list: getValue('search_presets_list'),
      }
      const updates = {
        search_preset_active: presetId,
        search_keywords: preset.keywords.search_terms,
        search_platforms: preset.keywords.platforms,
        search_exclude: preset.keywords.exclude_terms
      }
      if (preset.mode) updates.search_mode = preset.mode
      Object.entries(updates).forEach(([k, v]) => setValue(k, v))
      const undoLabel = `Applied "${preset.name}"`
      setUndoInfo({ label: undoLabel, snapshot })
      setTimeout(() => setUndoInfo(cur => (cur && cur.label === undoLabel ? null : cur)), 20000)
      return updates
    }
    return {}
  }

  const openEditor = (preset = null, fork = false) => {
    let name = ''
    let keywords = ''
    let platforms = ''
    let exclude = ''
    let mode = ''
    if (preset) {
      setEditingId(fork ? null : preset.id)
      // Editing the ACTIVE preset loads the live settings values, so tweaks
      // made elsewhere (e.g. Get Leads page) are never silently discarded.
      const isActiveEdit = !fork && preset.id === activePreset
      name = fork ? `${preset.name} (copy)` : preset.name
      keywords = cleanTermsStr(isActiveEdit ? getValue('search_keywords', preset.keywords.search_terms) : preset.keywords.search_terms)
      platforms = isActiveEdit ? getValue('search_platforms', preset.keywords.platforms) : preset.keywords.platforms
      exclude = cleanTermsStr(isActiveEdit ? getValue('search_exclude', preset.keywords.exclude_terms) : preset.keywords.exclude_terms)
      mode = isActiveEdit ? (getValue('search_mode', preset.mode || '') || '') : (preset.mode || '')
    } else {
      setEditingId(null)
    }
    setIsFork(!!fork)
    setPresetName(name)
    setCustomKeywords(keywords)
    setCustomPlatforms(platforms)
    setCustomExclude(exclude)
    setCustomMode(mode)
    setEditorInitial(JSON.stringify({ name, keywords, platforms, exclude, mode }))
    setShowDiscard(false)
    setIsEditorOpen(true)
  }

  const editorDirty = editorInitial !== '' && JSON.stringify({
    name: presetName, keywords: customKeywords, platforms: customPlatforms,
    exclude: customExclude, mode: customMode,
  }) !== editorInitial

  const requestCloseEditor = () => {
    if (editorDirty) {
      setShowDiscard(true)
    } else {
      setIsEditorOpen(false)
    }
  }

  const saveCustomPreset = () => {
    const cleanKeywords = cleanTermsStr(customKeywords)
    const excludeSet = new Set(termList(customExclude).map(t => t.toLowerCase()))
    // Exclude wins on overlap (scrapers skip exclude hits) — drop those from include.
    const finalKeywords = termList(cleanKeywords)
      .filter(t => !excludeSet.has(t.toLowerCase()))
      .join(', ')
    const existing = editingId ? customPresets.find(p => p.id === editingId) : null
    const newPreset = {
      id: editingId || `custom_${Date.now()}`,
      name: presetName.trim() || 'Untitled Preset',
      icon: 'fa-solid fa-gear',
      description: customMode ? `Custom preset · ${MODE_LABELS[customMode]?.label || customMode}` : 'Custom preset',
      mode: customMode || undefined,
      createdAt: existing?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      keywords: {
        search_terms: finalKeywords,
        platforms: customPlatforms,
        exclude_terms: cleanTermsStr(customExclude)
      }
    }
    let updatedPresets
    if (editingId) {
      updatedPresets = customPresets.map(p => p.id === editingId ? newPreset : p)
    } else {
      updatedPresets = [...customPresets, newPreset]
    }
    // Snapshot BEFORE saving so Undo can restore list + live settings exactly.
    const snapshot = {
      search_preset_active: getValue('search_preset_active'),
      search_keywords: getValue('search_keywords'),
      search_platforms: getValue('search_platforms'),
      search_exclude: getValue('search_exclude'),
      search_mode: getValue('search_mode'),
      search_presets_list: getValue('search_presets_list'),
    }
    const previousListRaw = getValue('search_presets_list') || ''
    setCustomPresets(updatedPresets)
    const updates = {
      search_presets_list: JSON.stringify(updatedPresets),
      search_presets_backup: previousListRaw,
    }
    const isNew = !editingId
    const wasActive = !!editingId && editingId === activePreset
    // New presets become active; editing the active preset applies live.
    // Editing an inactive preset only updates the list — live settings stay.
    if (isNew || wasActive) {
      updates.search_preset_active = newPreset.id
      updates.search_keywords = newPreset.keywords.search_terms
      updates.search_platforms = newPreset.keywords.platforms
      updates.search_exclude = newPreset.keywords.exclude_terms
      updates.search_mode = customMode || ''
      setActivePreset(newPreset.id)
    }
    saveAll(updates)
    const undoLabel = isNew ? `Created "${newPreset.name}"` : `Saved "${newPreset.name}"`
    setUndoInfo({ label: undoLabel, snapshot })
    setTimeout(() => setUndoInfo(cur => (cur && cur.label === undoLabel ? null : cur)), 20000)
    setShowDiscard(false)
    setIsEditorOpen(false)
  }

  const undoApply = () => {
    if (!undoInfo) return
    saveAll(undoInfo.snapshot)
    if (undoInfo.snapshot.search_presets_list) {
      try { setCustomPresets(JSON.parse(undoInfo.snapshot.search_presets_list)) } catch (e) { /* keep current list */ }
    }
    setActivePreset(undoInfo.snapshot.search_preset_active || 'websites')
    setUndoInfo(null)
  }

  const applyPreset = (presetId) => {
    if (confirmPresetId !== presetId) {
      setConfirmPresetId(presetId)
      setTimeout(() => setConfirmPresetId(cur => (cur === presetId ? null : cur)), 3000)
      return
    }
    setConfirmPresetId(null)
    loadPreset(presetId)
  }

  const visibleBuiltinEntries = () => Object.entries(BUILT_IN_PRESETS)
    .filter(([id]) => !hiddenBuiltins.includes(id))

  const handleDeletePreset = (kind, presetId) => {
    const isCustom = kind === 'custom'
    const target = isCustom
      ? customPresets.find(p => p.id === presetId)
      : (BUILT_IN_PRESETS[presetId] ? { id: presetId, name: BUILT_IN_PRESETS[presetId].name } : null)
    if (!target) return
    if (confirmDeleteId !== presetId) {
      setConfirmDeleteId(presetId)
      setTimeout(() => setConfirmDeleteId(cur => (cur === presetId ? null : cur)), 4000)
      return
    }
    setConfirmDeleteId(null)

    const snapshot = {
      search_preset_active: getValue('search_preset_active'),
      search_keywords: getValue('search_keywords'),
      search_platforms: getValue('search_platforms'),
      search_exclude: getValue('search_exclude'),
      search_mode: getValue('search_mode'),
      search_presets_list: getValue('search_presets_list'),
      hidden_builtin_presets: getValue('hidden_builtin_presets'),
    }

    // Position for the undo bar: directly below the row above the deleted one
    // (null = bar goes at the top of its list).
    let afterId = null
    if (isCustom) {
      const idx = customPresets.findIndex(p => p.id === presetId)
      afterId = idx > 0 ? customPresets[idx - 1].id : null
    } else {
      const visible = visibleBuiltinEntries()
      const idx = visible.findIndex(([id]) => id === presetId)
      afterId = idx > 0 ? visible[idx - 1][0] : null
    }

    const updates = {}
    if (isCustom) {
      const updatedPresets = customPresets.filter(p => p.id !== presetId)
      setCustomPresets(updatedPresets)
      updates.search_presets_list = JSON.stringify(updatedPresets)
      updates.search_presets_backup = snapshot.search_presets_list || ''
      if (activePreset === presetId) {
        const remainingBuiltins = visibleBuiltinEntries()
        const fallbackCustom = updatedPresets[updatedPresets.length - 1]
        const fallbackId = fallbackCustom
          ? fallbackCustom.id
          : (remainingBuiltins.some(([id]) => id === 'websites') ? 'websites' : (remainingBuiltins[0]?.[0] || null))
        if (fallbackId) Object.assign(updates, loadPreset(fallbackId))
      }
    } else {
      const newHidden = [...hiddenBuiltins, presetId]
      setHiddenBuiltins(newHidden)
      updates.hidden_builtin_presets = newHidden.join(',')
      if (activePreset === presetId) {
        const remainingBuiltins = visibleBuiltinEntries().filter(([id]) => id !== presetId)
        const fallbackCustom = customPresets[customPresets.length - 1]
        const fallbackId = fallbackCustom
          ? fallbackCustom.id
          : (remainingBuiltins.some(([id]) => id === 'websites') ? 'websites' : (remainingBuiltins[0]?.[0] || null))
        if (fallbackId) {
          Object.assign(updates, loadPreset(fallbackId))
        } else {
          updates.search_preset_active = ''
          setActivePreset('')
        }
      }
    }
    saveAll(updates)

    const undoEntry = { kind, name: target.name, afterId, snapshot, at: Date.now() }
    setDeleteUndo(undoEntry)
    setTimeout(() => setDeleteUndo(cur => (cur && cur.at === undoEntry.at ? null : cur)), 5000)
  }

  const undoDelete = () => {
    if (!deleteUndo) return
    const { snapshot, kind } = deleteUndo
    saveAll(snapshot)
    if (kind === 'custom' && snapshot.search_presets_list) {
      try { setCustomPresets(JSON.parse(snapshot.search_presets_list)) } catch (e) { /* keep current list */ }
    }
    if (kind === 'builtin') {
      setHiddenBuiltins((snapshot.hidden_builtin_presets || '').split(',').map(s => s.trim()).filter(Boolean))
    }
    setActivePreset(snapshot.search_preset_active || 'websites')
    setDeleteUndo(null)
  }

  const renderDeleteUndoBar = () => (
    <div className="w-full bg-orange-500 border-[3px] border-black shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] px-4 py-2.5 flex items-center justify-between gap-3">
      <span className="text-white text-xs font-black uppercase tracking-wider">
        <i className="fa-solid fa-trash-can mr-2"></i>Deleted “{deleteUndo.name}”
        <span className="ml-2 bg-black text-white px-1.5 py-0.5 text-[10px]">{deleteUndoSeconds}s</span>
      </span>
      <button onClick={undoDelete} className="bg-white border-2 border-black text-gray-800 text-[11px] font-black uppercase tracking-wider px-3 py-1.5 hover:text-orange-600 shrink-0">
        <i className="fa-solid fa-rotate-left mr-1.5"></i>Undo
      </button>
    </div>
  )

  const restoreBackup = () => {
    const raw = getValue('search_presets_backup')
    if (!raw) return
    try {
      const parsed = JSON.parse(raw)
      setCustomPresets(parsed)
      saveAll({ search_presets_list: raw })
      setPresetsError(false)
    } catch (e) { /* backup unreadable too — keep the error visible */ }
  }

  const allPlatforms = ['Reddit', 'Craigslist', 'Mastodon', 'Indeed', 'HackerNews', 'Google Alerts', 'LinkedIn', 'Lionbridge', 'Joblia', 'Stagiaires', 'RemoteOK', 'Remotive', 'WeWorkRemotely', 'Rekrute', 'ANAPEC']

  const togglePlatform = (platform) => {
    const current = customPlatforms.split(',').filter(p => p.trim())
    if (current.includes(platform)) {
      setCustomPlatforms(current.filter(p => p !== platform).join(','))
    } else {
      setCustomPlatforms([...current, platform].join(','))
    }
  }

  const editorKeywordCount = termList(customKeywords).length
  const editorExcludeCount = termList(customExclude).length
  const editorPlatformCount = termList(customPlatforms).length
  const editorOverlapCount = (() => {
    const inc = new Set(termList(customKeywords).map(t => t.toLowerCase()))
    return termList(customExclude).filter(t => inc.has(t.toLowerCase())).length
  })()
  const isDuplicateName = !!presetName.trim() && customPresets.some(
    p => p.id !== editingId && p.name.trim().toLowerCase() === presetName.trim().toLowerCase()
  )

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
        {(preset.icon && preset.icon.startsWith('fa-'))
          ? <i className={`${preset.icon} text-orange-500 text-lg w-5 text-center shrink-0`}></i>
          : <i className="fa-solid fa-gear text-orange-500 text-lg w-5 text-center shrink-0"></i>}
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
            {preset.updatedAt && <> &nbsp;·&nbsp; edited {new Date(preset.updatedAt).toLocaleDateString()}</>}
          </p>
        </div>
        <div className="flex gap-1 shrink-0">
          {!active && (confirmPresetId === id ? (
            <button
              onClick={() => applyPreset(id)}
              className="bg-orange-500 border-[2px] border-black text-white font-black text-[10px] uppercase tracking-wider px-2.5 py-1 hover:bg-orange-600"
              title="Confirm: replaces your current keywords, platforms, exclude and mode">
              <i className="fa-solid fa-check mr-1"></i>Confirm?
            </button>
          ) : (
            <button
              onClick={() => applyPreset(id)}
              className={`${actionBtn} hover:text-orange-500`}
              title="Apply this preset (replaces current keywords)">
              Apply
            </button>
          ))}
          {custom ? (
            <>
              <button
                onClick={() => openEditor(preset)}
                className={`${actionBtn} hover:text-orange-500`}
                title="Edit preset">
                <i className="fa-solid fa-pen-to-square"></i> Edit
              </button>
              <button
                onClick={() => openEditor(preset, true)}
                className={`${actionBtn} hover:text-orange-500`}
                title="Duplicate as a new preset">
                <i className="fa-solid fa-copy"></i> Copy
              </button>
              {confirmDeleteId === preset.id ? (
                <button
                  onClick={() => handleDeletePreset('custom', preset.id)}
                  className="bg-red-500 border-[2px] border-black text-white font-black text-[10px] uppercase tracking-wider px-2.5 py-1 hover:bg-red-600"
                  title={active
                    ? `Delete "${preset.name}"? It is active — another preset will be applied instead. 5s undo below.`
                    : `Delete "${preset.name}"? 5s undo below.`}>
                  <i className="fa-solid fa-trash-can mr-1"></i>Confirm?
                </button>
              ) : (
                <button
                  onClick={() => handleDeletePreset('custom', preset.id)}
                  className={`${actionBtn} hover:text-red-500`}
                  title={active
                    ? `Delete "${preset.name}" (active — another preset will be applied)`
                    : `Delete "${preset.name}"`}>
                  <i className="fa-solid fa-trash-can"></i> Del
                </button>
              )}
            </>
          ) : (
            <>
              <button
                onClick={() => openEditor({ ...preset, id, mode: preset.mode || '' }, true)}
                className={`${actionBtn} hover:text-orange-500`}
                title="Fork as custom preset">
                <i className="fa-solid fa-code-fork"></i> Fork
              </button>
              {confirmDeleteId === id ? (
                <button
                  onClick={() => handleDeletePreset('builtin', id)}
                  className="bg-red-500 border-[2px] border-black text-white font-black text-[10px] uppercase tracking-wider px-2.5 py-1 hover:bg-red-600"
                  title={active
                    ? `Delete built-in "${preset.name}"? It is active — another preset will be applied instead. 5s undo below.`
                    : `Delete built-in "${preset.name}"? 5s undo below.`}>
                  <i className="fa-solid fa-trash-can mr-1"></i>Confirm?
                </button>
              ) : (
                <button
                  onClick={() => handleDeletePreset('builtin', id)}
                  className={`${actionBtn} hover:text-red-500`}
                  title={active
                    ? `Delete built-in "${preset.name}" (active — another preset will be applied)`
                    : `Delete built-in "${preset.name}"`}>
                  <i className="fa-solid fa-trash-can"></i> Del
                </button>
              )}
            </>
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
        {presetsError && (
          <div className="bg-red-50 border-[3px] border-black shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] px-4 py-3 flex items-center justify-between gap-3 flex-wrap">
            <span className="text-red-700 text-xs font-black uppercase tracking-wider">
              <i className="fa-solid fa-triangle-exclamation mr-2"></i>Saved presets could not be read. They are not deleted yet.
            </span>
            <span className="flex gap-2">
              {getValue('search_presets_backup') && (
                <button onClick={restoreBackup} className="bg-white border-2 border-black text-gray-800 text-[11px] font-black uppercase tracking-wider px-3 py-1.5 hover:text-orange-600">
                  <i className="fa-solid fa-box-archive mr-1.5"></i>Restore backup
                </button>
              )}
              <button onClick={() => setPresetsError(false)} className="bg-white border-2 border-black text-gray-800 text-[11px] font-black uppercase tracking-wider px-3 py-1.5 hover:text-red-500">
                Dismiss
              </button>
            </span>
          </div>
        )}
        {undoInfo && (
          <div className="bg-orange-500 border-[3px] border-black shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] px-4 py-2.5 flex items-center justify-between gap-3">
            <span className="text-white text-xs font-black uppercase tracking-wider">
              <i className="fa-solid fa-check mr-2"></i>{undoInfo.label}
            </span>
            <button onClick={undoApply} className="bg-white border-2 border-black text-gray-800 text-[11px] font-black uppercase tracking-wider px-3 py-1.5 hover:text-orange-600">
              <i className="fa-solid fa-rotate-left mr-1.5"></i>Undo
            </button>
          </div>
        )}
        {/* Preset rows (built-in + custom, compact) */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-black uppercase tracking-widest text-gray-500">
              Built-in presets <span className="text-gray-400">({hiddenBuiltins.length ? `${visibleBuiltinEntries().length}/${Object.keys(BUILT_IN_PRESETS).length}` : Object.keys(BUILT_IN_PRESETS).length})</span>
            </span>
            <button onClick={() => setShowBuiltins(v => !v)} className="text-[10px] font-black uppercase tracking-widest text-gray-500 hover:text-orange-600 flex items-center gap-1.5">
              <i className={`fa-solid ${showBuiltins ? 'fa-chevron-up' : 'fa-chevron-down'}`}></i> {showBuiltins ? 'Hide' : 'Show'}
            </button>
          </div>
          {showBuiltins && (
            <div className="space-y-2">
              {deleteUndo && deleteUndo.kind === 'builtin' && deleteUndo.afterId === null && renderDeleteUndoBar()}
              {visibleBuiltinEntries().map(([id, preset]) => (
                <React.Fragment key={id}>
                  {renderPresetRow(preset, id, false)}
                  {deleteUndo && deleteUndo.kind === 'builtin' && deleteUndo.afterId === id && renderDeleteUndoBar()}
                </React.Fragment>
              ))}
            </div>
          )}
          {!showBuiltins && deleteUndo && deleteUndo.kind === 'builtin' && renderDeleteUndoBar()}
        </div>
        {(customPresets.length > 0 || (deleteUndo && deleteUndo.kind === 'custom')) && (
          <div>
            <div className="mb-2">
              <span className="text-[10px] font-black uppercase tracking-widest text-gray-500">
                Your presets <span className="text-gray-400">({customPresets.length})</span>
              </span>
            </div>
            <div className="space-y-2">
              {deleteUndo && deleteUndo.kind === 'custom' && deleteUndo.afterId === null && renderDeleteUndoBar()}
              {customPresets.map((preset) => (
                <React.Fragment key={preset.id}>
                  {renderPresetRow(preset, preset.id, true)}
                  {deleteUndo && deleteUndo.kind === 'custom' && deleteUndo.afterId === preset.id && renderDeleteUndoBar()}
                </React.Fragment>
              ))}
            </div>
          </div>
        )}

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
                {isFork ? 'Fork Preset' : (editingId ? 'Edit Preset' : 'Create Preset')}
              </h3>
              <button onClick={requestCloseEditor}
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
                {isDuplicateName && (
                  <p className="text-[10px] font-bold text-red-600 mt-1.5">
                    <i className="fa-solid fa-triangle-exclamation mr-1"></i>Another preset already uses this name — saving will create two presets with the same name.
                  </p>
                )}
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
                {editorKeywordCount > 0 && editorKeywordCount < 50 && (
                  <p className="text-[10px] font-bold text-orange-600 mt-1">
                    <i className="fa-solid fa-triangle-exclamation mr-1"></i>Only {editorKeywordCount} terms — offers written differently will be missed. 50+ recommended.
                  </p>
                )}
                {editorOverlapCount > 0 && (
                  <p className="text-[10px] font-bold text-red-600 mt-1">
                    <i className="fa-solid fa-triangle-exclamation mr-1"></i>{editorOverlapCount} term{editorOverlapCount === 1 ? '' : 's'} in both include and exclude. Exclude wins — they will be removed from keywords on save.
                  </p>
                )}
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
                {editorPlatformCount === 0 && (
                  <p className="text-[10px] font-bold text-red-600 mt-1.5">
                    <i className="fa-solid fa-triangle-exclamation mr-1"></i>Pick at least one platform — otherwise this preset can never find anything.
                  </p>
                )}
              </div>
              <div>
                <label className="block text-[10px] font-black text-gray-500 uppercase tracking-widest mb-1.5">Exclude Terms (optional)</label>
                <KeywordChips value={customExclude} onChange={setCustomExclude} placeholder="senior, CDI, manager..." small />
                <p className="text-[10px] font-bold text-gray-400 mt-1.5">Any offer containing one of these is skipped.</p>
              </div>
            </div>
            {showDiscard && (
              <div className="px-6 py-3 border-t-[3px] border-black bg-red-50 flex items-center justify-between gap-3 flex-wrap">
                <span className="text-red-700 text-xs font-black uppercase tracking-wider">
                  <i className="fa-solid fa-triangle-exclamation mr-2"></i>Discard unsaved changes?
                </span>
                <span className="flex gap-2">
                  <button onClick={() => setShowDiscard(false)} className="bg-white border-2 border-black text-gray-800 text-[11px] font-black uppercase tracking-wider px-3 py-1.5 hover:text-orange-600">
                    Keep editing
                  </button>
                  <button onClick={() => { setShowDiscard(false); setIsEditorOpen(false) }} className="bg-red-500 border-2 border-black text-white text-[11px] font-black uppercase tracking-wider px-3 py-1.5 hover:bg-red-600">
                    Discard
                  </button>
                </span>
              </div>
            )}
            <div className="px-6 py-4 border-t-[3px] border-black bg-[#f5f0eb] flex justify-end gap-3">
              <button onClick={requestCloseEditor}
                className="bg-white border-[3px] border-black text-gray-600 font-black text-xs uppercase tracking-wider px-5 py-2.5 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-[-1px] hover:translate-y-[-1px] transition-all">
                Cancel
              </button>
              <button onClick={saveCustomPreset} disabled={saving || !presetName.trim() || !customKeywords.trim() || editorPlatformCount === 0}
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
