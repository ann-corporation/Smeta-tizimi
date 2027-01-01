/**
 * Texnik nazoratning obyekt ichidagi ish joyi: qator bo'yicha smeta / oldin qabul qilingan / shu akt / qoldiq, dalillar
 * (AOSR, laboratoriya, foto, chizma reviziyasi) va belgilangan qatorlarga predpisaniya. Narx/summa yo'q.
 */
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { nazoratQabulOl, eslatmaYoz, type QabulJavob, type QabulQator } from '../../api/t2-nazorat';
import type { Muhimlik } from '../../api/t2-tomon';
import { yangiOperationId } from '../../api/supabase';
import { bugunToshkent } from '../../lib/aosr-sana';
import { predpisaniyaMatni } from '../../lib/nazorat/predpisaniya-matn';
import { t } from '../../i18n/til';
import { DataTable, Quantity, type Column } from '../../umumiy/ui/tizim';
import { toast } from '../../umumiy/ui/Toast';
import { hujjatYuklabOlishUrl } from '../../api/t2-hujjat-canonical';
import { KorishHavola } from '../../umumiy/koruvchi/useKoruvchi';
import { inp } from '../zakazchik/tomon-yordam';
import { PredpisaniyaBlank } from './PredpisaniyaBlank';

type Props = { kompaniyaId: number; aloqaId: number; obyektId: number; obyektNom: string; beruvchiNom: string | null; ijrochiNom: string | null };

const Fayl = ({ id, nom }: { id: number; nom: string }) => <KorishHavola url={hujjatYuklabOlishUrl(id)} kalit={`doc:${id}`}>{nom}</KorishHavola>;

export function NazoratQabul({ kompaniyaId, aloqaId, obyektId, obyektNom, beruvchiNom, ijrochiNom }: Props) {
  const [data, setData] = useState<QabulJavob | null>(null);
  const [xato, setXato] = useState('');
  const [yangilanmagan, setYangilanmagan] = useState(false);
  const [urinish, setUrinish] = useState(0);
  const [qidiruv, setQidiruv] = useState('');
  const [tanlangan, setTanlangan] = useState<QabulQator[]>([]);
  const [asos, setAsos] = useState('');
  const [chora, setChora] = useState('');
  const [tavsif, setTavsif] = useState('');
  const [muddat, setMuddat] = useState('');
  const [muhimlik, setMuhimlik] = useState<Muhimlik>('yuqori');
  const [band, setBand] = useState(false);
  const [ruxsatSoraldi, setRuxsatSoraldi] = useState(false);
  const operationId = useRef(yangiOperationId());
  const ruxsatOp = useRef(yangiOperationId());

  useEffect(() => {
    let bekor = false;
    setXato(''); setData(null); setYangilanmagan(false); setTanlangan([]);
    void nazoratQabulOl(kompaniyaId, aloqaId, obyektId).then((r) => {
      if (bekor) return;
      if (r.ok) setData(r.natija);
      else if (r.code === 'FUNKSIYA_YOQ') setYangilanmagan(true);
      else setXato(r.error);
    });
    return () => { bekor = true; };
  }, [kompaniyaId, aloqaId, obyektId, urinish]);

  if (yangilanmagan) return <p className="fz-note m-3" data-testid="qabul-yangilanmagan">{t('Qator bo‘yicha qabul ko‘rinishi hali ishga tushmagan: server yangilanishi kutilmoqda.')}</p>;

  const kalit = qidiruv.trim().toLowerCase();
  const qatorlar = (data?.qatorlar ?? []).filter((q) => !kalit || `${q.kod ?? ''} ${q.nom ?? ''} ${q.bolim ?? ''}`.toLowerCase().includes(kalit));
  const kritik = (data?.murojaatlar ?? []).filter((m) => m.muhimlik === 'kritik' && (m.holat === 'ochiq' || m.holat === 'bajarildi'));
  const predlar = (data?.murojaatlar ?? []).filter((m) => m.turi === 'predpisaniya');
  const belgilangan = (q: QabulQator) => tanlangan.some((x) => x.qator_id === q.qator_id);
  const belgila = (q: QabulQator) => setTanlangan((s) => (s.some((x) => x.qator_id === q.qator_id) ? s.filter((x) => x.qator_id !== q.qator_id) : [...s, q]));
  const pozitsiyalar = tanlangan.map((q) => `${q.kod ?? ''} ${q.nom ?? ''}`.trim());
  const matn = predpisaniyaMatni({ asos, chora, pozitsiyalar, tavsif });
  const sarlavha = (tavsif.trim() || chora.trim()).slice(0, 200);

  const faylYoq = <span className="text-text-dim"> · {t('fayli sizga yuborilmagan')}</span>;
  const hajmUstun = (key: 'smeta_hajm' | 'oldingi_hajm' | 'joriy_hajm' | 'qoldiq_hajm', header: string): Column<QabulQator> =>
    ({ key, header, type: 'number', render: (q) => <Quantity value={q[key]} /> });
  const ustunlar: Column<QabulQator>[] = [
    { key: 'nom', header: t('Ish'), primary: true, render: (q) => (
      <label className="flex min-h-[44px] items-start gap-2">
        <input type="checkbox" className="mt-1" checked={belgilangan(q)} onChange={() => belgila(q)} aria-label={`${t('Predpisaniya uchun belgilash')}: ${q.nom ?? ''}`} />
        <span className="min-w-0 break-words">{q.nom}<span className="block text-[11px] text-text-dim">{[q.bolim, q.birlik].filter(Boolean).join(' · ')}</span></span>
      </label>) },
    hajmUstun('smeta_hajm', t('Smeta hajmi')),
    hajmUstun('oldingi_hajm', t('Oldin qabul qilingan')),
    hajmUstun('joriy_hajm', t('Shu akt')),
    hajmUstun('qoldiq_hajm', t('Qoldiq')),
    { key: 'dalil', header: t('Dalil'), render: (q) => (
      <span className="flex flex-col items-start gap-1 text-[12px]">
        {q.aosr_hujjat.map((a) => <Link key={`a${a.taqdim_id}`} className="text-accent underline" to={`/admin/taqdimlar?id=${a.taqdim_id}`}>{a.nom}</Link>)}
        {q.lab.map((p) => {
          const nom = `${t('Lab')} ${p.raqam}: ${p.natija === 'mos' ? t('Mos') : p.natija === 'mos_emas' ? t('Mos emas') : t('Kutilmoqda')}`;
          return <span key={`l${p.protokol_id}`} className={p.natija === 'mos_emas' ? 'text-danger' : ''}>{p.document_id ? <Fayl id={p.document_id} nom={nom} /> : nom}
            {p.document_id ? (p.varaqlar ?? []).slice(1).map((id, i) => <span key={id}> · <Fayl id={id} nom={t('{n}-varaq', { n: i + 2 })} /></span>) : null}</span>;
        })}
        {q.foto.map((id, i) => <Fayl key={`f${id}`} id={id} nom={t('Ilova {n}', { n: i + 1 })} />)}
        {q.chizma.map((c) => <Link key={`c${c.taqdim_id}`} className="text-accent underline" to={`/admin/taqdimlar?id=${c.taqdim_id}`}>{t('Chizma {m}, rev. {r}', { m: `${c.marka}-${c.varaq}`, r: c.revizya })}</Link>)}
        {(q.sxema ?? []).map((s) => {
          const nom = `${t('Ijro sxemasi')} ${s.raqam ? `№ ${s.raqam}` : s.nom}${s.chetda_soni ? ` · ${t('dopuskdan chetda: {n}', { n: s.chetda_soni })}` : ''}`;
          return <span key={`s${s.id}`} className={s.chetda_soni ? 'text-danger' : ''} title={s.nom}>{s.document_id ? <Fayl id={s.document_id} nom={nom} /> : nom}{!s.document_id && s.fayl_bor && faylYoq}</span>;
        })}
        {(q.sertifikat ?? []).map((s) => {
          const nom = `${s.material}: ${s.raqam ? `№ ${s.raqam}${s.sana ? `, ${s.sana.split('-').reverse().join('.')}` : ''}` : t('sifat hujjati raqami yo‘q')}${s.natija === 'izohli' ? ` · ${t('izoh bilan qabul qilingan')}` : ''}`;
          return <span key={`c${s.id}`} className={s.raqam ? '' : 'text-warn'} title={s.bergan ?? undefined}>{s.document_id ? <Fayl id={s.document_id} nom={nom} /> : nom}{!s.document_id && s.fayl_bor && faylYoq}</span>;
        })}
        {!!q.aosr_hujjat.length && q.sxema && !q.sxema.length && <span className="text-text-dim">{t('Ijro sxemasi yo‘q')}</span>}
        {!!q.aosr_hujjat.length && q.sertifikat && !q.sertifikat.length && <span className="text-text-dim">{t('Material sifat hujjati yo‘q')}</span>}
        {!q.aosr_hujjat.length && <span className="text-text-dim">{t('AOSR yo‘q')}</span>}
      </span>) },
  ];

  async function ruxsatSora() {
    setBand(true);
    const r = await eslatmaYoz(kompaniyaId, { aloqaId, turi: 'remark', obyektId, sarlavha: t('Smeta hajmini ko‘rishga ruxsat so‘rayman'), matn: t('Ishni qabul qilish uchun «shartnoma xulosasi» ko‘rish ruxsati kerak.'), operationId: ruxsatOp.current });
    setBand(false);
    if (r.ok) { setRuxsatSoraldi(true); toast(t('So‘rov yuborildi'), 'ok'); } else toast(r.error, 'danger');
  }
  async function yubor() {
    if (sarlavha.length < 3) { toast(t('Kamchilik yoki talab qilinadigan chorani yozing'), 'danger'); return; }
    if (!tanlangan.length) { toast(t('Kamida bitta ish qatorini belgilang'), 'danger'); return; }
    if (!muddat || muddat < bugunToshkent()) { toast(t('Bartaraf etish muddatini belgilang'), 'danger'); return; }
    setBand(true);
    const r = await eslatmaYoz(kompaniyaId, { aloqaId, turi: 'predpisaniya', obyektId, qatorId: tanlangan[0].qator_id, sarlavha, matn, muhimlik, muddat, operationId: operationId.current });
    setBand(false);
    if (!r.ok) { toast(r.error, 'danger'); return; }
    operationId.current = yangiOperationId();
    setAsos(''); setChora(''); setTavsif(''); setMuddat('');
    toast(t('Predpisaniya yuborildi'), 'ok');
    setUrinish((n) => n + 1);
  }

  return (
    <section className="space-y-3 p-3" data-testid="nazorat-qabul" aria-label={t('Ishlarni qabul qilish')}>
      <h2 className="text-[15px] font-semibold">{t('Ishlarni qabul qilish')}</h2>
      {kritik.length > 0 && (
        <p className="fz-note fz-note--warn" data-testid="kritik-ogoh">
          {t('Bu obyektda yopilmagan KRITIK kamchilik bor: {n} ta.', { n: kritik.length })}{' '}
          <Link className="underline" to={`/admin/murojaatlar?id=${kritik[0].id}`}>{kritik[0].sarlavha}</Link>
        </p>
      )}
      {data && !data.ruxsat.smeta && (
        <p className="fz-note" data-testid="smeta-yopiq">{t('Smeta hajmi sizga ochilmagan.')}{' '}
          <button type="button" className="fz-btn fz-btn--sm" disabled={band || ruxsatSoraldi} onClick={() => void ruxsatSora()}>{ruxsatSoraldi ? t('So‘rov yuborildi') : t('Ruxsat so‘rash')}</button></p>
      )}
      {data?.ruxsat.f2 && <p className="text-[12px] text-text-dim">{t('«Oldin» va «Shu akt» — sizga yuborilgan aktlar bo‘yicha.')}</p>}
      {data && data.xulosa.jami > data.qatorlar.length && <p className="text-[12px] text-text-dim">{t('Birinchi {n} ta ish ko‘rsatildi (jami {j}).', { n: data.qatorlar.length, j: data.xulosa.jami })}</p>}
      <input type="search" className={`${inp} block w-full`} aria-label={t('Ish nomi yoki bo‘lim bo‘yicha qidirish')} placeholder={t('Ish nomi yoki bo‘lim bo‘yicha qidirish')} value={qidiruv} onChange={(e) => setQidiruv(e.target.value)} />
      <DataTable label={t('Ishlar')} columns={ustunlar} rows={qatorlar} rowKey={(q) => q.qator_id} loading={!data && !xato} error={xato || null}
        onRetry={() => setUrinish((n) => n + 1)} empty={{ title: t('Ish topilmadi') }} />

      {tanlangan.length > 0 && (
        <div className="space-y-2 rounded-lg border border-warn/50 p-3" data-testid="pred-forma">
          <p className="text-[13px] font-semibold">{t('Predpisaniya: {n} ta ish belgilandi', { n: tanlangan.length })}</p>
          <label className="block text-xs text-text-dim">{t('Asos (norma, chizma yoki shartnoma bandi)')}<input className={`${inp} mt-1 block w-full`} value={asos} onChange={(e) => setAsos(e.target.value)} /></label>
          <label className="block text-xs text-text-dim">{t('Talab qilinadigan chora')}<input className={`${inp} mt-1 block w-full`} value={chora} onChange={(e) => setChora(e.target.value)} /></label>
          <label className="block text-xs text-text-dim">{t('Aniqlangan kamchilik')}<textarea className={`${inp} mt-1 block w-full`} rows={2} value={tavsif} onChange={(e) => setTavsif(e.target.value)} /></label>
          <div className="flex flex-wrap gap-2">
            <label className="text-xs text-text-dim">{t('Muddat')}<input type="date" className={`${inp} mt-1 block`} min={bugunToshkent()} value={muddat} onChange={(e) => setMuddat(e.target.value)} /></label>
            <label className="text-xs text-text-dim">{t('Muhimlik')}
              <select className={`${inp} mt-1 block`} value={muhimlik} onChange={(e) => setMuhimlik(e.target.value as Muhimlik)}>
                <option value="oddiy">{t('Oddiy')}</option><option value="yuqori">{t('Yuqori')}</option><option value="kritik">{t('Kritik')}</option>
              </select></label>
          </div>
          {!muddat && <p className="text-xs text-warn" data-testid="muddat-yoq">{t('Muddat belgilanmagan')}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" className="fz-btn fz-btn--primary" disabled={band} onClick={() => void yubor()}>{t('Predpisaniyani yuborish')}</button>
            <PredpisaniyaBlank malumot={{ raqam: null, sana: bugunToshkent(), obyekt: obyektNom, joy: null, beruvchi: beruvchiNom, ijrochi: ijrochiNom, mazmun: matn, muddat: muddat || null, qoralama: true, namuna: true }} />
          </div>
        </div>
      )}

      {predlar.length > 0 && (
        <ul className="divide-y divide-border" data-testid="obyekt-predpisaniyalar">
          {predlar.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center gap-2 py-2 text-[13px]">
              <Link className="min-w-0 flex-1 break-words hover:text-accent" to={`/admin/murojaatlar?id=${m.id}`}>№ {m.raqam} · {m.sarlavha}</Link>
              <PredpisaniyaBlank malumot={{ raqam: m.raqam, sana: null, obyekt: obyektNom, joy: m.joy, beruvchi: m.meniki ? beruvchiNom : ijrochiNom, ijrochi: m.meniki ? ijrochiNom : beruvchiNom, mazmun: m.sarlavha, muddat: m.muddat, qoralama: m.holat === 'qoralama', namuna: true }} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
