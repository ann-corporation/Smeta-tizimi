/**
 * AktHajmQator — bitta ish: akt hajmi ↔ fakt holati va keyingi qadam. «Kam» — qolgan hajmga akt qoralamasi (mavjud aosr_asos_qoralama_v1);
 * «noma'lum» — avval eski akt hajmi yoziladi (server NULL ni 0 deb olmaydi). Eski akt imzolangan bo'lsa yoki pozitsiya natural birlikda bo'lsa —
 * operator oldingi aktlar yopgan hajmni tasdiqlaydi (OldingiHajmTasdiq) va qolganiga qoralama ochiladi: boshi berk qolmaydi.
 * Imzolangan akt o'zi o'zgartirilmaydi: faqat nima qilish kerakligi aytiladi.
 */
import { useState } from 'react';
import { t } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { yangiOperationId } from '../../api/supabase';
import { aosrQoralamalarYarat, oldingiHajmSoraladi, type QoralamaOtkaz } from '../../api/t2-slichitelniy-asos';
import { useTomonTaqdim } from '../../umumiy/kontekst/useTomonBoshqaradi';
import { bogHajmToldir } from '../../api/t2-aosr-hajm';
import { hajmShovqini, type AktHajm } from '../../lib/akt-hajm';
import { hajmMatni } from '../../lib/ijro-toplam/qamrov';
import { OldingiHajmTasdiq } from './OldingiHajmTasdiq';

export type AktQisqa = { raqam: string | null; holat: string };
const OTKAZ: Record<string, string> = {
  qoplangan: 'Bu hajmga akt yoki qoralama allaqachon bor', fakt_yoq: 'Bu ishda fakt hajmi yo‘q',
  oldingi_hajm_nomalum: 'Avval oldingi akt hajmini yozing', oldingi_hajm_notogri: 'Oldingi hajm noto‘g‘ri: jami hajmdan ko‘p yoki 0', yozilmadi: 'Qoralama yozilmadi',
};
const RANG = { yetarli: 'text-text-mute', kam: 'text-warn', ortiq: 'text-danger', nomalum: 'text-text-dim' } as const;

function aktHajmMatni(h: AktHajm, birlik: string | null): string {
  const b = birlik ?? '';
  if (h.holat === 'yetarli') return t('Akt hajmi yetarli: {a} {b}', { a: hajmMatni(h.akt), b });
  if (h.holat === 'kam') return t('Fakt o‘sgan: {x} {b} ga akt yo‘q (akt {a}, fakt {f})', { x: hajmMatni(h.farq), b, a: hajmMatni(h.akt), f: hajmMatni(h.fakt) });
  if (h.holat === 'ortiq') return t('Fakt akt hajmidan {x} {b} kam (akt {a}, fakt {f})', { x: hajmMatni(Math.abs(h.farq ?? 0)), b, a: hajmMatni(h.akt), f: hajmMatni(h.fakt) });
  return t('Akt hajmi noma’lum: {n} ta aktda hajm yozilmagan', { n: h.hajmsiz.length });
}

export function AktHajmQator({ kompaniyaId, obyektId, qatorId, birlik, hajm, aktlar, yozish: yozuvchi, onTayyor }: {
  kompaniyaId: number; obyektId: number; qatorId: number; birlik: string | null; hajm: AktHajm; aktlar: ReadonlyMap<number, AktQisqa>; yozish: boolean; onTayyor(): void;
}) {
  const taqdim = useTomonTaqdim();
  const yozish = yozuvchi && taqdim;
  /** Tayyor qoralama qolgan hajmni yopgan bo'lsa yangisi so'ralmaydi (server baribir «qoplangan» deydi). */
  const qoralamaKerak = hajm.qoralamaMumkin && (hajm.farq ?? 0) - (hajm.qoralamaHajm ?? 0) > hajmShovqini(hajm.fakt);
  const [band, setBand] = useState(false);
  const [qiymat, setQiymat] = useState<Record<number, string>>({});
  const raqam = (id: number) => `№ ${aktlar.get(id)?.raqam || id}`;
  /** Server so'ragan oldingi hajm (natural pozitsiyada birligi ham boshqa). */
  const [otkaz, setOtkaz] = useState<QoralamaOtkaz | null>(null);
  const qoralama = async (oldingi?: { maydon: 'oldingi_hajm' | 'oldingi_natural'; hajm: number }) => {
    if (band) return;
    setBand(true);
    try {
      const r = oldingi
        ? await aosrQoralamalarYarat(kompaniyaId, obyektId, [qatorId], yangiOperationId(), { [qatorId]: { [oldingi.maydon]: oldingi.hajm } })
        : await aosrQoralamalarYarat(kompaniyaId, obyektId, [qatorId], yangiOperationId());
      const x = r.otkazildi?.[0], o = x?.sabab;
      if (!r.ok) toast(t(r.error || 'АОСР qoralamalari yaratilmadi'), 'danger');
      else if (r.yaratildi?.length) toast(t('Qolgan hajmga akt qoralamasi tayyor: № {r}', { r: r.yaratildi[0].raqam }), 'ok');
      else toast(t(OTKAZ[o ?? ''] ?? 'Qoralama yozilmadi'), 'warn');
      if (oldingiHajmSoraladi(x)) { setOtkaz(x); return; } // forma ochiq qolsin — qayta o'qish uni yopib qo'ymasin
      if (r.ok && r.yaratildi?.length) setOtkaz(null);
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
  /* Hajmsiz aktlarning hammasi imzolangan: ularga hajm yozilmaydi — operator tasdig'i so'raladi. Shu ishga qoralama tayyor bo'lsa — qayta so'ralmaydi. */
  const imzolangan = soraladi.length > 0 && !hajm.qoralamalar?.length && soraladi.every((id) => aktlar.has(id) && aktlar.get(id)!.holat !== 'yangi');
  const sorov: QoralamaOtkaz | null = otkaz ?? (imzolangan ? { qator_id: qatorId, sabab: 'oldingi_hajm_nomalum', maydon: 'oldingi_hajm', birlik, jami: hajm.fakt,
    aktlar: soraladi.map((id) => ({ id, raqam: aktlar.get(id)?.raqam ?? null, holat: aktlar.get(id)?.holat ?? '' })) } : null);
  return (
    <div className="mt-1 flex flex-col gap-1 text-[12px]" data-testid="akt-hajm" data-holat={hajm.holat}>
      <span className={RANG[hajm.holat]}>{aktHajmMatni(hajm, birlik)}</span>
      {hajm.tasdiq != null && <span className="text-text-mute" data-testid="oldingi-tasdiq">{t('Shundan {x} {b} — eski aktlar bo‘yicha tasdiqlangan hajm', { x: hajmMatni(hajm.tasdiq), b: birlik ?? '' })}</span>}
      {hajm.holat === 'ortiq' && <span className="text-text-mute">{t('Akt o‘zi o‘zgartirilmaydi. Tekshiring: {x}', { x: hajm.aktlar.map(raqam).join(', ') })}</span>}
      {yozish && qoralamaKerak && <button type="button" className="fz-btn fz-btn--sm min-h-[44px] self-start" disabled={band} onClick={() => void qoralama()} data-testid="qolgan-hajm-akt">{band ? t('Tayyorlanmoqda…') : t('Qolgan hajmga akt qoralamasi')}</button>}
      {!taqdim && qoralamaKerak && <span className="text-text-mute" data-testid="qoralama-pto">{t('Qolgan hajmga aktni PTO yozadi.')}</span>}
      {soraladi.map((id) => (aktlar.get(id)?.holat === 'yangi' && yozish ? (
        <div key={id} className="flex flex-wrap items-end gap-1" data-testid="akt-hajm-toldir">
          <label className="text-text-mute">{t('Akt {r} dagi hajm', { r: raqam(id) })}{birlik ? `, ${birlik}` : ''}
            <input className="mt-0.5 block min-h-[44px] w-32 rounded border border-border bg-transparent px-2 text-[14px]" inputMode="decimal" value={qiymat[id] ?? ''} onChange={(e) => setQiymat((s) => ({ ...s, [id]: e.target.value }))} />
          </label>
          <button type="button" className="fz-btn fz-btn--sm min-h-[44px]" disabled={band} onClick={() => void toldir(id)}>{t('Saqlash')}</button>
        </div>
      ) : <span key={id} className="text-text-mute" data-testid="akt-hajm-imzolangan">{aktlar.get(id)?.holat === 'yangi' ? t('Akt {r}: hajm yozilmagan', { r: raqam(id) }) : t('Akt {r} imzolangan — hajm bu yerdan yozilmaydi, qog‘ozdagi hajmni solishtiring', { r: raqam(id) })}</span>))}
      {yozish && oldingiHajmSoraladi(sorov ?? undefined) && <OldingiHajmTasdiq key={sorov!.maydon} otkaz={sorov!} band={band} onTasdiq={(v) => void qoralama({ maydon: sorov!.maydon!, hajm: v })} />}
      {!!hajm.qoralamalar?.length && (hajm.holat === 'nomalum' || hajm.holat === 'kam') && <span className="text-text-mute">{t('Qolgan hajmga qoralama bor: {r}', { r: hajm.qoralamalar.map(raqam).join(', ') })}</span>}
    </div>
  );
}
