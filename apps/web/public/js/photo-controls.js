import { html } from './html.js';
import { store } from './store.js';
import { clearPhoto, compressedPhoto, ownerPhoto, storePhoto } from './owner-photo.js';
import { icon } from './visuals.js';
import { confirmBox, toast } from './ui.js';

const text = (ar, en) => (store.lang === 'ar' ? ar : en);
const pickLabel = hasPhoto =>
  hasPhoto ? text('غيّر الصورة', 'Change photo') : text('ضيف صورة سيّارتك', 'Add your car photo');
const removeLabel = () => text('امحِ الصورة', 'Remove photo');
const failed = () =>
  text(
    'ما قدرنا نحفظ الصورة. فضّي مساحة عالجهاز وجرّب من جديد.',
    'Could not save the photo. Free up space on this device and try again.',
  );

export function photoControls(id = '') {
  const present = id && ownerPhoto(id);
  return html`<div class="photo-tools">
    <button type="button" class="photo-pick" data-pick-photo="${id}">${icon('camera')}<span>${pickLabel(present)}</span></button>
    <input type="file" hidden accept="image/jpeg,image/png,image/webp" data-file="${id}">
    <button type="button" class="photo-remove" data-clear-photo="${id}" aria-label="${removeLabel()}" title="${removeLabel()}" ${present ? '' : html`hidden`}>${icon('bin')}</button>
    <small class="muted">${text('بتنحفظ عَ هالجهاز بس', 'Only on this device')}</small>
    <p class="error small" role="alert" hidden></p>
  </div>`;
}

// A new car has no id until the API confirms it. Keep its preview in this form only.
export function mountPhotos(root, reload) {
  let pending = null;
  for (const tools of root.querySelectorAll('.photo-tools')) {
    const input = tools.querySelector('[data-file]');
    const pick = tools.querySelector('[data-pick-photo]');
    const remove = tools.querySelector('[data-clear-photo]');
    const error = tools.querySelector('[role=alert]');
    const id = input.dataset.file;
    const form = input.form;
    const preview = form?.querySelector('[data-photo-preview]');
    const submit = form?.querySelector('[type=submit]');
    function show(photo) {
      pending = photo;
      preview.hidden = !photo;
      if (photo) preview.src = photo;
      else preview.removeAttribute('src');
      const original = form.querySelector('[data-photo-original]');
      if (original) original.hidden = !!photo;
      pick.querySelector('span').textContent = pickLabel(!!photo);
      remove.hidden = !photo;
    }
    function warn(message) {
      error.textContent = message;
      error.hidden = !message;
    }
    pick.onclick = () => input.click();
    input.onchange = async () => {
      const file = input.files[0];
      if (!file) return;
      input.value = '';
      warn('');
      pick.disabled = remove.disabled = true;
      if (submit) submit.disabled = true;
      try {
        const photo = await compressedPhoto(file);
        if (!tools.isConnected) return;
        if (!id) return show(photo);
        try {
          storePhoto(id, photo);
        } catch {
          return warn(failed());
        }
        await reload();
        toast(text('حفظنا صورة سيّارتك عَ هالجهاز', 'Car photo saved on this device'));
      } catch {
        warn(
          text(
            'اختار صورة JPG أو PNG أو WebP بحجم ١٢ ميغابايت أو أقل.',
            'Choose a JPG, PNG or WebP image up to 12 MB.',
          ),
        );
      } finally {
        pick.disabled = remove.disabled = false;
        if (submit) submit.disabled = false;
      }
    };
    remove.onclick = async () => {
      warn('');
      if (!id) {
        show(null);
        return pick.focus();
      }
      if (
        !(await confirmBox(
          text('تمحي صورة سيّارتك من هالجهاز؟', 'Remove the car photo from this device?'),
          removeLabel(),
        ))
      )
        return;
      if (!clearPhoto(id)) return warn(failed());
      await reload();
      toast(text('محينا الصورة من هالجهاز', 'Photo removed from this device'));
    };
  }
  return id => {
    if (!pending) return '';
    try {
      storePhoto(id, pending);
      return '';
    } catch {
      return text('حفظنا السيّارة. ', 'Car saved. ') + failed();
    }
  };
}
