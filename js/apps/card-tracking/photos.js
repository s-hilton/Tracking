// Photos of your own cards. Signed in: uploaded to the private `card-photos`
// storage bucket (folder = your user id) and stored as "sb:<path>".
// Not signed in: kept as a small JPEG data: URL on the card itself.
import { getClient, currentUser } from '../../cloud.js';
import { uid } from '../../storage.js';

const BUCKET = 'card-photos';

function shrink(file, maxSide, quality) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      canvas.toBlob((blob) => (blob ? resolve({ blob, canvas }) : reject(new Error('Could not read the picture'))), 'image/jpeg', quality);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('That file isn\'t a picture this browser can read')); };
    img.src = url;
  });
}

// Ask for a picture (camera on phones) and resolve to the value to store in item.photo.
export function pickPhoto() {
  return new Promise((resolve, reject) => {
    const input = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*' });
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) { resolve(null); return; }
      try { resolve(await storePhoto(file)); } catch (err) { reject(err); }
    };
    input.click();
  });
}

async function storePhoto(file) {
  const client = await getClient();
  const user = currentUser();
  if (client && user) {
    const { blob } = await shrink(file, 1600, 0.85);
    const path = `${user.id}/${uid()}.jpg`;
    const { error } = await client.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg' });
    if (error) throw new Error(error.message);
    return `sb:${path}`;
  }
  const { canvas } = await shrink(file, 520, 0.72);
  return canvas.toDataURL('image/jpeg', 0.72);
}

const signed = new Map(); // path -> { url, until }

// A URL that shows the photo (signed URLs last a day; cached until then).
export async function photoUrl(photo) {
  if (!photo) return '';
  if (!photo.startsWith('sb:')) return photo;
  const path = photo.slice(3);
  const hit = signed.get(path);
  if (hit && hit.until > Date.now()) return hit.url;
  const client = await getClient();
  if (!client) return '';
  const { data, error } = await client.storage.from(BUCKET).createSignedUrl(path, 86400);
  if (error) return '';
  signed.set(path, { url: data.signedUrl, until: Date.now() + 82800000 });
  return data.signedUrl;
}

export async function deletePhoto(photo) {
  if (!photo?.startsWith('sb:')) return;
  const client = await getClient();
  await client?.storage.from(BUCKET).remove([photo.slice(3)]);
}
