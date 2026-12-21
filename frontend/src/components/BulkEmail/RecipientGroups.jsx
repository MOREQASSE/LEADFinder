import React from 'react'

const KIND_ICONS = {
  csv: 'fa-file-csv',
  paste: 'fa-paste',
  leads: 'fa-users',
}

function recipientSummary(r) {
  const parts = []
  if (r.vars?.person_name) parts.push(r.vars.person_name)
  else if (r.vars?.first_name) parts.push([r.vars.first_name, r.vars.last_name].filter(Boolean).join(' '))
  if (r.vars?.company_name) parts.push(r.vars.company_name)
  if (r.vars?.city) parts.push(r.vars.city)
  return parts.filter(Boolean).join(' · ')
}

/**
 * Recipient selector grouped by source (newest import first).
 * Each group: collapse toggle, Select all / Clear, remove group.
 * Each row: checkbox, email, known details, invalid/duplicate badges, remove.
 * Duplicate rows (same email in an earlier group) are auto-unselected.
 */
export default function RecipientGroups({ groups, onToggleRecipient, onToggleGroup, onRemoveRecipient, onRemoveGroup }) {
  const [collapsed, setCollapsed] = React.useState({})

  return (
    <div className="space-y-3">
      {groups.map((group) => {
        const total = group.recipients.length
        const selectedCount = group.recipients.filter(r => r.selected).length
        const allSelected = total > 0 && selectedCount === total
        const isCollapsed = !!collapsed[group.id]
        return (
          <div key={group.id} className="border-[3px] border-black bg-white shadow-[3px_3px_0px_0px_rgba(0,0,0,1)]">
            {/* Group header */}
            <div className="flex items-center gap-2.5 bg-[#f5f0eb] border-b-[3px] border-black px-3.5 py-2.5">
              <div className="w-8 h-8 bg-orange-500 border-2 border-black flex items-center justify-center shrink-0">
                <i className={`fa-solid ${KIND_ICONS[group.kind] || 'fa-envelope'} text-white text-sm`}></i>
              </div>
              <button
                type="button"
                onClick={() => setCollapsed(prev => ({ ...prev, [group.id]: !prev[group.id] }))}
                className="flex-1 min-w-0 text-left flex items-center gap-2"
                title={isCollapsed ? 'Expand group' : 'Collapse group'}
              >
                <i className={`fa-solid ${isCollapsed ? 'fa-chevron-right' : 'fa-chevron-down'} text-[10px] text-gray-400`}></i>
                <span className="min-w-0">
                  <span className="block text-xs font-black uppercase tracking-wider text-gray-800 truncate">{group.label}</span>
                  <span className="block text-[10px] font-bold text-gray-400">{group.sublabel}</span>
                </span>
              </button>
              <span className={`text-[10px] font-black px-2 py-1 border-2 border-black whitespace-nowrap ${selectedCount ? 'bg-orange-500 text-white' : 'bg-white text-gray-500'}`}>
                {selectedCount}/{total} selected
              </span>
              <button
                type="button"
                onClick={() => onToggleGroup(group.id, !allSelected)}
                className="text-[10px] font-black uppercase tracking-wider bg-white border-2 border-black px-2.5 py-1.5 hover:text-orange-600 whitespace-nowrap flex items-center gap-1.5"
                title={allSelected ? 'Unselect everyone in this group' : 'Select everyone in this group'}
              >
                <i className={`fa-solid ${allSelected ? 'fa-ban' : 'fa-check-double'}`}></i>
                {allSelected ? 'None' : 'All'}
              </button>
              <button
                type="button"
                onClick={() => onRemoveGroup(group.id)}
                className="text-gray-400 hover:text-red-500 px-1 py-1"
                title="Remove this whole group"
              >
                <i className="fa-solid fa-trash-can text-sm"></i>
              </button>
            </div>

            {/* Rows */}
            {!isCollapsed && (
              <div className="max-h-[320px] overflow-y-auto divide-y-2 divide-gray-100">
                {group.recipients.map((r) => {
                  const summary = recipientSummary(r)
                  return (
                    <div key={r.id} className={`flex items-center gap-3 px-3.5 py-2 ${r.selected ? 'bg-orange-50/60' : ''}`}>
                      <button
                        type="button"
                        onClick={() => onToggleRecipient(group.id, r.id)}
                        disabled={!r.valid || r.duplicate}
                        title={r.duplicate ? 'Duplicate of an earlier group — excluded' : r.valid ? (r.selected ? 'Unselect' : 'Select') : 'Invalid email'}
                        className={`w-5 h-5 shrink-0 border-2 border-black flex items-center justify-center transition-all ${
                          r.selected ? 'bg-orange-500 text-white' : 'bg-white text-transparent'
                        } ${(!r.valid || r.duplicate) ? 'opacity-30 cursor-not-allowed' : 'hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]'}`}
                      >
                        <i className="fa-solid fa-check text-[10px]"></i>
                      </button>
                      <span className="flex-1 min-w-0">
                        <span className={`block text-[13px] font-bold truncate ${r.valid && !r.duplicate ? 'text-gray-900' : 'text-gray-400'}`}>{r.email || '(empty)'}</span>
                        {summary && <span className="block text-[11px] font-bold text-gray-400 truncate">{summary}</span>}
                      </span>
                      {!r.valid && (
                        <span className="text-[9px] font-black uppercase tracking-wider text-red-600 border-2 border-red-600 px-1.5 py-0.5 flex items-center gap-1 shrink-0">
                          <i className="fa-solid fa-triangle-exclamation"></i>Invalid
                        </span>
                      )}
                      {r.duplicate && (
                        <span className="text-[9px] font-black uppercase tracking-wider text-gray-500 border-2 border-gray-400 px-1.5 py-0.5 flex items-center gap-1 shrink-0">
                          <i className="fa-solid fa-copy"></i>Duplicate
                        </span>
                      )}
                      {!r.duplicate && r.fallbackKeys?.length > 0 && (
                        <span
                          className="text-[9px] font-black uppercase tracking-wider text-orange-600 border-2 border-orange-500 px-1.5 py-0.5 flex items-center gap-1 shrink-0"
                          title={`Fallback used for: ${r.fallbackKeys.join(', ')}`}
                        >
                          <i className="fa-solid fa-reply"></i>Fallback
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => onRemoveRecipient(group.id, r.id)}
                        className="text-gray-300 hover:text-red-500 px-1 py-1 shrink-0"
                        title="Remove this recipient"
                      >
                        <i className="fa-solid fa-xmark"></i>
                      </button>
                    </div>
                  )
                })}
                {!group.recipients.length && (
                  <p className="px-4 py-5 text-center text-xs font-bold text-gray-400">No recipients left in this group.</p>
                )}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
