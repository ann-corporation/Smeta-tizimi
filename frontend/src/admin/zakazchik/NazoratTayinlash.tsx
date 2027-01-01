/**
 * NazoratTayinlash.tsx — buyurtmachi kabinetida «Texnik nazoratni tayinlash». Texnik nazorat = FUNKSIYA:
 * (A) o'z xodimi (sifat qarori ruxsati bor a'zo) yoki (B) buyurtmachi yollagan autsorsing texnadzor kompaniyasiga obyekt bo'yicha VAKOLAT.
 * Vakolat doirasi pudratchi buyurtmachiga bergan grantlar bilan kesishadi (server tekshiradi), bekor qilinsa darhol yopiladi.
 * Davlat inspeksiyasiga faqat ko'rish beriladi: tekshiradi va predpisaniya yozadi, aktni qabul qilmaydi (server ham shunday tekshiradi).
 */
import { useCallback, useEffect, useState } from 'react';
import { aloqalarOl, nazoratTayinBekor, nazoratTayinla, nazoratTayinlarOl, vakolatBekor, vakolatBer, zakazchikObyektlarOl,
  type Aloqa, type NazoratTayinlar, type ZakazchikObyekt } from '../../api/t2-tomon';
import { azolikRuxsatlariOl, type AzolikRuxsat } from '../../api/t2-men';
import { toast } from '../../umumiy/ui/Toast';
import { t } from '../../i18n/til';
import { Bolim } from './tomon-ui';
import { inp, tugma, tugmaAsosiy } from './tomon-yordam';
import { davlatAloqami } from '../../lib/nazorat/davlat-nazorat';
import { useRuxsat } from '../../umumiy/kontekst/useRuxsat';
import { ObyektOptionlari } from '../../umumiy/ui/ObyektOptionlari';

/** `obyekt_holat` majburiy: usiz tayinlangan nazoratchi obyektni umuman ko'rmaydi va tekshiruv ocholmaydi. */
const MAJBURIY_RESURS = 'obyekt_holat';
const RESURS_NOMI: Record<string, string> = { [MAJBURIY_RESURS]: 'Obyekt holati', f2: 'F2 hujjatlari', aosr: 'Yashirin ishlar aktlari (АОСР)', lab_natija: 'Laboratoriya natijalari' };
/** Server kodi → nima qilish kerakligi (qolgan xatolarda server matni). */
const VAKOLAT_XATO: Record<string, string> = {
  INSPEKSIYA_FAQAT_KORISH: 'Davlat inspeksiyasiga faqat ko‘rish beriladi: akt bo‘yicha qaror vakolati berilmaydi.',
  DOIRA_KENG: 'Belgilangan ruxsatlardan biri bu obyekt bo‘yicha sizning o‘zingizga ochilmagan. Avval pudratchidan ruxsat oling yoki o‘sha belgini olib tashlang.',
};

export default function NazoratTayinlash({ kompaniyaId }: { kompaniyaId: number }) {
  /** Tayinlash — direktor ishi (server ham shunday tekshiradi). Boshqalar kim tayinlanganini ko‘radi, a‘zolar ruxsati ro‘yxati so‘ralmaydi. */
  const boshqaradi = useRuxsat('company.member.manage');
  const [d, setD] = useState<NazoratTayinlar | null>(null);
  const [obyektlar, setObyektlar] = useState<ZakazchikObyekt[]>([]);
  const [aloqalar, setAloqalar] = useState<Aloqa[]>([]);
  const [obyektId, setObyektId] = useState('');
  const [aloqaId, setAloqaId] = useState('');
  const [xodimId, setXodimId] = useState('');
  const [nazoratchilar, setNazoratchilar] = useState<AzolikRuxsat[]>([]);
  const [resurslar, setResurslar] = useState<string[]>(Object.keys(RESURS_NOMI));
  const [yakuniy, setYakuniy] = useState(false);

  const ol = useCallback(async () => {
    if (!boshqaradi) { const a = await nazoratTayinlarOl(kompaniyaId); if (a.ok) setD(a.natija); return; }
    const [a, o, l] = await Promise.all([nazoratTayinlarOl(kompaniyaId), zakazchikObyektlarOl(kompaniyaId), aloqalarOl(kompaniyaId)]);
    if (a.ok) setD(a.natija);
    if (o.ok) setObyektlar(o.natija);
    if (l.ok) setAloqalar(l.natija.filter((x) => x.holat === 'faol' && ['texnadzor', 'inspeksiya'].includes(x.qarshi_rol)));
    /* Faqat sifat qarori (quality.decide) ruxsati bor a'zolar tanlanadi (mavjud a'zolar ruxsati API'si). */
    void azolikRuxsatlariOl(kompaniyaId).then((m) => setNazoratchilar(m.azolar.filter((x) => (x.effective_permissions ?? []).includes('quality.decide')))).catch(() => setNazoratchilar([]));
  }, [kompaniyaId, boshqaradi]);
  useEffect(() => { void ol(); }, [ol]);

  const xato = (e: { error: string; code?: string }) => toast(e.code && VAKOLAT_XATO[e.code] ? t(VAKOLAT_XATO[e.code]) : e.error, 'danger');
  const inspeksiya = davlatAloqami(aloqalar.find((a) => String(a.id) === aloqaId)?.qarshi_rol);
  const vakolat = async () => {
    if (!obyektId || !aloqaId) { toast(t('Obyekt va texnadzor kompaniyasini tanlang'), 'warn'); return; }
    const r = await vakolatBer(kompaniyaId, { aloqaId: Number(aloqaId), obyektId: Number(obyektId), resurslar, amallar: inspeksiya ? ['korish'] : yakuniy ? ['korish', 'qaror'] : ['korish', 'texnik_qaror'] });
    if (r.ok) { toast(t('Vakolat berildi')); await ol(); } else xato(r);
  };
  const xodim = async () => {
    if (!obyektId || !xodimId) { toast(t('Obyekt va xodimni tanlang'), 'warn'); return; }
    const r = await nazoratTayinla(kompaniyaId, Number(obyektId), Number(xodimId));
    if (r.ok) { toast(t('Texnik nazoratchi tayinlandi')); setXodimId(''); await ol(); } else xato(r);
  };

  return (
    <Bolim sarlavha={boshqaradi ? 'Texnik nazoratni tayinlash' : 'Texnik nazorat'}>
      {!boshqaradi && <p className="text-xs text-text-dim mb-2" data-testid="nazorat-korish">{t('Texnik nazoratchini direktor tayinlaydi.')}</p>}
      {boshqaradi && <><p className="text-xs text-text-dim mb-2">{t('Texnik nazorat — funksiya: o‘z xodimingiz yoki siz yollagan autsorsing kompaniya. Vakolat siz pudratchidan olgan ruxsatlardan keng bo‘lmaydi.')}</p>
      <div className="flex flex-wrap gap-2 items-end mb-3">
        <label className="text-xs">{t('Obyekt')}
          <select className={inp} value={obyektId} onChange={(e) => setObyektId(e.target.value)} data-testid="nazorat-obyekt">
            <option value="">—</option><ObyektOptionlari yordamchi obyektlar={obyektlar.map((o) => ({ id: o.obyekt_id, nom: `${o.obyekt_nom} · #${o.obyekt_id}` }))} />
          </select></label>
        <label className="text-xs">{t('Autsorsing texnadzor kompaniyasi')}
          <select className={inp} value={aloqaId} onChange={(e) => setAloqaId(e.target.value)} data-testid="nazorat-aloqa">
            <option value="">—</option>{aloqalar.map((a) => <option key={a.id} value={a.id}>{a.qarshi_nom}</option>)}
          </select></label>
        {Object.keys(RESURS_NOMI).map((k) => (
          <label key={k} className="text-xs flex items-center gap-1"><input type="checkbox" checked={resurslar.includes(k)} disabled={k === MAJBURIY_RESURS} onChange={(e) => setResurslar((s) => (e.target.checked ? [...s, k] : s.filter((x) => x !== k)))} />{t(RESURS_NOMI[k])}</label>
        ))}
        {inspeksiya ? <p className="text-xs text-text-dim basis-full" data-testid="inspeksiya-izoh">{t('Davlat inspeksiyasi obyektni ko‘radi va tekshiradi, lekin aktlarni qabul qilmaydi.')}</p>
          : <label className="text-xs flex items-center gap-1"><input type="checkbox" checked={yakuniy} onChange={(e) => setYakuniy(e.target.checked)} />{t('Mening nomimdan yakuniy qaror ham chiqarsin')}</label>}
        <button type="button" className={tugmaAsosiy} onClick={() => void vakolat()}>{t('Vakolat berish')}</button>
      </div>
      <div className="flex flex-wrap gap-2 items-end mb-3">
        <label className="text-xs">{t('O‘z xodimi (sifat qarori ruxsati bor)')}
          <select className={inp} value={xodimId} onChange={(e) => setXodimId(e.target.value)} data-testid="nazorat-xodim">
            <option value="">—</option>{nazoratchilar.map((m) => <option key={m.azolik_id} value={m.foydalanuvchi_id}>{m.ism || m.login} · {m.rol}</option>)}
          </select></label>
        <button type="button" className={tugma} onClick={() => void xodim()}>{t('Xodimni tayinlash')}</button>
      </div></>}
      <ul className="divide-y divide-border text-[13px]" data-testid="nazorat-royxat">
        {(d?.bergan ?? []).map((x) => (
          <li key={`v${x.id}`} className="py-2 flex flex-wrap gap-2 items-center">
            <b>{x.vakil_nom}</b><span className="text-text-dim">{x.obyekt_nom}</span><span className="fz-chip">{t('vakil')}</span>
            {!x.amallar.some((a) => a !== 'korish') && <span className="fz-chip">{t('ko‘rish va tekshirish')}</span>}
            <span className="text-text-mute">{x.resurslar.map((r) => t(RESURS_NOMI[r] ?? r)).join(', ')}</span>
            {boshqaradi && <button type="button" className={`${tugma} ml-auto`} onClick={() => void vakolatBekor(kompaniyaId, x.id).then(() => ol())}>{t('Vakolatni bekor qilish')}</button>}
          </li>))}
        {(d?.xodimlar ?? []).map((x) => (
          <li key={`x${x.id}`} className="py-2 flex flex-wrap gap-2 items-center">
            <b>{x.ism ?? `#${x.foydalanuvchi_id}`}</b><span className="text-text-dim">{x.obyekt_nom}</span><span className="fz-chip">{t('o‘z xodimi')}</span>
            {boshqaradi && <button type="button" className={`${tugma} ml-auto`} onClick={() => void nazoratTayinBekor(kompaniyaId, x.id).then(() => ol())}>{t('Bekor qilish')}</button>}
          </li>))}
        {d && d.bergan.length === 0 && d.xodimlar.length === 0 && <li className="py-2 text-text-dim">{t('Texnik nazorat hali tayinlanmagan')}</li>}
      </ul>
    </Bolim>
  );
}
