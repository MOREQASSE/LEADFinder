import React from 'react'

const escHtml = (s) => String(s ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')

const isFullDoc = (html) => /<html[\s>]/i.test(String(html || ''))

// Replace {{tokens}} in an HTML string. Text-context tokens become protected
// chips (contenteditable=false) showing the sample value; tokens inside tag
// attributes stay literal (a span can't live inside an attribute, and
// baking the sample value there would corrupt the template).
function tokenizeForPreview(html, values, forEdit) {
  const tokenRe = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g
  let out = ''
  let last = 0
  let m
  let inTag = false
  let quote = null
  const advanceState = (chunk) => {
    for (const ch of chunk) {
      if (quote) { if (ch === quote) quote = null }
      else if (inTag && (ch === '"' || ch === "'")) quote = ch
      else if (ch === '<') inTag = true
      else if (ch === '>') inTag = false
    }
  }
  while ((m = tokenRe.exec(html)) !== null) {
    const before = html.slice(last, m.index)
    advanceState(before)
    out += before
    const key = m[1]
    const inAttr = inTag && quote !== null
    const val = values?.[key]
    if (inAttr) {
      out += m[0] // keep literal token inside attributes while editing
    } else if (forEdit) {
      out += `<span data-token="${key}" contenteditable="false" style="background:#fff7ed;border:1px dashed #f97316;border-radius:3px;padding:0 3px;white-space:nowrap;">${escHtml(val ?? m[0])}</span>`
    } else {
      out += escHtml(val ?? m[0])
    }
    last = m.index + m[0].length
  }
  out += html.slice(last)
  return out
}

function buildDoc(html, values, forEdit) {
  const inner = tokenizeForPreview(html || '', values || {}, forEdit)
  if (isFullDoc(html)) return inner
  return `<!doctype html><html><head><meta charset="utf-8"></head><body style="margin:0;">${inner}</body></html>`
}

/**
 * Live-editable preview for custom HTML emails.
 * - Toggle "Edit live": the preview body becomes contentEditable with a
 *   compact formatting toolbar (bold/italic/underline, colors, size, align,
 *   link, clear format, undo/redo).
 * - {{tokens}} render as protected chips (dashed orange) — visible values,
 *   not editable — and serialize back to {{tokens}} in the template.
 * - Two-way sync without reload loops: while editing, changes flow
 *   preview -> parent only (srcDoc is never re-set); external edits to the
 *   code reload the preview; switching the sample recipient updates chip
 *   contents in place.
 */
export default function LiveHtmlEditor({ customHtml, sampleValues, sampleEmail, onChange }) {
  const iframeRef = React.useRef(null)
  const [editing, setEditing] = React.useState(false)
  const editingRef = React.useRef(false)
  const lastSentRef = React.useRef('')
  const [linkOpen, setLinkOpen] = React.useState(false)
  const [linkUrl, setLinkUrl] = React.useState('')
  const [fmtState, setFmtState] = React.useState({ bold: false, italic: false, underline: false })
  const valuesRef = React.useRef(sampleValues)
  valuesRef.current = sampleValues
  const htmlRef = React.useRef(customHtml)
  htmlRef.current = customHtml

  const serialize = (doc) => {
    const clone = doc.documentElement.cloneNode(true)
    clone.querySelectorAll('[data-token]').forEach(sp => {
      sp.replaceWith(doc.createTextNode(`{{${sp.getAttribute('data-token')}}}`))
    })
    const body = clone.querySelector('body')
    if (body) body.removeAttribute('contenteditable')
    if (isFullDoc(htmlRef.current)) {
      return `<!doctype html>\n${clone.outerHTML}`
    }
    return body ? body.innerHTML.trim() : clone.innerHTML.trim()
  }

  const emitFromPreview = () => {
    const iframe = iframeRef.current
    if (!iframe?.contentDocument) return
    const serialized = serialize(iframe.contentDocument)
    lastSentRef.current = serialized
    onChange(serialized)
  }

  const setPreviewDoc = (forEdit) => {
    const iframe = iframeRef.current
    if (!iframe) return
    iframe.srcdoc = buildDoc(htmlRef.current, valuesRef.current, forEdit)
  }

  // External changes (code editor) reload the preview — unless we are
  // mid-edit (echo of our own serialization), in which case we only refresh
  // the token chip contents for the new sample values.
  React.useEffect(() => {
    const iframe = iframeRef.current
    if (!iframe) return
    if (customHtml === lastSentRef.current) return
    if (editingRef.current) {
      const doc = iframe.contentDocument
      if (doc) {
        doc.querySelectorAll('[data-token]').forEach(sp => {
          const k = sp.getAttribute('data-token')
          const v = valuesRef.current?.[k]
          sp.textContent = v === undefined || v === null ? `{{${k}}}` : String(v)
        })
      }
      return
    }
    setPreviewDoc(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customHtml])

  // Sample recipient switched mid-edit: update chip contents in place.
  React.useEffect(() => {
    if (!editingRef.current) {
      setPreviewDoc(false)
      return
    }
    const doc = iframeRef.current?.contentDocument
    if (doc) {
      doc.querySelectorAll('[data-token]').forEach(sp => {
        const k = sp.getAttribute('data-token')
        const v = sampleValues?.[k]
        sp.textContent = v === undefined || v === null ? `{{${k}}}` : String(v)
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sampleValues])

  const refreshFmtState = () => {
    const doc = iframeRef.current?.contentDocument
    if (!doc) return
    try {
      setFmtState({
        bold: !!doc.queryCommandState('bold'),
        italic: !!doc.queryCommandState('italic'),
        underline: !!doc.queryCommandState('underline'),
      })
    } catch (e) { /* selection gone */ }
  }

  const handleLoad = () => {
    const iframe = iframeRef.current
    const doc = iframe?.contentDocument
    if (!doc) return
    doc.addEventListener('input', () => {
      if (editingRef.current) emitFromPreview()
    })
    doc.addEventListener('selectionchange', () => {
      if (editingRef.current) refreshFmtState()
    })
    if (editingRef.current) {
      doc.body.contentEditable = 'true'
    }
  }

  const enterEdit = () => {
    editingRef.current = true
    setEditing(true)
    setPreviewDoc(true)
  }

  const exitEdit = () => {
    emitFromPreview()
    editingRef.current = false
    setEditing(false)
    setLinkOpen(false)
    // Reload the plain (non-editing) preview for a clean recipient view.
    requestAnimationFrame(() => setPreviewDoc(false))
  }

  const exec = (cmd, value = null) => {
    const doc = iframeRef.current?.contentDocument
    if (!doc) return
    doc.execCommand(cmd, false, value)
    iframeRef.current?.contentWindow?.focus()
    refreshFmtState()
    emitFromPreview()
  }

  const applyStyle = (prop, value) => {
    const doc = iframeRef.current?.contentDocument
    const sel = doc?.getSelection?.()
    if (!doc || !sel || sel.isCollapsed || !sel.rangeCount) return
    try {
      const range = sel.getRangeAt(0)
      const span = doc.createElement('span')
      span.style[prop] = value
      span.appendChild(range.extractContents())
      range.insertNode(span)
      sel.removeAllRanges()
      const r = doc.createRange()
      r.selectNodeContents(span)
      sel.addRange(r)
    } catch (e) {
      try {
        doc.execCommand('styleWithCSS', false, true)
        doc.execCommand(prop === 'color' ? 'foreColor' : 'hiliteColor', false, value)
      } catch (err) { /* selection partially crosses nodes — ignore */ }
    }
    iframeRef.current?.contentWindow?.focus()
    emitFromPreview()
  }

  const applyLink = () => {
    const url = linkUrl.trim()
    if (!url) return
    exec('createLink', url)
    setLinkOpen(false)
    setLinkUrl('')
  }

  const toolBtn = (active) => `w-8 h-8 border-2 border-black flex items-center justify-center text-xs transition-all ${
    active ? 'bg-black text-orange-400' : 'bg-white text-gray-700 hover:text-orange-600 hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]'
  }`

  return (
    <div>
      <div className="flex items-center justify-between gap-3 flex-wrap mb-1.5">
        <p className="text-[10px] font-black uppercase tracking-widest text-gray-500 flex items-center gap-2">
          <i className="fa-solid fa-eye text-orange-500"></i>
          Live preview{sampleEmail ? <> — as <span className="text-gray-700 normal-case tracking-normal">{sampleEmail}</span> will see it</> : ''}
          {editing && <span className="normal-case tracking-normal text-orange-600">— click any text to edit, dashed chips are variables</span>}
        </p>
        <button
          type="button"
          onClick={() => (editing ? exitEdit() : enterEdit())}
          className={`flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider px-3 py-1.5 border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] transition-all hover:-translate-y-0.5 ${
            editing ? 'bg-black text-orange-400' : 'bg-orange-500 text-white hover:bg-orange-600'
          }`}
          title={editing ? 'Stop editing — back to plain preview' : 'Edit the email directly in the preview'}
        >
          <i className={`fa-solid ${editing ? 'fa-check' : 'fa-pen'}`}></i>
          {editing ? 'Done editing' : 'Edit live'}
        </button>
      </div>

      {editing && (
        <div className="flex items-center gap-1.5 flex-wrap border-[3px] border-black bg-[#f5f0eb] px-2.5 py-2 mb-2 shadow-[3px_3px_0px_0px_rgba(0,0,0,1)]">
          <button type="button" className={toolBtn(fmtState.bold)} title="Bold (Ctrl+B)" onMouseDown={(e) => e.preventDefault()} onClick={() => exec('bold')}><i className="fa-solid fa-bold"></i></button>
          <button type="button" className={toolBtn(fmtState.italic)} title="Italic (Ctrl+I)" onMouseDown={(e) => e.preventDefault()} onClick={() => exec('italic')}><i className="fa-solid fa-italic"></i></button>
          <button type="button" className={toolBtn(fmtState.underline)} title="Underline (Ctrl+U)" onMouseDown={(e) => e.preventDefault()} onClick={() => exec('underline')}><i className="fa-solid fa-underline"></i></button>
          <span className="w-[2px] h-6 bg-black mx-1"></span>
          <label className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-gray-600" title="Text color">
            <i className="fa-solid fa-font text-orange-500"></i>
            <input type="color" className="w-7 h-7 bg-white border-2 border-black p-0.5 cursor-pointer" defaultValue="#111827"
              onMouseDown={(e) => e.preventDefault()} onChange={(e) => applyStyle('color', e.target.value)} />
          </label>
          <label className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-gray-600" title="Highlight color">
            <i className="fa-solid fa-highlighter text-orange-500"></i>
            <input type="color" className="w-7 h-7 bg-white border-2 border-black p-0.5 cursor-pointer" defaultValue="#fef08a"
              onMouseDown={(e) => e.preventDefault()} onChange={(e) => applyStyle('backgroundColor', e.target.value)} />
          </label>
          <span className="w-[2px] h-6 bg-black mx-1"></span>
          <button type="button" className={toolBtn(false)} title="Font size −" onMouseDown={(e) => e.preventDefault()} onClick={() => applyStyle('fontSize', '13px')}><i className="fa-solid fa-font text-[9px]"></i></button>
          <button type="button" className={toolBtn(false)} title="Font size + (large)" onMouseDown={(e) => e.preventDefault()} onClick={() => applyStyle('fontSize', '20px')}><i className="fa-solid fa-font"></i></button>
          <span className="w-[2px] h-6 bg-black mx-1"></span>
          <button type="button" className={toolBtn(false)} title="Align left" onMouseDown={(e) => e.preventDefault()} onClick={() => exec('justifyLeft')}><i className="fa-solid fa-align-left"></i></button>
          <button type="button" className={toolBtn(false)} title="Align center" onMouseDown={(e) => e.preventDefault()} onClick={() => exec('justifyCenter')}><i className="fa-solid fa-align-center"></i></button>
          <button type="button" className={toolBtn(false)} title="Align right" onMouseDown={(e) => e.preventDefault()} onClick={() => exec('justifyRight')}><i className="fa-solid fa-align-right"></i></button>
          <span className="w-[2px] h-6 bg-black mx-1"></span>
          <button type="button" className={toolBtn(linkOpen)} title="Add link to selection" onMouseDown={(e) => e.preventDefault()} onClick={() => setLinkOpen(o => !o)}><i className="fa-solid fa-link"></i></button>
          <button type="button" className={toolBtn(false)} title="Remove formatting" onMouseDown={(e) => e.preventDefault()} onClick={() => exec('removeFormat')}><i className="fa-solid fa-eraser"></i></button>
          <span className="w-[2px] h-6 bg-black mx-1"></span>
          <button type="button" className={toolBtn(false)} title="Undo (Ctrl+Z)" onMouseDown={(e) => e.preventDefault()} onClick={() => exec('undo')}><i className="fa-solid fa-rotate-left"></i></button>
          <button type="button" className={toolBtn(false)} title="Redo" onMouseDown={(e) => e.preventDefault()} onClick={() => exec('redo')}><i className="fa-solid fa-rotate-right"></i></button>
          {linkOpen && (
            <span className="flex items-center gap-1.5 ml-1">
              <input
                type="text" value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="https://..." autoFocus
                className="bg-white border-2 border-black px-2 py-1 text-xs font-bold outline-none w-44"
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); applyLink() } }}
              />
              <button type="button" className="bg-orange-500 text-white border-2 border-black text-[10px] font-black uppercase px-2.5 py-1.5" onMouseDown={(e) => e.preventDefault()} onClick={applyLink}>Apply</button>
            </span>
          )}
          <span className="ml-auto text-[10px] font-bold text-gray-400 hidden md:flex items-center gap-1.5">
            <i className="fa-solid fa-braces text-orange-500"></i>Dashed chips are variables — protected
          </span>
        </div>
      )}

      <iframe
        ref={iframeRef}
        title="Custom HTML live preview"
        sandbox="allow-same-origin"
        onLoad={handleLoad}
        className="w-full h-[520px] border-[3px] border-black bg-white"
      />
    </div>
  )
}
