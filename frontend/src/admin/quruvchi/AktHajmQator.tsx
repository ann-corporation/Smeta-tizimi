/**
 * AktHajmQator — bitta ish: akt hajmi ↔ fakt holati va keyingi qadam. «Kam» — qolgan hajmga akt qoralamasi (mavjud aosr_asos_qoralama_v1);
 * «noma'lum» — avval eski akt hajmi yoziladi (server NULL ni hisobga olmaydi, shuning uchun qoralama tugmasi chiqmaydi).
 * Imzolangan akt o'zi o'zgartirilmaydi: faqat nima qilish kerakligi aytiladi.
 */
import { useState } from 'react';
import { t } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { yangiOperationId } from '../../api/supabase';
import { aosrQoralamalarYarat } from '../../api/t2-slichitelniy-asos';
import { bogHajmToldir } from '../../api/t2-aosr-hajm';
import type { AktHajm } from '../../lib/akt-hajm';
import { hajmMatni } from '../../lib/ijro-toplam/qamrov';

export type AktQisqa = { raqam: string | null; holat: string };
const OTKAZ: Record<string, string> = {
  qoplangan: 'Bu hajmga akt yoki qoralama allaqachon bor', fakt_yoq: 'Bu ishda fakt hajmi yo‘q',
  oldingi_hajm_nomalum: 'Avval oldingi akt hajmini yozing', yozilmadi: 'Qoralama yozilmadi',
};
const RANG = { yetarli: 'text-text-mute', kam: 'text-warn', ortiq: 'text-danger', nomalum: 'text-text-dim' } as const;

export function aktHajmMatni(h: AktHajm, birlik: string | null): string {
  const b = birlik ?? '';
  if (h.holat === 'yetarli') return t('Akt hajmi yetarli: {a} {b}', { a: hajmMatni(h.akt), b });
  if (h.holat === 'kam') return t('Fakt o‘sgan: {x} {b} ga akt yo‘q (akt {a}, fakt {f})', { x: hajmMatni(h.farq), b, a: hajmMatni(h.akt), f: hajmMatni(h.fakt) });
  if (h.holat === 'ortiq') return t('Fakt akt hajmidan {x} {b} kam (akt {a}, fakt {f})', { x: hajmMatni(Math.abs(h.farq ?? 0)), b, a: hajmMatni(h.akt), f: hajmMatni(h.fakt) });
  return t('Akt hajmi noma’lum: {n} ta aktda hajm yozilmagan', { n: h.hajmsiz.length });
}

export function AktHajmQator({ kompaniyaId, obyektId, qatorId, birlik, hajm, aktlar, yozish, onTayyor }: {
  kompaniyaId: number; obyektId: number; qatorId: number; birlik: string | null; hajm: AktHajm; aktlar: ReadonlyMap<number, AktQisqa>; yozish: boolean; onTayyor(): void;
}) {
  const [band, setBand] = useState(false);
  const [qiymat, setQiymat] = useState<Record<number, string>>({});
  const raqam = (id: number) => `№ ${aktlar.get(id)?.raqam || id}`;
  const qoralama = async () => {
    if (band) return;
    setBand(true);
    try {
      const r = await aosrQoralamalarYarat(kompaniyaId, obyektId, [qatorId], yangiOperationId());
      const o = r.otkazildi?.[0]?.sabab;
      if (!r.ok) toast(t(r.error || 'АОСР qoralamalari yaratilmadi'), 'danger');
      else if (r.yaratildi?.length) toast(t('Qolgan hajmga akt qoralamasi tayyor: № {r}', { r: r.yaratildi[0].raqam }), 'ok');
      else toast(t(OTKAZ[o ?? ''] ?? 'Qoralama yozilmadi'), 'warn');
      onTayyor();
    } finally { setBand(false); }
  };
  const toldir = async (aktId: number) => {
    const v = Number(String(qiymat[aktId] ?? '').replace(/\s/g, '').replace(',', '.'));
    if (band) return;
    if (!String(qiymat[aktId] ?? '').trim() || !Number.isFinite(v) || v <= 0) { toast(t('Akt hajmini kiriting'), 'warn'); return; }
    setBand(true);
    try {
      const r = await bogHajmToldir(kompaniyaId, aktId, qatorId, v);
      toast(r.ok ? t('Akt hajmi yozildi') : t(r.error), r.ok ? 'ok' : 'danger');
      if (r.ok) onTayyor();
    } finally { setBand(false); }
  };
  /* Hajmsiz bog' «ortiq/yetarli» xulosani o'zgartirmaydi — so'ralmaydi. */
  const soraladi = hajm.holat === 'nomalum' ? hajm.hajmsiz : [];
  return (
    <div className="mt-1 flex flex-col gap-1 text-[12px]" data-testid="akt-hajm" data-holat={hajm.holat}>
      <span className={RANG[hajm.holat]}>{aktHajmMatni(hajm, birlik)}</span>
      {hajm.holat === 'ortiq' && <span className="text-text-mute">{t('Akt o‘zi o‘zgartirilmaydi. Tekshiring: {x}', { x: hajm.aktlar.map(raqam).join(', ') })}</span>}
      {yozish && hajm.qoralamaMumkin && <button type="button" className="fz-btn fz-btn--sm min-h-[44px] self-start" disabled={band} onClick={() => void qoralama()} data-testid="qolgan-hajm-akt">{band ? t('Tayyorlanmoqda…') : t('Qolgan hajmga akt qoralamasi')}</button>}
      {soraladi.map((id) => (aktlar.get(id)?.holat === 'yangi' && yozish ? (
        <div key={id} className="flex flex-wrap items-end gap-1" data-testid="akt-hajm-toldir">
          <label className="text-text-mute">{t('Akt {r} dagi hajm', { r: raqam(id) })}{birlik ? `, ${birlik}` : ''}
            <input className="mt-0.5 block min-h-[44px] w-32 rounded border border-border bg-transparent px-2 text-[14px]" inputMode="decimal" value={qiymat[id] ?? ''} onChange={(e) => setQiymat((s) => ({ ...s, [id]: e.target.value }))} />
          </label>
          <button type="button" className="fz-btn fz-btn--sm min-h-[44px]" disabled={band} onClick={() => void toldir(id)}>{t('Saqlash')}</button>
        </div>
      ) : <span key={id} className="text-text-mute" data-testid="akt-hajm-imzolangan">{aktlar.get(id)?.holat === 'yangi' ? t('Akt {r}: hajm yozilmagan', { r: raqam(id) }) : t('Akt {r} imzolangan — hajm bu yerdan yozilmaydi, qog‘ozdagi hajmni solishtiring', { r: raqam(id) })}</span>))}
    </div>
  );
}
