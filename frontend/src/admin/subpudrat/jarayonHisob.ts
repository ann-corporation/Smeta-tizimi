/**
 * Bitta kelishuvning «ajratildi → bajarib yubordi → qabul → to'landi» raqamlari (hammasi QQS bilan). Ikki tomon shu bitta
 * funksiyadan ko'radi. Noma'lum = null (0 emas); pul faqat lib/hisob-yadro orqali.
 */
import { ayirma2, yigindi2Qatiy } from '../../lib/hisob-yadro';
import type { HkAkt, Usul, Versiya } from './api';
import { spUstamali, versiyaDirekt, versiyaKesimi } from './hisob';

export type Jarayon = { ajratilgan: number | null; yuborilgan: number | null; qabul: number | null; tolangan: number | null; qarz: number | null };

/** Kelishuv versiyasining QQS bilan jami (SP narxida). */
export function versiyaQqsBilan(v: Versiya, usul: Usul, qqs: number): number | null {
  return versiyaDirekt(v.qatorlar) == null ? null : spUstamali(versiyaKesimi(v.qatorlar), usul, v.param, qqs).ndsBilan;
}

export function jarayonHisobi(ajratilgan: number | null, aktlar: ReadonlyArray<Pick<HkAkt, 'holat' | 'jami_qqs_bilan'>>, tolangan: number | null): Jarayon {
  const jam = (holatlar: string[]) => yigindi2Qatiy(aktlar.filter((a) => holatlar.includes(a.holat)).map((a) => a.jami_qqs_bilan));
  const qabul = jam(['qabul']);
  return { ajratilgan, yuborilgan: jam(['yuborilgan', 'qabul']), qabul, tolangan, qarz: ayirma2(qabul, tolangan) };
}

export function jarayonlarJami(xs: ReadonlyArray<Jarayon>): Jarayon {
  const j = (k: keyof Jarayon) => yigindi2Qatiy(xs.map((x) => x[k]));
  return { ajratilgan: j('ajratilgan'), yuborilgan: j('yuborilgan'), qabul: j('qabul'), tolangan: j('tolangan'), qarz: j('qarz') };
}
