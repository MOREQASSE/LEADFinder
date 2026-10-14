import api from './api'

export const beautifyLead = async (description, configs) => {
  if (!configs || configs.length === 0) {
    throw new Error('No AI configuration found. Please add an API key in Settings.')
  }

  // Server-side generation through the configured provider chain:
  // every provider in Settings works here (keys stay on the server,
  // no per-provider frontend matrix, no CORS issues).
  try {
    const res = await api.post('/ai/beautify', { description })
    if (!res.data?.text) {
      throw new Error('Empty response from AI.')
    }
    return res.data.text
  } catch (err) {
    console.error('AI Generation Error:', err)
    throw new Error(err.response?.data?.detail || `AI Beautification failed: ${err.message}`)
  }
}

const ALLOWED_KEYS = ['Title', 'Company', 'Skills', 'Contact', 'Budget', 'Requirements', 'Benefits', 'Location']

export const parseBeautifiedData = (text) => {
  if (!text) return null
  const pairs = text.split('|')
  const data = {}
  let hasValid = false
  pairs.forEach(p => {
    const [rawKey, ...valueParts] = p.split('=')
    const key = rawKey?.trim()
    if (key && ALLOWED_KEYS.includes(key) && valueParts.length > 0) {
      data[key] = valueParts.join('=').trim()
      hasValid = true
    }
  })
  return hasValid ? data : null
}
