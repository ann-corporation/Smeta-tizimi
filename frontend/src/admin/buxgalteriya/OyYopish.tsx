/**
 * Oyni yopish ustasi: qadamlar jonli tekshiruv bilan, nima yetishmaydi va qayerda tuzatiladi, tizim o'zi nima qila oladi
 * (mavjud amal: hujjatlardan provodka), oxirida tayyor hisobotlar ro'yxati. O'zi yopmaydi — yopish mavjud «Davrni yopish» bo'limida.
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, AlertTriangle, HelpCircle } from 'lucide-react';
import { t } from '../../i18n/til';
import { Money } from '../../umumiy/ui/tizim';
import { havolaBandlari, useKontekstMenyu } from '../../umumiy/ui/KontekstMenyu';
import { buxJurnalOl, buxOsvOl, buxTolovOl, type BuxDavr, type BuxJurnal, type BuxOsv, type BuxTolovRoyxat } from '../../api/t2-bux-hisob';
import { oyTekshiruvOl } from '../../api/t2-bux-kuchli';
import { oyQadamlari, oyOraligi, type Qadam } from '../../lib/buxgalteriya/oy-yopish';
import { oldingiOy } from '../../lib/buxgalteriya/topilma';
import type { DavrTekshirXom } from '../../lib/bux-kuchli/davr-tekshir';
import type { OySolishtirXom } from '../../lib/buxgalteriya/oy-solishtir';
import { TannarxJurnal } from './TannarxJurnal';
import { bugun, kirit } from './yordamchi';
import { imzoProfilOl } from '../../api/hujjat-imzo-manba';
import { HrKorish } from '../hr/HrKorish';

const IKON = { toza: CheckCircle2, qoldi: AlertTriangle, nomalum: HelpCircle };
const RANG = { toza: 'text-ok', qoldi: 'text-warn', nomalum: 'text-text-mute' };

type Malumot = { davr: DavrTekshirXom | null; solishtir: OySolishtirXom | null; osv: BuxOsv | null; jurnal: BuxJurnal | null; tolov: BuxTolovRoyxat | null };

/** Oy bo'yicha to'rt o'qish; o'qib bo'lmagani — null (qadam «tekshirib bo'lmadi» deydi). */
async function oqi(kid: number, oy: string): Promise<Malumot> {
  const { dan, gacha } = oyOraligi(oy);
  const davr = async () => oyTekshiruvOl(kid, oy);
  const osv = async () => { const r = await buxOsvOl(kid, { dan, gacha }); return r.ok && Array.isArray(r.natija.qatorlar) ? r.natija : null; };
  const jurnal = async () => { const r = await buxJurnalOl(kid, { dan, gacha, limit: 500 }); return r.ok && Array.isArray(r.natija.qatorlar) ? r.natija : null; };
  const tolov = async () => { const r = await buxTolovOl(kid, { dan, gacha }); return r.ok && Array.isArray(r.natija.tolovlar) ? r.natija : null; };
  const yoq = () => null;
  const [a, b, c, d] = await Promise.all([davr().catch(yoq), osv().catch(yoq), jurnal().catch(yoq), tolov().catch(yoq)]);
  return { davr: a?.davr ?? null, solishtir: a?.solishtir ?? null, osv: b, jurnal: c, tolov: d };
}

export function OyYopish({ kid, davrlar, versiya, yozadi, tayyor, band, onYozish }: {
  kid: number; davrlar: BuxDavr[]; versiya: number; yozadi: boolean; tayyor: number; band: boolean; onYozish: () => void;
}) {
  const [oy, setOy] = useState(() => oldingiOy(bugun()));
  const [h, setH] = useState<{ kalit: string; d: Malumot } | null>(null);
  const [qayta, setQayta] = useState(0);
  const kalit = `${kid}:${oy}:${versiya}:${qayta}`;
  useEffect(() => {
    let bekor = false;
    void oqi(kid, oy).then((d) => { if (!bekor) setH({ kalit, d }); });
    return () => { bekor = true; };
  }, [kid, oy, kalit]);
  const d = h?.kalit === kalit ? h.d : null;
  const { bog, menyu } = useKontekstMenyu();
  const yopiq = davrlar.some((x) => x.oy.slice(0, 7) === oy && x.holat === 'yopiq');
  const qadamlar: Qadam[] = d ? oyQadamlari({ oy, ...d, yopiq, tayyor }) : [];
  const toza = qadamlar.filter((q) => q.holat === 'toza').length;
  const tosiq = qadamlar.filter((q) => q.holat === 'qoldi').reduce((s, q) => s + q.bandlar.length, 0);
  const { dan, gacha } = oyOraligi(oy);
  const davrQ = `&dan=${dan}&gacha=${gacha}`;
  const paket: Array<[string, string | null]> = [
    [t('Oborot-saldo (ОСВ)'), `/admin/buxgalteriya?tab=osv${davrQ}`],
    [t('Balans (Forma № 1) va foyda-zarar (Forma № 2)'), `/admin/buxgalteriya?tab=hisobot${davrQ}`],
    [t('QQS reyestri'), `/admin/buxgalteriya?tab=nds${davrQ}`],
    [t('Akt-sverkalar (kontragentlar bo‘yicha)'), `/admin/buxgalteriya?tab=hisobkitob${davrQ}`],
    [t('Kassa kitobi'), `/admin/buxgalteriya?tab=kassa${davrQ}`],
    [t('Hisob kartochkalari'), `/admin/buxgalteriya?tab=kartochka${davrQ}`],
    [t('Journal-order'), null],
    [t('Soliq deklaratsiyalari'), null],
  ];
  const [reestr, setReestr] = useState<Uint8Array | null>(null);
  const reestrKorish = async () => {
    const [{ oyPaketiHujjat }, profil] = await Promise.all([import('../../lib/buxgalteriya/oy-paketi'), imzoProfilOl(kid).catch(() => null)]);
    setReestr(oyPaketiHujjat({ kompaniya: profil?.toliq_nom?.trim() || profil?.nom?.trim() || null, oy, qadamlar, hujjatlar: paket.map(([nom, yol]) => ({ nom, ekranda: !!yol })) }));
  };
  return (
    <div className="space-y-3" data-testid="oy-yopish">
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2 text-[13px]">{t('Oy')}<input type="month" aria-label={t('Oy')} className={`${kirit} w-40`} value={oy} onChange={(e) => e.target.value && setOy(e.target.value)} /></label>
        <button type="button" className="fz-btn" onClick={() => setQayta((v) => v + 1)}>{t('Qayta tekshirish')}</button>
      </div>
      {!d && <p aria-busy="true" className="text-[13px] text-text-mute">{t('Tekshirilmoqda…')}</p>}
      {d && (
        <>
          <div className="fz-card p-4">
            <div className="flex gap-1" aria-hidden="true">{qadamlar.map((q) => <span key={q.id} className="h-2.5 flex-1 rounded" style={{ background: q.holat === 'toza' ? 'var(--ok)' : q.holat === 'qoldi' ? 'var(--warn)' : 'var(--border)' }} />)}</div>
            <p className="m-0 mt-2 text-[15px] font-semibold" data-testid="oy-xulosa">
              {yopiq ? t('Bu oy yopilgan.') : tosiq > 0 ? t('Yopishga {n} ta to‘siq qoldi.', { n: tosiq }) : toza === qadamlar.length - 1 ? t('Hamma tekshiruv toza: oyni yopish mumkin.') : t('To‘siq topilmadi, lekin ayrim tekshiruvlar o‘tmadi.')}
            </p>
          </div>
          <ol className="m-0 list-none space-y-2 p-0">
            {qadamlar.map((q, i) => {
              const Ikon = IKON[q.holat];
              return (
                <li key={q.id} className="fz-panel space-y-1" data-testid={`qadam-${q.id}`} data-holat={q.holat}>
                  <p className="m-0 flex items-center gap-2 text-[13.5px] font-semibold"><Ikon size={16} aria-hidden="true" className={RANG[q.holat]} />{i + 1}. {q.nom}</p>
                  {q.izoh && <p className="m-0 text-[12px] text-text-dim">{q.izoh}</p>}
                  {q.id === 'provodka' && tayyor > 0 && yozadi && (
                    <button type="button" className="fz-btn fz-btn--sm" disabled={band} onClick={onYozish}>{t('Tizim o‘zi yozsin: {n} ta provodka', { n: tayyor })}</button>
                  )}
                  {q.bandlar.length > 0 && (
                    <ul className="m-0 list-none divide-y divide-border p-0">
                      {q.bandlar.map((b) => (
                        <li key={b.id} className="flex min-h-[40px] flex-wrap items-center justify-between gap-2 py-1 text-[12.5px]" {...(b.yol ? bog(() => havolaBandlari(b.yol as string), { nom: b.nom }) : {})}>
                          <span className="min-w-0 flex-1 basis-[200px]">{b.nom}{b.soni != null && <b> · {b.soni}</b>}{b.summa != null && <> · <Money value={b.summa} /></>}{b.ost && <span className="block text-[11.5px] text-text-mute">{b.ost}</span>}</span>
                          {b.yol && <Link className="fz-btn fz-btn--sm" to={b.yol}>{t('Tuzatish')}</Link>}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ol>
          {d.solishtir && <TannarxJurnal x={d.solishtir} oy={oy} />}
          <section className="fz-panel space-y-1" aria-label={t('Tayyor hisobotlar')} data-testid="paket">
            <b className="text-[13.5px]">{t('Tayyor hisobotlar')} · {oy.slice(5)}.{oy.slice(0, 4)}</b>
            <p className="m-0 text-[12px] text-text-mute">{t('Ekranda ko‘rish bepul; faylni yuklab olish har bo‘limdagi odatdagi tartibda.')}</p>
            <ul className="m-0 grid list-none gap-1 p-0 sm:grid-cols-2">
              {paket.map(([nom, yol]) => (
                <li key={nom} className="flex min-h-[36px] items-center justify-between gap-2 text-[12.5px]"><span>{nom}</span>
                  {yol ? <Link className="fz-btn fz-btn--sm" to={yol}>{t('Ochish')}</Link> : <span className="fz-chip">{t('hali yo‘q')}</span>}</li>
              ))}
            </ul>
            <button type="button" className="fz-btn" onClick={() => void reestrKorish()}>{t('Oy paketi reestri (namuna)')}</button>
            {reestr && <HrKorish bytes={reestr} sarlavha={`${t('Oy paketi reestri')} · ${oy}`} onClose={() => setReestr(null)} />}
          </section>
        </>
      )}
      {menyu}
    </div>
  );
}
