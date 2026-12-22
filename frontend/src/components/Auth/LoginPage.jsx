import React, { useState, useEffect, useRef, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'

const features = [
  {
    icon: 'fa-solid fa-magnifying-glass',
    title: 'Smart Lead Discovery',
    desc: 'AI-powered search finds qualified leads across industries. Score, rank, and prioritize with precision.',
  },
  {
    icon: 'fa-solid fa-briefcase',
    title: 'Job & Internship Engine',
    desc: 'Automate applications, discover hiring managers, and send personalized connection requests at scale.',
  },
  {
    icon: 'fa-solid fa-map-location-dot',
    title: 'Maps Data Scraper',
    desc: 'Extract business intelligence from Google Maps. Build targeted lead lists from real-world locations.',
  },
]

const rightFeatures = [
  'AI-powered lead scoring',
  'Multi-platform scraping',
  'Automated LinkedIn outreach',
  'Real-time pipeline tracking',
  'Smart resume matching',
]

const PLATFORM_TICKER = [
  'JOBLIA', 'STAGIAIRES', 'REKRUTE', 'ANAPEC', 'LINKEDIN', 'INDEED', 'REMOTEOK',
  'REMOTIVE', 'WEWORKREMOTELY', 'REDDIT', 'MASTODON', 'HACKERNEWS', 'CRAIGSLIST',
  'LIONBRIDGE', 'GOOGLE ALERTS', 'GOOGLE MAPS',
]

const STATS = [
  { value: '15+', label: 'Platforms Scraped' },
  { value: '100', label: 'Keywords / Preset' },
  { value: '7', label: 'Built-in Presets' },
  { value: '18', label: 'Free Tools' },
]

const testimonial = {
  quote: "LEADFinder cut my lead research time by 80%. The LinkedIn automation is a game-changer for outreach.",
  name: 'Mohammed Reqasse',
  role: 'Network Engineer, Morocco',
  initials: 'MR',
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const REMEMBER_KEY = 'leadfinder_remember_email'

function passwordChecks(pw) {
  return [
    { label: '8+ characters', ok: pw.length >= 8 },
    { label: '12+ characters', ok: pw.length >= 12 },
    { label: 'Mixed case', ok: /[a-z]/.test(pw) && /[A-Z]/.test(pw) },
    { label: 'Number or symbol', ok: /\d|[^A-Za-z0-9]/.test(pw) },
  ]
}

function strengthOf(pw) {
  if (!pw) return 0
  const checks = passwordChecks(pw)
  let score = checks.filter(c => c.ok).length
  if (pw.length >= 8 && score < 2) score = 2
  return Math.min(score, 4)
}

const STRENGTH_LABELS = ['', 'Weak', 'Fair', 'Good', 'Strong']
const STRENGTH_COLORS = ['bg-gray-200', 'bg-red-500', 'bg-orange-500', 'bg-amber-400', 'bg-green-600']

export default function LoginPage() {
  const { login, register, loading } = useAuth()
  const navigate = useNavigate()
  const [isRegistering, setIsRegistering] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [shakeNonce, setShakeNonce] = useState(0)
  const [fieldErrors, setFieldErrors] = useState({})
  const [showPassword, setShowPassword] = useState(false)
  const [capsOn, setCapsOn] = useState(false)
  const [remember, setRemember] = useState(false)
  const [success, setSuccess] = useState(false)
  const [visible, setVisible] = useState(false)
  const [agreed, setAgreed] = useState(false)
  const [showPolicy, setShowPolicy] = useState(false)
  const [serverOnline, setServerOnline] = useState(null)
  const containerRef = useRef(null)
  const firstFieldRef = useRef(null)
  const policyCloseRef = useRef(null)

  useEffect(() => { setVisible(true) }, [])

  // Prefill remembered email (sign-in convenience, never the password).
  useEffect(() => {
    try {
      const saved = localStorage.getItem(REMEMBER_KEY)
      if (saved) { setEmail(saved); setRemember(true) }
    } catch { /* private mode */ }
  }, [])

  // Live local-server status (real signal, polled quietly).
  useEffect(() => {
    let alive = true
    const check = async () => {
      try {
        const r = await fetch('/api/health')
        if (alive) setServerOnline(r.ok)
      } catch {
        if (alive) setServerOnline(false)
      }
    }
    check()
    const t = setInterval(check, 15000)
    return () => { alive = false; clearInterval(t) }
  }, [])

  // Autofocus the first field whenever the mode switches.
  useEffect(() => {
    const t = setTimeout(() => firstFieldRef.current?.focus(), 60)
    return () => clearTimeout(t)
  }, [isRegistering])

  // Escape closes the policy modal; focus its close button on open.
  useEffect(() => {
    if (!showPolicy) return undefined
    policyCloseRef.current?.focus()
    const onKey = (e) => { if (e.key === 'Escape') setShowPolicy(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [showPolicy])

  const checks = passwordChecks(password)
  const strength = strengthOf(password)

  const validate = useCallback(() => {
    const errs = {}
    if (isRegistering && name.trim().length < 2) errs.name = 'Enter your full name (at least 2 characters).'
    if (!EMAIL_RE.test(email.trim())) errs.email = 'That email doesn’t look complete — check for typos.'
    if (!password) errs.password = 'Enter your password.'
    else if (isRegistering && password.length < 8) errs.password = 'Use at least 8 characters for a new account.'
    setFieldErrors(errs)
    return Object.keys(errs).length === 0
  }, [isRegistering, name, email, password])

  const failWith = (msg) => {
    setError(msg)
    setShakeNonce(n => n + 1)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    if (!validate()) {
      setShakeNonce(n => n + 1)
      firstFieldRef.current?.focus()
      return
    }
    if (isRegistering && !agreed) {
      failWith('Please confirm you agree to the Terms & Privacy Policy.')
      return
    }
    try {
      if (isRegistering) {
        await register(email.trim(), password, name.trim())
      } else {
        await login(email.trim(), password)
        try {
          if (remember) localStorage.setItem(REMEMBER_KEY, email.trim())
          else localStorage.removeItem(REMEMBER_KEY)
        } catch { /* ignore */ }
      }
      setSuccess(true)
      setTimeout(() => navigate('/'), 900)
    } catch (err) {
      failWith(err.response?.data?.detail || (isRegistering ? 'Registration failed — try again.' : 'Login failed — check your email and password.'))
    }
  }

  const switchMode = (registering) => {
    setIsRegistering(registering)
    setError('')
    setFieldErrors({})
    setShowPassword(false)
    setCapsOn(false)
    setAgreed(false)
    setSuccess(false)
  }

  const fieldClasses = (hasError) =>
    `w-full border-[3px] p-3.5 text-sm font-bold text-black bg-white outline-none transition-all placeholder:text-gray-400 ${hasError ? 'border-red-600' : 'border-black'}`

  const focusProps = {
    onFocus: e => { e.target.style.boxShadow = '1px 1px 0px 0px rgba(0,0,0,1)'; e.target.style.transform = 'translate(3px, 3px)' },
    onBlur: e => { e.target.style.boxShadow = '4px 4px 0px 0px rgba(0,0,0,1)'; e.target.style.transform = 'translate(0, 0)' },
  }

  const FieldError = ({ msg }) => (
    <p className="mt-1.5 text-[11px] font-black text-red-600 flex items-center gap-1.5">
      <i className="fa-solid fa-circle-exclamation"></i>{msg}
    </p>
  )

  return (
    <div className="min-h-screen bg-[#f5f0eb] flex items-center justify-center p-4 md:p-8 relative overflow-x-hidden">
      {/* Noise texture overlay */}
      <div className="fixed inset-0 opacity-[0.03] pointer-events-none z-50" style={{
        backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noise'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noise)'/%3E%3C/svg%3E")`,
      }} />

      {/* Background decorative blobs */}
      <div className="fixed top-[-10%] left-[-5%] w-[40vw] h-[40vw] bg-orange-500/5 rounded-full blur-[120px] pointer-events-none" />
      <div className="fixed bottom-[-10%] right-[-5%] w-[35vw] h-[35vw] bg-orange-600/5 rounded-full blur-[120px] pointer-events-none" />
      <div className="fixed top-[40%] right-[20%] w-[20vw] h-[20vw] bg-orange-400/5 rounded-full blur-[100px] pointer-events-none" />

      {/* Decorative neo-brutalist elements */}
      <div className="fixed top-12 right-16 w-32 h-2 bg-orange-500 rotate-12 hidden lg:block" />
      <div className="fixed bottom-20 left-12 w-24 h-2 bg-black -rotate-6 hidden lg:block" />

      <div
        ref={containerRef}
        className={`w-full max-w-7xl grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 relative z-10 transition-all duration-700 ${visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'}`}
      >
        {/* ===== LEFT COLUMN: Brand radar & features ===== */}
        <div className="lg:col-span-3 space-y-5 order-2 lg:order-1">
          <div
            className="bg-white border-[4px] border-black p-5 lg:p-6 relative overflow-hidden transition-all duration-500 hover:translate-x-[-2px] hover:translate-y-[-2px]"
            style={{
              boxShadow: '8px 8px 0px 0px rgba(0,0,0,1)',
              transitionDelay: '100ms',
              transform: visible ? 'none' : 'translateX(-30px)',
              opacity: visible ? 1 : 0,
            }}
          >
            <div className="absolute -top-[4px] -right-[4px] w-12 h-12 bg-orange-500 border-b-[4px] border-l-[4px] border-black" />

            {/* Radar signature: logo locked in rotating crosshair sweep */}
            <div className="relative w-28 h-28 mb-4">
              <div className="absolute inset-0 rounded-full border-[3px] border-black" />
              <div className="absolute inset-[18%] rounded-full border-[3px] border-black/70" />
              <div className="radar-sweep absolute inset-0 rounded-full" />
              <div className="absolute left-1/2 top-0 bottom-0 w-[3px] -ml-[1px] bg-black/80" />
              <div className="absolute top-1/2 left-0 right-0 h-[3px] -mt-[1px] bg-black/80" />
              <img src="/Logo.webp" alt="" className="absolute inset-0 m-auto w-14 h-14 object-contain" />
              <span className="absolute top-[16%] right-[20%] w-2.5 h-2.5 bg-orange-500 border-2 border-black rounded-full animate-pulse" />
            </div>

            <div className="flex items-center gap-2.5 mb-1">
              <h1 className="text-[2rem] leading-none font-black text-black tracking-tight" style={{ fontFamily: "'Bebas Neue', cursive" }}>
                <span className="text-orange-500">LEAD</span>Finder
              </h1>
            </div>
            <p className="text-sm font-bold text-gray-600 mt-1.5 uppercase tracking-[0.2em]">By MoReqasse</p>
            <p className="text-sm text-gray-600 mt-4 leading-relaxed font-medium">
              Supercharge your outreach with AI-powered lead discovery, job automation, and data scraping — all in one brutalist dashboard.
            </p>

            {/* Live platform ticker */}
            <div className="mt-5 border-t-[3px] border-black pt-3 overflow-hidden" aria-hidden="true">
              <div className="animate-marquee flex whitespace-nowrap w-max">
                {[0, 1].map(copy => (
                  <span key={copy} className="text-[10px] font-black tracking-[0.18em] text-gray-500 uppercase">
                    {PLATFORM_TICKER.map(p => <span key={p} className="mx-2">{p} <span className="text-orange-500">///</span></span>)}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Feature cards */}
          {features.map((f, i) => (
            <div
              key={f.title}
              className="bg-white border-[4px] border-black p-4 relative group cursor-default transition-all duration-300"
              style={{
                boxShadow: '6px 6px 0px 0px rgba(0,0,0,1)',
                transitionDelay: `${200 + i * 100}ms`,
                transform: visible ? 'none' : 'translateX(-30px)',
                opacity: visible ? 1 : 0,
              }}
              onMouseEnter={e => {
                e.currentTarget.style.boxShadow = '8px 8px 0px 0px rgba(0,0,0,1)';
                e.currentTarget.style.transform = 'translate(-2px, -2px)';
              }}
              onMouseLeave={e => {
                e.currentTarget.style.boxShadow = '6px 6px 0px 0px rgba(0,0,0,1)';
                e.currentTarget.style.transform = 'translate(0, 0)';
              }}
            >
              <div className="flex items-start gap-4">
                <div className="w-10 h-10 bg-orange-500 border-[3px] border-black flex items-center justify-center text-white shrink-0">
                  <i className={`${f.icon} text-base`}></i>
                </div>
                <div>
                  <h3 className="font-black text-black text-base uppercase tracking-tight">{f.title}</h3>
                  <p className="text-xs text-gray-600 mt-1.5 leading-relaxed font-medium">{f.desc}</p>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* ===== CENTER COLUMN: Auth Form ===== */}
        <div className="lg:col-span-5 order-1 lg:order-2">
          <div
            className="bg-white border-[4px] border-black p-8 lg:p-10 relative"
            style={{
              boxShadow: '14px 14px 0px 0px rgba(0,0,0,1)',
              transitionDelay: '300ms',
              transform: visible ? 'none' : 'translateY(30px)',
              opacity: visible ? 1 : 0,
            }}
          >
            <div className="absolute top-0 left-0 right-0 h-[5px] bg-orange-500" />

            {/* Toggle tabs */}
            <div className="grid grid-cols-2 border-[3px] border-black mb-7" role="tablist" aria-label="Sign in or register">
              <button
                type="button"
                role="tab"
                aria-selected={!isRegistering}
                className={`py-3.5 text-sm font-black uppercase tracking-wider transition-all focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-orange-300 ${
                  !isRegistering ? 'bg-orange-500 text-white' : 'bg-white text-black hover:bg-orange-100'
                }`}
                onClick={() => switchMode(false)}
              >
                Sign In
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={isRegistering}
                className={`py-3.5 text-sm font-black uppercase tracking-wider transition-all focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-orange-300 ${
                  isRegistering ? 'bg-orange-500 text-white' : 'bg-white text-black hover:bg-orange-100'
                }`}
                onClick={() => switchMode(true)}
              >
                Register
              </button>
            </div>

            <h2 className="text-[2.2rem] font-black text-black leading-none tracking-tight" style={{ fontFamily: "'Bebas Neue', cursive" }}>
              {isRegistering ? 'GET STARTED' : 'WELCOME BACK'}
            </h2>
            <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mt-1.5 mb-7">
              {isRegistering ? 'Create your free account in seconds' : 'Sign in to your dashboard'}
            </p>

            {error && (
              <div key={shakeNonce} role="alert" className="animate-shake bg-red-50 border-[3px] border-red-600 p-3.5 mb-5 flex items-start gap-2.5"
                style={{ boxShadow: '4px 4px 0px 0px rgba(220,38,38,1)' }}
              >
                <i className="fa-solid fa-triangle-exclamation text-red-600 text-sm mt-0.5 shrink-0"></i>
                <p className="text-xs font-bold text-red-700 leading-relaxed">{error}</p>
              </div>
            )}

            {success && (
              <div role="status" className="bg-green-50 border-[3px] border-green-700 p-3.5 mb-5 flex items-center gap-2.5"
                style={{ boxShadow: '4px 4px 0px 0px rgba(21,101,52,1)' }}
              >
                <i className="fa-solid fa-circle-check text-green-700 text-base shrink-0"></i>
                <p className="text-xs font-black text-green-800 uppercase tracking-wider">
                  {isRegistering ? 'Account created — welcome aboard!' : 'Signed in — opening your dashboard…'}
                </p>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-5" noValidate>
              {isRegistering && (
                <div>
                  <label htmlFor="auth-name" className="block text-[11px] font-black text-gray-600 uppercase tracking-wider mb-1.5">Full Name</label>
                  <input
                    id="auth-name"
                    ref={firstFieldRef}
                    className={fieldClasses(fieldErrors.name)}
                    style={{ boxShadow: '4px 4px 0px 0px rgba(0,0,0,1)' }}
                    {...focusProps}
                    placeholder="Your name"
                    value={name}
                    onChange={e => { setName(e.target.value); if (fieldErrors.name) setFieldErrors(f => ({ ...f, name: undefined })) }}
                    required
                    autoComplete="name"
                    aria-invalid={!!fieldErrors.name}
                  />
                  {fieldErrors.name && <FieldError msg={fieldErrors.name} />}
                </div>
              )}

              <div>
                <label htmlFor="auth-email" className="block text-[11px] font-black text-gray-600 uppercase tracking-wider mb-1.5">Email Address</label>
                <input
                  id="auth-email"
                  ref={isRegistering ? undefined : firstFieldRef}
                  className={fieldClasses(fieldErrors.email)}
                  style={{ boxShadow: '4px 4px 0px 0px rgba(0,0,0,1)' }}
                  {...focusProps}
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={e => { setEmail(e.target.value); if (fieldErrors.email) setFieldErrors(f => ({ ...f, email: undefined })) }}
                  onBlur={e => { if (e.target.value && !EMAIL_RE.test(e.target.value.trim())) setFieldErrors(f => ({ ...f, email: 'That email doesn’t look complete — check for typos.' })) }}
                  required
                  autoComplete="email"
                  aria-invalid={!!fieldErrors.email}
                />
                {fieldErrors.email && <FieldError msg={fieldErrors.email} />}
              </div>

              <div>
                <label htmlFor="auth-password" className="block text-[11px] font-black text-gray-600 uppercase tracking-wider mb-1.5">Password</label>
                <div className="relative">
                  <input
                    id="auth-password"
                    className={`${fieldClasses(fieldErrors.password)} pr-12`}
                    style={{ boxShadow: '4px 4px 0px 0px rgba(0,0,0,1)' }}
                    {...focusProps}
                    type={showPassword ? 'text' : 'password'}
                    placeholder="••••••••"
                    value={password}
                    onChange={e => { setPassword(e.target.value); if (fieldErrors.password) setFieldErrors(f => ({ ...f, password: undefined })) }}
                    onKeyUp={e => setCapsOn(!!e.getModifierState?.('CapsLock'))}
                    onKeyDown={e => setCapsOn(!!e.getModifierState?.('CapsLock'))}
                    required
                    autoComplete={isRegistering ? 'new-password' : 'current-password'}
                    aria-invalid={!!fieldErrors.password}
                    aria-describedby={isRegistering ? 'pw-strength pw-help' : capsOn ? 'caps-warn' : undefined}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-black transition-colors p-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400"
                    aria-pressed={showPassword}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    <i className={`fa-solid ${showPassword ? 'fa-eye-slash' : 'fa-eye'} text-lg`}></i>
                  </button>
                </div>
                {fieldErrors.password && <FieldError msg={fieldErrors.password} />}
                {capsOn && (
                  <p id="caps-warn" className="mt-1.5 text-[11px] font-black text-amber-700 flex items-center gap-1.5">
                    <i className="fa-solid fa-arrow-up"></i> Caps Lock is on
                  </p>
                )}

                {isRegistering && (
                  <div id="pw-strength" className="mt-3">
                    <div className="flex items-center gap-2">
                      <div className="flex-1 grid grid-cols-4 gap-1.5" aria-hidden="true">
                        {[1, 2, 3, 4].map(i => (
                          <div key={i} className={`h-2.5 border-2 border-black ${strength >= i ? STRENGTH_COLORS[strength] : 'bg-gray-100'}`} />
                        ))}
                      </div>
                      <span className="text-[10px] font-black uppercase tracking-wider text-gray-600 w-14 text-right">
                        {password ? STRENGTH_LABELS[strength] : ''}
                      </span>
                    </div>
                    <ul id="pw-help" className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1">
                      {checks.map(c => (
                        <li key={c.label} className={`text-[11px] font-bold flex items-center gap-1.5 ${c.ok ? 'text-green-700' : 'text-gray-400'}`}>
                          <i className={`fa-solid ${c.ok ? 'fa-check' : 'fa-minus'} text-[9px]`}></i>{c.label}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {!isRegistering && (
                <label className="flex items-center gap-3 cursor-pointer select-none w-fit">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={e => setRemember(e.target.checked)}
                    className="sr-only peer"
                  />
                  <span className={`w-5 h-5 border-[3px] border-black flex items-center justify-center shrink-0 transition-colors peer-focus-visible:ring-4 peer-focus-visible:ring-orange-300 ${remember ? 'bg-orange-500 text-white' : 'bg-white'}`}>
                    {remember && <i className="fa-solid fa-check text-[10px]"></i>}
                  </span>
                  <span className="text-xs font-bold text-gray-600">Remember my email on this device</span>
                </label>
              )}

              {isRegistering && (
                <label className="flex items-start gap-3 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={agreed}
                    onChange={e => setAgreed(e.target.checked)}
                    className="sr-only peer"
                  />
                  <span className={`w-5 h-5 mt-0.5 border-[3px] border-black flex items-center justify-center shrink-0 transition-colors peer-focus-visible:ring-4 peer-focus-visible:ring-orange-300 ${agreed ? 'bg-orange-500 text-white' : 'bg-white'}`}>
                    {agreed && <i className="fa-solid fa-check text-[10px]"></i>}
                  </span>
                  <span className="text-xs font-bold text-gray-600 leading-relaxed">
                    I agree to the{' '}
                    <button type="button" onClick={(e) => { e.preventDefault(); setShowPolicy(true) }}
                      className="text-orange-600 underline underline-offset-2 decoration-2 hover:text-orange-700 font-black">
                      Terms & Privacy Policy
                    </button>
                    . I understand my data is stored locally on my machine and never sent anywhere else.
                  </span>
                </label>
              )}

              <button
                type="submit"
                disabled={loading || success || (isRegistering && (!agreed || password.length < 8))}
                className="w-full bg-orange-500 border-[3px] border-black text-white font-black py-4 text-sm uppercase tracking-wider transition-all disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-orange-300"
                style={{ boxShadow: '6px 6px 0px 0px rgba(0,0,0,1)' }}
                onMouseEnter={e => {
                  if (!loading && !success) {
                    e.currentTarget.style.boxShadow = '2px 2px 0px 0px rgba(0,0,0,1)';
                    e.currentTarget.style.transform = 'translate(4px, 4px)';
                  }
                }}
                onMouseLeave={e => {
                  e.currentTarget.style.boxShadow = '6px 6px 0px 0px rgba(0,0,0,1)';
                  e.currentTarget.style.transform = 'translate(0, 0)';
                }}
              >
                {success ? (
                  <span className="flex items-center justify-center gap-2.5">
                    <i className="fa-solid fa-circle-check"></i>
                    {isRegistering ? 'Account created!' : 'Welcome back!'}
                  </span>
                ) : loading ? (
                  <span className="flex items-center justify-center gap-2.5">
                    <i className="fa-solid fa-circle-notch fa-spin"></i>
                    {isRegistering ? 'Creating account...' : 'Signing in...'}
                  </span>
                ) : (
                  isRegistering ? 'Create Account' : 'Sign In'
                )}
              </button>
              {isRegistering && password.length > 0 && password.length < 8 && (
                <p className="text-[11px] font-bold text-gray-400 -mt-3">Use at least 8 characters to enable account creation.</p>
              )}
            </form>

            <div className="mt-5 text-center">
              <button
                type="button"
                className="text-xs font-bold text-gray-500 hover:text-orange-600 underline underline-offset-4 decoration-2 transition-colors"
                onClick={() => switchMode(!isRegistering)}
              >
                {isRegistering
                  ? 'Already have an account? Sign In'
                  : "Don't have an account? Register"}
              </button>
            </div>

            {/* Status divider: real server health, not marketing claims */}
            <div className="mt-6 pt-5 border-t-[3px] border-black flex items-center justify-between">
              <span className="text-[10px] font-black text-gray-500 uppercase tracking-[0.15em] flex items-center gap-1.5">
                <i className="fa-solid fa-lock text-[9px]"></i> Local & private
              </span>
              <span className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider" aria-live="polite">
                <span className={`w-2.5 h-2.5 rounded-full border-2 border-black ${serverOnline === null ? 'bg-gray-300' : serverOnline ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`} />
                <span className={serverOnline === false ? 'text-red-600' : 'text-gray-500'}>
                  {serverOnline === null ? 'Checking server…' : serverOnline ? 'Server online' : 'Server offline'}
                </span>
              </span>
            </div>
          </div>
        </div>

        {/* ===== RIGHT COLUMN: Real stats & social proof ===== */}
        <div className="lg:col-span-4 space-y-5 order-3">
          <div className="grid grid-cols-2 gap-4"
            style={{
              transitionDelay: '400ms',
              transform: visible ? 'none' : 'translateX(30px)',
              opacity: visible ? 1 : 0,
            }}
          >
            {STATS.map(s => (
              <div key={s.label} className="bg-white border-[4px] border-black p-3.5 relative transition-all duration-300 hover:translate-x-[-2px] hover:translate-y-[-2px]"
                style={{ boxShadow: '6px 6px 0px 0px rgba(0,0,0,1)' }}
              >
                <p className="text-3xl font-black text-orange-500 leading-none" style={{ fontFamily: "'Bebas Neue', cursive" }}>{s.value}</p>
                <p className="text-[11px] font-black text-gray-600 uppercase tracking-wider mt-1.5">{s.label}</p>
              </div>
            ))}
          </div>

          {/* Testimonial card */}
          <div
            className="bg-orange-500 border-[4px] border-black p-5 relative transition-all duration-300 hover:translate-x-[-2px] hover:translate-y-[-2px]"
            style={{
              boxShadow: '7px 7px 0px 0px rgba(0,0,0,1)',
              transitionDelay: '500ms',
              transform: visible ? 'none' : 'translateX(30px)',
              opacity: visible ? 1 : 0,
            }}
          >
            <span className="text-6xl font-black text-white/20 leading-none absolute top-2 right-4" style={{ fontFamily: "'Space Mono', monospace" }}>"</span>
            <p className="text-sm font-bold text-white leading-relaxed relative z-10">
              "{testimonial.quote}"
            </p>
            <div className="mt-4 flex items-center gap-3 relative z-10">
              <div className="w-10 h-10 bg-black border-[2px] border-white flex items-center justify-center">
                <span className="text-xs font-black text-white">{testimonial.initials}</span>
              </div>
              <div>
                <p className="text-xs font-black text-white">{testimonial.name}</p>
                <p className="text-[10px] font-bold text-orange-200">{testimonial.role}</p>
              </div>
            </div>
          </div>

          {/* Why LEADFinder */}
          <div
            className="bg-white border-[4px] border-black p-5 transition-all duration-300 hover:translate-x-[-2px] hover:translate-y-[-2px]"
            style={{
              boxShadow: '6px 6px 0px 0px rgba(0,0,0,1)',
              transitionDelay: '600ms',
              transform: visible ? 'none' : 'translateX(30px)',
              opacity: visible ? 1 : 0,
            }}
          >
            <h3 className="text-lg font-black text-black leading-none tracking-tight" style={{ fontFamily: "'Bebas Neue', cursive" }}>
              WHY <span className="text-orange-500">LEAD</span>FINDER?
            </h3>
            <div className="mt-4 space-y-3">
              {rightFeatures.map((item) => (
                <div key={item} className="flex items-center gap-3 group">
                  <div className="w-5 h-5 bg-orange-500 border-[2px] border-black flex items-center justify-center shrink-0 group-hover:rotate-45 transition-transform duration-200">
                    <i className="fa-solid fa-check text-white text-[9px]"></i>
                  </div>
                  <span className="text-sm font-bold text-gray-700">{item}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Free forever badge */}
          <div className="text-center"
            style={{
              transitionDelay: '700ms',
              transform: visible ? 'none' : 'translateX(30px)',
              opacity: visible ? 1 : 0,
            }}
          >
            <span className="inline-block bg-black text-white text-[11px] font-black px-5 py-2.5 tracking-[0.15em] uppercase border-[3px] border-orange-500"
              style={{ fontFamily: "'Space Mono', monospace" }}
            >
              Free forever {'/*'} Open source
            </span>
          </div>
        </div>
      </div>

      {/* Policy Modal */}
      {showPolicy && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Terms and Privacy Policy">
          <div className="fixed inset-0 bg-black/60" onClick={() => setShowPolicy(false)} />
          <div className="relative bg-white border-[4px] border-black w-full max-w-2xl max-h-[80vh] overflow-hidden flex flex-col"
            style={{ boxShadow: '12px 12px 0px 0px rgba(0,0,0,1)' }}
          >
            <div className="bg-orange-500 border-b-[4px] border-black px-6 py-4 flex items-center justify-between">
              <h2 className="text-xl font-black text-white uppercase tracking-wider" style={{ fontFamily: "'Bebas Neue', cursive" }}>
                Terms & Privacy Policy
              </h2>
              <button ref={policyCloseRef} onClick={() => setShowPolicy(false)} className="text-white/70 hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white p-1" aria-label="Close policy">
                <i className="fa-solid fa-xmark text-lg"></i>
              </button>
            </div>
            <div className="overflow-y-auto p-6 space-y-5 text-sm text-gray-700 leading-relaxed font-medium">
              <div>
                <h3 className="font-black text-black uppercase tracking-wider text-xs mb-2">1. Open Source & Free Forever</h3>
                <p>LEADFinder is an open source project distributed under the MIT License. It is and will remain completely free of charge. No features are gated behind paywalls, subscriptions, or premium tiers. The source code is publicly available and may be audited by anyone at any time.</p>
              </div>
              <div>
                <h3 className="font-black text-black uppercase tracking-wider text-xs mb-2">2. Your Data Stays on Your Machine</h3>
                <p>LEADFinder is a self-hosted application. All data you enter — leads, resume information, API keys, and any other content — is stored exclusively in the local SQLite database on your own machine. <strong className="text-black">No data is ever transmitted to the developer or any third-party servers.</strong> There are no telemetry services, no analytics tracking, and no phone-home mechanisms of any kind.</p>
              </div>
              <div>
                <h3 className="font-black text-black uppercase tracking-wider text-xs mb-2">3. API Keys & Third-Party Services</h3>
                <p>If you configure API keys for AI providers (GitHub AI, OpenRouter, etc.), those keys are stored locally and used solely to communicate with the services you explicitly configure. LEADFinder has no access to your API keys or the requests made through them.</p>
              </div>
              <div>
                <h3 className="font-black text-black uppercase tracking-wider text-xs mb-2">4. No Responsibility for Automated Actions</h3>
                <p>LEADFinder provides automation tools for lead discovery, outreach, and job applications. You are solely responsible for how you use these tools and for compliance with the terms of service of any platform you interact with (LinkedIn, Reddit, etc.). The developer assumes no liability for consequences arising from automated actions performed by this software.</p>
              </div>
              <div>
                <h3 className="font-black text-black uppercase tracking-wider text-xs mb-2">5. No Warranty</h3>
                <p>LEADFinder is provided "as is" without warranty of any kind, express or implied. The developers make no guarantees about the software's reliability, accuracy, or suitability for any particular purpose.</p>
              </div>
              <div>
                <h3 className="font-black text-black uppercase tracking-wider text-xs mb-2">6. Contact</h3>
                <p>For questions about this policy or the project, visit the GitHub repository or open an issue. LEADFinder does not operate any centralized servers or support desks for this project.</p>
              </div>
            </div>
            <div className="border-t-[4px] border-black px-6 py-4 bg-gray-50 flex items-center justify-between">
              <span className="text-[10px] font-black text-gray-500 uppercase tracking-wider">Last updated: June 2026</span>
              <button onClick={() => { setAgreed(true); setShowPolicy(false) }}
                className="bg-orange-500 border-[3px] border-black text-white font-black text-xs uppercase tracking-wider px-5 py-2 shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] hover:shadow-[5px_5px_0px_0px_rgba(0,0,0,1)] hover:translate-x-[-1px] hover:translate-y-[-1px] transition-all focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-orange-300">
                I Agree
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
