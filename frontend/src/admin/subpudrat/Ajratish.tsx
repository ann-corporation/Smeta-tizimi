/**
 * Bosh pudratchi: «Ishlarni ajratish». Smeta daraxti (razdel → ish) + har qatorda ajratilgan/qolgan chizig'i → tanlash →
 * subpudratchi va narx usuli (yonma-yon solishtirish) → «Taklif yuborish».
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { FaqatBoshqaruv } from './FaqatBoshqaruv';
import { KompaniyaKerak } from '../../umumiy/kontekst/KompaniyaKerak';
import { useUstamaliSumma } from '../../umumiy/ui/useUstamaliSumma';
import { ObyektOptionlari } from '../../umumiy/ui/ObyektOptionlari';
import { DataTable, EmptyState, ErrorState, LoadingState, PageHeader, Quantity, type Column } from '../../umumiy/ui/tizim';
import { toast } from '../../umumiy/ui/Toast';
import { useT2ObyektlarRoyxati } from '../../api/t2-obyektlar-kesh';
import { aloqalarOl, type Aloqa } from '../../api/t2-tomon';
import { subBoshqaruvOl } from '../../api/t2-sub';
import { t } from '../../i18n/til';
import { qidiruvdaBor } from '../../i18n/lotin-kirill';
import { qamrovOl, qamrovSaqla, qamrovYubor, qamrovlarOl, yangiOperationId, type KirQator, type Param, type Rad, type RadQator, type Usul } from './api';
import { ajratiladimi, bandHajm, bandUlush, daraxtQur, hajmXatosi, ishlar as ishlarOl, qolganHajm, razdelUlushi, tanlovHajmi, type Band, type Daraxt, type Qd, type Tanlov } from './daraxt';
import { ajratishDaraxtiOl } from './daraxtOl';
import { tanlovSaqla } from './tanlovSaqla';
import { foizdanBirlikNarx, spUstamali, type TanlanganIsh } from './hisob';
import { sababMatni, xatoMatni } from './matn';
import { Chiziq } from './qismlar';
import { BOSH_USUL, narxOl, paramOl, UsulTaqqos, type UsulHolati } from './UsulTaqqos';
import { subShartnomalar, type ShartnomaTanlov } from './shartnomaTanlov';
import { oldingiKelishuv, type Oldingi } from './tavsiya';

type Satr = { q: Qd; tur: 'razdel' | 'ish'; daraja: number };

export default function Ajratish() {
  const { joriy } = useKompaniya();
  const kid = joriy?.id ?? null;
  const [qs, setQs] = useSearchParams();
  const tahrirId = Number(qs.get('qamrov')) || null;
  /* «Nusxasidan yangi taklif»: eski taklifning tanlov va narxlari to'ldiriladi, yozuv esa yangi ochiladi. */
  const asosId = tahrirId ?? (Number(qs.get('nusxa')) || null);
  const { obyektlar, yuklanmoqda: obYuk, xato: obXato } = useT2ObyektlarRoyxati(kid);
  const oid = Number(qs.get('obyekt')) || obyektlar[0]?.id || null;

  const [d, setD] = useState<Daraxt | null>(null);
  const [band, setBand] = useState<Band>(new Map());
  const [xato, setXato] = useState<string | null>(null);
  const [aloqalar, setAloqalar] = useState<Aloqa[]>([]);
  const [kalit, setKalit] = useState(0);
  const [tanlov, setTanlov] = useState<Tanlov>(new Map());
  const [ochiq, setOchiq] = useState<Set<number> | null>(null);
  const [bosqich, setBosqich] = useState<'tanlash' | 'berish'>('tanlash');
  const [aloqaId, setAloqaId] = useState<number | null>(null);
  const [qidiruv, setQidiruv] = useState('');
  const [usul, setUsul] = useState<Usul>('koef');
  const [usulHolati, setUsulHolati] = useState<UsulHolati>(BOSH_USUL);
  const [qqs, setQqs] = useState('12');
  const [izoh, setIzoh] = useState('');
  const [bandTugma, setBandTugma] = useState(false);
  const [radlar, setRadlar] = useState<RadQator[]>([]);
  const [yuborildi, setYuborildi] = useState<number | null>(null);
  const tahrirYuklandi = useRef(false);
  /* Qayta bosishda ikkinchi qoralama ochilmasin: bitta urinish — bitta operatsiya raqami (kiritma o'zgarsa yangisi). */
  const opRef = useRef<{ iz: string; saqla: string; yubor: string } | null>(null);
  const qoralamaRef = useRef<number | null>(null);

  const stavka = useUstamaliSumma(oid, { kompaniyaId: kid });

  /* Subpudrat shartnomasi (ixtiyoriy): bittagina bo'lsa o'zi tanlanadi — to'lovlar shu shartnoma bo'yicha sanaladi. */
  const [shartnomalar, setShartnomalar] = useState<ShartnomaTanlov[]>([]);
  const [shartnomaId, setShartnomaId] = useState('');
  useEffect(() => {
    if (kid == null) return;
    let bekor = false;
    void subShartnomalar(kid).then((x) => { if (!bekor) { setShartnomalar(x); setShartnomaId(x.length === 1 ? String(x[0].id) : ''); } });
    return () => { bekor = true; };
  }, [kid]);

  /* Shu kompaniya bilan oxirgi kelishuv: usul, qiymatlar, QQS oldindan to'ldiriladi; odatda unga beriladigan ishlar taklif qilinadi. */
  const [oldingi, setOldingi] = useState<Oldingi | null>(null);
  useEffect(() => {
    setOldingi(null);
    if (kid == null || aloqaId == null || asosId != null) return;
    let bekor = false;
    void oldingiKelishuv(kid, aloqaId).then((x) => {
      if (bekor || !x) return;
      setOldingi(x);
      setUsul(x.usul); setQqs(String(x.qqs));
      setUsulHolati((h) => (h.k || Object.keys(h.narxlar).length ? h : { ...h, k: x.param.k == null ? h.k : String(x.param.k),
        foizlar: x.param.foizlar ? Object.fromEntries(Object.entries(x.param.foizlar).map(([k, v]) => [k, String(v)])) : h.foizlar }));
    });
    return () => { bekor = true; };
  }, [kid, aloqaId, asosId]);

  const yukla = useCallback(async () => {
    if (kid == null || oid == null) return;
    setD(null); setXato(null);
    const [daraxt, top, al, qm] = await Promise.all([ajratishDaraxtiOl(oid), subBoshqaruvOl(kid, oid), aloqalarOl(kid), qamrovlarOl(kid)]);
    if (!daraxt.ok) { setXato(daraxt.error); return; }
    if (!top.ok) { setXato(t(top.error)); return; }
    if (!al.ok) { setXato(t(al.error)); return; }
    if (!qm.ok) { setXato(xatoMatni(qm)); return; }
    const kutayotgan = qm.natija.filter((q) => q.tomon === 'bp' && q.obyekt_id === oid && (q.holat === 'taklif' || q.holat === 'qarshi') && q.id !== tahrirId);
    const takliflar = await Promise.all(kutayotgan.map((q) => qamrovOl(kid, q.id)));
    const band1: Array<{ qator_id: number; hajm: number | null }> = [...top.natija.topshiriqlar];
    for (const r of takliflar) {
      if (!r.ok) { setXato(xatoMatni(r)); return; }
      const v = r.natija.versiyalar.find((x) => x.raqam === r.natija.qamrov.versiya);
      band1.push(...(v?.qatorlar ?? []));
    }
    setBand(bandHajm(band1));
    const asos = qm.natija.find((q) => q.id === asosId);
    if (asos) setAloqaId(asos.aloqa_id);
    setAloqalar(al.natija.filter((a) => a.qarshi_rol.toLowerCase() === 'subpudratchi' && a.holat === 'faol'));
    setD(daraxtQur(daraxt.qatorlar));
  }, [kid, oid, tahrirId, asosId]);
  useEffect(() => { void yukla(); }, [yukla, kalit]);
  useEffect(() => { setTanlov(new Map()); setOchiq(null); setRadlar([]); setBosqich('tanlash'); tahrirYuklandi.current = false; }, [oid]);

  /* Qoralamani tahrirlash: oldingi tanlov va qiymatlar bir marta qayta to'ldiriladi. */
  useEffect(() => {
    if (kid == null || asosId == null || !d || tahrirYuklandi.current) return;
    tahrirYuklandi.current = true;
    void qamrovOl(kid, asosId).then((r) => {
      if (!r.ok) { toast(xatoMatni(r), 'danger'); return; }
      const v = r.natija.versiyalar.find((x) => x.raqam === r.natija.qamrov.versiya);
      if (!v || (tahrirId != null && r.natija.qamrov.holat !== 'qoralama')) return;
      qoralamaRef.current = tahrirId;
      setTanlov(new Map(v.qatorlar.map((q) => [q.qator_id, q.hajm == null ? '' : String(q.hajm)])));
      setUsul(r.natija.qamrov.usul);
      setQqs(String(r.natija.qamrov.qqs_foiz));
      setUsulHolati({
        k: v.param.k == null ? '' : String(v.param.k),
        foizlar: Object.fromEntries(Object.entries(v.param.foizlar ?? {}).map(([k, x]) => [k, String(x)])),
        narxlar: Object.fromEntries(v.qatorlar.flatMap((q) => (q.birlik_narx == null ? [] : [[q.qator_id, String(q.birlik_narx)]]))),
      });
    });
  }, [kid, asosId, tahrirId, d]);

  const barchaIshlar = useMemo(() => (d ? d.qatorlar.filter((q) => ajratiladimi(d, q)) : []), [d]);
  const ochiqTo = useMemo(() => {
    if (ochiq) return ochiq;
    const hammasi = d != null && 80 >= barchaIshlar.length;
    return new Set(hammasi ? d.qatorlar.filter((q) => q.tur === 'rz').map((q) => q.id) : []);
  }, [ochiq, barchaIshlar, d]);

  const satrlar = useMemo(() => {
    if (!d) return [] as Satr[];
    const out: Satr[] = [];
    const yur = (ota: number | null, daraja: number) => {
      for (const q of d.bolalar.get(ota) ?? []) {
        if (ajratiladimi(d, q)) { out.push({ q, tur: 'ish', daraja }); continue; }
        if (q.tur === 'rz') {
          if (!ishlarOl(d, q.id).length) continue;
          out.push({ q, tur: 'razdel', daraja });
          if (ochiqTo.has(q.id)) yur(q.id, daraja + 1);
        } else yur(q.id, daraja);
      }
    };
    yur(null, 0);
    return out;
  }, [d, ochiqTo]);

  const tanlanganlar: TanlanganIsh[] = useMemo(() => barchaIshlar.filter((q) => tanlov.has(q.id)).flatMap((q) => {
    const hajm = tanlovHajmi(q, band, tanlov.get(q.id) ?? '');
    return hajm != null && hajm > 0 ? [{ q, hajm, narx: null }] : [];
  }), [barchaIshlar, tanlov, band]);
  const xatoliQatorlar = useMemo(() => barchaIshlar.filter((q) => tanlov.has(q.id) && hajmXatosi(q, band, tanlov.get(q.id) ?? '') != null), [barchaIshlar, tanlov, band]);

  const tanla = (ids: Qd[], qiymat: boolean) => {
    setRadlar([]);
    setTanlov((t0) => {
      const n = new Map(t0);
      for (const q of ids) { if (!qiymat) n.delete(q.id); else if (qolganHajm(q, band) > 0 && !n.has(q.id)) n.set(q.id, ''); }
      return n;
    });
  };
  const ulushBer = (q: Qd, f: number) => setTanlov((t0) => new Map(t0).set(q.id, String(Number((qolganHajm(q, band) * f).toFixed(6)))));
  const ochYop = (id: number) => { const n = new Set(ochiqTo); if (n.has(id)) n.delete(id); else n.add(id); setOchiq(n); };

  const ustunlar: Column<Satr>[] = [
    {
      key: 'nom', header: t('Razdel va ishlar'), primary: true, render: (s) => {
        const ids = s.tur === 'razdel' ? ishlarOl(d as Daraxt, s.q.id) : [s.q];
        const ochiqIds = ids.filter((q) => qolganHajm(q, band) > 0);
        const hammasi = ochiqIds.length > 0 && ochiqIds.every((q) => tanlov.has(q.id));
        const sabab = radlar.find((r) => r.qator_id === s.q.id);
        return (
          <span className="flex min-w-0 items-start gap-2" style={{ paddingLeft: s.daraja * 16 }}>
            {s.tur === 'razdel' && (
              <button type="button" className="fz-btn fz-btn--ghost fz-btn--sm fz-btn--icon" aria-label={ochiqTo.has(s.q.id) ? t('Yopish') : t('Ochish')} aria-expanded={ochiqTo.has(s.q.id)} onClick={() => ochYop(s.q.id)}>
                {ochiqTo.has(s.q.id) ? <ChevronDown /> : <ChevronRight />}
              </button>
            )}
            <input type="checkbox" className="mt-1" aria-label={t('Tanlash: {nom}', { nom: s.q.nom ?? '' })} disabled={!ochiqIds.length} checked={hammasi}
              onChange={(e) => tanla(ids, e.target.checked)} />
            <span className="min-w-0">
              <span className={s.tur === 'razdel' ? 'font-semibold' : ''}>{s.q.kod && <span className="fz-c-shifr mr-1">{s.q.kod}</span>}{s.q.nom}</span>
              {sabab && <span className="block text-[12px] text-danger" role="alert">{sababMatni(sabab.sabab, sabab.qolgan_hajm)}</span>}
            </span>
          </span>
        );
      },
    },
    { key: 'hajm', header: t('Smeta hajmi'), type: 'number', render: (s) => (s.tur === 'ish' ? <span><Quantity value={s.q.hajm} /> {s.q.birlik}</span> : null) },
    {
      key: 'band', header: t('Ajratilgan / qolgan'), width: 180, render: (s) => {
        const u = s.tur === 'ish' ? bandUlush(s.q, band) : razdelUlushi(d as Daraxt, s.q.id, band);
        const matn = s.tur === 'ish'
          ? t('Qolgan: {q} {b}', { q: qolganHajm(s.q, band).toLocaleString('ru-RU'), b: s.q.birlik ?? '' })
          : t('Ajratilgan: {n}%', { n: Math.round(u * 100) });
        return <span className="flex flex-col gap-1"><Chiziq ulush={u} matn={matn} /><span className="text-[11.5px] text-text-mute">{matn}</span></span>;
      },
    },
    {
      key: 'ber', header: t('Beriladigan hajm'), width: 170, render: (s) => {
        if (s.tur !== 'ish') {
          const n = ishlarOl(d as Daraxt, s.q.id).filter((q) => tanlov.has(q.id)).length;
          return n ? <span className="text-[12px] text-text-mute">{t('tanlangan ishlar: {n}', { n })}</span> : null;
        }
        if (!tanlov.has(s.q.id)) return null;
        const x = hajmXatosi(s.q, band, tanlov.get(s.q.id) ?? '');
        return (
          <span className="flex flex-col items-start gap-1">
            <input className={`w-[110px] px-2 py-1 text-right text-[13px] ${x ? 'border-danger' : ''}`} inputMode="decimal" aria-label={t('Hajm: {nom}', { nom: s.q.nom ?? '' })} aria-invalid={!!x}
              placeholder={t('hammasi')} value={tanlov.get(s.q.id)} onChange={(e) => { setRadlar([]); setTanlov((t0) => new Map(t0).set(s.q.id, e.target.value)); }} />
            {x && <span className="text-[12px] text-danger" role="alert">{x === 'ortiq' ? t('qolgan hajm: {n}', { n: qolganHajm(s.q, band) }) : t('hajm noto‘g‘ri')}</span>}
          </span>
        );
      },
    },
  ];

  if (!joriy) return <KompaniyaKerak nima="Ishlarni ajratish" />;

  const tanlanganAloqa = aloqalar.find((a) => a.id === aloqaId) ?? null;
  const param = paramOl(usul, usulHolati);
  const narxToliq = usul !== 'birlik' || tanlanganlar.every((i) => narxOl(usulHolati, i.q.id) != null);
  const qqsSon = Number(qqs.replace(',', '.'));
  const qqsTogri = qqs.trim() !== '' && qqsSon >= 0 && qqsSon <= 100;
  const tayyor = !!tanlanganAloqa && !!param && narxToliq && qqsTogri && tanlanganlar.length > 0 && !xatoliQatorlar.length;
  const yetishmaydi = !tanlanganAloqa ? t('Kimga berishni tanlang.') : !param || !narxToliq ? t('Narx usuli qiymatini to‘ldiring.') : !qqsTogri ? t('QQS foizini kiriting.') : null;

  async function yubor(faqatSaqla = false) {
    if (!tayyor || kid == null || oid == null || !tanlanganAloqa || !param || bandTugma) return;
    /* Foiz usuli SP ga smeta narxini ochardi: tayyor birlik narxlar yuboriladi. */
    const tayyorNarx = usul === 'foiz' ? tanlanganlar.map((i) => foizdanBirlikNarx(d as Daraxt, i.q, i.hajm, param, (k) => spUstamali(k, 'foiz', param, 0))) : null;
    if (tayyorNarx?.some((x) => x == null)) { toast(t('Smetada narxi yo‘q ish bor — birlik narxni qo‘lda kiriting.'), 'warn'); return; }
    const yuborUsul: Usul = tayyorNarx ? 'birlik' : usul;
    const yuborParam: Param = tayyorNarx ? {} : param;
    const qatorlar: KirQator[] = tanlanganlar.map((i, n) => ({ qator_id: i.q.id, hajm: i.hajm, ...(tayyorNarx ? { narx: tayyorNarx[n] as number } : usul === 'birlik' ? { narx: narxOl(usulHolati, i.q.id) as number } : {}) }));
    const shartnoma = Number(shartnomaId) || null;
    const iz = JSON.stringify([tanlanganAloqa.id, usul, param, qatorlar, qqsSon, izoh, shartnoma]);
    if (opRef.current?.iz !== iz) opRef.current = { iz, saqla: yangiOperationId(), yubor: yangiOperationId() };
    const op = opRef.current;
    setBandTugma(true); setRadlar([]);
    const rad = (r: Rad) => {
      setBandTugma(false); toast(xatoMatni(r), 'danger');
      if (r.qatorlar.length) { setRadlar(r.qatorlar); setBosqich('tanlash'); setOchiq(new Set((d as Daraxt).qatorlar.filter((q) => q.tur === 'rz').map((q) => q.id))); }
    };
    const s = await qamrovSaqla(kid, { aloqaId: tanlanganAloqa.id, obyektId: oid, usul: yuborUsul, param: yuborParam, qatorlar, qqsFoiz: qqsSon, qamrovId: qoralamaRef.current, shartnomaId: shartnoma, izoh: izoh.trim() || undefined, operationId: op.saqla });
    if (!s.ok) { rad(s); return; }
    qoralamaRef.current = s.natija.id;
    if (faqatSaqla) { setBandTugma(false); toast(t('Qoralama saqlandi.'), 'ok'); setQs({ bolim: 'kelishuv', id: String(s.natija.id) }); return; }
    const y = await qamrovYubor(kid, s.natija.id, op.yubor);
    if (!y.ok) { rad(y); toast(t('Qoralama saqlandi — uni «Subpudratchilar» sahifasidan yuborasiz.'), 'warn'); return; }
    setBandTugma(false); setYuborildi(s.natija.id); qoralamaRef.current = null;
  }

  /* Ilova qobig'i (/q/...) o'z «orqaga» tugmasini chizadi: birinchi bosqichda ikkinchisi qo'shilmaydi. */
  const qobiqda = window.location.pathname.startsWith('/q/');
  const sarlavha = <PageHeader title={t('Ishlarni ajratish')} context={t('Smetadan ishlarni tanlang, keyin kimga va qaysi narxda berishni belgilang.')}
    onBack={bosqich === 'berish' ? () => setBosqich('tanlash') : qobiqda ? undefined : () => setQs({})}
    primary={<button type="button" className="fz-btn" onClick={() => setQs({})}>{t('Subpudratchilar')}</button>} />;

  if (yuborildi != null) {
    return (
      <div className="flex h-full min-h-0 flex-col gap-3 overflow-auto p-4">
        <EmptyState title={t('Taklif yuborildi')} hint={t('Subpudratchi ko‘rib, qabul qiladi yoki qarshi taklif beradi.')}
          action={<Link className="fz-btn fz-btn--primary" to={`/admin/subpudrat?bolim=kelishuv&id=${yuborildi}`}>{t('Kelishuvni ochish')}</Link>} />
      </div>
    );
  }

  function tana() {
    if (obXato) return <ErrorState reason={t(obXato)} />;
    if (!obYuk && oid == null) return <EmptyState title={t('Obyekt yo‘q')} hint={t('Avval obyekt va smeta yuklang.')} action={<Link className="fz-btn fz-btn--primary" to="/admin/obyektlar">{t('Obyektlar')}</Link>} />;
    if (xato) return <ErrorState reason={xato} onRetry={() => setKalit((k) => k + 1)} />;
    if (!d) return <LoadingState variant="table" rows={8} />;
    if (!barchaIshlar.length) return <EmptyState title={t('Smetada ajratiladigan ish yo‘q')} hint={t('Obyektga smeta yuklang.')} />;
    if (bosqich === 'tanlash') return (
      <>
        <DataTable label={t('Razdel va ishlar')} columns={ustunlar} rows={satrlar} rowKey={(s) => s.q.id} maxHeight="none"
          rowMenu={(s) => {
            const ids = s.tur === 'razdel' ? ishlarOl(d, s.q.id) : [s.q];
            const bor = ids.some((q) => tanlov.has(q.id));
            return [
              { nom: s.tur === 'razdel' ? t('Butun razdelni tanlash') : t('Hammasini berish'), bos: () => tanla(ids, true) },
              ...(s.tur === 'ish' && qolganHajm(s.q, band) > 0 ? [{ nom: t('Yarmini berish'), bos: () => ulushBer(s.q, 0.5) }, { nom: t('40% ini berish'), bos: () => ulushBer(s.q, 0.4) }] : []),
              ...(bor ? [{ nom: t('Tanlovdan olib tashlash'), bos: () => tanla(ids, false) }] : []),
            ];
          }} />
        <div className="sp-pastki">
          <span className="text-[13px]">{tanlanganlar.length ? t('Tanlangan ishlar: {n}', { n: tanlanganlar.length }) : t('Razdel yoki ishni belgilang (o‘ng tugma — qisman berish).')}
            {xatoliQatorlar.length > 0 && <span className="ml-2 text-danger">{t('Xato hajmli qatorlar: {n}', { n: xatoliQatorlar.length })}</span>}</span>
          <FaqatBoshqaruv><button type="button" className="fz-btn fz-btn--primary" disabled={!tanlanganlar.length || xatoliQatorlar.length > 0} onClick={() => setBosqich('berish')}>{t('Subpudratchiga berish')}</button></FaqatBoshqaruv>
        </div>
      </>
    );
    return (
      <>
        <section className="fz-panel flex flex-col gap-2" aria-label={t('Kimga')}>
          <div className="fz-panel__h"><span>{t('Kimga beramiz?')}</span></div>
          {aloqalar.length === 0 ? (
            <EmptyState compact title={t('Subpudratchi aloqasi yo‘q')} hint={t('Kompaniyani aloqaga taklif qiling (roli: subpudratchi). U qabul qilgach shu yerda chiqadi.')}
              action={<Link className="fz-btn fz-btn--primary" to="/admin/kontragentlar?tab=aloqa">{t('Aloqaga taklif qilish')}</Link>} />
          ) : (
            <>
              <input className="max-w-[360px] px-2 py-1 text-[13px]" placeholder={t('Kompaniya nomi bo‘yicha qidirish')} aria-label={t('Kompaniya qidirish')} value={qidiruv} onChange={(e) => setQidiruv(e.target.value)} />
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t('Kompaniya')}>
                {aloqalar.filter((a) => qidiruvdaBor(a.qarshi_nom, qidiruv)).map((a) => (
                  <button key={a.id} type="button" role="radio" aria-checked={a.id === aloqaId} className={`fz-btn ${a.id === aloqaId ? 'fz-btn--primary' : ''}`} onClick={() => setAloqaId(a.id)}>{a.qarshi_nom}</button>
                ))}
              </div>
            </>
          )}
        </section>
        {oldingi && (() => {
          const odatda = barchaIshlar.filter((q) => q.kod != null && oldingi.kodlar.has(q.kod) && !tanlov.has(q.id) && qolganHajm(q, band) > 0);
          return (
            <p className="fz-note m-0 flex flex-wrap items-center gap-2" data-testid="oldingi-shartlar">
              <span>{t('Narx usuli va QQS shu kompaniya bilan oxirgi kelishuvdan olindi ({ob}).', { ob: oldingi.obyektNom ?? '—' })}</span>
              {odatda.length > 0 && <button type="button" className="fz-btn fz-btn--sm" onClick={() => tanla(odatda, true)}>{t('Unga odatda beriladigan yana {n} ta ishni qo‘shish', { n: odatda.length })}</button>}
            </p>
          );
        })()}
        <section className="flex flex-col gap-2" aria-label={t('Narx')}>
          <h3 className="m-0 text-[14px] font-semibold">{t('Qanday narxda? — {n} ta ish uchun uch variant', { n: tanlanganlar.length })}</h3>
          <UsulTaqqos d={d} ishlar={tanlanganlar} holat={usulHolati} setHolat={setUsulHolati} usul={usul} setUsul={setUsul} qqs={qqsTogri ? qqsSon : 0} bpHisobla={stavka.hisobla} />
          {usul === 'foiz' && <p className="m-0 text-[12px] text-text-mute">{t('Subpudratchiga smeta narxi va foiz ko‘rinmaydi: tayyor birlik narxlar yuboriladi.')}</p>}
        </section>
        <section className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-[12px] text-text-mute">{t('QQS, % (shartnoma bo‘yicha; QQS to‘lamaydigan — 0)')}
            <input className="w-[90px] px-2 py-1 text-right text-[13px]" inputMode="decimal" value={qqs} onChange={(e) => setQqs(e.target.value)} /></label>
          {shartnomalar.length > 0 && (
            <label className="flex flex-col gap-1 text-[12px] text-text-mute">{t('Subpudrat shartnomasi (ixtiyoriy)')}
              <select className="max-w-[60vw] px-2 py-1 text-[13px]" value={shartnomaId} onChange={(e) => setShartnomaId(e.target.value)}>
                <option value="">{t('Keyin bog‘layman')}</option>
                {shartnomalar.map((s) => <option key={s.id} value={s.id}>{s.nom}</option>)}
              </select></label>
          )}
          <label className="flex min-w-[220px] flex-1 flex-col gap-1 text-[12px] text-text-mute">{t('Izoh (ixtiyoriy)')}
            <input className="px-2 py-1 text-[13px]" maxLength={1000} value={izoh} onChange={(e) => setIzoh(e.target.value)} /></label>
        </section>
        <div className="sp-pastki">
          <span className="text-[13px] text-text-dim">{yetishmaydi ?? t('{kim} ga {n} ta ish taklif qilinadi.', { kim: tanlanganAloqa?.qarshi_nom ?? '', n: tanlanganlar.length })}</span>
          <span className="flex flex-wrap gap-2"><FaqatBoshqaruv>
            <button type="button" className="fz-btn" disabled={!tayyor || bandTugma} onClick={() => void yubor(true)}>{t('Qoralama saqlash')}</button>
            <button type="button" className="fz-btn fz-btn--primary" disabled={!tayyor || bandTugma} onClick={() => void yubor()}>{bandTugma ? t('Yuborilmoqda…') : t('Taklif yuborish')}</button>
          </FaqatBoshqaruv></span>
        </div>
      </>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 overflow-auto p-4">
      {sarlavha}
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-[13px]">{t('Obyekt')}
          <select ref={tanlovSaqla(oid)} className="max-w-[60vw] px-2 py-1 text-[13px]" value={oid ?? ''} onChange={(e) => { qoralamaRef.current = null; setQs({ bolim: 'ajratish', obyekt: e.target.value }); }}>
            <ObyektOptionlari yordamchi obyektlar={obyektlar} />
          </select>
        </label>
        {d && barchaIshlar.length > 0 && (() => {
          const bandlar = barchaIshlar.filter((q) => bandUlush(q, band) > 0).length;
          return <span className="text-[13px] text-text-dim">{t('{a} ta ishdan {b} tasi subpudratga berilgan.', { a: barchaIshlar.length, b: bandlar })}</span>;
        })()}
      </div>

      {tana()}
    </div>
  );
}
