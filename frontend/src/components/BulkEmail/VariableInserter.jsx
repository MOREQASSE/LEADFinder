import React from 'react'

function slugify(label) {
  return label
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')
}

/**
 * Floating "+" variable inserter for compose fields.
 * Groups come from the page (Recipient / Sender / Fixed built-ins).
 * Custom user variables are managed here: create (name + default value),
 * persisted by the parent, deletable.
 */
export default function VariableInserter({ groups, customVars, onInsert, onAddCustom, onDeleteCustom, caretPos = null }) {
  const [open, setOpen] = React.useState(false)
  const [search, setSearch] = React.useState('')
  const [showForm, setShowForm] = React.useState(false)
  const [newLabel, setNewLabel] = React.useState('')
  const [newDefault, setNewDefault] = React.useState('')

  const allGroups = [
    ...groups,
    ...(customVars.length ? [{
      key: 'custom', title: 'My variables', icon: 'fa-bookmark',
      vars: customVars.map(v => ({ token: v.key, label: v.label || v.key, hint: v.default_value || 'your value', custom: true })),
    }] : []),
  ]

  const filtered = allGroups
    .map(g => ({
      ...g,
      vars: g.vars.filter(v => `${v.token} ${v.label}`.toLowerCase().includes(search.toLowerCase())),
    }))
    .filter(g => g.vars.length)

  const submitNew = () => {
    const key = slugify(newLabel)
    if (!key) return
    onAddCustom({ key, label: newLabel.trim() || key, default_value: newDefault.trim() })
    setNewLabel(''); setNewDefault(''); setShowForm(false)
  }

  return (
    <>
      {open && <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} role="presentation" />}
      <div
        className={`absolute z-50 w-8 h-8 ${caretPos?.visible ? '' : 'bottom-4 right-4'}`}
        style={caretPos?.visible
          ? { left: `min(${Math.round(caretPos.x + 10)}px, calc(100% - 40px))`, top: Math.max(0, Math.round(caretPos.y - 4)) }
          : undefined}
      >
        {open && (
          <div className="absolute right-0 bottom-11 w-80 max-w-[86vw] bg-white border-[3px] border-black shadow-[5px_5px_0px_0px_rgba(0,0,0,1)] flex flex-col max-h-[70vh]">
            <div className="px-3 py-2.5 border-b-[3px] border-black bg-[#f5f0eb] flex items-center gap-2">
              <i className="fa-solid fa-braces text-orange-500 text-sm"></i>
              <span className="text-[11px] font-black uppercase tracking-widest flex-1">Insert variable</span>
              <button type="button" onClick={() => setOpen(false)} className="text-gray-500 hover:text-red-500" title="Close">
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>
            <div className="px-3 py-2 border-b-[2px] border-black">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search variables..."
                className="w-full bg-[#f5f0eb] border-2 border-black px-2.5 py-1.5 text-xs font-medium outline-none focus:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]"
              />
            </div>
            <div className="overflow-y-auto flex-1">
              {filtered.map(g => (
                <div key={g.key} className="border-b-[2px] border-gray-200 last:border-b-0">
                  <div className="px-3 py-1.5 bg-[#f5f0eb] text-[9px] font-black uppercase tracking-widest text-gray-500 flex items-center gap-1.5">
                    <i className={`fa-solid ${g.icon} text-orange-500`}></i>{g.title}
                  </div>
                  {g.vars.map(v => (
                    <div key={v.token} className="flex items-center gap-1 pr-1">
                      <button
                        type="button"
                        onClick={() => { onInsert(`{{${v.token}}}`); setOpen(false) }}
                        className="flex-1 flex items-center gap-2 px-3 py-2 text-left hover:bg-orange-50 transition-colors"
                      >
                        <span className="bg-white border-2 border-black px-1.5 py-0.5 text-[11px] font-black text-orange-600 whitespace-nowrap">{`{{${v.token}}}`}</span>
                        <span className="flex-1 min-w-0">
                          <span className="block text-xs font-bold text-gray-800 truncate">{v.label}</span>
                          {v.hint && <span className="block text-[10px] font-bold text-gray-400 truncate">{v.hint}</span>}
                        </span>
                      </button>
                      {v.custom && (
                        <button
                          type="button"
                          onClick={() => onDeleteCustom(v.token)}
                          className="text-gray-300 hover:text-red-500 px-1.5 py-1"
                          title={`Delete variable ${v.token}`}
                        >
                          <i className="fa-solid fa-trash-can text-[11px]"></i>
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              ))}
              {!filtered.length && (
                <p className="px-3 py-4 text-xs font-bold text-gray-400 text-center">No variable matches “{search}”</p>
              )}
            </div>
            <div className="border-t-[3px] border-black p-3 bg-[#f5f0eb]">
              {showForm ? (
                <div className="space-y-2">
                  <input
                    type="text"
                    value={newLabel}
                    onChange={(e) => setNewLabel(e.target.value)}
                    placeholder="Variable name e.g. Domaine"
                    className="w-full bg-white border-2 border-black px-2.5 py-1.5 text-xs font-bold outline-none"
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); submitNew() } }}
                  />
                  {newLabel.trim() && slugify(newLabel) && (
                    <p className="text-[10px] font-bold text-gray-500">Token: <span className="text-orange-600">{`{{${slugify(newLabel)}}}`}</span></p>
                  )}
                  <input
                    type="text"
                    value={newDefault}
                    onChange={(e) => setNewDefault(e.target.value)}
                    placeholder="Default value when a row has none (optional)"
                    className="w-full bg-white border-2 border-black px-2.5 py-1.5 text-xs font-medium outline-none"
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); submitNew() } }}
                  />
                  <div className="flex gap-2">
                    <button type="button" onClick={submitNew} disabled={!slugify(newLabel)}
                      className="flex-1 bg-orange-500 text-white border-2 border-black text-[11px] font-black uppercase tracking-wider px-3 py-2 hover:bg-orange-600 disabled:opacity-50">
                      Save variable
                    </button>
                    <button type="button" onClick={() => setShowForm(false)}
                      className="bg-white border-2 border-black text-gray-600 text-[11px] font-black uppercase tracking-wider px-3 py-2 hover:text-red-500">
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowForm(true)}
                  className="w-full border-2 border-dashed border-black text-gray-700 text-[11px] font-black uppercase tracking-wider px-3 py-2 hover:border-orange-500 hover:text-orange-600 transition-colors flex items-center justify-center gap-2"
                >
                  <i className="fa-solid fa-plus"></i> New variable
                </button>
              )}
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={() => setOpen(o => !o)}
          title={open ? 'Close variables' : 'Insert a variable (${city}, ${company_name}...)'}
          className={`w-8 h-8 rounded-full border-[2px] border-black flex items-center justify-center text-xs transition-all duration-150 ${
            open
              ? 'bg-black text-orange-400 rotate-45 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]'
              : 'bg-orange-500 text-white shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:bg-orange-600 hover:shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] hover:-translate-y-0.5 active:translate-y-0 active:shadow-[1px_1px_0px_0px_rgba(0,0,0,1)]'
          }`}
        >
          <i className="fa-solid fa-plus"></i>
        </button>
      </div>
    </>
  )
}
