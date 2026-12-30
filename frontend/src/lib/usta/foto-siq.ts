/** Foto: eng uzun tomoni 1280 px, JPEG 0.7 — telefon kamerasidan kelgan katta fayl internetni to'ldirmasin. */
export async function fotoSiq(f: File, enKatta = 1280, sifat = 0.7): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(f);
    const k = Math.min(1, enKatta / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('siqilmadi'))), 'image/jpeg', sifat));
  } catch { return f; }
}

/** Server faqat JPEG, PNG va WebP ish suratini oladi (_shared/oz-ish-surati.ts); siqib bo'lmagan boshqa tur (masalan HEIC) oldindan aytiladi. */
export const suratYaroqli = (b: Blob): boolean => /^image\/(jpeg|png|webp)$/.test(b.type);
