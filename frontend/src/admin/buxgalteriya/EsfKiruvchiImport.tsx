import { useId, useState, type ChangeEvent } from 'react';
import { t } from '../../i18n/til';
import { kiruvchiEsfTaklif, type KiruvchiEsfTaklif, type Mos } from '../../lib/esf/esf-kiruvchi';
import { ESF_XATO_NOMI } from '../../lib/esf/esf-validator';
import { aslFaylSaqla } from '../../api/t2-asl-fayl';

const FAYL_CHEGARA = 2 * 1024 * 1024;

/**
 * Kiruvchi ESF JSON faylidan xarid hujjatining ESF raqami/sanasini to'ldirish (EsfHolat «ESF kiritish» ichida).
 * Fayl brauzerda o'qiladi; tekshiruvdan o'tgan asl fayl kompaniya arxiviga (R2, aslFaylSaqla) saqlanadi.
 * Summalar faqat solishtiriladi; xarid summasi o'zgarmaydi.
 */
export function EsfKiruvchiImport({ kompaniyaId, xarid, onTaklif }: {
  kompaniyaId: number;
  xarid: { inn: string | null; asos: number | null; nds: number | null };
  onTaklif: (p: { raqam: string | null; sana: string | null }) => void;
}) {
  const id = useId();
  const [fayl, setFayl] = useState<string | null>(null);
  const [taklif, setTaklif] = useState<KiruvchiEsfTaklif | null>(null);
  const [xato, setXato] = useState<{ xabar: string; xatolar: string[] } | null>(null);

  const tanla = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.currentTarget.files?.[0];
    e.currentTarget.value = '';
    setTaklif(null); setXato(null);
    if (!f) return;
    setFayl(f.name);
    if (f.size > FAYL_CHEGARA) { setXato({ xabar: t('Fayl juda katta (2 MB dan oshmasin).'), xatolar: [] }); return; }
    const r = kiruvchiEsfTaklif(await f.text(), xarid);
    if (!r.ok) {
      setXato({ xabar: t(r.xabar), xatolar: [...new Set(r.xatolar.map((x) => `${t(ESF_XATO_NOMI[x.kod])} (${x.joy})`))].slice(0, 8) });
      return;
    }
    setTaklif(r.taklif);
    // Asl hujjat arxivga: xato ishni to'xtatmaydi; bir xil fayl qayta saqlanmaydi (sha256 bo'yicha).
    void aslFaylSaqla(f, { kompaniyaId, turi: 'asl_boshqa' });
    onTaklif({ raqam: r.taklif.raqam, sana: r.taklif.sana });
  };
  const mos = (m: Mos, nom: string) => (
    <li className={m === false ? 'text-danger' : ''}>{nom}: {m == null ? t('solishtirib bo‘lmadi') : m ? t('mos') : t('mos emas')}</li>
  );

  return (
    <div className="space-y-1 text-[12.5px]" data-testid="esf-kiruvchi">
      <label htmlFor={id} className="inline-flex min-h-[44px] cursor-pointer items-center rounded-md border border-border px-3 focus-within:ring-2 focus-within:ring-accent">
        {t('Kiruvchi ESF JSON dan to‘ldirish')}
        <input id={id} type="file" accept=".json,application/json" className="sr-only" onChange={(e) => void tanla(e)} />
      </label>
      <span className="ml-2 text-text-mute">{t('Asl fayl kompaniya arxiviga saqlanadi.')}</span>
      {xato && <div role="alert" className="text-danger"><p className="m-0">{xato.xabar}</p>
        {xato.xatolar.length > 0 && <ul className="m-0 list-disc pl-5">{xato.xatolar.map((x) => <li key={x}>{x}</li>)}</ul>}</div>}
      {taklif && (
        <div role="status">
          <p className="m-0 text-text-mute">{t('Manba: ESF fayli {f}', { f: fayl ?? '' })} · {taklif.sotuvchiNom ?? '—'} · {taklif.sotuvchiStir ?? '—'}</p>
          <ul className="m-0 list-disc pl-5">
            {mos(taklif.stirMos, t('Yetkazuvchi STIR'))}
            {mos(taklif.asosMos, t('Summa QQS siz'))}
            {mos(taklif.qqsMos, t('QQS summasi'))}
          </ul>
        </div>
      )}
    </div>
  );
}
