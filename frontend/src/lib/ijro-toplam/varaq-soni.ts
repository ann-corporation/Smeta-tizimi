/** PDF varaqlar soni (mavjud pdf.js, faqat to'plam yig'ilganda yuklanadi). PDF emas yoki o'qilmasa — null: «Листов» bo'sh qoladi. */
const pdfmi = (b: Uint8Array) => { const s = String.fromCharCode(...b.subarray(0, 1024)); return s.includes('%PDF-'); };

export async function pdfVaraqSoni(bytes: Uint8Array): Promise<number | null> {
  if (!pdfmi(bytes)) return null;
  try {
    const { pdfOch } = await import('../loyihachi/chizma-pdf');
    const { doc } = await pdfOch(bytes.slice().buffer as ArrayBuffer);
    const n = doc.numPages;
    await doc.loadingTask.destroy();
    return Number.isSafeInteger(n) && n > 0 ? n : null;
  } catch { return null; }
}
