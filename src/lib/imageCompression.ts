export interface CompressedImage {
  dataUrl: string;
  width: number;
  height: number;
  sizeBytes: number;
}

export function calculateResizedDimensions(
  width: number,
  height: number,
  maxDimension = 1280,
): { width: number; height: number } {
  if (width <= 0 || height <= 0) {
    return { width: 1, height: 1 };
  }
  const largest = Math.max(width, height);
  if (largest <= maxDimension) {
    return { width, height };
  }
  const scale = maxDimension / largest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return 0;
  const base64 = dataUrl.slice(commaIdx + 1);
  return Math.floor((base64.length * 3) / 4);
}

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);
export const MAX_IMAGE_FILE_BYTES = 20 * 1024 * 1024; // 20 MB

export async function compressImageFile(
  file: File,
  maxDimension = 1280,
  quality = 0.78,
): Promise<CompressedImage> {
  if (file.type && !ALLOWED_IMAGE_MIME_TYPES.has(file.type.toLowerCase())) {
    throw new Error('Formato de imagem não suportado. Use JPEG, PNG, WebP ou HEIC.');
  }
  if (file.size > MAX_IMAGE_FILE_BYTES) {
    throw new Error('Imagem excede o limite de 20 MB.');
  }
  const safeMaxDimension = Math.min(4096, Math.max(64, Math.round(maxDimension)));

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Não foi possível ler a imagem selecionada.'));
      el.src = objectUrl;
    });

    const target = calculateResizedDimensions(
      img.naturalWidth || img.width,
      img.naturalHeight || img.height,
      safeMaxDimension,
    );

    const canvas = document.createElement('canvas');
    canvas.width = target.width;
    canvas.height = target.height;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Contexto gráfico indisponível para comprimir a imagem.');
    }

    ctx.drawImage(img, 0, 0, target.width, target.height);
    const dataUrl = canvas.toDataURL('image/jpeg', quality);

    return {
      dataUrl,
      width: target.width,
      height: target.height,
      sizeBytes: estimateDataUrlBytes(dataUrl),
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
