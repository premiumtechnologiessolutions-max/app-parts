// Engine size as printed on the Lebanese registration card, rounded to a tenth of a litre.
// It is what the driver says about their own car. It is shown to the supplier and proves nothing about fit.
export const engines = Object.freeze([
  ...'0.8 1.0 1.1 1.2 1.3 1.4 1.5 1.6 1.7 1.8 1.9 2.0 2.2 2.3 2.4 2.5 2.7 2.8 3.0 3.2 3.3 3.5 3.6 3.7 3.8'.split(
    ' ',
  ),
  ...'4.0 4.2 4.4 4.5 4.6 4.7 4.8 5.0 5.3 5.5 5.6 5.7 6.0 6.2 6.4'.split(' '),
  'electric',
]);
