import { escapeHtml as e } from './html.js'

export const SOURCE_LABELS = {google_ads:'Google Ads', qr:'QR', share:'Shared link', unknown:'Unknown'}
export function rideSourceSummary(rides) {
  return rides?.requested
    ? Object.entries(SOURCE_LABELS).filter(([k])=>rides.sources?.[k]).map(([k,label])=>label+': '+rides.sources[k]).join(' · ') || 'Source unknown'
    : 'No recorded sources'
}
const DAY = /^\d{4}-\d{2}-\d{2}$/
const KEY = 'taxio.admin.followup.v1.'
export const SUBSCRIPTION_REVIEW_MIN = 3

export function currentDayLocal(now = new Date()) {
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 10)
}

function cleanDate(value) {
  if (!DAY.test(value || '')) return ''
  const d = new Date(value + 'T00:00:00Z')
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value ? value : ''
}

export function readWorklistFollowups(storage, uid) {
  if (!uid) return new Map()
  try {
    const raw = JSON.parse(storage.getItem(KEY + uid) || 'null')
    return new Map(Object.entries(raw || {}).slice(0, 5000).map(([id, value]) => [id, {
      due: cleanDate(value?.due), last: cleanDate(value?.last),
    }]))
  } catch {
    return new Map()
  }
}

export function saveWorklistFollowup(storage, userId, id, fields) {
  if (!userId || !id) return false
  try {
    const data = readWorklistFollowups(storage, userId)
    const next = {due: cleanDate(fields.due), last: cleanDate(fields.last)}
    if (!next.due && !next.last) data.delete(id)
    else data.set(id, next)
    storage.setItem(KEY + userId, JSON.stringify(Object.fromEntries(data)))
    return true
  } catch {
    return false
  }
}

export function worklistReason(company, rides, followup, today) {
  if (company.status === 'suspended') return ['suspended', 'Review company access']
  if (followup?.due && followup.due <= today) return ['due', 'Follow-up due']
  if (!rides) return ['unavailable', 'Trip data not available']
  if (rides.fulfilled >= SUBSCRIPTION_REVIEW_MIN) return ['subscription', 'Review subscription']
  if (!company.slug) return ['setup', 'Check booking page setup']
  if (!rides.requested && !rides.fulfilled) return ['setup', 'Check enquiries before promotion']
  return ['monitor', 'Monitor rides']
}

function dateLabel(date, today) {
  if (!date) return 'Not set'
  if (date === today) return 'Today'
  return new Intl.DateTimeFormat(undefined, {day:'numeric', month:'short', year:'numeric', timeZone:'UTC'}).format(new Date(date + 'T00:00:00Z'))
}
function valueCell(label, value) {
  return `<div class="min-w-0 rounded-lg bg-slate-50 p-2.5"><dt class="text-xs text-slate-600">${e(label)}</dt><dd class="mt-1 break-words font-semibold text-slate-950">${e(value)}</dd></div>`
}
function opButton(action, label, title = '') {
  return `<button type="button" class="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50" data-worklist-action="${e(action)}" title="${e(title)}">${e(label)}</button>`
}
export function renderWorklistRows(entries, rides, followups, {chosenId = '', filter = 'all', search = '', today = currentDayLocal(), ridePending = false} = {}) {
  const needle = search.trim().toLocaleLowerCase()
  const rank = {due:0,subscription:1,setup:2,monitor:3,unavailable:4,suspended:5}
  const matching = entries.map((c) => ({c, r: rides.get(c.id), f: followups.get(c.id)}))
    .filter(({c,r,f}) => {
      if (filter === 'due' && !(c.status === 'approved' && f?.due && f.due <= today)) return false
      if (filter === 'subscription' && !(c.status === 'approved' && r?.fulfilled >= SUBSCRIPTION_REVIEW_MIN)) return false
      return !needle || [c.name,c.city,c.slug,c.vat_number,c.email,c.phone].some((v) => String(v || '').toLocaleLowerCase().includes(needle))
    }).map((row) => ({...row, reason:worklistReason(row.c,row.r,row.f,today)}))
    .sort((a,b) => rank[a.reason[0]]-rank[b.reason[0]] || String(a.c.name || '').localeCompare(String(b.c.name || '')))
  const selected = matching.find(({c})=>c.id === chosenId)?.c.id || matching[0]?.c.id || ''
  const html = matching.map(({c,r,f,reason}) => `
    <li class="border-t border-slate-100">
      <button type="button" data-worklist-id="${e(c.id)}" aria-pressed="${c.id === selected}" class="grid w-full grid-cols-1 gap-1 border-l-4 px-3 py-3 text-left hover:bg-teal-50/60 sm:grid-cols-3 sm:gap-3 ${c.id===selected?'border-teal-700 bg-teal-50':'border-transparent'}">
        <span class="min-w-0 break-words"><span class="block font-semibold text-slate-950">${e(c.name)}</span><span class="text-xs text-slate-600">${e([c.city,c.vat_number].filter(Boolean).join(' · ') || c.slug || '—')}</span></span>
        <span class="min-w-0 text-sm font-medium text-slate-800">${e(ridePending && reason[0]==='unavailable' ? 'Loading ride totals…' : reason[1])}<span class="block text-xs font-normal text-slate-600">${r ? e(r.fulfilled + ' fulfilled · ' + r.requested + ' requested') : ridePending ? 'Checking recorded rides' : 'No verified trip totals'}</span></span>
        <span class="text-sm text-slate-700"><span class="sm:hidden">Follow-up: </span>${e(dateLabel(f?.due,today))}</span>
      </button>
    </li>`).join('')
  return {selected, html:html || '<li class="px-4 py-6 text-sm text-slate-600">No matching companies.</li>'}
}

export function renderCompanyQuickPanel(c, rides, followup, today = currentDayLocal(), names = new Map(), ridePending = false) {
  if (!c) return '<p class="p-5 text-sm text-slate-600">Select a company to review its details.</p>'
  const eligible = c.status === 'approved' && rides?.fulfilled >= SUBSCRIPTION_REVIEW_MIN
  const [reasonKey, reasonValue] = worklistReason(c, rides, followup, today)
  const reason = ridePending && reasonKey==='unavailable' ? 'Loading ride totals…' : reasonValue
  const contacts = `<dl class="grid grid-cols-2 gap-2">${valueCell('Email',c.email||'—')}${valueCell('Phone',c.phone||'—')}${valueCell('Company VAT / BTW',c.vat_number||'—')}${valueCell('Account',c.status||'—')}</dl>`
  const snapshot = `<dl class="grid grid-cols-3 gap-2">${valueCell('Requested',rides?.requested??'Unknown')}${valueCell('Fulfilled',rides?.fulfilled??'Unknown')}${valueCell('Via Rescue',rides?.rescueFulfilled??'Unknown')}</dl>`
  const history = rides?.recent?.map((t) => {
    const origin = names.get(t.original_company_id) || 'Unknown'
    const winner = names.get(t.fulfilled_company_id) || 'Not recorded'
    const state = {new:'Requested',reviewed:'Reviewed',accepted:'Accepted',rejected:'Not accepted',completed:'Completed'}[t.state] || 'Unknown'
    // No passenger details, contact records or addresses are included.
    return `<li class="border-t border-slate-100 py-2"><strong>${e(state)}</strong> · ${e(t.created_at?.slice(0,10)||'Unknown')}${t.rescue?' · Rescue':''} · ${e(SOURCE_LABELS[t.source] || 'Unknown')}<br><span class="text-slate-600">Original: ${e(origin)} · Fulfilled by: ${e(winner)}</span></li>`
  }).join('') || '<li>No verified ride history available.</li>'
  return `<div class="border-b border-slate-100 bg-slate-50 p-4"><p class="text-xs font-semibold uppercase tracking-wide text-teal-800">Company at a glance</p><h3 class="mt-1 break-words text-xl font-bold text-slate-950">${e(c.name)}</h3><p class="text-sm text-slate-600">${e(reason)}</p>${eligible?'<p class="mt-1 text-xs text-teal-800">Eligible for subscription review. Payment status must be checked separately.</p>':''}</div>
    <div class="space-y-3 p-4">
      ${snapshot}
      <p class="text-xs text-slate-600">Tagged booking sources: ${e(rideSourceSummary(rides))}. Unrecorded sources remain unknown. Device-confirmed alert delivery is not available; not accepted does not mean a confirmed miss.</p>
      <dl class="grid grid-cols-2 gap-2">${valueCell('Last contact',dateLabel(followup?.last,today))}${valueCell('Next follow-up',dateLabel(followup?.due,today))}</dl>
      <div class="flex flex-wrap gap-2">${opButton('follow','Set follow-up')}${opButton('contact','Log contact')}${opButton('draft','Draft message')}${opButton('edit','Edit profile')}${opButton('plan','Plan & billing')}</div>
      <details class="rounded-lg border border-slate-200 p-2.5"><summary class="cursor-pointer text-sm font-semibold">Profile & contact details</summary><div class="mt-2">${contacts}</div></details>
      <details class="rounded-lg border border-slate-200 p-2.5"><summary class="cursor-pointer text-sm font-semibold">Recent rides & Rescue</summary><ul class="mt-2 text-sm">${history}</ul></details>
    </div>`
}
