import { governorates } from './contact.mjs';
import { normalizeLebanesePhone } from './phone.mjs';

/** Who a driver looks for when a part is not enough. The first four are the ones to call from the side of the road. */
export const services = Object.freeze({
  tow: { ar: 'ونش', en: 'Tow truck' },
  tyres: { ar: 'دواليب وبنشر', en: 'Tyres and punctures' },
  battery: { ar: 'بطاريات', en: 'Batteries' },
  keys: { ar: 'مفاتيح وقفول', en: 'Keys and locks' },
  mechanic: { ar: 'ميكانيسيان', en: 'Mechanic' },
  electrician: { ar: 'كهربجي سيارات', en: 'Car electrician' },
  oil: { ar: 'غيار زيت', en: 'Oil change' },
  ac: { ar: 'مكيّفات', en: 'Air conditioning' },
  gearbox: { ar: 'فيتاسات', en: 'Gearboxes' },
  bodywork: { ar: 'حدادة ودهان', en: 'Body and paint' },
  glass: { ar: 'قزاز', en: 'Glass' },
  wash: { ar: 'غسيل', en: 'Car wash' },
});
export const roadside = Object.freeze(['tow', 'tyres', 'battery', 'keys']);
export const isService = k => Object.hasOwn(services, k);
export const reportReasons = Object.freeze(['wrong_number', 'closed']);

const text = (v, min, max) => {
  const s = String(v ?? '')
    .trim()
    .replace(/\s+/g, ' ');
  return s.length >= min && s.length <= max ? s : null;
};
const read = (value, codes) => ({
  value,
  errors: Object.fromEntries(Object.entries(codes).filter(([k]) => value[k] === null)),
});
/** A place for the directory: from a customer who suggests it, or from the admin who called and lists it. */
export const checkPlace = ({ kinds, placeName, governorate, area, phone, comes, always }) => {
  const list = [...new Set([kinds].flat().filter(isService))];
  return read(
    {
      kinds: list.length && list.length <= 6 ? list : null,
      placeName: text(placeName, 2, 80),
      governorate: governorates.includes(governorate) ? governorate : null,
      area: text(area, 2, 60),
      phone: normalizeLebanesePhone(phone),
      comes: !!comes,
      always: !!always,
    },
    {
      kinds: 'INVALID_SERVICE',
      placeName: 'INVALID_PLACE_NAME',
      governorate: 'INVALID_GOVERNORATE',
      area: 'INVALID_AREA',
      phone: 'INVALID_PHONE',
    },
  );
};
/** One of the driver's own people. */
export const checkPerson = ({ kind, personName, phone }) =>
  read(
    {
      kind: isService(kind) ? kind : null,
      personName: text(personName, 2, 60),
      phone: normalizeLebanesePhone(phone),
    },
    { kind: 'INVALID_SERVICE', personName: 'INVALID_PERSON_NAME', phone: 'INVALID_PHONE' },
  );
