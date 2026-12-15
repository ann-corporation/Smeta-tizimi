#!/usr/bin/env node
// Postlarni @qurai_uz uchun EGASINING shaxsiy chatiga QORALAMA qilib yuboradi (POST /api/telegram/kanal, amal post_taklif).
// Hech narsani o'zi chiqarmaydi: egasi Telegramda [Chiqarish] ni bosadi. Standart - DRY-RUN (hech narsa yuborilmaydi).
//
//   node ops/qollanma/yubor.mjs                       dry-run: nima yuborilishini chop etadi
//   node ops/qollanma/yubor.mjs --faqat f2,aosr       faqat shu slug lar
//   node ops/qollanma/yubor.mjs --mundarija           Mundarija matnini (havolalar.json dan) chiqaradi/yuboradi
//   ... --yubor                                       HAQIQATAN yuboradi (QURAI_COOKIE = superadmin sessiya cookie si kerak)
//   ... --chat kanal|guruh|ikkalasi                   qaysi chatga (standart kanal; ikkalasi = har post ikkala chatga)
//   ... --ru                                        har post uchun RU matnni alohida matn qoralamasi sifatida ham yuboradi
//
// Auth: scripts/tg-kanal.mjs kabi - cookie FAQAT muhitdan (QURAI_COOKIE), hech qachon chop etilmaydi. QURAI_URL - standart https://qurai.uz.
// Media: https://qurai.uz/qollanma/<fayl> (frontend/public/qollanma/ deploy qilingan bo'lishi shart; --yubor HEAD bilan tekshiradi).
// post_taklif bitta rasm YOKI bitta video qabul qiladi (album yo'q): video bor bo'lsa video, aks holda rasm. Qolgan suratlar - qo'llanma sahifasida.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { PAPKA, sozlama, baza } from './lib.mjs';
import { hammasi, tekshir, mavjud, MAX_MUNDARIJA } from './postlar.mjs';

const arg = process.argv.slice(2);
const bor = (n) => arg.includes('--' + n);
const qiymat = (n) => { const i = arg.indexOf('--' + n); return i >= 0 ? arg[i + 1] : undefined; };
const haqiqiy = bor('yubor');
const cfg = sozlama();
const B = baza(cfg);
// --chat kanal (@qurai_uz, standart) | guruh (bot guruhi, TG_GURUH) | ikkalasi (har post ikkala chatga alohida qoralama)
const CHAT_ARG = qiymat('chat') || 'kanal';
if (!['kanal', 'guruh', 'ikkalasi'].includes(CHAT_ARG)) { console.error('--chat: kanal | guruh | ikkalasi'); process.exit(1); }
const CHATLAR = CHAT_ARG === 'ikkalasi' ? ['kanal', 'guruh'] : [CHAT_ARG];
let CHAT = CHATLAR[0];
const kut = (ms) => new Promise((r) => setTimeout(r, ms));

const posts = hammasi();
const xato = tekshir(posts, cfg);
if (xato.length) { console.error('Post tekshiruvi xato:\n' + xato.map((x) => ' - ' + x).join('\n')); process.exit(1); }

function mundarijaMatni() {
  const m = posts.find((p) => p.slug === 'mundarija');
  let id = {};
  const f = join(PAPKA, 'havolalar.json');
  if (existsSync(f)) id = JSON.parse(readFileSync(f, 'utf8'));
  const qatorlar = posts.filter((p) => p.slug !== 'mundarija').map((p, i) => {
    const havola = id[p.slug] ? `https://t.me/qurai_uz/${id[p.slug]}` : p.sahifa;
    return `${i + 1}. ${p.sarlavha || p.slug} - ${havola}`;
  });
  const matn = m.uz.replace('{{royxat}}', qatorlar.join('\n'));
  if (matn.length > MAX_MUNDARIJA) throw new Error(`Mundarija ${matn.length} belgi (> ${MAX_MUNDARIJA})`);
  return matn;
}

function yuk(p) {
  if (p.slug === 'mundarija') return { amal: 'post_taklif', chat: CHAT, matn: mundarijaMatni(), tarmoqlar: ['telegram'] };
  const video = p.video && mavjud(p.video) ? p.video : null;
  const rasm = !video && p.rasm && mavjud(p.rasm) ? p.rasm : null;
  const y = { amal: 'post_taklif', chat: CHAT, matn: p.uz, tarmoqlar: ['telegram'] };
  if (video) y.video = `${B}/qollanma/${video}`; else if (rasm) y.rasm = `${B}/qollanma/${rasm}`;
  return y;
}

async function yubor(y) {
  const cookie = process.env.QURAI_COOKIE;
  const r = await fetch(B + '/api/telegram/kanal', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: B, Cookie: cookie }, body: JSON.stringify(y) });
  return { status: r.status, javob: await r.json().catch(() => ({})) };
}

let royxat = posts;
if (bor('mundarija')) royxat = posts.filter((p) => p.slug === 'mundarija');
else if (qiymat('faqat')) { const s = new Set(qiymat('faqat').split(',')); royxat = posts.filter((p) => s.has(p.slug)); }
else royxat = posts;   // tartib: E'lon (-1), Mundarija (0), keyin modul postlari

if (haqiqiy && !process.env.QURAI_COOKIE) { console.error('QURAI_COOKIE (superadmin sessiya cookie si) kerak.'); process.exit(2); }
console.log(haqiqiy ? 'HAQIQIY yuborish (qoralama egasiga; chiqarmaydi)' : 'DRY-RUN (hech narsa yuborilmaydi; --yubor bilan yuboring)', '->', B, 'chat:', CHATLAR.join('+'), '\n');

let n = 0, kamMedia = 0;
for (const p of royxat) {
  CHAT = CHATLAR[0];
  const y0 = yuk(p);
  const media = y0.video ? 'video' : y0.rasm ? 'rasm' : 'MEDIA YO\'Q (matn xolos)';
  if (!y0.video && !y0.rasm && p.slug !== 'mundarija') kamMedia++;
  console.log(`#${p.tartib} ${p.slug}: ${media}${y0.video || y0.rasm ? ' ' + (y0.video || y0.rasm) : ''}, matn ${y0.matn.length} belgi${CHATLAR.length > 1 ? `, chat: ${CHATLAR.join('+')}` : ''}`);
  if (!haqiqiy) { if (bor('korsat')) console.log(y0.matn + '\n'); if (bor('ru') && p.ru) console.log('   RU:', p.ru.length, 'belgi'); continue; }
  for (const c of CHATLAR) {
    CHAT = c; const y = yuk(p);
    const m = y.video || y.rasm;
    if (m) { const h = await fetch(m, { method: 'HEAD' }); if (!h.ok) { console.error(`  XATO: media ${m} -> HTTP ${h.status}. Avval frontend/public/qollanma/ ni deploy qiling. To'xtadi.`); process.exit(1); } }
    const r = await yubor(y);
    console.log(`   [${c}] ->`, r.status, r.javob.ok ? 'qoralama egasiga yuborildi' : JSON.stringify(r.javob));
    if (!r.javob.ok) process.exit(1);
    if (bor('ru') && p.ru) {
      const q = await yubor({ amal: 'post_taklif', chat: c, matn: p.ru, tarmoqlar: ['telegram'] });
      console.log(`   [${c}] RU ->`, q.status, q.javob.ok ? 'ok' : JSON.stringify(q.javob));
    }
    n++; await kut(2000);   // Telegram/Worker chegarasi uchun bittadan
  }
}
console.log(`\n${haqiqiy ? n + ' qoralama yuborildi. Telegramda har birini [Chiqarish] bilan tasdiqlang.' : royxat.length + ' post ko\'rib chiqildi.'}${kamMedia ? ` Media yo'q: ${kamMedia} (avval suratlar.mjs).` : ''}`);
