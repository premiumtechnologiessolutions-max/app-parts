const rad = x => (x * Math.PI) / 180;
function valid(p) {
  return (
    p &&
    Number.isFinite(p.latitude) &&
    Math.abs(p.latitude) <= 90 &&
    Number.isFinite(p.longitude) &&
    Math.abs(p.longitude) <= 180
  );
}
export function distanceKm(a, b) {
  if (!valid(a) || !valid(b)) throw new TypeError('Invalid coordinates');
  const h =
    Math.sin(rad(b.latitude - a.latitude) / 2) ** 2 +
    Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(rad(b.longitude - a.longitude) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, h))));
}
export function rankProviders(request, providers) {
  if (!valid(request) || typeof request.category !== 'string' || !Array.isArray(providers))
    throw new TypeError('Invalid matching input');
  return providers
    .filter(
      p =>
        p.organizationStatus === 'active' &&
        p.verificationState === 'verified' &&
        p.acceptingRequests === true &&
        p.hasAvailableTechnician === true &&
        Array.isArray(p.categories) &&
        p.categories.includes(request.category) &&
        valid(p) &&
        Number.isFinite(p.radiusKm) &&
        p.radiusKm >= 1 &&
        p.radiusKm <= 200 &&
        typeof p.id === 'string',
    )
    .map(p => ({ id: p.id, distanceKm: distanceKm(request, p), radiusKm: p.radiusKm }))
    .filter(p => p.distanceKm <= p.radiusKm)
    .sort((a, b) => a.distanceKm - b.distanceKm || a.id.localeCompare(b.id))
    .map(({ id, distanceKm }) => ({ id, distanceKm }));
}
