const input = document.getElementById('paPictureFile');
const preview = document.getElementById('paPicturePreview');
const placeholder = document.getElementById('paPicturePlaceholder');
const choose = document.getElementById('paPictureChoose');
const remove = document.getElementById('paPictureRemove');
const status = document.getElementById('paPictureStatus');
let activeKey = null;
let revision = 0;

function displayPicture(image) {
  if (image) preview.src = image;
  else preview.removeAttribute('src');
  preview.hidden = !image;
  placeholder.hidden = Boolean(image);
  remove.hidden = !image;
  choose.textContent = image ? 'Change picture' : 'Choose picture';
}

export function showPlayerPicture(user) {
  const identity = user?.id || user?.email;
  activeKey = identity ? `cpc_profile_picture_v1:${encodeURIComponent(String(identity).toLowerCase())}` : null;
  revision++;
  input.value = '';
  status.textContent = '';
  choose.disabled = !activeKey;
  displayPicture(null);
  if (!activeKey) return;
  try {
    const saved = localStorage.getItem(activeKey);
    if (saved?.startsWith('data:image/jpeg;base64,')) displayPicture(saved);
  } catch (error) {
    console.error('Unable to read profile picture:', error);
    status.textContent = 'Cannot read pictures. Check your browser storage settings.';
  }
}

choose.addEventListener('click', () => input.click());
input.addEventListener('change', async () => {
  const file = input.files[0];
  input.value = '';
  if (!file || !activeKey) return;
  const request = ++revision;
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
    status.textContent = 'Choose a JPG, PNG or WebP picture up to 5 MB.';
    return;
  }
  status.textContent = 'Preparing picture...';
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    if (request !== revision) return;
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const context = canvas.getContext('2d');
    context.fillStyle = '#0f172a';
    context.fillRect(0, 0, 256, 256);
    context.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2,
      side, side, 0, 0, 256, 256);
    const picture = canvas.toDataURL('image/jpeg', 0.88);
    localStorage.setItem(activeKey, picture);
    displayPicture(picture);
    status.textContent = 'Picture saved in this browser.';
  } catch (error) {
    if (request !== revision) return;
    console.error('Unable to save profile picture:', error);
    status.textContent = error.name === 'EncodingError'
      ? 'Cannot read this image. Choose a different picture.'
      : 'Cannot save this picture. Check browser storage and try again.';
  } finally {
    URL.revokeObjectURL(url);
  }
});

remove.addEventListener('click', () => {
  if (!activeKey) return;
  revision++;
  try {
    localStorage.removeItem(activeKey);
    displayPicture(null);
    status.textContent = 'Picture removed.';
  } catch (error) {
    console.error('Unable to remove profile picture:', error);
    status.textContent = 'Cannot remove the picture. Check browser storage settings.';
  }
});
