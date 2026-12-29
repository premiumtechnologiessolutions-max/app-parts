// Public provider references, not endpoints for selling policies. Each URL is the source for covers.
/** @type {Record<string,{name:string,url:string,covers:string,logo:string}>} */
export const plans = {
  adir: { name: 'ADIR', url: 'https://car.adirinsurance.com/', covers: 'bmta', logo: 'adir.svg' },
  cumberland: {
    name: 'Cumberland',
    url: 'https://www.cumberland.com.lb/products/motor-insurance/',
    covers: 'a',
    logo: 'cumberland.png',
  },
  fidelity: {
    name: 'Fidelity',
    url: 'https://fidelity.com.lb/en/Products/Auto/Motor-Third-Party-Liability-Private-Car',
    covers: 'm',
    logo: 'fidelity.svg',
  },
  libano: {
    name: 'Libano-Suisse',
    url: 'https://libano-suisse.com/english/products/individuals/motor-insurance',
    covers: 'bmta',
    logo: 'libano.png',
  },
  medgulf: {
    name: 'MEDGULF',
    url: 'https://www.medgulf.com.lb/products/details/26/motor-vehicle-insurance',
    covers: 'bmta',
    logo: 'medgulf.png',
  },
};
