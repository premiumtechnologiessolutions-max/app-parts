// Pure inventory rules; persistence must use a locked row or versioned CAS.
function quantity(n) {
  if (!Number.isSafeInteger(n) || n <= 0) throw new RangeError('Invalid quantity');
}
function validate(s) {
  if (
    !s ||
    !Number.isSafeInteger(s.onHand) ||
    !Number.isSafeInteger(s.reserved) ||
    s.reserved < 0 ||
    s.onHand < s.reserved
  )
    throw new RangeError('Invalid inventory');
}
export function reserve(s, n) {
  validate(s);
  quantity(n);
  if (n > s.onHand - s.reserved) throw new Error('Insufficient stock');
  return { ...s, reserved: s.reserved + n };
}
export function release(s, n) {
  validate(s);
  quantity(n);
  if (n > s.reserved) throw new Error('Insufficient reservation');
  return { ...s, reserved: s.reserved - n };
}
export function consume(s, n) {
  validate(s);
  quantity(n);
  if (n > s.reserved) throw new Error('Insufficient reservation');
  return { ...s, onHand: s.onHand - n, reserved: s.reserved - n };
}
