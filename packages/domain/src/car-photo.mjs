// Which photograph stands for a car, in the app and in the picture a shared link shows.
// A photo is used only for the generation it shows; every other car gets an unbranded one of the same shape.
// A model whose year is not chosen yet shows its newest photo.
/** @type {Array<[string,string,number,number,string]>} */
export const generations = [
  ['Toyota', 'Corolla', 1998, 2002, 'toyota-corolla-2001'],
  ['Toyota', 'Corolla', 2014, 2018, 'toyota-corolla-2016'],
  ['Toyota', 'Hilux', 2016, 2020, 'toyota-hilux-2019'],
  ['Toyota', 'Land Cruiser Prado', 2018, 2023, 'toyota-prado-2018'],
  ['Nissan', 'Sunny', 2015, 2019, 'nissan-sunny-2019'],
  ['Nissan', 'Patrol', 2014, 2019, 'nissan-patrol-2017'],
  ['Kia', 'Picanto', 2015, 2016, 'kia-picanto-2015'],
  ['Kia', 'Rio', 2017, 2020, 'kia-rio-2019'],
  ['Kia', 'Sportage', 2019, 2021, 'kia-sportage-2020'],
  ['Hyundai', 'Elantra', 2016, 2018, 'hyundai-elantra-2018'],
  ['Hyundai', 'i10', 2017, 2019, 'hyundai-i10-2018'],
  ['Hyundai', 'Tucson', 2019, 2020, 'hyundai-tucson-2019'],
  ['BMW', '3 Series', 2005, 2008, 'bmw-3-series-2006'],
  ['BMW', '3 Series', 2012, 2015, 'bmw-3-series-2014'],
  ['BMW', 'X5', 2004, 2006, 'bmw-x5-2006'],
  ['Mercedes-Benz', 'C-Class', 2011, 2014, 'mercedes-c-class-2012'],
  ['Mercedes-Benz', 'C-Class', 2015, 2018, 'mercedes-benz-c-class-2018'],
  ['Volkswagen', 'Golf', 2004, 2008, 'volkswagen-golf-2008'],
  ['Volkswagen', 'Golf', 2013, 2016, 'volkswagen-golf-2015'],
  ['Honda', 'CR-V', 2017, 2019, 'honda-cr-v-2018'],
  ['Mitsubishi', 'L200', 2019, 2023, 'mitsubishi-l200-2019'],
  ['Mitsubishi', 'Lancer', 2008, 2017, 'mitsubishi-lancer-2016'],
];
/** @param {{make:string,model:string,year?:number,body?:string}|null} c */
export const photoOf = c =>
  generations.findLast(
    g => c && g[0] === c.make && g[1] === c.model && (!c.year || (c.year >= g[2] && c.year <= g[3])),
  )?.[4] ?? 'body-' + (c?.body ?? 'suv');
