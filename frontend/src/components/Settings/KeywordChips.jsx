import React from 'react'

/**
 * Chip-style editor for a comma-separated keyword string.
 * Type + Enter (or comma) adds, paste of a comma list adds many,
 * Backspace on empty input removes the last chip. Value stays the
 * comma string the backend already understands.
 */
export default function KeywordChips({ value, onChange, placeholder = 'Type a term, press Enter...', small = false }) {
  const [draft, setDraft] = React.useState('')
  const inputId = React.useId().replace(/[^a-zA-Z0-9]/g, '')
  const chips = (value || '').split(',').map(t => t.trim()).filter(Boolean)

  const emit = (next) => onChange(next.join(', '))

  const add = (raw) => {
    const terms = (raw || '').split(',').map(t => t.trim().replace(/\s+/g, ' ')).filter(Boolean)
    if (!terms.length) return
    const seen = new Set(chips.map(c => c.toLowerCase()))
    const fresh = terms.filter(t => !seen.has(t.toLowerCase()))
    if (fresh.length) emit([...chips, ...fresh])
    setDraft('')
  }

  const removeAt = (idx) => emit(chips.filter((_, i) => i !== idx))

  const onKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault()
      add(draft)
    } else if (e.key === 'Backspace' && !draft && chips.length) {
      removeAt(chips.length - 1)
    }
  }

  const onPaste = (e) => {
    const text = e.clipboardData?.getData('text') || ''
    if (text.includes(',')) {
      e.preventDefault()
      add(text)
    }
  }

  return (
    <div
      className={`bg-[#f5f0eb] border-[3px] border-black flex flex-wrap items-center gap-1.5 cursor-text focus-within:shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] transition-all ${small ? 'px-2 py-1.5 min-h-[40px]' : 'px-2.5 py-2 min-h-[48px]'}`}
      onClick={() => document.getElementById(inputId)?.focus()}
      role="presentation"
    >
      {chips.map((chip, i) => (
        <span
          key={`${chip}-${i}`}
          className="inline-flex items-center gap-1.5 bg-white border-2 border-black px-2 py-0.5 text-xs font-bold text-gray-800"
        >
          {chip}
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); removeAt(i) }}
            className="text-gray-400 hover:text-red-600 leading-none"
            title={`Remove "${chip}"`}
          >
            <i className="fa-solid fa-xmark text-[10px]"></i>
          </button>
        </span>
      ))}
      <input
        id={inputId}
        type="text"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={onKeyDown}
        onPaste={onPaste}
        placeholder={chips.length ? '' : placeholder}
        className="flex-1 min-w-[150px] bg-transparent outline-none text-sm font-medium py-1 placeholder:text-gray-400"
      />
    </div>
  )
}
