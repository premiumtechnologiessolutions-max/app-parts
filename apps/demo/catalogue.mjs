import { createShop } from '../api/src/shop.mjs';
import { models } from '../../scripts/studio/cars.js';
import { findPart, partNames } from '../../scripts/studio/offers.js';
import { clientOf } from './stand-ins/pg.mjs';

// Use the very database we ship. Only public listing fields are included. Never precompute an order.
export async function catalogue(db) {
  const shop = createShop(clientOf(db));
  const api = {
    parts: filters => shop.parts(new URLSearchParams(filters)),
    part: (id, variant) => shop.part(id, new URLSearchParams({ variant })),
  };
  const cars = [];
  for (const car of models) {
    const { make, model, year, body } = car;
    const vehicle = (await shop.years(new URLSearchParams({ make, model }))).find(row => row.year === year);
    if (!vehicle || vehicle.body !== body) throw Error('Check demo car ' + make + ' ' + model);
    const listing = {};
    for (const kind of Object.keys(partNames)) {
      const { id, partNumber, offers } = await findPart(api, vehicle.id, kind);
      if (offers.length < 2 || offers.some(o => o.currency !== 'USD' || o.available < 1))
        throw Error('Incomplete demo selection ' + kind);
      listing[kind] = {
        id,
        partNumber,
        kind,
        offers: offers.map(({ id, version, condition, currency, unitMinor, supplier, available }) => ({
          id,
          version,
          condition,
          currency,
          unitMinor,
          supplier,
          available,
        })),
      };
    }
    cars.push(listing);
  }
  return cars;
}
