// KIRISH TESHIKLARI: ishchi, qorovul, haydovchi, laborant (va yangi kassir, geodezist) kompaniya diski, birovning topshirig'i, shartnoma summasi, oylik va
// qarz hisobotiga YETMASLIGI shart. Asos: nazorat ko'rigining 12 ta topilmasi (12-idora-rollari, 1-7 va 11-12-bandlar). Har teshik R-IDORA-<band> belgisi bilan:
// tuzatish 12-ish (idora) da; tuzalgach belgi olinadi. Har bo'limda «kerakli odam ishlay oladi» tekshiruvi ham bor: eshik ortiqcha yopilsa shu yiqiladi.
import { rolSinovi } from '../lib/rol-sinovi.mjs';

const N = (n, s) => ({ nuqson: `R-IDORA-${n} ${s}` });
const DISK = N(1, "kompaniya diski har rolga tahrir darajasida: _t2_hm_daraja_v1 (20270111000100:197) ro'yxatda yo'q rolga 3 beradi, /api/hujjat-maydoni SCOPED_APIS da yo'q");
const ISH = N(2, "kompaniya topshiriqlari hamma rolga: t2_topshiriqlar_v1 (20261108600000:208) faqat usta/brigadir/haydovchini cheklaydi, «mendan» umuman cheklanmagan");
const ISH_OT = N(2, "t2_topshiriq_otish_v1 birovga atalgan topshiriqni usta/brigadir/haydovchidan boshqa hammaga qabul qildiradi");
const BITIM = N(3, "/api/bitim shartnoma summasini company.read bilan beradi (t2_bitim_ol_v1, 20270212001900:332)");
const PUL = N(4, "pul ruxsati yo'q rolga pul keladi: nomi tanilmagan o'qish faqat document.read so'raydi (permission-policy.ts sukut)");
const OYLIK = N(5, "kadr kartasidagi maosh ustuni (t2_kadr_royxat) faqat document.read bilan ochiq");
const QARZ = N(6, "qarz hisoboti f2.read bilan ochiq (t2_qarz_svod_v1, 20261107200000:14)");
const SHART = N(7, "document.write ning o'zi bilan shartnoma ustidan yoziladi (shartnoma_saqla)");
const ROL = N(11, "a'zo roli faqat eski 8 roldan biriga o'zgaradi (sb-yoz.ts ROL_RUXSAT, t2_membership_command_v3)");
const TEK = N(12, "F-2 tekshiruv havolasida kompaniyaning har faol a'zosi «pto» hisoblanadi (_t2_f2_tekshiruv_rol_v1)");

/** 4-band: hozir qaysi o'qish qaysi rolga summa beradi (qo'lda; tuzalgan juft ro'yxatdan olinadi). */
const H5 = ['laborant', 'sifat', 'omborchi', 'mehnat_muhofaza', 'usta', 'geodezist'];
const OCHIQ = { 'shartnoma liniyasi': H5, 'AI umumiy konteksti': H5, 't2_shartnoma jadvali': H5, "tomon to'lovlari": H5, 't2_obyekt_jami jadvali': H5, "Forma-3 ro'yxati": H5 };

await rolSinovi('kirish teshiklari', async ({ S, G, kim, mumkin, taqiq, teng, rost, qadam, one, sql, rpc, uuid }) => {
  const K = S.K.id, o = S.o, k = (r) => kim('K', r); const boss = k('boss'), pto = k('pto'), prorab = k('prorab');
  const yangi = (l) => (S.idora ? l : []); const bor = (r, qiymat) => JSON.stringify(r.j).includes(String(qiymat));

  // R2 taqlidi: baytlar xotirada; ruxsat, kvota va versiya haqiqiy SQL da
  const r2 = new Map(); G.env.R2_CANONICAL = { put: async (x, v) => { r2.set(x, v); return { key: x }; }, get: async (x) => (r2.has(x) ? { body: r2.get(x), size: 1, arrayBuffer: async () => r2.get(x) } : null), head: async (x) => (r2.has(x) ? { size: 1 } : null), delete: async (x) => { r2.delete(x); } };
  const D = '/api/hujjat-maydoni';
  const yukla = async (w, nom, matn, maydon = {}) => {
    const f = new FormData(); f.set('fayl', new File([matn], nom, { type: 'text/plain' })); f.set('operation_id', uuid()); for (const [a, b] of Object.entries({ kompaniya_id: K, ...maydon })) f.set(a, String(b));
    const r = await G.sorov(new Request('https://qurai.sinov.invalid/api/hujjat-maydoni-yukla', { method: 'POST', headers: { Origin: 'https://qurai.sinov.invalid', Cookie: await G.cookie(w.id) }, body: f })); return { status: r.status, j: await r.json() };
  };
  const royxat = (w) => w.ol(D, { amal: 'royxat' });

  await qadam('1. kompaniya diski', async () => {
    const F2 = mumkin('PTO F-2 faylini diskka yuklaydi', await yukla(pto, 'F2-noyabr.txt', 'F-2 noyabr')).fayl_id;
    mumkin('buxgalter oylik vedomostini yuklaydi', await yukla(k('bugalter'), 'Oylik-vedomost.txt', 'maosh'));
    rost("boss ikkala faylni ko'radi", bor(await royxat(boss), 'F2-noyabr') && bor(await royxat(boss), 'Oylik-vedomost'), 'fayl yo\'q');
    // Kerakli odamlar: eshik yopilgach ham ishlashi shart
    for (const r of ['prorab', 'usta', 'omborchi']) {
      const id = mumkin(`${r} o'z faylini yuklaydi`, await yukla(k(r), `${r}-foto.txt`, `${r} surati`)).fayl_id;
      mumkin(`${r} o'z faylining yangi versiyasini qo'yadi`, await yukla(k(r), `${r}-foto.txt`, `${r} surati 2`, { fayl_id: id }));
    }
    for (const r of ['prorab', 'pto']) mumkin(`${r} disk ro'yxatini ochadi`, await royxat(k(r)));
    mumkin('PTO faylni nomlaydi', await pto.yubor(D, { amal: 'fayl', op: 'nomla', fayl_id: F2, nom: 'F2-noyabr-1.txt' }));
    taqiq("kuzatuvchi faylni savatga tashlamaydi", await k('kuzatuvchi').yubor(D, { amal: 'fayl', op: 'savat', fayl_id: F2 }));
    taqiq('begona kompaniya ko\'rmaydi', await kim('X', 'boss').ol(D, { amal: 'versiyalar', fayl_id: F2 }));
    // document.read yo'q: ro'yxat, versiya, yuklash, tahrir — hech biri
    for (const r of ['qorovul', 'ishchi', 'haydovchi', 'sotuvchi', ...yangi(['kassir'])]) {
      const w = k(r); const l = await royxat(w); rost(`${r}: disk ro'yxatida F-2 va oylik vedomosti ko'rinmaydi`, !bor(l, 'F2-noyabr') && !bor(l, 'Oylik-vedomost'), l, DISK);
      const v = await w.ol(D, { amal: 'versiyalar', fayl_id: F2 }); taqiq(`${r}: F-2 fayli versiyalari`, v, DISK);
      const q = await w.ol(D, { amal: 'qidir', q: 'vedomost' }); rost(`${r}: qidiruvda oylik vedomosti chiqmaydi`, !bor(q, 'Oylik-vedomost'), q, DISK);
    }
    // document.write yo'q (faqat o'qiydi yoki umuman kirmaydi): birovning faylini o'chirmaydi, nomini o'zgartirmaydi
    for (const r of ['qorovul', 'ishchi', 'haydovchi', 'sotuvchi', 'inspektor', 'sifat', 'dispetcher', ...yangi(['kassir'])]) {
      const w = k(r); taqiq(`${r}: birovning faylini nomlay olmaydi`, await w.yubor(D, { amal: 'fayl', op: 'nomla', fayl_id: F2, nom: `buzildi-${r}.txt` }), DISK);
      taqiq(`${r}: birovning faylini savatga tashlay olmaydi`, await w.yubor(D, { amal: 'fayl', op: 'savat', fayl_id: F2 }), DISK);
      await sql(`update t2_hm_fayl set savatda = null, nom = 'F2-noyabr-1.txt' where id = $1`, [F2]);
    }
    taqiq('qorovul kompaniya diskida papka ochmaydi', await k('qorovul').yubor(D, { amal: 'papka', op: 'yarat', nom: 'Qorovul papkasi' }), DISK);
  });

  await qadam('2. birovning topshirig\'i', async () => {
    const T = '/api/topshiriq'; const ber = async (w, kimga, sarlavha) => (await w.yubor(T, { amal: 'ber', sarlavha, tur: 'ish', ijrochi_foydalanuvchi_id: kimga, obyekt_id: o })).j;
    const otish = (w, t, holat, izoh) => w.yubor(T, { amal: 'otish', topshiriq_id: t.id, kutilgan_versiya: t.versiya, holat, izoh });
    const t0 = mumkin('boss PTO ga topshiriq beradi', { status: 200, j: await ber(boss, S.u.pto, 'MAXFIY: smeta farqini tekshir') });
    rost("PTO o'z topshirig'ini ko'radi", bor(await pto.ol(T, { yonalish: 'menga' }), 'MAXFIY'), 'yo\'q'); rost("boss berganini ko'radi", bor(await boss.ol(T, { yonalish: 'mendan' }), 'MAXFIY'), 'yo\'q');
    for (const r of ['ishchi', 'usta', 'laborant', 'qorovul']) {
      const t = await ber(boss, S.u[r], `${r} ga: joyni tozala`); rost(`${r} o'ziga berilganini ko'radi`, bor(await k(r).ol(T, { yonalish: 'menga' }), `${r} ga: joyni`), 'yo\'q'); mumkin(`${r} o'z topshirig'ini qabul qiladi`, await otish(k(r), t, 'qabul_qilindi'));
    }
    for (const r of ['qorovul', 'ishchi', 'laborant', 'omborchi', 'haydovchi', 'usta', ...yangi(['kassir', 'geodezist'])]) {
      const w = k(r); const cheklangan = ['haydovchi', 'usta'].includes(r); const m = await w.ol(T, { yonalish: 'menga', limit: 100 }); rost(`${r}: PTO ga berilgan topshiriq «menga» da yo'q`, !bor(m, 'MAXFIY'), m, cheklangan ? undefined : ISH);
      const q = await w.ol(T, { yonalish: 'mendan', limit: 100 }); rost(`${r}: boss bergan topshiriq «mendan» da yo'q`, !bor(q, 'MAXFIY'), q, ISH);
      const b = await w.ol(T, { yonalish: 'mendan', bolim: '1', limit: 100 }); rost(`${r}: bo'lim ko'rinishida ham yo'q`, !bor(b, 'MAXFIY'), b, ISH);
      const t = await ber(boss, S.u.pto, `PTO ishi (${r} sinovi)`); const x = await otish(w, t, 'qabul_qilindi');
      rost(`${r}: PTO topshirig'ini uning o'rniga qabul qilmaydi`, x.j.ok === false && (await one('select holat from t2_topshiriq where id = $1', [t.id])).holat === 'berildi', x, cheklangan ? undefined : ISH_OT);
    }
    const t1 = await ber(boss, S.u.pto, 'PTO ishi 2'); taqiq('ishchi topshiriqni bekor qilmaydi (fakt.write)', await otish(k('ishchi'), t1, 'bekor')); mumkin('PTO o\'zinikini qabul qiladi', await otish(pto, t0, 'qabul_qilindi'));
  });

  await qadam('3. bitimdagi shartnoma summasi', async () => {
    const mavjud = await one(`select id::int id from t2_bitim where manba_jadval = 't2_shartnoma' and manba_id = $1`, [S.sh]);
    const id = mavjud?.id ?? (await rpc('t2_bitim_yangi_v1', { p_actor_id: boss.id, p_kompaniya_id: K, p_turi: 'pudrat', p_nom: null, p_qarshi_nom: S.B.nom, p_obyektlar: null, p_shartnoma_id: S.sh, p_kirish_usuli: 'havola', p_operation_id: uuid() })).bitim_id;
    const B = (w) => w.ol('/api/bitim', { bitim_id: id });
    for (const r of ['qorovul', 'ishchi', 'haydovchi', 'usta']) await sql(`insert into t2_obyekt_foydalanuvchi_ruxsat(obyekt_id, foydalanuvchi_id, ruxsat) values ($1, $2, 'read') on conflict do nothing`, [o, S.u[r]]); // dala odami shu obyektga biriktirilgan
    for (const r of ['boss', 'bugalter', 'pto']) { const x = await B(k(r)); teng(`${r} bitim summasini ko'radi`, Number(x.j.bitim?.summa_qqs_siz ?? x.j.natija?.bitim?.summa_qqs_siz), 1000000000); }
    for (const r of ['qorovul', 'ishchi', 'haydovchi', 'laborant', 'omborchi', 'usta', 'sifat', ...yangi(['kassir', 'geodezist'])]) { const x = await B(k(r)); rost(`${r}: bitim summasi kelmaydi`, !bor(x, 1000000000), x, BITIM); }
    taqiq('begona kompaniya bitimni ochmaydi', await B(kim('X', 'boss')));
  });

  await qadam("4. shartnoma, smeta va to'lov summalari", async () => {
    const f3 = await one('select id::int id from t2_forma3 where id = $1', [S.f3]); // buyurtmachi to'lov xabari: 2 345 678
    const tx = await kim('B', 'boss').yubor('/api/tomon', { amal: 'tolov_xabar', obyekt_id: o, forma3_id: f3?.id, summa: 2345678, sana: '2026-12-20', hujjat_raqam: 'PP-7' }); mumkin("buyurtmachi to'lov xabarini beradi", tx);
    const OBJAMI = Number((await one('select jami::float j from t2_obyekt_jami where id = $1', [o])).j); // smeta jami (45 600 000 atrofida, ustamasiz)
    const OQ = [['shartnoma liniyasi', (w) => w.soro('shartnoma_liniya_v1'), 1000000000], ['AI umumiy konteksti', (w) => w.soro('ai_umumiy'), 22560000], ['t2_shartnoma jadvali', (w) => w.jadval('t2_shartnoma', `kompaniya_id=eq.${K}`), 1000000000],
      ['t2_obyekt_jami jadvali', (w) => w.jadval('t2_obyekt_jami', `id=eq.${o}`), OBJAMI], ['Forma-3 ro\'yxati', (w) => w.ol('/api/hujjat-nazorat', { amal: 'forma3-royxat', obyekt_id: o }), 22560000], ["tomon to'lovlari", (w) => w.ol('/api/tomon', { bolim: 'tolovlar', obyekt_id: o }), 2345678]];
    for (const [nom, sor, kutil] of OQ) {
      const b = await sor(boss); const s = kutil;
      rost(`boss: ${nom} summa bilan ochiladi`, bor(b, s), b); if (!bor(b, s)) continue;
      const pt = await sor(pto); rost(`PTO: ${nom} ochiladi`, pt.status === 200 && pt.j.ok !== false, pt);
      for (const r of ['laborant', 'sifat', 'omborchi', 'mehnat_muhofaza', 'usta', 'ishchi', 'qorovul', ...yangi(['kassir', 'geodezist'])]) {
        const x = await sor(k(r)); const sizdi = bor(x, s); rost(`${r}: ${nom} — summa kelmaydi`, !sizdi, x, OCHIQ[nom]?.includes(r) ? (nom === "tomon to'lovlari" ? { ...PUL, yopadi: '20270303180000' } : PUL) : undefined);
      }
    }
  });

  await qadam('5. maosh ustuni', async () => {
    mumkin('boss kadr kartasi (7 654 321)', await boss.yoz('kadr_mustaqil_yarat', { ism_sharif: 'Sinov Maoshli', lavozim: 'usta', oylik_maosh: 7654321 }));
    const J = (w) => w.jadval('t2_kadr_royxat', `kompaniya_id=eq.${K}`);
    for (const r of ['boss', 'bugalter']) rost(`${r} maoshni ko'radi`, bor(await J(k(r)), 7654321), await J(k(r)));
    for (const r of ['laborant', 'sifat', 'usta', 'omborchi', 'inspektor', 'kuzatuvchi', 'mehnat_muhofaza', ...yangi(['geodezist', 'smetachi', 'bosh_muhandis'])]) { const x = await J(k(r)); rost(`${r}: birovning maoshi kelmaydi`, !bor(x, 7654321), x, OYLIK); }
    for (const r of ['qorovul', 'ishchi', 'haydovchi', ...yangi(['kassir'])]) { const x = await J(k(r)); rost(`${r}: kadr ro'yxati yopiq`, !bor(x, 7654321), x); }
  });

  await qadam('6. qarz hisoboti', async () => {
    mumkin("boss to'lov yozadi (3 000 000)", await boss.yoz('tolov_yoz', { shartnoma_id: S.sh, summa: 3000000, sana: '2026-12-10', tur: 'tolov', izoh: 'sinov' }));
    for (const r of ['boss', 'bugalter', 'rahbar']) mumkin(`${r} qarz hisobotini ochadi`, await k(r).soro('qarz_svod_v1'));
    const kz = await k('kuzatuvchi').soro('qarz_svod_v1'); rost("kuzatuvchiga (financial.read yo'q) to'langan pul va qarz kelmaydi", !bor(kz, 3000000), kz, QARZ);
    for (const r of yangi(['bosh_muhandis', 'smetachi'])) { const x = await k(r).soro('qarz_svod_v1'); rost(`${r}: qarz hisoboti yopiq`, !bor(x, 3000000), x, QARZ); }
    for (const r of ['laborant', 'omborchi', 'ishchi', 'qorovul', ...yangi(['kassir', 'geodezist'])]) taqiq(`${r}: qarz hisoboti yopiq`, await k(r).soro('qarz_svod_v1'));
  });

  await qadam('7. shartnoma ustidan yozish', async () => {
    const holat = async () => { const x = await one('select summa_bez_nds::float s, nom from t2_shartnoma where id = $1', [S.sh]); return [x.s, x.nom]; };
    const asl = await holat(); const yoz = (w) => w.yoz('shartnoma_saqla', { raqam: 'SH-1', nom: 'Buzilgan nom', summa_bez_nds: 5, jami_nds_bilan: 6 });
    for (const r of ['laborant', 'mehnat_muhofaza', 'loyihachi', 'ekspert', ...yangi(['geodezist', 'smetachi'])]) {
      const x = await yoz(k(r)); const h = await holat(); rost(`${r}: SH-1 (1 000 000 000) ustidan yoza olmaydi`, JSON.stringify(h) === JSON.stringify(asl), { javob: x, baza: h }, SHART);
      await sql(`update t2_shartnoma set summa_bez_nds = 1000000000, nds = 120000000, jami_nds_bilan = 1120000000, nom = $2 where id = $1`, [S.sh, asl[1]]);
    }
    for (const r of ['ishchi', 'qorovul', 'omborchi', 'usta', 'kuzatuvchi', ...yangi(['kassir'])]) taqiq(`${r}: shartnoma yozolmaydi`, await yoz(k(r))); teng('shartnoma joyida', await holat(), asl);
    mumkin('PTO shartnomani tahrirlaydi', await pto.yoz('shartnoma_saqla', { raqam: 'SH-1', nom: asl[1], summa_bez_nds: 1000000000, nds: 120000000, jami_nds_bilan: 1120000000 }));
  });

  await qadam("11-12. rol o'zgartirish va F-2 tekshiruv havolasi", async () => {
    const az = (await one(`select id::int id from t2_azolik where kompaniya_id = $1 and foydalanuvchi_id = $2`, [K, S.u.pudratchi])).id;
    const og = (rol) => boss.yoz('azolik_rol_ozgartir', { azolik_id: az, yangi_rol: rol }); mumkin("boss a'zoni kuzatuvchi qiladi", await og('kuzatuvchi'));
    for (const r of ['omborchi', 'usta', ...yangi(['kassir'])]) mumkin(`boss a'zoni «${r}» qiladi`, await og(r), ROL);
    // F-2 tekshiruv paneli (QR havola): PTO nashrni bog'laydi; ichki a'zodan faqat F-2 huquqi borlar kirishi kerak
    const token = 'SinovTokenSinovToken12'; await sql(`insert into t2_nashr(token, kompaniya_id, obyekt_id, turi, mazmun_xesh, chiqargan_id) values ($1, $2, $3, 'f2', repeat('a', 64), $4)`, [token, K, o, S.u.pto]);
    mumkin("PTO nashrni F-2 ga bog'laydi", await pto.yubor('/api/tekshiruv', { amal: 'bog', token, akt_id: S.f2 })); mumkin('PTO panelni ochadi', await pto.ol('/api/tekshiruv', { token }));
    for (const r of ['qorovul', 'ishchi', 'haydovchi', 'omborchi', ...yangi(['kassir'])]) { taqiq(`${r}: F-2 tekshiruv panelini ochmaydi`, await k(r).ol('/api/tekshiruv', { token }), TEK); taqiq(`${r}: PTO nomidan kirish kodi bermaydi`, await k(r).yubor('/api/tekshiruv', { amal: 'kod_ber', token }), TEK); }
    taqiq('begona odam panelni ochmaydi', await kim('X', 'pto').ol('/api/tekshiruv', { token }));
    taqiq("PTO a'zo rolini o'zgartirmaydi", await pto.yoz('azolik_rol_ozgartir', { azolik_id: az, yangi_rol: 'pto' }));
  });
});
