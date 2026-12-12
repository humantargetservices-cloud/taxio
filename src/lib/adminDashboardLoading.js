const mounts = new WeakMap()

// Multiple tab changes may overlap on slow connections. Never let an older
// response put back a tab or dashboard that has since been left.
export function beginAdminDashboardMount(root, isRouteCurrent) {
  const marker = {}
  mounts.set(root, marker)
  return () => mounts.get(root) === marker && root.isConnected && isRouteCurrent()
}

export function boundedAdminRead(read, fallback, ms = 5000) {
  let timer
  const stop = new Promise((resolve) => {
    timer = setTimeout(() => resolve(fallback), ms)
  })
  return Promise.race([Promise.resolve().then(read).catch(() => fallback), stop])
    .finally(() => clearTimeout(timer))
}

const CACHE_MS = 15000
export function makeAdminCoreLoader(dependencies) {
  let last = null
  let latest = 0
  return async function readCore(uid, reuse, security = true) {
    if (reuse && uid && last?.uid === uid && (last.security || !security) && Date.now() - last.at < CACHE_MS) return last.value
    const generation = ++latest
    const [companyResult, platformRescue, totalCars, carMap, recentBookings, abuseEvents] = await Promise.all([
      boundedAdminRead(async () => ({ companies: await dependencies.listAllCompaniesForAdmin(), companiesLoadError: false }),
        {companies:[], companiesLoadError:true}, 8000),
      boundedAdminRead(dependencies.fetchPlatformRescueFlag, {known:false, enabled:false, missing:false}, 2200),
      boundedAdminRead(dependencies.countAllCarsAdmin, null, 2200),
      boundedAdminRead(dependencies.countCarsByCompanyIdsAdmin, null, 2200),
      security ? boundedAdminRead(dependencies.listBookingRequestsForAdmin, null) : Promise.resolve([]),
      security ? boundedAdminRead(() => dependencies.listAbuseRateEventsForAdmin(24), null) : Promise.resolve([]),
    ])
    const value = {...companyResult, platformRescue, totalCars:totalCars ?? 0,
      carMap:carMap ?? {}, recentBookings:recentBookings ?? [], abuseEvents:abuseEvents ?? [],
      partial: [totalCars, carMap, recentBookings, abuseEvents].includes(null),
    }
    // A previous request may finish after a mutation or a different login.
    // Only the most recent, complete read is eligible for tab navigation reuse.
    if (generation === latest) {
      last = uid && !value.companiesLoadError && !value.partial && platformRescue?.known
        ? {uid, security, at:Date.now(), value} : null
    }
    return value
  }
}
