import { carId } from '../../packages/catalog/variants.mjs';
import { models } from './cars.js';

export async function prepareFitment(db) {
  // These three demonstration years belong to the pictured generations. Never infer a real fit from a photograph.
  for (const car of models) {
    const variant = carId(car.make, car.model, car.year);
    await db.query(
      `WITH inserted AS (
 INSERT INTO fitment_evidence(id,part_id,variant_id,source,revision,status,reviewed)
 SELECT gen_random_uuid(),id,$1,'demo','1','verified',true FROM parts
 WHERE kind IN ('brake_pads','oil_filter','headlamp') AND part_number LIKE 'DEMO-%'
 RETURNING id)
 INSERT INTO documented_fitment(evidence_id,source_id,source_locator)
 SELECT inserted.id,s.id,'Rehearsal fixture' FROM inserted CROSS JOIN catalogue_sources s WHERE s.publisher='DEMO · Test catalogue'`,
      [variant],
    );
  }
}
