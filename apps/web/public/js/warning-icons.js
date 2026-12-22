import { raw } from './html.js';

// The usual signs, drawn plainly in one line weight. What they mean is in domain/warning-lights.mjs.
const signs = {
  oil: '<path d="M8 25h19l9-6 4 2-10 13H12l-1-6H5v-6h6M20 25v-5M15 20h10"/><path class="full" d="M42 27c2 3 3 4 3 6a3 3 0 0 1-6 0c0-2 1-3 3-6z"/>',
  temperature:
    '<path d="M24 8v20M24 12h6M24 18h6M24 24h6M4 33c3-2 5-2 8 0M36 33c3-2 5-2 8 0M4 40c3-2 5-2 8 0s5 2 8 0 5-2 8 0 5 2 8 0 5-2 8 0"/><circle class="full" cx="24" cy="31" r="4.500"/>',
  brake:
    '<circle cx="24" cy="24" r="12"/><path d="M9 12a18 18 0 0 0 0 24M39 12a18 18 0 0 1 0 24M24 17v9M24 30.500v.500"/>',
  battery: '<path d="M6 15h36v22H6zM11 15v-4h6v4M31 15v-4h6v4M12 25h8M28 25h8M32 21v8"/>',
  airbag:
    '<circle cx="17" cy="9" r="4"/><path d="M14 17l-3 15h13l7 9M16 26h10"/><circle cx="33" cy="22" r="7"/>',
  steering:
    '<circle cx="20" cy="24" r="14"/><circle cx="20" cy="24" r="4"/><path d="M6 23h10M24 23h10M20 28v10M42 14v14M42 34v.500"/>',
  engine: '<path d="M14 16h16l5 5v4h4v-5h4v15h-4v-5h-4v6H18l-5-6H9v-9h5zM18 16v-5M14 11h14M5 20v11"/>',
  abs: '<circle cx="24" cy="24" r="13"/><path d="M8 11a20 20 0 0 0 0 26M40 11a20 20 0 0 1 0 26"/><text x="24" y="28.500" text-anchor="middle">ABS</text>',
  tyre: '<path d="M14 9c-7 8-7 19-3 27h26c4-8 4-19-3-27M11 36v4M17 36v4M24 36v4M31 36v4M37 36v4M24 15v10M24 30v.500"/>',
  stability:
    '<path d="M13 22l3-8h16l3 8M10 22h28v8H10zM14 30v3M34 30v3M12 42c5-2 1-5 6-7M28 42c5-2 1-5 6-7"/>',
};
export const warningIcon = key =>
  raw(`<svg class="sign" viewBox="0 0 48 48" aria-hidden="true">${signs[key]}</svg>`);
export const signNames = Object.freeze(Object.keys(signs));
