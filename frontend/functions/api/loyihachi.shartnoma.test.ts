/**
 * Shlyuz chaqiradigan har bir RPC ning argument NOMLARI migratsiyalardagi oxirgi imzo bilan solishtiriladi:
 * faqat mock da ishlaydigan ekran o'tmaydi. Sintetik qiymatlar.
 */
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CHIQAR_BUYURTMACHIGA, CHIQAR_TOGRIDAN, OQISH, YOZISH, oqishYuki, yozishYuki } from './loyihachi';
import { oqishYuki as tomonYuki } from './tomon';

const PAPKA = join(__dirname, '..', '..', '..', 'supabase', 'migrations');
const sqllar = readdirSync(PAPKA).filter((n) => n.endsWith('.sql') && !/\.(rollback|acceptance)\.sql$/.test(n)).sort()
  .map((n) => readFileSync(join(PAPKA, n), 'utf8'));

type Param = { nom: string; majburiy: boolean };
function imzo(rpc: string): Param[] {
  const re = new RegExp(`create\\s+(?:or\\s+replace\\s+)?function\\s+(?:public\\.)?${rpc}\\s*\\(`, 'gi');
  let oxirgi: Param[] | null = null;
  for (const s of sqllar) {
    re.lastIndex = 0;
    for (let m = re.exec(s); m; m = re.exec(s)) {
      let chuqurlik = 1; let i = re.lastIndex; const bolaklar: string[] = []; let bosh = i;
      for (; i < s.length && chuqurlik > 0; i++) {
        if (s[i] === '(') chuqurlik++;
        else if (s[i] === ')') chuqurlik--;
        else if (s[i] === ',' && chuqurlik === 1) { bolaklar.push(s.slice(bosh, i)); bosh = i + 1; }
      }
      bolaklar.push(s.slice(bosh, i - 1));
      oxirgi = bolaklar.map((b) => b.replace(/--[^\n]*/g, '').trim()).filter(Boolean)
        .map((b) => ({ nom: b.split(/\s+/)[0].toLowerCase(), majburiy: !/\sdefault\s|:=|\s=\s/i.test(b) }));
    }
  }
  if (!oxirgi) throw new Error(`${rpc}: migratsiyalarda topilmadi`);
  return oxirgi;
}

function tekshir(rpc: string, yuk: Record<string, unknown>) {
  const p = imzo(rpc);
  const kalitlar = ['p_actor_id', ...Object.keys(yuk)];
  expect(kalitlar.filter((k) => !p.some((x) => x.nom === k)), `${rpc}: imzoda yo'q argument`).toEqual([]);
  expect(p.filter((x) => x.majburiy && !kalitlar.includes(x.nom)).map((x) => x.nom), `${rpc}: majburiy argument yuborilmadi`).toEqual([]);
}

const SORASH = new URLSearchParams({ kompaniya_id: '1', obyekt_id: '2', revizya_id: '3', toplam_id: '4', akt_id: '5', aloqa_id: '6', yonalish: 'kelgan' });
const TANA = {
  kompaniya_id: 1, aloqa_id: 2, obyekt_id: 3, bosqich: 'RD', marka: 'КЖ', varaq: '1', toplam_id: 4, document_id: 5, revizya_id: 6, tur: 'qoshimcha', nom: 'Sinov ishi',
  aloqa_idlar: [2], taqdim_id: 7, qaror: 'rad', revizya: 0, qator_id: 8, harakat: 'qosh', taklif_id: 9, hujjat: { sxema: 'chizma-olchov-v1' }, bolimlar: ['Sinov bo‘limi'],
};

describe('loyihachi shlyuzi argumentlari SQL imzolariga mos', () => {
  it.each(Object.entries(OQISH))('o‘qish %s -> %s', (bolim, rpc) => {
    const yuk = oqishYuki(bolim, SORASH);
    if (typeof yuk === 'string') throw new Error(yuk);
    tekshir(rpc, yuk);
  });
  it.each(Object.entries(YOZISH))('yozish %s -> %s', (amal, rpc) => {
    const yuk = yozishYuki(amal, amal === 'taklif_pto' ? { ...TANA, qaror: 'ozgarishga' } : TANA);
    if (typeof yuk === 'string') throw new Error(yuk);
    tekshir(rpc, yuk);
  });
  it('buyurtmachiga va to‘g‘ridan chiqarish', () => {
    const yuk = yozishYuki('chiqar', { ...TANA, buyurtmachi_aloqa_id: 10 });
    if (typeof yuk === 'string') throw new Error(yuk);
    tekshir(CHIQAR_BUYURTMACHIGA, yuk);
    const t = yozishYuki('chiqar', { ...TANA, togridan: true });
    if (typeof t === 'string') throw new Error(t);
    tekshir(CHIQAR_TOGRIDAN, t);
  });
  it.each([['taqdimlar', 't2_tomon_taqdimlar_v1'], ['izohlar', 't2_izohlar_v1']])('buyurtmachi uyi ishlatadigan tomon bo‘limi: %s -> %s', (bolim, rpc) => {
    const yuk = tomonYuki(bolim, SORASH);
    if (typeof yuk === 'string') throw new Error(yuk);
    tekshir(rpc, yuk);
  });
});
