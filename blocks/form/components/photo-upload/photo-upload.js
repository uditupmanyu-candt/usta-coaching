/**
 * Coach profile photo (Edit Profile) — the source's `v-form-photo-upload` (forms-and-gates.md
 * §3.11): a file row with Style `account-photo-upload`, wording in its `Labels` column.
 *
 * - Shows the current photo: `GET /v1/profile/me/picture` → `{ url }` (none / 404 = the default
 *   avatar), in a 116px circle; Upload Photo (Update Photo once there is one) and Remove Photo.
 * - Upload: .png / .jpg / .jpeg only (checked by type and by the file's first bytes); a crop pop-up
 *   (square, the crop box can be moved and resized), the crop is drawn to at most 800 × 800 JPEG
 *   (browser canvas — the source uses Cropper.js), more than 500 KB is refused, then
 *   `PUT /v1/profile/me/picture` `{ contentType: "image/jpeg", content: <base64> }`. USTA stores
 *   the photo; nothing is stored by the website. Error 5000 → the file-type message.
 * - Remove: `DELETE /v1/profile/me/picture`.
 * - Saved apart from the form's Save (the row is never submitted with the form).
 * - After an upload / remove: document event `updateProfilePhoto` `{ detail: { image } }` — the
 *   header's user menu (Phase 2) listens to it, as on the source.
 * Calls go through usta-api.js: on preview hosts they are answered locally (no photo stored).
 */
import ustaRequest, { canCallUsta, signInMessage } from '../../usta-api.js';
import openFormModal from '../../form-modal.js';

const PATH = '/v1/profile/me/picture';
const MAX_SIDE = 800;
const PLACEHOLDER = `${window.hlx?.codeBasePath || ''}/blocks/form/components/photo-upload/default-avatar.svg`;

const labelsOf = (wrapper) => Object.fromEntries((wrapper.dataset.labels || '').split(/\n|\\n/)
  .map((line) => line.split('=').map((part) => part.trim()))
  .filter(([key, text]) => key && text)
  .map(([key, ...rest]) => [key, rest.join('=')]));

// preview: one in-memory photo for this page
let samplePhoto = null;
const sample = (method, path, body) => {
  if (method === 'GET') return samplePhoto ? { url: samplePhoto } : null;
  if (method === 'PUT') samplePhoto = `data:${body.contentType};base64,${body.content}`;
  if (method === 'DELETE') samplePhoto = null;
  return {};
};

const readAsDataUrl = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = reject;
  reader.readAsDataURL(file);
});

const loadImage = (src) => new Promise((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = reject;
  img.src = src;
});

/** source check: the MIME type and the first bytes (JPEG /9j/, PNG iVBO) */
function isImage(file, dataUrl) {
  const base64 = dataUrl.split(',')[1] || '';
  return ['image/jpeg', 'image/jpg', 'image/png'].includes(file.type)
    && (base64.startsWith('/9j/') || base64.startsWith('iVBO'));
}

/**
 * The crop pop-up: the photo with a square box the visitor moves (drag / arrow keys) and resizes
 * (corner handle / + −). Resolves with the cropped JPEG data URL, or null (Cancel / Escape).
 */
async function cropPhoto(dataUrl, labels) {
  const img = await loadImage(dataUrl);
  const stage = document.createElement('div');
  stage.className = 'photo-crop-stage';
  const shown = document.createElement('img');
  shown.src = dataUrl;
  shown.alt = '';
  const box = document.createElement('div');
  box.className = 'photo-crop-box';
  box.tabIndex = 0;
  box.setAttribute('role', 'slider');
  box.setAttribute('aria-label', labels.title || 'Crop');
  box.setAttribute('aria-valuetext', 'Move with the arrow keys, resize with + and −');
  const handle = document.createElement('span');
  handle.className = 'photo-crop-handle';
  box.append(handle);
  stage.append(shown, box);

  // the box in image pixels
  let side = Math.min(img.naturalWidth, img.naturalHeight);
  let x = (img.naturalWidth - side) / 2;
  let y = (img.naturalHeight - side) / 2;
  const scale = () => shown.clientWidth / img.naturalWidth || 1;
  const clamp = () => {
    side = Math.max(40, Math.min(side, img.naturalWidth, img.naturalHeight));
    x = Math.max(0, Math.min(x, img.naturalWidth - side));
    y = Math.max(0, Math.min(y, img.naturalHeight - side));
  };
  const place = () => {
    clamp();
    const k = scale();
    Object.assign(box.style, {
      left: `${x * k}px`, top: `${y * k}px`, width: `${side * k}px`, height: `${side * k}px`,
    });
  };
  let drag = null;
  box.addEventListener('pointerdown', (e) => {
    drag = {
      resize: e.target === handle, sx: e.clientX, sy: e.clientY, x, y, side,
    };
    box.setPointerCapture(e.pointerId);
  });
  box.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const k = scale();
    const dx = (e.clientX - drag.sx) / k;
    const dy = (e.clientY - drag.sy) / k;
    if (drag.resize) side = drag.side + Math.max(dx, dy);
    else { x = drag.x + dx; y = drag.y + dy; }
    place();
  });
  box.addEventListener('pointerup', () => { drag = null; });
  box.addEventListener('pointercancel', () => { drag = null; });
  box.addEventListener('keydown', (e) => {
    const step = Math.max(4, side / 20);
    const moves = {
      ArrowLeft: () => { x -= step; }, ArrowRight: () => { x += step; }, ArrowUp: () => { y -= step; }, ArrowDown: () => { y += step; }, '+': () => { side += step; }, '=': () => { side += step; }, '-': () => { side -= step; },
    };
    if (!moves[e.key]) return;
    e.preventDefault();
    moves[e.key]();
    place();
  });
  // place the box once the pop-up shows the photo, and again whenever its size changes
  const sizes = new ResizeObserver(place);
  sizes.observe(shown);

  const answer = await openFormModal({
    title: labels.title || '',
    body: [stage],
    variant: 'form-modal-photo',
    closeButton: true,
    cancelValue: false,
    actions: [
      { label: labels.cancel || 'Cancel', value: false },
      { label: labels.save || 'Save', value: true, primary: true },
    ],
  });
  sizes.disconnect();
  if (!answer) return null;
  const out = Math.min(MAX_SIDE, Math.round(side));
  const canvas = document.createElement('canvas');
  canvas.width = out;
  canvas.height = out;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; // a transparent PNG becomes a white-backed JPEG
  ctx.fillRect(0, 0, out, out);
  ctx.drawImage(img, x, y, side, side, 0, 0, out, out);
  return canvas.toDataURL('image/jpeg');
}

function decorate(wrapper) {
  if (wrapper.dataset.photoReady) return;
  wrapper.dataset.photoReady = 'true';
  const labels = labelsOf(wrapper);
  const maxKb = Number.parseInt(wrapper.querySelector('input[type="file"]')?.dataset.maxFileSize, 10) || 500;
  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.accept = '.png,.jpg,.jpeg';
  fileInput.className = 'photo-upload-file';
  fileInput.tabIndex = -1;
  fileInput.setAttribute('aria-hidden', 'true');

  const photo = document.createElement('img');
  photo.className = 'photo-upload-image';
  photo.alt = labels.photoAlt || '';
  photo.src = PLACEHOLDER;
  const upload = document.createElement('button');
  upload.type = 'button';
  upload.className = 'photo-upload-button';
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'photo-upload-button';
  remove.textContent = labels.remove || 'Remove Photo';
  const buttons = document.createElement('div');
  buttons.className = 'photo-upload-buttons';
  buttons.append(upload, remove);
  const error = document.createElement('p');
  error.className = 'photo-upload-error';
  error.setAttribute('role', 'alert');
  // the source shows no field label here: the section's "Coach Profile Photo" heading names it
  wrapper.replaceChildren(photo, buttons, error, fileInput);
  wrapper.classList.add('photo-upload');

  let url = null;
  const show = (next) => {
    url = next;
    photo.src = url || PLACEHOLDER;
    upload.textContent = url ? (labels.change || 'Update Photo') : (labels.upload || 'Upload Photo');
    remove.hidden = !url;
  };
  const fail = (text) => { error.textContent = text || labels.errorDefault || ''; };
  const announce = (image) => document.dispatchEvent(new CustomEvent('updateProfilePhoto', { detail: { image } }));

  show(null);
  // the saved photo — not while the profile is behind its gate (signed out / no package), and
  // never over a photo uploaded or removed meanwhile
  let changed = false;
  if (canCallUsta() && !wrapper.closest('[data-visible="false"]')) {
    ustaRequest('GET', PATH, null, sample)
      .then((r) => { if (!changed) show(r?.url || null); })
      .catch(() => { if (!changed) show(null); });
  }

  upload.addEventListener('click', async () => {
    error.textContent = '';
    // signed out on a live host: nothing can be saved, so don't ask for a file
    if (!canCallUsta()) { fail(await signInMessage()); return; }
    fileInput.click();
  });
  fileInput.addEventListener('change', async () => {
    const [file] = fileInput.files;
    fileInput.value = '';
    error.textContent = '';
    if (!file) return;
    let cropped;
    try {
      const dataUrl = await readAsDataUrl(file);
      if (!isImage(file, dataUrl)) { fail(labels.errorFileType); return; }
      cropped = await cropPhoto(dataUrl, labels);
    } catch {
      // unreadable or damaged image
      fail(labels.errorFileType);
      return;
    }
    if (!cropped) return;
    if (new Blob([cropped]).size > maxKb * 1024) { fail(labels.errorFileSize); return; }
    try {
      await ustaRequest('PUT', PATH, { contentType: 'image/jpeg', content: cropped.split(',')[1] }, sample);
      changed = true;
      show(cropped);
      announce(cropped);
    } catch (e) {
      // errorCode exactly 5000 (not 50001, 50002…), FG-37
      fail(/"errorCode"\s*:\s*"?5000"?\s*[,}]/.test(e?.message || '') ? labels.errorFileType : labels.errorDefault);
    }
  });
  remove.addEventListener('click', async () => {
    error.textContent = '';
    try {
      await ustaRequest('DELETE', PATH, null, sample);
      changed = true;
      show(null);
      announce(null);
      upload.focus();
    } catch { fail(labels.errorDefault); }
  });
}

/**
 * @param {HTMLFormElement} form
 */
export default function decoratePhotoUploads(form) {
  form.querySelectorAll('.field-wrapper.account-photo-upload').forEach(decorate);
}
