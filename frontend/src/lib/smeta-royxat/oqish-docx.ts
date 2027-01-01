/**
 * Word (.docx) → yadro uchun varaqlar. narx-dalil/docx-matn.ts jadvalni « | » bilan matnga yoyadi (bo'sh va birlashgan
 * kataklar yo'qoladi); ish ro'yxati uchun ustun o'rni kerak, shuning uchun katak darajasida o'qiladi.
 */
import { strFromU8, unzipSync } from 'fflate';
import type { IchkiVaraq } from './oqish-jadval';

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const och = (s: string): string => s.replace(/&(?:#x([\da-f]+)|#(\d+)|(amp|lt|gt|quot|apos));/gi, (_, h?: string, d?: string, e?: string) => (e ? ENT[e.toLowerCase()] : String.fromCodePoint(h ? parseInt(h, 16) : Number(d))));
const MAX_XML = 60 * 1024 * 1024;

type Jadval = { rows: string[][]; qator: string[] | null; katak: { par: string[]; eni: number; davom: boolean } | null; /** ustun → birlashgan katak boshlangan qator */ bosh: Map<number, number>; birlashgan: Set<string> };

/** Hujjat tartibida: jadvallar va ular orasidagi paragraflar (satrlar). Qator raqami — hujjatdagi umumiy tartib. */
export function docxXmlVaraqlari(xml0: string): IchkiVaraq[] {
  const xml = xml0.replace(/<mc:Fallback\b[\s\S]*?<\/mc:Fallback>/g, '');
  const out: IchkiVaraq[] = []; const stek: Jadval[] = [];
  // Sondan keyingi ustki raqam («120» + izoh ¹) songa yopishmaydi; «м²» dagi 2 harfdan keyin, o'zgarmaydi.
  let par = ''; let matnda = false; let ustki = false; let n = 0;
  const parYop = () => {
    const t = par.split('\n').map(s => s.trim()).filter(Boolean); par = '';
    const j = stek.at(-1);
    if (j) { if (j.katak) j.katak.par.push(...t); return; }
    for (const s of t) {
      let v = out.at(-1);
      if (!v?.satrlar) { v = { rows: [], raqamlar: [], satrlar: true, davom: out.length > 0 }; out.push(v); }
      v.rows.push([s]); v.raqamlar!.push(++n);
    }
  };
  for (const m of xml.matchAll(/<(\/?)w:(tbl|tr|tc|p|t|tab|br|cr|noBreakHyphen|gridSpan|gridBefore|vMerge|strike|dstrike|r|vertAlign)(?=[\s/>])([^>]*)>|([^<]+)|<[^>]+>/g)) {
    if (m[4] != null) { if (matnda) { const s = och(m[4]).replace(/\n/g, ' '); par += ustki && /\d\s*$/.test(par) ? s.replace(/\d/g, d => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)]) : s; } continue; }
    if (!m[2]) continue;
    const yop = m[1] === '/'; const ozi = m[3].endsWith('/'); const j = stek.at(-1);
    const son = () => Math.min(64, Number(/w:val="(\d+)"/.exec(m[3])?.[1] ?? 1));
    switch (m[2]) {
      case 'r': ustki = false; break;
      case 'vertAlign': ustki = /w:val="superscript"/.test(m[3]); break;
      case 't': matnda = !yop && !ozi; break;
      case 'tab': if (!yop && ozi && /^\s*\/?$/.test(m[3])) par += j ? ' ' : '\t'; break;
      case 'br': case 'cr': par += '\n'; break;
      case 'noBreakHyphen': par += '-'; break;
      case 'p': if (yop) parYop(); break;
      case 'gridSpan': if (j?.katak) j.katak.eni = son(); break;
      // `w:val` siz vMerge — yuqoridagi katakning davomi.
      case 'vMerge': if (j?.katak) j.katak.davom = !/w:val="restart"/.test(m[3]); break;
      case 'strike': case 'dstrike': if (j?.katak && j.qator && !/w:val="(?:0|false|none)"/.test(m[3])) j.birlashgan.add(`${j.rows.length}:${j.qator.length}:chizilgan`); break;
      case 'gridBefore': if (j?.qator) j.qator.push(...Array<string>(son()).fill('')); break;
      case 'tc':
        if (!j) break;
        if (!yop) j.katak = { par: [], eni: 1, davom: false };
        else if (j.katak && j.qator) {
          const c = j.qator.length;
          if (!j.katak.davom) j.bosh.set(c, j.rows.length); else if (j.bosh.has(c)) j.birlashgan.add(`${j.bosh.get(c)}:${c}:${j.rows.length}`);
          j.qator.push(j.katak.par.join('\n'), ...Array<string>(j.katak.eni - 1).fill('')); j.katak = null; }
        break;
      case 'tr': if (!j) break; if (!yop) j.qator = []; else if (j.qator) { j.rows.push(j.qator); j.qator = null; } break;
      case 'tbl':
        if (!yop) stek.push({ rows: [], qator: null, katak: null, bosh: new Map(), birlashgan: new Set() });
        else {
          const t = stek.pop(); const ota = stek.at(-1);
          // Ichki jadval tashqi katak matniga satr bo'lib qo'shiladi.
          if (t && ota?.katak) ota.katak.par.push(...t.rows.map(r => r.filter(Boolean).join(' ')).filter(Boolean));
          else if (t) out.push({ rows: t.rows, raqamlar: t.rows.map(() => ++n), davom: out.length > 0,
            birlashgan: new Set([...t.birlashgan].map(x => x.split(':')).filter(([, c, r]) => r === 'chizilgan' || t.rows[Number(r)].some((x, i) => i !== Number(c) && x.trim())).map(([b, c]) => `${b}:${c}`)) });
        }
        break;
    }
  }
  return out;
}

export function docxVaraqlari(bytes: Uint8Array): IchkiVaraq[] {
  const f = unzipSync(bytes, { filter: x => x.name === 'word/document.xml' && x.originalSize <= MAX_XML })['word/document.xml'];
  if (!f) throw new Error('DOCX_INVALID');
  return docxXmlVaraqlari(strFromU8(f));
}
