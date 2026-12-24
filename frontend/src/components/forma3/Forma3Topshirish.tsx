/**
 * «Topshirish: buxgalterga» — PTO ning oxirgi qadami (Forma3ShartnomaPanel ichida). Bitta tugma: oluvchi o'zi tanlangan (buxgalter),
 * bir nechta bo'lsa almashtiriladi. Topshirilgach tugma o'rnida kimda va qaysi holatda ekani turadi.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Send } from 'lucide-react';
import { t } from '../../i18n/til';
import { kompaniyaAzolariOl, type KompaniyaAzo } from '../../api/t2-men';
import { topshiriqBer, topshiriqlarOl, topshiriqXato, type Topshiriq } from '../../api/t2-topshiriq';
import { yangiOperationId } from '../../api/supabase';
import { f3Havola, oluvchilar, topshirilgan, type F3Ish } from '../../lib/pto-markazi/forma3-topshirish';

const ROL_NOMI: Record<string, () => string> = { bugalter: () => t('buxgalter'), boss: () => t('direktor') };
const HOLAT: Partial<Record<Topshiriq['holat'], () => string>> = {
  berildi: () => t('hali ochmadi'), qaytarildi: () => t('qaytarilgan'), bajarildi: () => t('ishni tugatdi'), tasdiqlandi: () => t('ishni tugatdi'),
};
const ism = (a: KompaniyaAzo) => a.ism || a.login;

/** Oluvchilar va berilgan topshiriqlar bir marta o'qiladi (hamma Forma 3 qatoriga bitta). `faol=false` — so'rov ketmaydi. */
export function useForma3Topshiruv(kompaniyaId: number, faol: boolean) {
  const [kimlar, setKimlar] = useState<KompaniyaAzo[] | null>(null);
  const [berilgan, setBerilgan] = useState<Topshiriq[] | null>(null);
  const yangila = useCallback(async () => {
    const r = await topshiriqlarOl(kompaniyaId, 'mendan');
    setBerilgan(r.ok ? r.qatorlar : []);
  }, [kompaniyaId]);
  useEffect(() => {
    if (!faol) return;
    let tirik = true;
    void kompaniyaAzolariOl(kompaniyaId).then((a) => { if (tirik) setKimlar(oluvchilar(a)); }).catch(() => { if (tirik) setKimlar([]); });
    void yangila();
    return () => { tirik = false; };
  }, [kompaniyaId, faol, yangila]);
  return { kimlar, berilgan, yangila };
}
export type F3Topshiruv = ReturnType<typeof useForma3Topshiruv>;

export function Forma3Topshirish({ kompaniyaId, ish, shartnomaRaqam, f3Raqam, d, asosiy = false }: {
  kompaniyaId: number; ish: F3Ish; shartnomaRaqam: string; f3Raqam?: string | null; d: F3Topshiruv;
  /** Ekrandagi asosiy amal (katta tugma). */
  asosiy?: boolean;
}) {
  const [kim, setKim] = useState<number | null>(null);
  const [band, setBand] = useState(false);
  const [xato, setXato] = useState('');
  /** Aloqa uzilib qayta bosilsa ham bitta topshiriq. */
  const op = useRef<{ kalit: string; id: string } | null>(null);

  if (d.kimlar == null || d.berilgan == null) return <span className="skel block h-11 w-48 rounded-xl" role="status" aria-label={t('Yuklanmoqda…')} />;
  const oldin = topshirilgan(d.berilgan, ish);
  if (oldin) {
    const a = d.kimlar.find((x) => x.foydalanuvchi_id === oldin.ijrochi_foydalanuvchi_id);
    const holat = (HOLAT[oldin.holat] ?? (() => t('ishlayapti')))();
    return (
      <p className="m-0 flex items-center gap-2 text-[14px]" role="status" data-testid="f3-topshirildi">
        <CheckCircle2 size={18} className="flex-none text-ok" aria-hidden="true" />
        <span>{a ? t('Topshirildi: {kim}, {holat}', { kim: ism(a), holat }) : t('Topshirildi, {holat}', { holat })}</span>
      </p>
    );
  }
  if (d.kimlar.length === 0) return <p className="dz-izoh" data-testid="f3-oluvchi-yoq">{t('Kompaniyada buxgalter yo‘q. Uni direktor «A‘zolar» sahifasida qo‘shadi.')}</p>;

  const tanlangan = d.kimlar.find((x) => x.foydalanuvchi_id === kim) ?? d.kimlar[0];
  const topshir = async () => {
    if (band) return;
    setBand(true); setXato('');
    const sarlavha = ish.forma3Id != null
      ? t('Forma 3 № {n} ({oy}): tekshirib, ESF yuboring', { n: f3Raqam || ish.forma3Id, oy: ish.oy })
      : t('Forma 3 ni yarating: shartnoma № {n}, {oy}', { n: shartnomaRaqam, oy: ish.oy });
    const kalit = `${f3Havola(ish)}|${tanlangan.foydalanuvchi_id}`;
    if (op.current?.kalit !== kalit) op.current = { kalit, id: yangiOperationId() };
    const r = await topshiriqBer({
      kompaniyaId, sarlavha: sarlavha.slice(0, 200), obyektId: ish.obyektId, ijrochiFoydalanuvchiId: tanlangan.foydalanuvchi_id, tur: 'tekshiruv', operationId: op.current.id,
      matn: `${t('Shartnoma № {n}, {oy}', { n: shartnomaRaqam, oy: ish.oy })}\n${f3Havola(ish)}`,
    });
    if (r.ok) await d.yangila(); else setXato(t(topshiriqXato(r)));
    setBand(false);
  };
  return (
    <div className="flex min-w-0 flex-col gap-2" data-testid="f3-topshirish">
      {d.kimlar.length > 1 && (
        <label className="flex max-w-sm flex-col gap-1 text-[13px] text-text-dim">{t('Kimga')}
          <select className="input min-h-[44px] px-3" value={tanlangan.foydalanuvchi_id} disabled={band} onChange={(e) => setKim(Number(e.target.value))}>
            {d.kimlar.map((a) => <option key={a.azolik_id} value={a.foydalanuvchi_id}>{ism(a)} ({ROL_NOMI[a.rol]?.() ?? a.rol})</option>)}
          </select>
        </label>
      )}
      <button type="button" className={`fz-btn ${asosiy ? 'fz-btn--primary min-h-[52px] w-full sm:w-auto sm:self-start' : 'min-h-[44px] self-start'}`} disabled={band} onClick={() => void topshir()} data-testid="f3-topshirish-tugma">
        <Send aria-hidden="true" /> {band ? t('Topshirilmoqda…') : t('Topshirish: {kim} ({rol})', { kim: ism(tanlangan), rol: ROL_NOMI[tanlangan.rol]?.() ?? tanlangan.rol })}
      </button>
      {xato && <p role="alert" className="fz-note fz-note--danger m-0">{xato}</p>}
    </div>
  );
}
