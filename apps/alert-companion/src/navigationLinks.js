export function navigationUrl(provider, address) {
  const target = typeof address === 'string' ? address.trim() : ''
  if (!target) return null
  const destination = encodeURIComponent(target)
  if (provider === 'google') return 'https://www.google.com/maps/dir/?api=1&travelmode=driving&dir_action=navigate&destination='+destination
  if (provider === 'waze') return 'https://waze.com/ul?navigate=yes&q='+destination
  return null
}
