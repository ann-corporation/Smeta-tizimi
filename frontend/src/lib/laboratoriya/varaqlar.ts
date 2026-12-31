import type { LabProtokol } from '../../api/t2-ijro';

/** Protokol fayllari tartibi bilan: hamma varaq; server yangilanmagan yoki eski yozuvda bitta fayl (SOF). */
export const labVaraqlari = (p: Pick<LabProtokol, 'fayl_document_id' | 'varaqlar'>): number[] =>
  (p.varaqlar?.length ? p.varaqlar.map(Number) : Number(p.fayl_document_id) > 0 ? [Number(p.fayl_document_id)] : []);
