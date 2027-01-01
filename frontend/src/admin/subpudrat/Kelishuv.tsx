/**
 * Bitta subpudrat kelishuvi — suhbat ko'rinishida: har navbat = versiya (nima o'zgargani ajratilgan) → qabul / qarshi taklif /
 * rad. Yonida shartnoma + ilova + kalendar reja. Ikkala tomon uchun bitta sahifa; marja bloki faqat bosh pudratchida.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { FaqatBoshqaruv, useSubBoshqaradi } from './FaqatBoshqaruv';
import { KompaniyaKerak } from '../../umumiy/kontekst/KompaniyaKerak';
import { MoneyInput } from '../../umumiy/ui/MoneyInput';
import { toast } from '../../umumiy/ui/Toast';
import { ErrorState, LoadingState, PageHeader, Quantity, StatusBadge, sanaMatn } from '../../umumiy/ui/tizim';
import { t } from '../../i18n/til';
import { hisobKitobOl, qamrovBekor, qamrovJavob, qamrovOl, qamrovYubor, qamrovlarOl, xarajatSaqla, yangiOperationId, type HisobKitob as Hk, type Qamrov, type Tafsilot, type Usul, type Versiya } from './api';
import HisobKitob from './HisobKitob';
import { jarayonHisobi, versiyaQqsBilan } from './jarayonHisob';
import { QkKutayotgan, QkTuzish } from './QoshimchaKelishuv';
import SmetaFarqi from './SmetaFarqi';
import type { SmetaFarq } from './tavsiya';
import { versiyaFarqi } from './farq';
import { spUstamali, versiyaDirekt, versiyaKesimi } from './hisob';
import { holatMatni, sababMatni, usulNomi, xatoMatni } from './matn';
import { Pul } from './qismlar';
import Shartnoma from './Shartnoma';
import BpMarja from './BpMarja';
import F2Yuborish from './F2Yuborish';

type Panel = 'qabul' | 'qarshi' | 'rad' | null;

export default function Kelishuv() {
  const { joriy } = useKompaniya();
  const boshqaradi = useSubBoshqaradi();
  const kid = joriy?.id ?? null;
  const [qs, setQs] = useSearchParams();
  const otish = useNavigate();
  const id = Number(qs.get('id')) || null;
  const korinish = qs.get('korinish') === 'shartnoma' ? 'shartnoma' : 'suhbat';
  const [data, setData] = useState<Tafsilot | null>(null);
  const [satr, setSatr] = useState<Qamrov | null>(null);
  /* Hisob-kitob va qo'shimcha kelishuv (yangi server funksiyalari): yo'q bo'lsa sababi ko'rsatiladi, qolgani ishlayveradi. */
  const [hk, setHk] = useState<Hk | { xato: string } | null>(null);
  const [qkOchiq, setQkOchiq] = useState(false);
  const [qkTayyor, setQkTayyor] = useState<SmetaFarq[] | undefined>(undefined);
  const [xato, setXato] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [izoh, setIzoh] = useState('');
  const [band, setBand] = useState(false);
  const [k, setK] = useState('');
  const [foizlar, setFoizlar] = useState<Record<string, string>>({});
  const [narxlar, setNarxlar] = useState<Record<number, string>>({});
  const op = useRef<{ iz: string; id: string } | null>(null);
  const opId = (iz: string) => { if (op.current?.iz !== iz) op.current = { iz, id: yangiOperationId() }; return op.current.id; };

  /* Fakt kelishilgan hajmdan oshganda: qo'shimcha kelishuv shu hajm bilan to'ldirilgan holda ochiladi. */
  const qkNom = qs.get('qk_nom');
  const qkHajm = Number(qs.get('qk_hajm'));
  useEffect(() => {
    if (!qkNom || !(qkHajm > 0) || !data || !hk || 'xato' in hk) return;
    const v = data.versiyalar.find((x) => x.raqam === data.qamrov.versiya);
    const x = v?.qatorlar.find((y) => y.nom === qkNom);
    setQkTayyor(x && x.hajm != null ? [{ qator_id: x.qator_id, nom: x.nom, kelishilgan: x.hajm, smeta: qkHajm }] : undefined);
    setQkOchiq(true);
  }, [qkNom, qkHajm, data, hk]);

  const yukla = useCallback(async () => {
    if (kid == null || id == null) return;
    setXato(null);
    const [a, b] = await Promise.all([qamrovOl(kid, id), qamrovlarOl(kid)]);
    if (!a.ok) { setXato(xatoMatni(a)); return; }
    setData(a.natija);
    if (b.ok) setSatr(b.natija.find((x) => x.id === id) ?? null);
    if (a.natija.qamrov.holat !== 'imzolangan') { setHk(null); return; }
    const c = await hisobKitobOl(kid, id);
    setHk(c.ok ? c.natija : { xato: xatoMatni(c) });
  }, [kid, id]);
  useEffect(() => { setData(null); setPanel(null); setHk(null); setQkOchiq(false); void yukla(); }, [yukla]);

  if (!joriy) return <KompaniyaKerak nima="Subpudrat kelishuvi" />;
  const orqaga = () => setQs({});
  if (id == null || xato) return <div className="flex flex-col gap-3 p-4"><PageHeader title={t('Subpudrat kelishuvi')} onBack={orqaga} /><ErrorState reason={xato ?? t('Kelishuv tanlanmagan.')} onRetry={id == null ? undefined : () => void yukla()} /></div>;
  if (!data) return <div className="p-4"><LoadingState variant="form" rows={5} /></div>;

  const q = data.qamrov;
  const joriyV = data.versiyalar.find((v) => v.raqam === q.versiya) ?? data.versiyalar[data.versiyalar.length - 1];
  if (!joriyV) return <div className="p-4"><ErrorState reason={t('Taklifda ma’lumot yo‘q.')} /></div>;
  const tomon = q.tomon;
  const bpNom = (tomon === 'bp' ? joriy.nom : satr?.bp_nom) ?? t('Bosh pudratchi');
  const spNom = (tomon === 'sp' ? joriy.nom : satr?.sp_nom) ?? t('Subpudratchi');
  const navbat = (q.holat === 'taklif' && tomon === 'sp') || (q.holat === 'qarshi' && tomon === 'bp');
  /* Holat yorlig'i qarayotgan tomonga qarab: o'z navbati «sizniki» deb aytiladi. */
  const h = tomon === 'sp' && q.holat === 'taklif' ? { matn: t('Javobingiz kutilmoqda'), tus: 'progress' as const }
    : tomon === 'sp' && q.holat === 'qarshi' ? { matn: t('Qarshi taklifingiz yuborildi'), tus: 'progress' as const } : holatMatni(q.holat);

  const panelOch = (p: Panel) => {
    setPanel(p); setIzoh('');
    if (p === 'qarshi') {
      setK(joriyV.param.k == null ? '' : String(joriyV.param.k));
      setFoizlar(Object.fromEntries(Object.entries(joriyV.param.foizlar ?? {}).map(([a, b]) => [a, String(b)])));
      setNarxlar(Object.fromEntries(joriyV.qatorlar.flatMap((x) => (x.birlik_narx == null ? [] : [[x.qator_id, String(x.birlik_narx)]]))));
    }
  };
  const songa = (s: string) => Number(s.replace(/\s/g, '').replace(',', '.'));

  async function javob(tur: 'qabul' | 'qarshi' | 'rad') {
    if (kid == null || band) return;
    let param, narx;
    if (tur === 'qarshi') {
      if (q.usul === 'koef') {
        const n = songa(k);
        if (!(n > 0 && n <= 10)) { toast(t('Koeffitsient 0 dan katta, 10 gacha bo‘lsin.'), 'warn'); return; }
        param = { k: n };
      } else if (q.usul === 'foiz') {
        param = { foizlar: Object.fromEntries(Object.entries(foizlar).filter(([, v]) => v.trim() !== '').map(([a, v]) => [a, songa(v)])) };
      } else {
        narx = joriyV.qatorlar.flatMap((x) => {
          const v = (narxlar[x.qator_id] ?? '').trim();
          return v !== '' && songa(v) !== x.birlik_narx ? [{ qator_id: x.qator_id, narx: songa(v) }] : [];
        });
        if (!narx.length) { toast(t('Hech bo‘lmasa bitta narxni o‘zgartiring.'), 'warn'); return; }
      }
    }
    const operationId = opId(JSON.stringify([tur, q.versiya, param, narx, izoh]));
    setBand(true);
    const r = await qamrovJavob(kid, { id: q.id, versiya: q.versiya, javob: tur, param, narxlar: narx, izoh: izoh.trim() || undefined, operationId });
    setBand(false);
    if (!r.ok) {
      toast(xatoMatni(r) + (r.qatorlar.length ? ` (${r.qatorlar.slice(0, 3).map((x) => sababMatni(x.sabab, x.qolgan_hajm)).join('; ')})` : ''), 'danger');
      if (r.code === 'ESKIRGAN' || r.code === 'HOLAT') { setPanel(null); void yukla(); }
      return;
    }
    toast(tur === 'qabul' ? t('Qabul qilindi — kelishuv imzolandi, shartnoma va ilova tayyor.') : tur === 'rad' ? t('Rad etildi.') : t('Qarshi taklif yuborildi.'), 'ok');
    setPanel(null); void yukla();
  }
  async function qoralamaYubor() {
    if (kid == null || band) return;
    setBand(true);
    const r = await qamrovYubor(kid, q.id, opId(`yubor:${q.id}:${q.versiya}`));
    setBand(false);
    if (!r.ok) { toast(xatoMatni(r), 'danger'); return; }
    toast(t('Taklif yuborildi'), 'ok'); void yukla();
  }
  async function bekor() {
    if (kid == null || band) return;
    setBand(true);
    const r = await qamrovBekor(kid, q.id);
    setBand(false);
    if (!r.ok) { toast(xatoMatni(r), 'danger'); return; }
    toast(t('Bekor qilindi'), 'ok'); void yukla();
  }

  /* Server yuborilgan taklifni qoralamaga qaytarmaydi: shu yozuv bekor qilinib, nusxasi tahrirga ochiladi. */
  const nusxaYol = `/admin/subpudrat?bolim=ajratish&obyekt=${q.obyekt_id}&nusxa=${q.id}`;
  async function qaytarTahrirla() {
    if (kid == null || band) return;
    setBand(true);
    const r = await qamrovBekor(kid, q.id);
    setBand(false);
    if (!r.ok) { toast(xatoMatni(r), 'danger'); return; }
    otish(nusxaYol);
  }

  const korinishga = (v: 'suhbat' | 'shartnoma') => setQs((p) => { p.set('korinish', v); return p; }, { replace: true });
  const kutayotganQk = q.holat === 'imzolangan' ? data.versiyalar.find((v) => v.raqam > q.versiya && v.holat === 'yuborilgan') ?? null : null;
  const hisobKitob = hk && !('xato' in hk) ? hk : null;
  /* Imzolangan variant = birinchi «qabul»; undan keyingilari — qo'shimcha kelishuvlar. */
  const imzoRaqam = q.holat === 'imzolangan' ? data.versiyalar.find((v) => v.holat === 'qabul')?.raqam ?? q.versiya : null;
  const qkSoni = imzoRaqam == null ? 0 : data.versiyalar.filter((v) => v.raqam > imzoRaqam && v.holat === 'qabul').length;
  async function xarajatYoz(summa: number | null) {
    if (kid == null) return;
    const r = await xarajatSaqla(kid, q.id, summa);
    if (!r.ok) { toast(xatoMatni(r), 'danger'); return; }
    toast(t('Saqlandi'), 'ok'); void yukla();
  }
  const qkYorliq = (v: Versiya): string | null => (imzoRaqam == null || v.raqam <= imzoRaqam ? null
    : v.holat === 'qabul' ? t('Qo‘shimcha kelishuv — qabul qilingan') : v.holat === 'rad' ? t('Qo‘shimcha kelishuv — rad etilgan')
      : v.holat === 'eskirdi' ? t('Qo‘shimcha kelishuv — qaytarib olingan') : t('Qo‘shimcha kelishuv — javob kutilmoqda'));
  /* Imzogacha farq oldingi variantga, imzodan keyin — oldingi kuchdagi (qabul qilingan) variantga nisbatan. */
  const oldingi = (v: Versiya, i: number): Versiya | null => (imzoRaqam != null && v.raqam > imzoRaqam
    ? data.versiyalar.slice(0, i).reverse().find((x) => x.holat === 'qabul') ?? null : i ? data.versiyalar[i - 1] : null);

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 overflow-auto p-4">
      <PageHeader title={`${q.obyekt_nom ?? t('Obyekt')} · ${tomon === 'bp' ? spNom : bpNom}`}
        context={<span className="inline-flex flex-wrap items-center gap-2"><StatusBadge tone={h.tus}>{h.matn}</StatusBadge><span>{usulNomi(q.usul)} · {t('{n} ta ish', { n: joriyV.qatorlar.length })}</span></span>}
        onBack={orqaga}
        secondary={tomon === 'bp' && (q.holat === 'taklif' || q.holat === 'qarshi') ? [
          { nom: t('Qaytarib olib tahrirlash'), tasdiq: t('Bu taklif bekor qilinadi va nusxasi tahrirga ochiladi. Davom etamizmi?'), bos: () => void qaytarTahrirla() },
          { nom: t('Taklifni bekor qilish'), xavfli: true, tasdiq: t('Taklif bekor qilinsinmi?'), bos: () => void bekor() },
        ] : tomon === 'bp' && (q.holat === 'bekor' || q.holat === 'rad') ? [{ nom: t('Nusxasidan yangi taklif'), bos: () => otish(nusxaYol) }] : []} />

      <div className="flex gap-2" role="tablist">
        <button type="button" role="tab" aria-selected={korinish === 'suhbat'} className={`fz-btn fz-btn--sm ${korinish === 'suhbat' ? 'fz-btn--primary' : ''}`} onClick={() => korinishga('suhbat')}>{t('Kelishuv')}</button>
        <button type="button" role="tab" aria-selected={korinish === 'shartnoma'} className={`fz-btn fz-btn--sm ${korinish === 'shartnoma' ? 'fz-btn--primary' : ''}`} onClick={() => korinishga('shartnoma')}>{t('Shartnoma va ilova')}</button>
      </div>

      {q.holat === 'imzolangan' && (tomon === 'sp' && q.oyna_obyekt_id != null ? (
        <>
          <section className="fz-panel flex flex-col gap-2" data-testid="obyekt-ochildi">
            <h3 className="m-0 text-[16px] font-semibold">{t('Obyekt ochildi')}</h3>
            <p className="m-0 text-[13px] text-text-dim">{t('Kelishilgan ishlar sizning obyektingizga aylandi: odatdagi Fakt, F-2, M-29 ishlaydi.')}</p>
            <div className="flex flex-wrap gap-2">
              <Link className="fz-btn fz-btn--primary" to={`/admin/fakt?obyekt=${q.oyna_obyekt_id}`}>{t('Fakt kiritish')}</Link>
              <Link className="fz-btn" to={`/admin/f2-tayyorlash?obyekt=${q.oyna_obyekt_id}`}>{t('F-2 tayyorlash')}</Link>
              <Link className="fz-btn" to={`/admin/holat?obyekt=${q.oyna_obyekt_id}`}>{t('Smeta va fakt')}</Link>
            </div>
          </section>
          {kid != null && satr && <F2Yuborish kid={kid} qamrovId={q.id} aloqaId={satr.aloqa_id} oynaId={q.oyna_obyekt_id} />}
        </>
      ) : <p className="fz-note m-0">{t('Kelishildi. Subpudratchi aktlari kelganda ularni «Subpudratchilar» sahifasida qabul qilasiz.')}</p>)}

      {kutayotganQk && kid != null && <QkKutayotgan kid={kid} qamrovId={q.id} joriy={joriyV} taklif={kutayotganQk} usul={q.usul} qqs={q.qqs_foiz} tomon={tomon} yangila={() => void yukla()} />}
      {q.holat === 'imzolangan' && !kutayotganQk && kid != null && hisobKitob && (qkOchiq && boshqaradi
        ? <QkTuzish key={joriyV.raqam} kid={kid} qamrovId={q.id} joriy={joriyV} usul={q.usul} tomon={tomon} hajmGina={q.hajm_gina} obyektId={q.obyekt_id} boshlangich={qkTayyor} boshIzoh={qkNom ? t('Fakt kelishilgan hajmdan oshgani sababli.') : undefined} yopish={() => setQkOchiq(false)} yangila={() => void yukla()} />
        : (
          <div className="flex flex-wrap items-center gap-2">
            <FaqatBoshqaruv>
              {tomon === 'bp' && q.obyekt_id != null && <SmetaFarqi obyektId={q.obyekt_id} versiya={joriyV} tayyorla={(f) => { setQkTayyor(f); setQkOchiq(true); }} />}
              <button type="button" className="fz-btn" onClick={() => { setQkTayyor(undefined); setQkOchiq(true); }}>{t('Qo‘shimcha kelishuv taklif qilish')}</button>
            </FaqatBoshqaruv>
            <span className="text-[12px] text-text-mute">{t('Imzodan keyin narx va hajm faqat qo‘shimcha kelishuv bilan o‘zgaradi.')}</span>
          </div>
        ))}
      {kid != null && hisobKitob && <HisobKitob kid={kid} qamrovId={q.id} hk={hisobKitob} jarayon={jarayonHisobi(versiyaQqsBilan(joriyV, q.usul, q.qqs_foiz), hisobKitob.aktlar, hisobKitob.tolangan)} yangila={() => void yukla()} />}
      {hk && 'xato' in hk && <p className="fz-note m-0">{t('Hisob-kitob va qo‘shimcha kelishuv:')} {hk.xato}</p>}

      {tomon === 'bp' && q.obyekt_id != null && kid != null && <BpMarja kid={kid} obyektId={q.obyekt_id} versiya={joriyV} usul={q.usul} qqs={q.qqs_foiz}
        yangi={kutayotganQk} xarajat={hisobKitob?.bp_xarajat ?? null} xarajatSaqla={hisobKitob && boshqaradi ? (s) => void xarajatYoz(s) : undefined} />}

      {korinish === 'shartnoma' ? <Shartnoma kid={kid} qkSoni={qkSoni} hk={hisobKitob}
        kelishuvlar={data.versiyalar.filter((v) => imzoRaqam != null && v.raqam > imzoRaqam && v.holat === 'qabul')} qamrov={{ id: q.id, usul: q.usul, qqs_foiz: q.qqs_foiz, holat: q.holat, obyekt_nom: q.obyekt_nom }} versiya={joriyV} bpNom={bpNom} spNom={spNom} /> : (
        <div className="sp-suhbat">
          {data.versiyalar.map((v, i) => (
            <Xabar key={v.raqam} v={v} eski={oldingi(v, i)} yorliq={qkYorliq(v)} usul={q.usul} qqs={q.qqs_foiz} menmi={v.kim_tomon === tomon} kim={v.kim_tomon === tomon ? t('Siz') : v.kim_tomon === 'bp' ? bpNom : spNom} />
          ))}
        </div>
      )}

      {tomon === 'bp' && q.holat === 'qoralama' && (
        <div className="sp-pastki">
          <span className="text-[13px] text-text-dim">{t('Bu qoralama — subpudratchi hali ko‘rmaydi.')}</span>
          <span className="flex flex-wrap gap-2"><FaqatBoshqaruv>
            <button type="button" className="fz-btn fz-btn--ghost" disabled={band} onClick={() => void bekor()}>{t('Bekor qilish')}</button>
            <Link className="fz-btn" to={`/admin/subpudrat?bolim=ajratish&obyekt=${q.obyekt_id}&qamrov=${q.id}`}>{t('Tahrirlash')}</Link>
            <button type="button" className="fz-btn fz-btn--primary" disabled={band} onClick={() => void qoralamaYubor()}>{t('Taklif yuborish')}</button>
          </FaqatBoshqaruv></span>
        </div>
      )}

      {navbat && !panel && (
        <div className="sp-pastki" data-testid="javob-tugmalari">
          <span className="text-[13px] text-text-dim">{t('Sizning navbatingiz.')}</span>
          <span className="flex flex-wrap gap-2"><FaqatBoshqaruv>
            <button type="button" className="fz-btn fz-btn--ghost" onClick={() => panelOch('rad')}>{t('Rad etaman')}</button>
            {!q.eski_server && <button type="button" className="fz-btn" onClick={() => panelOch('qarshi')}>{t('Qarshi taklif')}</button>}
            <button type="button" className="fz-btn fz-btn--primary" onClick={() => panelOch('qabul')}>{t('Qabul qilaman')}</button>
          </FaqatBoshqaruv></span>
        </div>
      )}
      {!navbat && (q.holat === 'taklif' || q.holat === 'qarshi') && <p className="fz-note m-0">{t('Qarshi tomonning javobi kutilmoqda.')}</p>}

      {navbat && q.eski_server && <p className="fz-note m-0">{t('Narxlarda qarshi taklif berish server yangilangach ochiladi.')}</p>}

      {navbat && panel && (
        <section className="fz-panel flex flex-col gap-2" aria-label={t('Javob')}>
          {panel === 'qabul' && <p className="m-0 text-[14px]">{tomon === 'sp' ? t('Qabul qilsangiz kelishuv imzolanadi va sizda shu ishlar bilan obyekt ochiladi.') : t('Qabul qilsangiz kelishuv imzolanadi: subpudratchida obyekt ochiladi.')}</p>}
          {panel === 'qarshi' && q.usul === 'koef' && (
            <label className="flex items-center gap-2 text-[13px]">{t('Koeffitsient')}<input className="w-[90px] px-2 py-1 text-right" inputMode="decimal" value={k} onChange={(e) => setK(e.target.value)} /></label>
          )}
          {panel === 'qarshi' && q.usul === 'foiz' && (
            <div className="flex flex-wrap gap-3 text-[13px]">
              {Array.from(new Set(['ПРОЧИЕ_ПОДРЯДЧИК', ...Object.keys(joriyV.param.foizlar ?? {})])).map((kod) => (
                <label key={kod} className="flex items-center gap-2">{foizNomi(kod)}<input className="w-[72px] px-2 py-1 text-right" inputMode="decimal" value={foizlar[kod] ?? ''} onChange={(e) => setFoizlar({ ...foizlar, [kod]: e.target.value })} /></label>
              ))}
            </div>
          )}
          {panel === 'qarshi' && q.usul === 'birlik' && (
            <ul className="m-0 flex max-h-[40vh] list-none flex-col gap-2 overflow-auto p-0 text-[13px]">
              {joriyV.qatorlar.map((x) => (
                <li key={x.qator_id} className="flex flex-wrap items-center justify-between gap-2">
                  <span className="min-w-0 flex-1">{x.nom} · <Quantity value={x.hajm} /> {x.birlik}</span>
                  <MoneyInput className="w-[140px] px-2 py-1 text-right" aria-label={t('Narx: {nom}', { nom: x.nom ?? '' })} value={narxlar[x.qator_id] ?? ''} onValueChange={(v) => setNarxlar((s) => ({ ...s, [x.qator_id]: v }))} />
                </li>
              ))}
            </ul>
          )}
          <input className="px-2 py-1 text-[13px]" maxLength={1000} placeholder={panel === 'rad' ? t('Sabab (ixtiyoriy)') : t('Izoh (ixtiyoriy)')} aria-label={t('Izoh')} value={izoh} onChange={(e) => setIzoh(e.target.value)} />
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className="fz-btn fz-btn--ghost" onClick={() => setPanel(null)}>{t('Ortga')}</button>
            <button type="button" className="fz-btn fz-btn--primary" disabled={band} onClick={() => void javob(panel)}>
              {panel === 'qabul' ? t('Ha, qabul qilaman') : panel === 'rad' ? t('Ha, rad etaman') : t('Qarshi taklifni yuborish')}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}

function foizNomi(kod: string): string {
  switch (kod) {
    case 'ПРОЧИЕ_ПОДРЯДЧИК': return t('Pudratchining boshqa xarajatlari, %');
    case 'ТРАНСПОРТ_МАТЕРИАЛ': return t('Material transporti, %');
    case 'СКЛАДСКИЕ_МАТЕРИАЛ': return t('Ombor xarajati, %');
    case 'СТРАХОВАНИЕ': return t('Sug‘urta, %');
    case 'РИСК': return t('Risk, %');
    default: return t('Boshqa foiz, %');
  }
}

function Xabar({ v, eski, usul, qqs, menmi, kim, yorliq }: { v: Versiya; eski: Versiya | null; usul: Usul; qqs: number; menmi: boolean; kim: string; yorliq: string | null }) {
  const f = versiyaFarqi(eski, v);
  const direkt = versiyaDirekt(v.qatorlar);
  const u = spUstamali(versiyaKesimi(v.qatorlar), usul, v.param, qqs);
  const narx = (n: number | null) => (n == null ? '—' : n.toLocaleString('ru-RU'));
  return (
    <article className={`sp-xabar ${menmi ? 'sp-xabar--men' : ''}`} data-testid={`versiya-${v.raqam}`}>
      <header className="flex flex-wrap items-baseline justify-between gap-3 text-[12px] text-text-mute">
        <b className="text-[13px] text-text">{kim}</b><span>{t('{n}-variant', { n: v.raqam })}{v.vaqt ? ` · ${sanaMatn(v.vaqt, true)}` : ''}</span>
      </header>
      {yorliq && <p className="m-0 text-[12.5px] font-semibold">{yorliq}</p>}
      <div className="my-1 flex flex-wrap items-end gap-4">
        <Pul j={{ direkt, ustamali: direkt == null ? null : u.ustamali, qqsBilan: null }} katta />
        <span className="text-[12px] text-text-mute">{usulNomi(usul)}{usul === 'koef' && v.param.k != null ? ` ${String(v.param.k).replace('.', ',')}` : ''} · {t('{n} ta ish', { n: v.qatorlar.length })}</span>
      </div>
      {f.kEdi != null && <p className="sp-ozgardi m-0 text-[13px]">{t('Koeffitsient: {a} → {b}', { a: String(f.kEdi).replace('.', ','), b: String(v.param.k).replace('.', ',') })}</p>}
      {f.foizlar.map((x) => <p key={x.kod} className="sp-ozgardi m-0 text-[13px]">{foizNomi(x.kod)}: {x.edi} → <b>{x.boldi}</b></p>)}
      {f.qatorlar.length > 0 && (
        <ul className="m-0 mt-1 flex list-none flex-col gap-1 p-0 text-[12.5px]">
          {f.qatorlar.slice(0, 12).map((x) => (
            <li key={x.qator.qator_id} className="sp-ozgardi">
              <span>{x.qator.nom}</span>{' '}
              {x.tur === 'yangi' ? <b>{t('qo‘shildi')}</b> : x.tur === 'olindi' ? <b>{t('olib tashlandi')}</b> : (
                <span className="tabular-nums">
                  {x.narxEdi !== x.qator.ish_narx && <>{t('narx')}: <s>{narx(x.narxEdi)}</s> → <b>{narx(x.qator.ish_narx)}</b> </>}
                  {x.hajmEdi !== x.qator.hajm && <>{t('hajm')}: <s>{narx(x.hajmEdi)}</s> → <b>{narx(x.qator.hajm)}</b></>}
                </span>
              )}
            </li>
          ))}
          {f.qatorlar.length > 12 && <li className="text-text-mute">{t('yana {n} ta o‘zgarish — ilovada ko‘ring', { n: f.qatorlar.length - 12 })}</li>}
        </ul>
      )}
      {v.izoh && <p className="m-0 mt-1 text-[13px]">«{v.izoh}»</p>}
    </article>
  );
}
