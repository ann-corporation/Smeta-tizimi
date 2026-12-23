/**
 * AosrGeneratorSinx — «Akt generator» (Google Sheets) REYESTR bilan sinxron (20270212009400).
 * Fayl (xlsx/csv eksport) -> oldindan ko'rish (dry_run, hech narsa yozilmaydi) -> «Qo'llash».
 * QURAI qiymati ustun: faqat bo'sh sana/PDF to'ldiriladi, farqlar ko'rsatiladi; «Подписано обеими сторонами» -> «Qog'ozda imzolangan».
 */
import { useState } from 'react';
import { ChevronDown, RefreshCw, Upload } from 'lucide-react';
import { reestrFayldan, type GeneratorQator } from '../lib/aosr-generator-reestr';
import { aslFaylSaqla } from '../api/t2-asl-fayl';
import { aosrReestrSinx, type SinxBand, type SinxNatija } from '../api/t2-aosr-sinx';
import { yangiOperationId } from '../api/supabase';
import { toast } from '../umumiy/ui/Toast';
import { t } from '../i18n/til';
import { useObyektNomlari } from '../api/t2-document-control';
import { obyektTaklif } from '../lib/nazorat/obyekt-taklif';

type Props = { kompaniyaId: number; obyektId: number; onTayyor: () => void };

const SABAB: Record<string, string> = {
  KOP_MOS: 'Bir nechta akt mos keladi (seriyani ko‘rsating)', BOSHQA_ACT_ID: 'Akt boshqa generator ID siga bog‘langan', BOSHQA_OBYEKT: 'Bu ID boshqa obyektdagi aktga bog‘langan',
  TAKROR_ACT_ID: 'Faylda ID takrorlangan', SERIYA_YOQ: 'Seriya topilmadi', QATOR_NOTOGRI: 'Qator noto‘g‘ri', ID_YOQ: 'ACT_ID ham, raqam ham yo‘q',
  TASDIQLANGAN: 'Akt tasdiqlangan — o‘zgartirilmaydi', TAQDIMDA: 'Akt buyurtmachiga yuborilgan — o‘zgartirilmaydi',
};
function Royxat({ nom, b, matn }: { nom: string; b: SinxBand[] | undefined; matn: (x: SinxBand) => string }) {
  if (!b?.length) return null;
  return (
    <details className="mt-2">
      <summary className="cursor-pointer text-[12px] font-medium">{nom} ({b.length})</summary>
      <ul className="mt-1 max-h-48 overflow-auto text-[11.5px] text-text-mute">
        {b.map((x, i) => <li key={i}>{bandMatn(x)}{matn(x) ? ` — ${matn(x)}` : ''}</li>)}
      </ul>
    </details>
  );
}
const bandMatn = (b: SinxBand) => [b.raqam ? `№ ${b.raqam}` : null, b.act_id].filter(Boolean).join(' · ');

export function AosrGeneratorSinx({ kompaniyaId, obyektId, onTayyor }: Props) {
  const [ochiq, setOchiq] = useState(false);
  const [qatorlar, setQatorlar] = useState<GeneratorQator[] | null>(null);
  const [natija, setNatija] = useState<SinxNatija | null>(null);
  const [yarat, setYarat] = useState(false);
  const [band, setBand] = useState(false);
  const [op, setOp] = useState<string | null>(null);
  const [faylNomi, setFaylNomi] = useState('');
  /* Fayl nomi boshqa obyektni ko‘rsatsa — «ehtimol» eslatmasi; qo‘llashni foydalanuvchi o‘zi tasdiqlaydi. */
  const nomlar = useObyektNomlari(kompaniyaId, ochiq);
  const taklif = nomlar.data ? obyektTaklif(faylNomi, nomlar.data.obyektlar, nomlar.data.sinonimlar) : [];
  const boshqa = taklif.some((x) => x.obyekt_id === obyektId) ? [] : taklif;

  const korish = async (q: GeneratorQator[], y: boolean) => {
    setBand(true);
    try {
      const r = await aosrReestrSinx(kompaniyaId, obyektId, q, { quruq: true, yarat: y });
      if (!r.ok) toast(t('Sinxron tekshirilmadi: {x}', { x: r.error ?? r.code ?? t('Xato') }), 'danger');
      setNatija(r.ok ? r : null);
      setOp(yangiOperationId());
    } finally { setBand(false); }
  };

  const faylTanla = async (f: File | undefined) => {
    if (!f) return;
    setFaylNomi(f.name);
    void aslFaylSaqla(f, { kompaniyaId, obyektId, turi: 'asl_boshqa' }); // asl fayl R2 ga (egasi qarori)
    const o = await reestrFayldan(f).catch(() => null);
    if (!o || !o.qatorlar.length) { toast(t('Faylda ACT_ID ustunli REYESTR varag‘i topilmadi'), 'danger'); return; }
    if (o.qatorlar.length > 2000) { toast(t('Bir martada 2000 tagacha qator — faylni bo‘lib yuklang'), 'danger'); return; }
    setQatorlar(o.qatorlar);
    await korish(o.qatorlar, yarat);
  };

  const qolla = async () => {
    if (!qatorlar || !natija || band || !op) return;
    setBand(true);
    try {
      const r = await aosrReestrSinx(kompaniyaId, obyektId, qatorlar, { quruq: false, yarat, operationId: op });
      if (!r.ok) { toast(t('Sinxron qo‘llanmadi: {x}', { x: r.error ?? r.code ?? t('Xato') }), 'danger'); return; }
      toast(t('✓ Generator bilan sinxron: {y} ta akt yangilandi, {q} ta qoralama ochildi', { y: r.soni?.yangilanadi ?? 0, q: r.soni?.yaratildi ?? 0 }), 'ok');
      setNatija(r); setQatorlar(null); setOp(null);
      onTayyor();
    } finally { setBand(false); }
  };

  const s = natija?.soni;
  return (
    <section className="rounded-lg border border-border bg-surface-1 p-3">
      <button type="button" className="flex w-full items-center gap-2 text-left text-[13px] font-semibold" onClick={() => setOchiq((v) => !v)} aria-expanded={ochiq}>
        <RefreshCw size={15} /> {t('Akt generator reyestri bilan sinxron')}
        <ChevronDown size={14} className={`ml-auto transition ${ochiq ? 'rotate-180' : ''}`} />
      </button>
      {ochiq && (
        <div className="mt-2 space-y-2">
          <p className="text-[11.5px] text-text-mute">{t('Generator jadvalining REYESTR varag‘ini xlsx yoki csv qilib yuklang. Avval nima o‘zgarishi ko‘rsatiladi; QURAI dagi qiymat ustun, faqat bo‘sh sana va PDF to‘ldiriladi.')}</p>
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-[12px]">
              <Upload size={14} /> {t('REYESTR faylini tanlash')}
              <input type="file" accept=".xlsx,.xls,.csv" className="hidden" disabled={band} onChange={(e) => { void faylTanla(e.target.files?.[0]); e.target.value = ''; }} />
            </label>
            <label className="inline-flex items-center gap-1.5 text-[12px]">
              <input type="checkbox" checked={yarat} disabled={band} onChange={(e) => { setYarat(e.target.checked); if (qatorlar) void korish(qatorlar, e.target.checked); }} />
              {t('QURAI da yo‘q aktlarni qoralama sifatida ochish')}
            </label>
          </div>
          {boshqa.length > 0 && (
            <p role="status" className="fz-note fz-note--warn" data-testid="sinx-obyekt-taklif">
              {t('Bu hujjat ehtimol «{nom}» obyektiga tegishli', { nom: boshqa.map((x) => x.nom).join(', ') })}. {t('Hozir tanlangan obyekt boshqa — qo‘llashdan oldin tekshiring.')}
            </p>
          )}
          {natija && s && (
            <div className="rounded-md bg-surface-2 p-2 text-[12px]">
              <p>{natija.dry_run ? t('Oldindan ko‘rish (hali hech narsa yozilmadi):') : t('Natija:')}{' '}
                {t('{j} qator · bog‘lanadi {b} · yangilanadi {y} · farq {f} · ziddiyat {z} · topilmadi {q} · ochiladi {o}',
                  { j: natija.jami ?? 0, b: s.boglandi, y: s.yangilanadi, f: s.farq, z: s.ziddiyat, q: s.topilmadi, o: s.yaratildi })}</p>
              <Royxat nom={t('Yangilanadi')} b={natija.yangilanadi} matn={(x) => Object.keys(x.ozgarish ?? {}).join(', ')} />
              <Royxat nom={t('Farqlar (QURAI qiymati qoladi)')} b={natija.farqlar} matn={(x) => (x.farq ?? []).map((f) => f.maydon).join(', ')} />
              <Royxat nom={t('Ziddiyatlar (o‘tkazib yuborildi)')} b={natija.ziddiyatlar} matn={(x) => t(SABAB[x.sabab ?? ''] ?? x.sabab ?? '')} />
              <Royxat nom={t('QURAI da topilmadi')} b={natija.topilmadi} matn={(x) => x.ish_nomi ?? ''} />
              <Royxat nom={t('Qoralama ochildi')} b={natija.yaratildi} matn={() => ''} />
              {natija.dry_run && qatorlar && (
                <button type="button" className="mt-2 rounded-md bg-accent px-3 py-1.5 text-[12px] font-medium text-white disabled:opacity-50" disabled={band || !(s.yangilanadi || s.yaratildi)} onClick={() => { void qolla(); }}>
                  {t('Qo‘llash')}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
