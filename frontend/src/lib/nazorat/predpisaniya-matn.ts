/** Predpisaniya matni (rasmiy hujjat — ruscha yorliqlar): asos, talab qilinadigan chora, smeta pozitsiyalari, tavsif. Bo'sh qism yozilmaydi. */
export function predpisaniyaMatni(p: { asos: string; chora: string; pozitsiyalar: readonly string[]; tavsif: string }): string {
  return [
    p.asos.trim() && `Основание: ${p.asos.trim()}`,
    p.chora.trim() && `Требуемые меры: ${p.chora.trim()}`,
    p.pozitsiyalar.length > 0 && `Позиции сметы: ${p.pozitsiyalar.join('; ')}`,
    p.tavsif.trim(),
  ].filter(Boolean).join('\n').slice(0, 4000);
}
