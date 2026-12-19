import React from 'react'
import api from '../../services/api'

const RECOMMENDED_MODELS = {
  openrouter: [
    { value: 'nvidia/nemotron-3.5-lightning:free', label: 'Nemotron 3.5 Lightning (1M)' },
    { value: 'google/gemma-4-31b-it:free', label: 'Gemma 4 31B (262K)' },
    { value: 'google/gemma-4-26b-a4b-it:free', label: 'Gemma 4 26B (262K)' },
    { value: 'cohere/north-mini-code:free', label: 'North Mini Code (256K)' },
    { value: 'thinkingmachines/inkling-small:free', label: 'Inkling Small (1M)' },
  ],
  github: [
    { value: 'gpt-4o-mini', label: 'GPT-4o Mini (128K)' },
    { value: 'gpt-4o', label: 'GPT-4o (128K)' },
    { value: 'DeepSeek-R1', label: 'DeepSeek R1 (128K)' },
    { value: 'Llama-3.3-70B-Instruct', label: 'Llama 3.3 70B (128K)' },
    { value: 'Phi-4', label: 'Phi-4 (16K)' },
  ],
  azure: [
    { value: 'gpt-4o-mini', label: 'GPT-4o Mini (128K)' },
    { value: 'gpt-4o', label: 'GPT-4o (128K)' },
    { value: 'DeepSeek-R1', label: 'DeepSeek R1 (128K)' },
    { value: 'Llama-3.3-70B-Instruct', label: 'Llama 3.3 70B (128K)' },
    { value: 'Phi-4', label: 'Phi-4 (16K)' },
  ],
  openai: [
    { value: 'gpt-4o', label: 'GPT-4o' },
    { value: 'gpt-4o-mini', label: 'GPT-4o Mini' },
    { value: 'gpt-4-turbo', label: 'GPT-4 Turbo' },
    { value: 'gpt-3.5-turbo', label: 'GPT-3.5 Turbo' },
  ],
  anthropic: [
    { value: 'claude-3-5-sonnet-latest', label: 'Claude 3.5 Sonnet' },
    { value: 'claude-3-5-haiku-latest', label: 'Claude 3.5 Haiku' },
    { value: 'claude-3-opus-latest', label: 'Claude 3 Opus' },
  ],
  google: [
    { value: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash (1M)' },
    { value: 'gemini-2.5-flash-lite', label: 'Gemini 2.5 Flash-Lite (1M)' },
    { value: 'gemini-3.5-flash', label: 'Gemini 3.5 Flash (1M)' },
    { value: 'gemini-3.6-flash', label: 'Gemini 3.6 Flash (1M)' },
  ],
  groq: [
    { value: 'openai/gpt-oss-120b', label: 'GPT-OSS 120B (131K)' },
    { value: 'openai/gpt-oss-20b', label: 'GPT-OSS 20B (131K)' },
    { value: 'qwen/qwen3-8-27b', label: 'Qwen 3.8 27B (262K)' },
    { value: 'qwen/qwen3-6-27b', label: 'Qwen 3.6 27B (131K)' },
  ],
  cerebras: [
    { value: 'gpt-oss-120b', label: 'GPT-OSS 120B (128K)' },
    { value: 'llama-3.3-70b', label: 'Llama 3.3 70B (128K)' },
    { value: 'qwen-3-32b', label: 'Qwen 3 32B (32K)' },
    { value: 'llama-3.1-8b', label: 'Llama 3.1 8B (128K)' },
  ],
  mistral: [
    { value: 'mistral-small-latest', label: 'Mistral Small (256K)' },
    { value: 'mistral-medium-latest', label: 'Mistral Medium (256K)' },
    { value: 'mistral-large-latest', label: 'Mistral Large (256K)' },
    { value: 'codestral-latest', label: 'Codestral (256K)' },
  ],
  cohere: [
    { value: 'command-r-plus', label: 'Command R+ (128K)' },
    { value: 'command-r', label: 'Command R (128K)' },
  ],
  xai: [
    { value: 'grok-4.3', label: 'Grok 4.3 (1M)' },
    { value: 'grok-4.6', label: 'Grok 4.6 (500K)' },
    { value: 'grok-4.7', label: 'Grok 4.7 (500K)' },
  ],
  pollinations: [
    { value: 'gpt-oss', label: 'GPT-OSS 20B (128K)' },
  ],
}

const PROVIDER_LABELS = {
  openrouter: 'OpenRouter',
  github: 'GitHub AI',
  azure: 'Azure AI Inference',
  openai: 'OpenAI',
  anthropic: 'Anthropic',
  google: 'Google Gemini',
  groq: 'Groq',
  cerebras: 'Cerebras',
  mistral: 'Mistral AI',
  cohere: 'Cohere',
  xai: 'Grok (xAI)',
  pollinations: 'Pollinations',
}

// Provider-specific free-key guides (Oct 2026). Shown only for the selected provider.
const PROVIDER_GUIDES = {
  openrouter: {
    badge: 'FREE · NO CARD',
    lines: [
      '1. Sign up at openrouter.ai (Google/GitHub login, no credit card).',
      '2. Top-right menu → Keys → Create Key, paste it above.',
      '3. Free :free models: ~20 requests/min, 50 requests/day (1,000/day after $10 lifetime credit).',
    ],
    link: { text: 'Get a free OpenRouter key →', url: 'https://openrouter.ai/keys' },
  },
  github: {
    badge: 'FREE · NO CARD',
    lines: [
      '1. Go to github.com/settings/tokens → Generate new token (classic), no scopes needed.',
      '2. Paste the token above. Free Models catalog, rate-limited per account.',
      '3. Use plain model names (gpt-4o-mini, DeepSeek-R1), not provider/name format.',
    ],
    link: { text: 'Create a GitHub token →', url: 'https://github.com/settings/tokens' },
  },
  azure: {
    badge: 'FREE · NO CARD',
    lines: [
      '1. Uses the same free GitHub personal token (no scopes) — no Azure subscription needed.',
      '2. Served at models.inference.ai.azure.com. Same free Models catalog as GitHub AI.',
      '3. Use plain model names (gpt-4o-mini, DeepSeek-R1).',
    ],
    link: { text: 'GitHub Models catalog →', url: 'https://github.com/marketplace/models' },
  },
  openai: {
    badge: 'PAID',
    lines: [
      '1. platform.openai.com → API keys → Create new secret key (needs billing).',
      '2. No permanent free tier — check for trial credits on new accounts.',
    ],
    link: { text: 'OpenAI API keys →', url: 'https://platform.openai.com/api-keys' },
  },
  anthropic: {
    badge: 'PAID',
    lines: [
      '1. console.anthropic.com → API Keys (needs billing).',
      '2. No permanent free tier — check for trial credits on new accounts.',
    ],
    link: { text: 'Anthropic console →', url: 'https://console.anthropic.com/' },
  },
  google: {
    badge: 'FREE · NO CARD',
    lines: [
      '1. Go to aistudio.google.com → Get API Key → Create key (Google login, no card).',
      '2. Free tier covers Flash / Flash-Lite models (Pro models are paid-only).',
      '3. Roughly 10–15 requests/min and 250–1,000 requests/day depending on model; exact caps shown in AI Studio.',
    ],
    link: { text: 'Get a free Gemini key →', url: 'https://aistudio.google.com/apikey' },
  },
  groq: {
    badge: 'FREE · NO CARD',
    lines: [
      '1. Sign up at console.groq.com (email or Google/GitHub login, no credit card).',
      '2. Left sidebar → API Keys → Create API Key, paste it above.',
      '3. Free tier per model: ~30 requests/min, ~1,000 requests/day, ~200K tokens/day. Blazing fast.',
    ],
    link: { text: 'Get a free Groq key →', url: 'https://console.groq.com/keys' },
  },
  cerebras: {
    badge: 'FREE · NO CARD',
    lines: [
      '1. Sign up at cloud.cerebras.ai (email, no credit card) and open API Keys.',
      '2. Create a key and paste it above. Ultra-fast inference.',
      '3. Free tier roughly ~30 requests/min and ~1M tokens/day (free context capped ~8K).',
    ],
    link: { text: 'Get a free Cerebras key →', url: 'https://cloud.cerebras.ai/' },
  },
  mistral: {
    badge: 'FREE · PHONE CHECK',
    lines: [
      '1. Sign up at console.mistral.ai, then open the Subscription page.',
      '2. Activate the free Experiment plan (verified phone number, no credit card).',
      '3. API Keys page → create a key. Roughly ~1 request/sec and ~1B tokens/month.',
    ],
    link: { text: 'Start Mistral Experiment plan →', url: 'https://console.mistral.ai/' },
  },
  cohere: {
    badge: 'FREE TRIAL · NO CARD',
    lines: [
      '1. Sign up at dashboard.cohere.com (email, no credit card) and grab a trial API key.',
      '2. Paste the key above. Trial keys are rate-limited but free.',
      '3. Good fallback for drafting and classification workloads.',
    ],
    link: { text: 'Get a Cohere trial key →', url: 'https://dashboard.cohere.com/api-keys' },
  },
  xai: {
    badge: '$25 TRIAL CREDITS',
    lines: [
      '1. Sign up at console.x.ai → API Keys → create a key (paid API after trial).',
      '2. New accounts typically get ~$25 in promo credits — enough to test everything here.',
      '3. Cheapest model grok-4.3 (~$1.25/1M input). Credits shown under Billing.',
    ],
    link: { text: 'Get a Grok key →', url: 'https://console.x.ai/' },
  },
  pollinations: {
    badge: 'FREE · KEY OPTIONAL',
    lines: [
      '1. Works with NO key at all — leave API Key empty and add the model (verified live Oct 2026).',
      '2. Keyless tier serves GPT-OSS 20B (reasoning). For more models/limits, free account at enter.pollinations.ai.',
      '3. Community-run — if it stalls, retry or pick another provider.',
    ],
    link: { text: 'Pollinations dashboard →', url: 'https://enter.pollinations.ai/' },
  },
}

function ProviderGuide({ provider }) {
  const guide = PROVIDER_GUIDES[provider]
  if (!guide) return null
  return (
    <div className="mt-4 bg-white border-[3px] border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] p-4">
      <div className="flex items-center gap-2 mb-2">
        <span className="font-black text-orange-600 uppercase tracking-wider text-[10px]">
          {PROVIDER_LABELS[provider]} — how to get a key
        </span>
        <span className="bg-emerald-100 text-emerald-800 text-[10px] font-black px-2 py-0.5 uppercase tracking-wider border-[2px] border-emerald-800">
          {guide.badge}
        </span>
      </div>
      <div className="space-y-1">
        {guide.lines.map((line, i) => (
          <p key={i} className="text-[11px] font-bold text-gray-700">{line}</p>
        ))}
      </div>
      <a href={guide.link.url} target="_blank" rel="noopener noreferrer"
        className="inline-block mt-2 text-orange-500 font-black text-xs uppercase tracking-wider hover:underline">
        {guide.link.text}
      </a>
    </div>
  )
}

export default function ModelSelector() {
  const [configs, setConfigs] = React.useState([])
  const [newConfig, setNewConfig] = React.useState({ provider: 'openrouter', model: '', api_key: '', is_primary: false })
  const [useCustomModel, setUseCustomModel] = React.useState(false)
  const [testState, setTestState] = React.useState({})

  React.useEffect(() => {
    api.get('/ai/config').then(r => setConfigs(r.data)).catch(() => {})
  }, [])

  const addConfig = async () => {
    if (!newConfig.model) return
    const res = await api.post('/ai/config', newConfig)
    setConfigs(prev => [...prev, res.data])
    setNewConfig({ provider: 'openrouter', model: '', api_key: '', is_primary: false })
    setUseCustomModel(false)
  }

  const removeConfig = async (id) => {
    await api.delete(`/ai/config/${id}`)
    setConfigs(prev => prev.filter(c => c.id !== id))
  }

  const setPrimary = async (id) => {
    await api.post(`/ai/config/${id}/primary`)
    setConfigs(prev => prev.map(c => ({ ...c, is_primary: c.id === id })))
  }

  const testConfig = async (id) => {
    setTestState(prev => ({ ...prev, [id]: { status: 'testing' } }))
    try {
      const res = await api.post(`/ai/config/${id}/test`)
      setTestState(prev => ({ ...prev, [id]: { status: 'ok', msg: `${res.data.latency_ms}ms · "${(res.data.reply || '').slice(0, 40)}"` } }))
    } catch (e) {
      const msg = e.response?.data?.detail || e.message || 'Test failed'
      setTestState(prev => ({ ...prev, [id]: { status: 'fail', msg } }))
    }
  }

  const handleProviderChange = (provider) => {
    setUseCustomModel(false)
    const models = RECOMMENDED_MODELS[provider]
    setNewConfig(prev => ({ ...prev, provider, model: models?.[0]?.value || '' }))
  }

  const handleModelSelect = (value) => {
    if (value === '__custom__') {
      setUseCustomModel(true)
      setNewConfig(prev => ({ ...prev, model: '' }))
    } else {
      setNewConfig(prev => ({ ...prev, model: value }))
    }
  }

  const currentModels = RECOMMENDED_MODELS[newConfig.provider] || []

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        {configs.map((c) => (
          <React.Fragment key={c.id}>
          <div className="flex items-center justify-between bg-[#f5f0eb] border-[3px] border-black px-5 py-3">
            <div className="flex items-center gap-3 text-sm font-bold">
              <span className="text-orange-600 uppercase text-[10px] tracking-wider">{PROVIDER_LABELS[c.provider] || c.provider}</span>
              <span className="text-gray-500">({c.model})</span>
              {c.is_primary && (
                <span className="bg-orange-500 text-white text-[10px] font-black px-2 py-0.5 uppercase tracking-wider">Primary</span>
              )}
              <span className="text-gray-400 text-xs">{c.rate_limit_rpm} rpm</span>
              {c.api_key && (
                <span className="bg-emerald-100 text-emerald-800 text-[10px] font-black px-2 py-0.5 uppercase tracking-wider border-[2px] border-emerald-800">Key Set</span>
              )}
              {testState[c.id]?.status === 'ok' && (
                <span className="bg-emerald-500 text-white text-[10px] font-black px-2 py-0.5 uppercase tracking-wider border-[2px] border-black" title={testState[c.id].msg}>✓ Tested</span>
              )}
              {testState[c.id]?.status === 'fail' && (
                <span className="bg-red-500 text-white text-[10px] font-black px-2 py-0.5 uppercase tracking-wider border-[2px] border-black" title={testState[c.id].msg}>✗ Failed</span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button onClick={() => testConfig(c.id)} disabled={testState[c.id]?.status === 'testing'}
                className="bg-white border-[3px] border-black text-gray-600 font-black text-xs uppercase tracking-wider px-3 py-1.5 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] hover:translate-x-[-1px] hover:translate-y-[-1px] hover:text-emerald-600 transition-all disabled:opacity-50">
                {testState[c.id]?.status === 'testing' ? 'Testing…' : 'Test'}
              </button>
              {!c.is_primary && (
                <button onClick={() => setPrimary(c.id)}
                  className="bg-white border-[3px] border-black text-gray-600 font-black text-xs uppercase tracking-wider px-3 py-1.5 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] hover:translate-x-[-1px] hover:translate-y-[-1px] hover:text-orange-500 transition-all">
                  Make Primary
                </button>
              )}
              <button onClick={() => removeConfig(c.id)}
                className="bg-white border-[3px] border-black text-gray-600 font-black text-xs uppercase tracking-wider px-3 py-1.5 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] hover:translate-x-[-1px] hover:translate-y-[-1px] hover:text-red-500 transition-all">
                Remove
              </button>
            </div>
          </div>
          {testState[c.id]?.status === 'fail' && (
            <div className="bg-red-50 border-[3px] border-red-500 px-5 py-2 text-[11px] font-bold text-red-700 -mt-1">
              {testState[c.id].msg}
            </div>
          )}
          </React.Fragment>
        ))}
        {configs.length === 0 && (
          <div className="border-[3px] border-dashed border-black p-8 text-center">
            <p className="text-sm font-bold text-gray-400">No AI models configured yet.</p>
            <p className="text-xs font-bold text-gray-300 mt-1">Add one below to get started.</p>
          </div>
        )}
      </div>
      <div className="border-t-[3px] border-black pt-5">
        <h3 className="text-xs font-black uppercase tracking-wider text-gray-600 mb-4">Add New Model</h3>
        <div className="flex flex-wrap gap-3 items-end">
          <div>
            <label className="block text-[10px] font-black text-gray-500 uppercase tracking-widest mb-1.5">Provider</label>
            <select className="bg-[#f5f0eb] border-[3px] border-black px-4 py-3 text-sm font-medium outline-none"
              value={newConfig.provider}
              onChange={e => handleProviderChange(e.target.value)}>
              {Object.entries(PROVIDER_LABELS).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </div>
          <div className="flex-1 min-w-[180px]">
            <label className="block text-[10px] font-black text-gray-500 uppercase tracking-widest mb-1.5">Model</label>
            {useCustomModel ? (
              <input className="w-full bg-[#f5f0eb] border-[3px] border-black px-4 py-3 text-sm font-medium focus:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] focus:translate-x-[1px] focus:translate-y-[1px] transition-all outline-none"
                placeholder="Enter custom model name"
                value={newConfig.model}
                onChange={e => setNewConfig(prev => ({ ...prev, model: e.target.value }))} />
            ) : (
              <select className="w-full bg-[#f5f0eb] border-[3px] border-black px-4 py-3 text-sm font-medium outline-none"
                value={newConfig.model}
                onChange={e => handleModelSelect(e.target.value)}>
                {currentModels.map(m => (
                  <option key={m.value} value={m.value}>{m.label}</option>
                ))}
                <option value="__custom__">—— Custom Model ——</option>
              </select>
            )}
          </div>
          <div className="flex-1 min-w-[180px]">
            <label className="block text-[10px] font-black text-gray-500 uppercase tracking-widest mb-1.5">API Key</label>
            <input className="w-full bg-[#f5f0eb] border-[3px] border-black px-4 py-3 text-sm font-medium focus:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] focus:translate-x-[1px] focus:translate-y-[1px] transition-all outline-none"
              type="password" placeholder="Enter API key"
              value={newConfig.api_key}
              onChange={e => setNewConfig(prev => ({ ...prev, api_key: e.target.value }))} />
          </div>
          <div className="flex items-center gap-2 pb-1">
            <input type="checkbox" id="is_primary"
              className="w-4 h-4 border-[3px] border-black accent-orange-500"
              checked={newConfig.is_primary}
              onChange={e => setNewConfig(prev => ({ ...prev, is_primary: e.target.checked }))} />
            <label htmlFor="is_primary" className="text-xs font-bold text-gray-600 uppercase tracking-wider">Primary</label>
          </div>
          <button onClick={addConfig}
            className="bg-orange-500 border-[3px] border-black text-white font-black text-xs uppercase tracking-wider px-5 py-3 shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] hover:shadow-[5px_5px_0px_0px_rgba(0,0,0,1)] hover:translate-x-[-1px] hover:translate-y-[-1px] transition-all">
            Add
          </button>
        </div>
        <ProviderGuide provider={newConfig.provider} />
      </div>
    </div>
  )
}
