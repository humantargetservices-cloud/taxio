import { supabase } from './supabase.js'

export const PREMIUM_MONTHLY_CENTS = 5000
export const VEHICLE_MONTHLY_CENTS = 500

export function formatMonthlyFee(cents) {
  return cents == null ? '—' : `€${(cents / 100).toFixed(2)}`
}

export async function fetchBasicMonthlyFee() {
  const { data, error } = await supabase
    .from('admin_subscription_pricing')
    .select('basic_monthly_cents')
    .eq('id', 1)
    .single()
  return error ? null : data.basic_monthly_cents
}

export function basicMonthlyFeeForm(cents) {
  if (cents == null) {
    return '<p class="mx-5 mb-4 text-sm text-red-700" role="status">Basic pricing could not be loaded. Refresh to try again.</p>'
  }
  return `
    <form id="adm-basic-monthly-fee" class="mx-5 mb-4 flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:mx-6">
      <label class="text-sm font-semibold text-slate-900">
        Basic monthly base fee (€)
        <input name="fee" inputmode="decimal" required maxlength="9" value="${(cents / 100).toFixed(2)}"
          class="mt-1 block w-36 rounded-lg border border-slate-300 bg-white px-3 py-2" />
      </label>
      <button type="submit" class="rounded-lg bg-violet-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">Save price</button>
    </form>`
}

export function bindBasicMonthlyFeeForm(root, currentCents, { reload, showMessage, isCurrent }) {
  root.querySelector('#adm-basic-monthly-fee')?.addEventListener('submit', async (event) => {
    event.preventDefault()
    const form = event.currentTarget
    const button = form.querySelector('button')
    if (button.disabled) return

    const value = new FormData(form).get('fee').trim()
    const parts = /^(\d{1,6})(?:[.,](\d{1,2}))?$/.exec(value)
    if (!parts) {
      showMessage('Enter a non-negative euro amount with up to two decimals.')
      return
    }

    const cents = Number(parts[1]) * 100 + Number((parts[2] || '').padEnd(2, '0'))
    button.disabled = true
    try {
      const { data, error } = await supabase
        .from('admin_subscription_pricing')
        .update({ basic_monthly_cents: cents })
        .eq('id', 1)
        .eq('basic_monthly_cents', currentCents)
        .select('id')
        .maybeSingle()
      if (!isCurrent()) return
      if (error) {
        showMessage('Unable to save the Basic fee. Please try again.')
        return
      }
      await reload()
      showMessage(data ? 'Basic fee saved.' : 'The price changed elsewhere. Review the current price and try again.')
    } finally {
      button.disabled = false
    }
  })
}
