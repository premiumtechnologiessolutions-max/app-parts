// Usage: node scripts/vehicle-visual-coverage.mjs [market-vehicle-list.json]
// Optional input is a JSON array of {make, model, year}; its provenance and
// completeness must be established separately. Never report fleet coverage.
import { readFileSync } from 'node:fs';
import { createVehicleVisualIndex } from '../prototypes/vehicle-visual.mjs';
const manifest = JSON.parse(
  readFileSync(new URL('../packages/assets/manifest.json', import.meta.url), 'utf8'),
);
const index = createVehicleVisualIndex(manifest);
const report = {
  ...index.coverage,
  scope: 'Lebanon model/year reference candidates; not registered fleet coverage',
  missingRequests: [],
  matchingRequests: 0,
};
if (process.argv[2]) {
  const requests = JSON.parse(readFileSync(process.argv[2], 'utf8'));
  if (
    !Array.isArray(requests) ||
    requests.some(
      r =>
        !r ||
        typeof r.make !== 'string' ||
        !r.make.trim() ||
        typeof r.model !== 'string' ||
        !r.model.trim() ||
        !/^\d{4}$/.test(String(r.year)),
    )
  )
    throw Error('Expected array of valid make/model/year requests');
  for (const request of requests) {
    if (index.resolve(request)) report.matchingRequests++;
    else report.missingRequests.push({ make: request.make, model: request.model, year: request.year });
  }
  report.inputRequestCount = requests.length;
}
console.log(JSON.stringify(report, null, 2));
