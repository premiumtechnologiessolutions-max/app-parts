// Evidence is supplied by a trusted catalog repository, not by the customer.
/**
 * @typedef {{partId:string,variantId:string,active:boolean,reviewed:boolean,source:string,revision:string,status:'verified'|'incompatible'}} Evidence
 * @param {string} partId
 * @param {string} variantId
 * @param {Evidence[]} evidence
 */
export function resolveFitment(partId, variantId, evidence) {
  if (
    typeof partId !== 'string' ||
    !partId.trim() ||
    typeof variantId !== 'string' ||
    !variantId.trim() ||
    !Array.isArray(evidence)
  )
    throw new TypeError('Invalid fitment query');
  const relevant = evidence.filter(
    e =>
      e &&
      e.partId === partId &&
      e.variantId === variantId &&
      e.active === true &&
      e.reviewed === true &&
      typeof e.source === 'string' &&
      e.source.trim() &&
      typeof e.revision === 'string' &&
      e.revision.trim() &&
      ['verified', 'incompatible'].includes(e.status),
  );
  const statuses = new Set(relevant.map(e => e.status));
  return {
    status: statuses.size === 1 ? [...statuses][0] : 'unknown',
    requiresReview: statuses.size > 1,
    evidence: relevant.map(e => ({ source: e.source, revision: e.revision, status: e.status })),
  };
}
/** Reviewed evidence decides. A supplier's word only fills a silence, and never settles a contradiction.
 * @param {ReturnType<typeof resolveFitment>} resolved @param {boolean} claimed
 */
export function fitWithClaim(resolved, claimed) {
  return resolved.status === 'unknown' && !resolved.requiresReview && claimed ? 'claimed' : resolved.status;
}
