import { LIMITS, URL_REGEX } from '../types';

/**
 * Stretches an uploaded image directly to exact 1:1 (192x192) without cropping,
 * compressing to JPEG so it fits compactly inside Firestore.
 */
export async function stretchImageFileToSquareDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Выберите файл изображения (PNG, JPG или WebP).');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Не удалось прочитать файл.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Не удалось загрузить изображение.'));
    el.src = rawDataUrl;
  });

  const SIZE = 192;
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas недоступен в браузере.');
  }

  // Intentionally stretch source to full 1:1 square (no cropping / no aspect lock)
  ctx.drawImage(img, 0, 0, SIZE, SIZE);

  let quality = 0.78;
  let result = canvas.toDataURL('image/jpeg', quality);
  while (result.length > LIMITS.AVATAR_URL_MAX && quality > 0.3) {
    quality -= 0.12;
    result = canvas.toDataURL('image/jpeg', quality);
  }

  if (result.length > LIMITS.AVATAR_URL_MAX) {
    throw new Error('Изображение слишком тяжёлое. Попробуйте другой файл или ссылку.');
  }

  return result;
}

export function validateAvatarInput(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (trimmed.length > LIMITS.AVATAR_URL_MAX) {
    return 'Ссылка или файл аватарки превышает допустимый размер.';
  }
  const isHttp = URL_REGEX.test(trimmed);
  const isData = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed);
  if (!isHttp && !isData) {
    return 'Укажите корректную http(s)-ссылку на картинку или загрузите файл.';
  }
  return null;
}

export function validateVideoUrl(url: string): string | null {
  const trimmed = url.trim();
  if (trimmed.length < LIMITS.VIDEO_URL_MIN) {
    return 'Вставьте полную ссылку на ролик (начиная с https://).';
  }
  if (trimmed.length > LIMITS.VIDEO_URL_MAX) {
    return 'Ссылка слишком длинная (максимум 500 символов).';
  }
  if (!URL_REGEX.test(trimmed)) {
    return 'Ссылка должна начинаться с http:// или https://';
  }
  return null;
}

export function normalizeHttpUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return '';
  return trimmed.replace(/^https?:\/\//i, (match) => match.toLowerCase());
}

export function getSafeHref(url: string): string | null {
  const normalized = normalizeHttpUrl(url);
  if (!URL_REGEX.test(normalized)) return null;
  return normalized;
}

export function getVideoPlatformLabel(url: string): string {
  const lower = url.toLowerCase();
  if (lower.includes('youtube.com') || lower.includes('youtu.be')) return 'YouTube';
  if (lower.includes('tiktok.com')) return 'TikTok';
  if (lower.includes('medal.tv')) return 'Medal';
  if (lower.includes('streamable.com')) return 'Streamable';
  if (lower.includes('drive.google.com')) return 'Google Диск';
  if (lower.includes('t.me') || lower.includes('telegram')) return 'Telegram';
  if (lower.includes('vk.com') || lower.includes('vkvideo.ru')) return 'VK Видео';
  return 'Видео';
}
