import { describe, expect, it } from 'vitest';
import type { AosrCoverage } from '../api/t2-aosr';
import type { ObyektImzochi } from '../api/obyekt-imzochi';
import { keyingiIshNomi, komissiyaToldir, qoralamaGuruhdan, qoralamaYetishmaydi, type QatorMeta } from './ijro-tayyorla';
import { obyektMatni } from './aosr-export';

const y = (rol: ObyektImzochi['rol'], fio: string | null): ObyektImzochi => ({
  rol, qatlamlar: { razdel: null, obyekt: null, loyiha: null }, yozish: { razdel: true, obyekt: true, loyiha: true },
  effektiv: fio ? { daraja: 'obyekt', razdel_id: null, tashkilot: 'Sinov MChJ', lavozim: 'Muhandis', fio, manba: 'kiritilgan', tomon_kompaniya_id: null, yangilangan_at: null } : null,
});
const meta: QatorMeta[] = [
  { id: 1, ota_id: null, tartib: 1, tur: 'rz', nom: 'Razdel' },
  { id: 11, ota_id: 1, tartib: 1, tur: 'bl', nom: 'Ish bir' },
  { id: 12, ota_id: 1, tartib: 2, tur: 'bl', nom: 'Ish ikki' },
  { id: 13, ota_id: 1, tartib: 3, tur: 'bl', nom: 'Ish uch' },
];
const cov = (qator_id: number, nom: string): AosrCoverage => ({
  qator_id, obyekt_id: 1, nom, kod: `K${qator_id}`, birlik: 'm3', kat: 'bl', fakt_hajm: 5, yashirin: true, akt_bor: false,
} as AosrCoverage);

describe('komissiyaToldir', () => {
  it('reestr bo‘lsa — rol bo‘yicha reestr, yetmagan rol oxirgi aktdan, qolgani bo‘sh', () => {
    const sukut = { blank: 'subpudratchisiz' as const, komissiya: [{ rol: 'texnadzor', fio: 'Oxirgi Akt' }, { rol: 'loyihachi', fio: 'Oxirgi Loyiha' }] };
    const r = komissiyaToldir([y('pudratchi', 'Reestr Pudrat'), y('texnadzor', null), y('loyihachi', null)], sukut);
    expect(r.komissiya.find((k) => k.rol === 'smo')?.fio).toBe('Reestr Pudrat');
    expect(r.komissiya.find((k) => k.rol === 'texnadzor')?.fio).toBe('Oxirgi Akt');
  });
  it('reestr yo‘q — oxirgi akt o‘zgarishsiz; u ham yo‘q — bo‘sh rollar', () => {
    const k = [{ rol: 'smo', fio: 'A' }];
    expect(komissiyaToldir(null, { komissiya: k }).komissiya).toEqual(k);
    expect(komissiyaToldir([], undefined).komissiya.every((x) => !x.fio)).toBe(true);
  });
});

describe('keyingiIshNomi', () => {
  it('tanlanganning oxirgisidan keyingi ish (shu razdelda), tanlanganlar chetlab', () => {
    const coverage = [cov(11, 'Ish bir'), cov(12, 'Ish ikki'), cov(13, 'Ish uch')];
    expect(keyingiIshNomi([coverage[0]], coverage, meta)).toBe('Ish ikki');
    expect(keyingiIshNomi([coverage[0], coverage[1]], coverage, meta)).toBe('Ish uch');
    expect(keyingiIshNomi([coverage[2]], coverage, meta)).toBeNull();
  });
});

describe('qoralamaGuruhdan: bugun va yetishmaydi', () => {
  const coverage = [cov(11, 'Ish bir')];
  const g = { nom: 'Razdel', resurslar: [] };
  it('kelajak sanalar bugunga qisqaradi; fakt yo‘q — akt sanasi bugun', () => {
    const a = qoralamaGuruhdan(g, coverage, { raqam: '1', sanalar: { boshlanish: '2099-01-01', tugash: '2099-02-01' }, bugun: '2026-12-19' });
    expect(a.tugash_sana).toBe('2026-12-19');
    expect(a.sana).toBe('2026-12-19');
    const b = qoralamaGuruhdan(g, coverage, { raqam: '2', bugun: '2026-12-19' });
    expect(b.sana).toBe('2026-12-19');
    expect(b.boshlanish_sana).toBeFalsy();
  });
  it('yetishmaydi: faqat noma‘lum maydonlar', () => {
    expect(qoralamaYetishmaydi({
      komissiya: [{ rol: 'smo', fio: 'A' }, { rol: 'texnadzor', fio: '' }], loyiha_tashkiloti: 'X', boshlanish_sana: '2026-01-01', tugash_sana: '2026-01-02',
      keyingi_ishlar: 'Ish', materiallar: 'Beton',
    })).toEqual(['komissiya.texnadzor']);
    expect(qoralamaYetishmaydi({ komissiya: [], loyiha_tashkiloti: '', materiallar: '' })).toEqual(['loyiha_tashkiloti', 'sanalar', 'keyingi_ishlar', 'materiallar']);
  });
});

describe('obyektMatni', () => {
  it('nom + manzil; manzil nomda bo‘lsa takrorlanmaydi; manzil yo‘q — faqat nom', () => {
    expect(obyektMatni({ obyektNomi: 'Maktab', obyektManzil: 'Navoiy sh.' } as never)).toBe('Maktab, Navoiy sh.');
    expect(obyektMatni({ obyektNomi: 'Maktab, Navoiy sh.', obyektManzil: 'Navoiy sh.' } as never)).toBe('Maktab, Navoiy sh.');
    expect(obyektMatni({ obyektNomi: 'Maktab' } as never)).toBe('Maktab');
  });
});
