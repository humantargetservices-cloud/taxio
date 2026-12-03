import makeQr from 'qrcode-generator'

export function companyBookingLinks(origin, rawSlug) {
  const slug = typeof rawSlug==='string' ? rawSlug.trim().toLowerCase() : ''
  if (!/^[a-z0-9]{1,128}$/.test(slug)) return null
  const path = '/r/'+encodeURIComponent(slug)
  return {
    share: origin+path+'?src=share',
    qr: origin+path+'?src=qr',
    display: origin.replace(/^https:\/\/(?:www\.)?/i,'')+path,
  }
}

export function bookingQr(url) {
  const matrix = makeQr(0,'M')
  matrix.addData(url)
  matrix.make()
  const count = matrix.getModuleCount()
  const path = []
  // Each QR has a 4-module white quiet zone; encode neighboring dark modules as a single run.
  for (let y=0;y<count;y++) {
    for (let x=0;x<count;x++) {
      if (!matrix.isDark(y,x)) continue
      const start=x
      while (x+1<count && matrix.isDark(y,x+1)) x++
      const length=x-start+1
      path.push(`M${start+4} ${y+4}h${length}v1h-${length}Z`)
    }
  }
  return { size:count+8, path:path.join(' ') }
}
