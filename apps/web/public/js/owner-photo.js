// Private to this browser. Only the resized pixels are kept, not the original file or its GPS tags.
/** @param {string} id */
const key = id => 'ap.owner.photo.' + id;
/** @param {string} id */
export function ownerPhoto(id) {
  try {
    const value = localStorage.getItem(key(id));
    return value?.startsWith('data:image/jpeg;base64,') ? value : null;
  } catch {
    return null;
  }
}
/** @param {string} id */
export function clearPhoto(id) {
  try {
    localStorage.removeItem(key(id));
  } catch {
    return false;
  }
  return true;
}
/** @param {string} id @param {string} photo */
export function storePhoto(id, photo) {
  if (!id || !photo.startsWith('data:image/jpeg;base64,')) throw Error('photo');
  localStorage.setItem(key(id), photo);
}
/** @param {File} file */
export async function compressedPhoto(file) {
  if (!file || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 12000000)
    throw Error('file');
  const frame = await createImageBitmap(file);
  try {
    const area = document.createElement('canvas'),
      scale = Math.min(1, 880 / Math.max(frame.width, frame.height));
    area.width = Math.max(1, Math.round(frame.width * scale));
    area.height = Math.max(1, Math.round(frame.height * scale));
    const ctx = area.getContext('2d');
    if (!ctx) throw Error('canvas');
    // Composite transparent artwork on paper before exporting opaque JPEG.
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, area.width, area.height);
    ctx.drawImage(frame, 0, 0, area.width, area.height);
    return area.toDataURL('image/jpeg', 0.83);
  } finally {
    frame.close();
  }
}
