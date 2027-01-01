/**
 * DavlatObyektPasport.tsx - inspektor (davlat nazorati) ish joyi: obyekt pasporti, ijro hujjatlari to'plami, laboratoriya natijalari,
 * o'zi yozgan predpisaniyalar. Asosan O'QISH. Yagona amal - predpisaniya berish va pudratchi tuzatishini qabul/rad etish: mavjud
 * /admin/murojaatlar sahifasiga chuqur havola (yangi mexanizm yo'q). PUL KO'RSATILMAYDI va olinmaydi (proyeksiya lib/nazorat/davlat-nazorat).
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { bugunToshkent } from '../../lib/aosr-sana';
import { t } from '../../i18n/til';
import { davlatPasportOl, type DavlatPasport } from '../../api/t2-davlat-nazorat';
import { predQator, type HujjatYetishmaydi } from '../../lib/nazorat/davlat-nazorat';

const YETISHMAYDI: Record<HujjatYetishmaydi['kalit'], string> = {
  aosr_kutmoqda: 'АОСР qabul qilinmagan',
  aosr_remark: 'АОСР bo‘yicha ochiq izoh bor',
  lab_yoq: 'АОСР uchun laboratoriya protokoli yo‘q',
  lab_nomos: 'Laboratoriya natijasi mos emas',
  lab_kutilmoqda: 'Laboratoriya natijasi kutilmoqda',
};
const BOLIM_NOMI: Record<string, string> = { obyekt: 'Obyekt', aosr: 'АОСР', lab: 'Laboratoriya', predpisaniya: 'Predpisaniyalar', tashrif: 'Tashriflar' };

/** `nomidan` — obyektni menga buyurtmachi ochgan (vakolat): `aloqaId` buyurtmachi bilan aloqa, predpisaniya ijrochisi esa obyekt egasi (pudratchi). */
export function DavlatPasportKorinish({ p, aloqaId, obyektId, bugun, nomidan = null }: { p: DavlatPasport; aloqaId: number; obyektId: number; bugun: string; nomidan?: string | null }) {
  const ochiq = p.predpisaniyalar.filter((x) => x.holat === 'ochiq' || x.holat === 'bajarildi').map((x) => predQator(x, bugun));
  return (
    <div className="mt-2 space-y-3 rounded border border-border p-3 text-[13px]" data-testid="davlat-pasport">
      {Object.entries(p.xatolar).map(([k, v]) => <p key={k} role="alert" className="fz-note fz-note--warn">{t(BOLIM_NOMI[k] ?? k)}: {v}</p>)}

      <section aria-label={t('Obyekt pasporti')}>
        <h4 className="font-semibold">{t('Obyekt pasporti')}</h4>
        <p>{p.obyekt ? `${p.obyekt.obyekt_nom} · ${p.obyekt.qarshi_nom}` : '—'}</p>
        {nomidan && <p data-testid="pasport-nomidan">{t('{nom} nomidan tekshirasiz. Predpisaniya pudratchiga boradi: {pudratchi}.', { nom: nomidan, pudratchi: p.obyekt?.qarshi_nom || '—' })}</p>}
        <p className="text-xs text-text-dim" data-testid="pasport-ruxsat">{t('Ruxsatnomalar va mas‘ul shaxslar: pudratchi reestri sizga hali ochilmagan (alohida ruxsat resursi kerak).')}</p>
      </section>

      <section aria-label={t('Ijro hujjatlari')}>
        <h4 className="font-semibold">{t('Ijro hujjatlari to‘plami')}</h4>
        {!p.hujjat ? <p className="text-text-dim">—</p> : (
          <>
            <p data-testid="pasport-aosr">{t('АОСР')}: {p.hujjat.aosr.qabul} / {p.hujjat.aosr.soni} {t('qabul qilingan')} · {t('Laboratoriya protokollari')}: {p.hujjat.lab.soni} ({t('mos')} {p.hujjat.lab.mos}, {t('mos emas')} {p.hujjat.lab.mos_emas}, {t('noma‘lum')} {p.hujjat.lab.nomalum})</p>
            {p.hujjat.yetishmaydi.length === 0
              ? <p className="text-ok">{t('Yetishmayotgan hujjat topilmadi')}</p>
              : <ul className="list-disc pl-5" data-testid="pasport-yetishmaydi">{p.hujjat.yetishmaydi.map((y) => <li key={y.kalit}>{t(YETISHMAYDI[y.kalit])}: {y.soni}</li>)}</ul>}
            <p className="text-xs text-text-dim">{t('Ijro jurnallari (umumiy ish jurnali va boshqalar) tizimda reestr emas: bu yerda ko‘rsatilmaydi.')}</p>
          </>
        )}
        <ul className="mt-1 divide-y divide-border">
          {p.lab.map((x) => (
            <li key={x.id} className="flex flex-wrap gap-2 py-1" data-testid="pasport-lab">
              <b>{x.sinov_nom}</b>
              <span className={`fz-chip ${x.natija === 'mos' ? '' : 'fz-chip--warn'}`}>{x.natija === 'mos' ? t('mos') : x.natija === 'mos_emas' ? t('mos emas') : t('noma‘lum')}</span>
              <span className="text-text-dim">{x.protokol_raqam ? `№ ${x.protokol_raqam}` : ''}{x.protokol_sana ? ` · ${x.protokol_sana}` : ''}</span>
            </li>))}
        </ul>
      </section>

      <section aria-label={t('Predpisaniyalar')}>
        <div className="flex flex-wrap items-center gap-2">
          <h4 className="font-semibold">{t('Predpisaniyalar')} ({ochiq.length})</h4>
          <Link className="fz-btn fz-btn--sm fz-btn--primary ml-auto" to={`/admin/murojaatlar?yangi=predpisaniya&aloqa=${aloqaId}&obyekt=${obyektId}`}>{t('Predpisaniya berish')}</Link>
        </div>
        {ochiq.length === 0 && <p className="text-text-dim">{t('Ochiq predpisaniya yo‘q')}</p>}
        <ul className="divide-y divide-border">
          {ochiq.map((q) => (
            <li key={q.id} className="flex flex-wrap items-center gap-2 py-1" data-testid={`pasport-pred-${q.id}`}>
              <b>{q.sarlavha}</b>
              <span className={`fz-chip ${q.muddatHolati === 'otgan' ? 'fz-chip--warn' : ''}`}>{q.muddat ?? t('Muddatsiz')}{q.kechikkanKun > 0 ? ` · ${q.kechikkanKun} ${t('kun kechikkan')}` : ''}</span>
              {q.holat === 'bajarildi' && <span className="fz-chip fz-chip--warn">{t('Pudratchi bajardi: qabul yoki rad qiling')}</span>}
              <Link className="fz-btn fz-btn--sm ml-auto" to={`/admin/murojaatlar?id=${q.id}&yonalish=mendan`}>{q.holat === 'bajarildi' ? t('Qabul qilish yoki rad etish') : t('Ochish')}</Link>
            </li>))}
        </ul>
      </section>

      {p.tashriflar.length > 0 && (
        <section aria-label={t('Tashriflar')}>
          <h4 className="font-semibold">{t('So‘nggi tashriflar')}</h4>
          <ul>{p.tashriflar.map((x) => <li key={x.id}>{x.sana} · {x.ish_turi}{x.natija ? ` · ${x.natija === 'mos' ? t('mos') : t('mos emas')}` : ''}</li>)}</ul>
        </section>)}
    </div>
  );
}

export function DavlatObyektPasport({ kompaniyaId, aloqaId, obyektId, nomidan = null }: { kompaniyaId: number; aloqaId: number; obyektId: number; nomidan?: string | null }) {
  const [p, setP] = useState<DavlatPasport | null>(null);
  useEffect(() => {
    setP(null);
    let tirik = true;
    void davlatPasportOl(kompaniyaId, obyektId).then((x) => { if (tirik) setP(x); });
    return () => { tirik = false; };
  }, [kompaniyaId, obyektId]);
  if (!p) return <div className="skel mt-2 h-24 rounded-xl" aria-label={t('Yuklanmoqda…')} />;
  return <DavlatPasportKorinish p={p} aloqaId={aloqaId} obyektId={obyektId} bugun={bugunToshkent()} nomidan={nomidan} />;
}
