import { describe, expect, it } from 'vitest';
import { PLATFORMA_KATAKLAR, buyurtmachiGc, gcSub, okManba, platformaQatorlar, xatoManba, YUKLANMOQDA, type Manba } from './zanjir';
import type { DebitorQator } from '../qarzdorlik/debitor';
import type { QarzShartnoma } from '../../api/t2-qarzdorlik';
import type { SubAktQisqa, SubTopshiriq } from '../../api/t2-sub';
import type { SummaPaket } from '../summa-paket';

const deb = (p: Partial<DebitorQator>): DebitorQator => ({
  shartnoma_id: 1, raqam: 'S-1', nom: null, yonalish: 'debitor', kontragent: 'TEST BUYURTMACHI', shartnoma_summa: 1000, f3_sotuv: 600, tolangan: 200,
  f2_nakrutkasiz: 500, qarz: 400, oxirgi_tolov_sana: null, obyektlar: [{ id: 7, nom: 'O-7' }], ...p,
});
const q = (r: ReturnType<typeof buyurtmachiGc>, k: string) => r.find((x) => x.kalit === k)!.katak;
const kesim0 = { obyektId: null, shartnomaId: null };
const xabarOk: Manba<never[]> = okManba([]);

describe('buyurtmachiGc', () => {
  it('qiymatlar daraja bilan; null — noma‘lum (0 emas)', () => {
    const r = buyurtmachiGc({ debitor: okManba([deb({}), deb({ shartnoma_id: 2, tolangan: null, qarz: null })]), kesim: kesim0, f2Paket: null, xabarlar: xabarOk });
    expect(q(r, 'f3')).toEqual({ holat: 'qiymat', qiymat: 1200 });
    expect(q(r, 'tolangan')).toEqual({ holat: 'qiymat', qiymat: 200 });
    expect(r.find((x) => x.kalit === 'f2_ustamasiz')!.daraja).toBe('ustamasiz');
    expect(r.find((x) => x.kalit === 'f2_ustamali')!.daraja).toBe('ustamali');
    expect(r.find((x) => x.kalit === 'f3')!.daraja).toBe('qqs_bilan');
    const hammasiNull = buyurtmachiGc({ debitor: okManba([deb({ tolangan: null, qarz: null })]), kesim: kesim0, f2Paket: null, xabarlar: xabarOk });
    expect(q(hammasiNull, 'tolangan').holat).toBe('nomalum');
    expect(q(hammasiNull, 'qarz').holat).toBe('nomalum');
  });
  it('RPC 0 qaytarsa ham ruxsat yo‘q bo‘lsa «ko‘rinmaydi»', () => {
    const r = buyurtmachiGc({ debitor: xatoManba('PERMISSION_DENIED'), kesim: kesim0, f2Paket: null, xabarlar: xatoManba('RUXSAT_YOQ') });
    for (const k of ['f2_ustamasiz', 'f3', 'tolangan', 'qarz', 'xabar_soni', 'xabar_summa']) expect(q(r, k).holat).toBe('korinmaydi');
    expect(xatoManba('Tarmoq xatosi').holat).toBe('xato');
    expect(q(buyurtmachiGc({ debitor: xatoManba('Tarmoq xatosi'), kesim: kesim0, f2Paket: null, xabarlar: YUKLANMOQDA }), 'qarz').holat).toBe('nomalum');
  });
  it('F2 ustamali faqat obyekt kesimida; shartnoma kesimida manba bermaydi', () => {
    const paket = okManba({ ustamali: 900, ustamasiz: 800, qqs_bilan: 1000, qqs: 100 } as SummaPaket);
    expect(q(buyurtmachiGc({ debitor: okManba([deb({})]), kesim: kesim0, f2Paket: null, xabarlar: xabarOk }), 'f2_ustamali')).toEqual({ holat: 'nomalum', sabab: 'obyekt_tanlang' });
    expect(q(buyurtmachiGc({ debitor: okManba([deb({})]), kesim: { obyektId: 7, shartnomaId: null }, f2Paket: paket, xabarlar: xabarOk }), 'f2_ustamali')).toEqual({ holat: 'qiymat', qiymat: 900 });
    expect(q(buyurtmachiGc({ debitor: okManba([deb({})]), kesim: { obyektId: 7, shartnomaId: 1 }, f2Paket: paket, xabarlar: xabarOk }), 'f2_ustamali')).toEqual({ holat: 'nomalum', sabab: 'shartnoma_kesim_yoq' });
    expect(q(buyurtmachiGc({ debitor: okManba([deb({})]), kesim: { obyektId: 7, shartnomaId: null }, f2Paket: xatoManba('GRANT_YOQ'), xabarlar: xabarOk }), 'f2_ustamali').holat).toBe('korinmaydi');
  });
  it('xabari kutilayotgan to‘lov: faqat holat=xabar, obyekt bo‘yicha', () => {
    const x = (id: number, obyekt_id: number, summa: number, holat: string) => ({ id, obyekt_id, summa, holat }) as never;
    const r = buyurtmachiGc({ debitor: okManba([deb({})]), kesim: { obyektId: 7, shartnomaId: null }, f2Paket: null, xabarlar: okManba([x(1, 7, 100, 'xabar'), x(2, 7, 50, 'tasdiqlangan'), x(3, 8, 70, 'xabar')]) });
    expect(q(r, 'xabar_soni')).toEqual({ holat: 'qiymat', qiymat: 1 });
    expect(q(r, 'xabar_summa')).toEqual({ holat: 'qiymat', qiymat: 100 });
  });
});

const top = (p: Partial<SubTopshiriq>): SubTopshiriq => ({ id: 1, hajm: 10, narx: 5, qabul_hajm: 4, ...p }) as SubTopshiriq;
const akt = (p: Partial<SubAktQisqa>): SubAktQisqa => ({ id: 1, obyekt_id: 7, holat: 'qabul', jami_qqs_siz: 300, ...p }) as SubAktQisqa;
const kr = (p: Partial<QarzShartnoma>): QarzShartnoma => ({ shartnoma_id: 9, turi: 'subpudrat', obyektlar: [{ id: 7, nom: 'O-7' }], qarz: 70, tolangan: 30, ...p }) as QarzShartnoma;
const sk = (r: ReturnType<typeof gcSub>, k: string) => r.find((x) => x.kalit === k)!.katak;

describe('gcSub', () => {
  it('topshirilgan va qabul qilingan aktlar (QQS siz), kreditor qarz va to‘langan', () => {
    const r = gcSub({ topshiriqlar: okManba([top({}), top({ id: 2, hajm: 2, narx: 10, qabul_hajm: 0 })]), aktlar: okManba([akt({}), akt({ id: 2, holat: 'yuborilgan' as never })]), kreditor: okManba([kr({}), kr({ shartnoma_id: 10, turi: 'postavshik', qarz: 999 })]), kesim: { obyektId: 7, shartnomaId: null } });
    expect(sk(r, 'sub_topshirilgan')).toEqual({ holat: 'qiymat', qiymat: 70 });
    expect(sk(r, 'sub_topshirilgan_qabul')).toEqual({ holat: 'qiymat', qiymat: 20 });
    expect(sk(r, 'sub_qabul_akt_soni')).toEqual({ holat: 'qiymat', qiymat: 1 });
    expect(sk(r, 'sub_qabul_akt_summa')).toEqual({ holat: 'qiymat', qiymat: 300 });
    expect(sk(r, 'sub_kreditor_qarz')).toEqual({ holat: 'qiymat', qiymat: 70 });
    expect(sk(r, 'sub_tolangan')).toEqual({ holat: 'qiymat', qiymat: 30 });
    expect(r.find((x) => x.kalit === 'sub_topshirilgan')!.daraja).toBe('qqs_siz');
    expect(r.find((x) => x.kalit === 'sub_kreditor_qarz')!.daraja).toBe('qqs_bilan');
  });
  it('narxsiz qator yoki null qarz — noma‘lum; obyektsiz topshirilgan hisoblanmaydi', () => {
    const r = gcSub({ topshiriqlar: okManba([top({ narx: null })]), aktlar: okManba([akt({ jami_qqs_siz: null })]), kreditor: okManba([kr({ qarz: null, tolangan: null })]), kesim: { obyektId: 7, shartnomaId: null } });
    for (const k of ['sub_topshirilgan', 'sub_qabul_akt_summa', 'sub_kreditor_qarz', 'sub_tolangan']) expect(sk(r, k).holat).toBe('nomalum');
    expect(sk(gcSub({ topshiriqlar: null, aktlar: okManba([]), kreditor: okManba([]), kesim: kesim0 }), 'sub_topshirilgan')).toEqual({ holat: 'nomalum', sabab: 'obyekt_tanlang' });
  });
  it('ruxsat yo‘q — ko‘rinmaydi', () => {
    const r = gcSub({ topshiriqlar: xatoManba('GRANT'), aktlar: xatoManba('PERMISSION_DENIED'), kreditor: xatoManba('403'), kesim: { obyektId: 7, shartnomaId: null } });
    for (const x of r) expect(x.katak.holat).toBe('korinmaydi');
  });
});

describe('Platforma kutilmoqda', () => {
  it('faqat manbasi yo‘q ikki katak qoldi (ushlanma, avans zachoti, akt to‘lovi — shart.ts), raqamsiz', () => {
    const p = platformaQatorlar();
    expect([...PLATFORMA_KATAKLAR]).toEqual(['sub_brigada', 'sub_esf']);
    expect(p.map((x) => x.kalit)).toEqual([...PLATFORMA_KATAKLAR]);
    for (const x of p) { expect(x.katak).toEqual({ holat: 'platforma' }); expect('qiymat' in x.katak).toBe(false); }
  });
});
