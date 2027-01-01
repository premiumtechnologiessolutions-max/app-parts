export const partNames = {
  brake_pads: ['كوليهات بريك', 'Brake pads'],
  oil_filter: ['فلتر زيت', 'Oil filter'],
  headlamp: ['ضوّ أمامي', 'Headlamp'],
};

// One ranking for the local studio, the embedded shop and its small read-only starting catalogue.
export async function findPart(api, variant, kind) {
  const results = await api.parts({ variant, kind, fit: 'reviewed' });
  const matches = results.items
    .filter(i => i.fit === 'verified' && i.offers)
    .sort((a, b) => b.offers - a.offers || a.partNumber.localeCompare(b.partNumber, 'en'));
  for (const match of matches) {
    const details = await api.part(match.id, variant);
    if (details.fit === 'verified' && details.kind === kind && details.offers.length) return details;
  }
  throw Error('No reviewed offers');
}

export function validSelection(part, fresh, id) {
  if (!fresh || fresh.id !== part.id || fresh.fit !== 'verified' || fresh.kind !== part.kind) return false;
  const previous = part.offers.find(o => o.id === id);
  const next = fresh.offers.find(o => o.id === id);
  return (
    !!previous &&
    !!next &&
    next.available > 0 &&
    ['version', 'condition', 'unitMinor', 'currency', 'supplier'].every(key => previous[key] === next[key])
  );
}
