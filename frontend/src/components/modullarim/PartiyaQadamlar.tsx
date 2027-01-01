/** Pudratchi bo'lmagan tomonlarning birinchi qadamlari (smeta/F-2 yo'l xaritasi o'rniga). Faqat mavjud sahifalar. */
import { Link } from 'react-router-dom';
import { Route } from 'lucide-react';
import type { Partiya } from '../../qobiq/tomon/tomonPartiya';
import { t } from '../../i18n/til';

type Q = { nom: string; yol: string };
export const PARTIYA_QADAMLARI: Record<Partiya, readonly Q[]> = {
  loyihachi: [
    { nom: 'Buyurtmachi va pudratchi bilan aloqa o‘rnating', yol: '/admin/kontragentlar?tab=aloqa' },
    { nom: 'Birinchi chizma varag‘ini yuklang', yol: '/admin/chizmalar' },
    { nom: 'Savol va remarklarga javob bering', yol: '/admin/murojaatlar' },
  ],
  texnadzor: [
    { nom: 'Obyekt tomonlari bilan aloqa o‘rnating', yol: '/admin/kontragentlar?tab=aloqa' },
    { nom: 'Tekshiruv va predpisaniya yozing', yol: '/admin/nazorat' },
    { nom: 'Imzo kutayotgan hujjatlarni ko‘ring', yol: '/admin/taqdimlar' },
  ],
  laboratoriya: [
    { nom: 'Buyurtmachi kompaniya bilan aloqa o‘rnating', yol: '/admin/kontragentlar?tab=aloqa' },
    { nom: 'Sinov so‘rovlarini ko‘ring', yol: '/admin/laboratoriya' },
  ],
  yetkazuvchi: [
    { nom: 'Xaridor kompaniya bilan aloqa o‘rnating', yol: '/admin/kontragentlar?tab=aloqa' },
    { nom: 'Kompaniya rekvizitini to‘ldiring (STIR, bank)', yol: '/admin/kompaniya' },
    { nom: 'Prays-list kiriting', yol: '/admin/yetkazuvchi?qadam=prays' },
    { nom: 'Kelgan so‘rov va buyurtmalarni ko‘ring', yol: '/admin/yetkazuvchi' },
  ],
  buyurtmachi: [
    { nom: 'Pudratchi va loyihachi bilan aloqa o‘rnating', yol: '/admin/kontragentlar?tab=aloqa' },
    { nom: 'Tasdiq kutayotgan hujjat va chizmalarni ko‘ring', yol: '/admin/taqdimlar' },
    { nom: 'Obyekt holati va to‘lovlarni ko‘ring', yol: '/admin/zakazchik' },
  ],
};

export function PartiyaQadamlar({ partiya, className = '' }: { partiya: Partiya; className?: string }) {
  return (
    <section className={`fz-card ${className}`} data-testid="partiya-qadamlar">
      <div className="fz-card__head"><h2 className="fz-card__title flex items-center gap-2"><Route size={16} aria-hidden="true" />{t('Birinchi qadamlar')}</h2></div>
      <ol className="m-0 list-none p-0">
        {PARTIYA_QADAMLARI[partiya].map((q, i) => (
          <li key={q.yol}><Link to={q.yol} className="flex min-h-11 items-center gap-3 px-4 py-2 text-[13px] hover:bg-surface-2">
            <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-border text-[12px] tabular-nums">{i + 1}</span>{t(q.nom)}</Link></li>))}
      </ol>
    </section>
  );
}
