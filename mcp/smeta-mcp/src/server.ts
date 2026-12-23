import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { KORSATMA } from './korsatma';
import type { Muhit } from './muhit';
import { toolChaqir, type ToolTarif } from './tool';
import { yozishKirish } from './xavfsiz';
import { f2Import } from './tools/f2-import';
import { HUJJAT_TOOLLAR } from './tools/hujjat';
import { HUJJAT_PAKET_TOOLLAR } from './tools/hujjat-paket';
import { bajarilmadi, f2Holat, f2QoralamaTahrir, f2QoralamaYarat, faktYoz, narxTuzat, podvalTahrir, qoshimchaIsh, yoyilma } from './tools/ish-oqimi';
import { ishOlibTashla, ishQosh, normaOzgartir } from './tools/ish-atomar';
import { f2Jami } from './tools/jami';
import { minusFakt } from './tools/minus-fakt';
import { f2, f2Royxat, obyektHolat, obyektlar, pereraschet, qator, qatorQidir } from './tools/obyekt';
import { aktor, aktorTanla, sqlOqish, sxema } from './tools/oqish';
import { aktBekor, f2QoralamaYangila, f2Yarat, faktJurnal, forma3, forma3QaytaHisobla, ishOchir, nakopitelniy, normativQidir, ostatka, shartnomaMoslash, slichitelniy, zamenaQosh } from './tools/pto';
import { faktQamrov } from './tools/qamrov';
import { ishTop } from './tools/qidiruv';
import { zamena } from './tools/zamena';
import { snapshotFarq, snapshotOl, snapshotQaytar, snapshotRoyxat } from './tools/snapshot';
import { TRANSPORT_TOOLLAR } from './tools/transport';
import { qatorOchir, qatorQosh, qatorTahrir, rpc, sqlYozish } from './tools/yozish';
import { F2_KENGAYTMA_TOOLLAR } from './tools/f2-kengaytma';
import { ISH_KENGAYTMA_TOOLLAR } from './tools/ish-kengaytma';
import { MOLIYA_TOOLLAR } from './tools/moliya';
import { OMBOR_M29_TOOLLAR } from './tools/ombor-m29';
import { IJRO_TOPSHIRIQ_TOOLLAR } from './tools/ijro-topshiriq';
import { SUPERADMIN_TOOLLAR } from './tools/platforma-superadmin';
import { KOMPANIYA_ADMIN_TOOLLAR } from './tools/kompaniya-admin';
import { SHARTNOMA_MOLIYA_TOOLLAR } from './tools/shartnoma-moliya';
import { KADR_HR_TOOLLAR } from './tools/kadr-hr';
import { TAMINOT_SMETA_TOOLLAR } from './tools/taminot-smeta';
import { NARX_DINAMIKA_TOOLLAR } from './tools/narx-dinamika';
import { NAZORAT_TOOLLAR } from './tools/nazorat';
import { MOLIYA_F3_TOOLLAR } from './tools/moliya-f3';
import { RPC_GURUH_OQISH_TOOLLAR, RPC_GURUH_YOZ_TOOLLAR } from './tools/rpc-guruh';
import { SMETA_AUDIT_TOOLLAR } from './tools/smeta-audit';
import { BILIM_TOOLLAR } from './tools/bilim';

export const VERSIYA = '0.7.0';

export const TOOLLAR: ToolTarif[] = [
  // o'qish
  sqlOqish, sxema, aktor, aktorTanla, obyektlar, obyektHolat, qator, qatorQidir, f2Royxat, f2, f2Jami, pereraschet,
  snapshotRoyxat, snapshotFarq, yoyilma,
  // yozish (snapshot + audit + dry_run)
  rpc, faktQamrov, f2Import, qatorTahrir, qatorQosh, qatorOchir, sqlYozish, snapshotOl, snapshotQaytar,
  // ish oqimlari (dry_run standart true)
  f2QoralamaYarat, f2Holat, f2QoralamaTahrir, podvalTahrir, narxTuzat, bajarilmadi, qoshimchaIsh, faktYoz, minusFakt,
  // PTO qamrovi v1 (o'qish: nakopitelniy, ostatka, shartnoma_moslash, fakt_jurnal, normativ_qidir; yozish — dry_run standart true)
  nakopitelniy, ostatka, shartnomaMoslash, faktJurnal, normativQidir, slichitelniy,
  zamenaQosh, ishOchir, f2QoralamaYangila, f2Yarat, aktBekor, forma3, forma3QaytaHisobla,
  // Ish + resurslar atomar (MCP 1-bosqich): olib tashlash / norma / qo'shish — dry_run standart true
  ishOlibTashla, normaOzgartir, ishQosh,
  // MCP 2-bosqich: aqlli qidiruv (ish_top, faqat o'qish) va atomar zamena (dry_run standart true)
  ishTop, zamena,
  // Rasmiy hujjat (f2_excel: sayt dvigateli, token, Disk)
  ...HUJJAT_TOOLLAR,
  ...HUJJAT_PAKET_TOOLLAR,
  // Transport auditi (transport_tekshir: material boshiga bitta usul; faqat o'qish)
  ...TRANSPORT_TOOLLAR,
  // Kengaytirilgan domen toollari (v0.3.0): F-2 tuzatish/podval/tarix/F3-bog', smeta tahrir/bo'lim/o'zgarishlar, moliya, ombor/M-29, AOSR, topshiriqlar
  ...F2_KENGAYTMA_TOOLLAR,
  ...ISH_KENGAYTMA_TOOLLAR,
  ...MOLIYA_TOOLLAR,
  ...OMBOR_M29_TOOLLAR,
  ...IJRO_TOPSHIRIQ_TOOLLAR,
  // v0.4.0: Superadmin, kompaniya boshqaruvi, shartnoma/moliya, kadr/oylik, ta'minot/buyurtma, smeta versiya
  ...SUPERADMIN_TOOLLAR,
  ...KOMPANIYA_ADMIN_TOOLLAR,
  ...SHARTNOMA_MOLIYA_TOOLLAR,
  ...KADR_HR_TOOLLAR,
  ...TAMINOT_SMETA_TOOLLAR,
  // Narx dinamikasi (F6): narx_dinamika (o'qish, keshdan), narx_kuzatuv_yoz (dry_run standart, operation_id)
  ...NARX_DINAMIKA_TOOLLAR,
  ...NAZORAT_TOOLLAR,
  // v0.5.0: F-3 sotuv / buyurtmachi to'lovi / ESF (tipli), RPC guruhlari (sotuv, buxgalteriya, HR, transport park, laboratoriya, ma'lumotnomalar; o'qish paketlari)
  ...MOLIYA_F3_TOOLLAR,
  ...RPC_GURUH_YOZ_TOOLLAR,
  ...RPC_GURUH_OQISH_TOOLLAR,
  // v0.6.0: smeta_audit (faol smeta + narx manbalari, faqat o'qish), bilim_oqish/bilim_yoz (dry_run standart), tizim_tadqiqot (superadmin, faqat o'qish)
  ...SMETA_AUDIT_TOOLLAR,
  ...BILIM_TOOLLAR,
];

export function serverYasa(mu: Muhit): McpServer {
  const s = new McpServer({ name: 'smeta', version: VERSIYA }, { instructions: `SERVER: «smeta» — LOKAL stdio (smeta-mcp v${VERSIYA}), bazaga to'g'ridan-to'g'ri ulangan. Masofaviy server («smeta-remote») alohida. Yozuvchi toollar standart PREVIEW; haqiqiy yozish — dry_run:false + tasdiq:true.\n${KORSATMA}` });
  for (const t of TOOLLAR) {
    s.registerTool(t.nom, {
      description: t.tavsif + (t.yozadi ? ' [YOZADI] XAVFSIZ STANDART: preview (dry_run:true, ROLLBACK); haqiqiy yozish — dry_run:false VA tasdiq:true (foydalanuvchi roziligidan keyin).' : ' [faqat o\'qish]'),
      inputSchema: yozishKirish(t),
      annotations: { readOnlyHint: !t.yozadi, destructiveHint: t.yozadi, openWorldHint: false },
    }, async (args: unknown) => {
      // Audit: qaysi MCP mijoz (initialize.clientInfo) chaqirdi — bazadagi audit qatoriga `mijoz` sifatida yoziladi.
      const cv = s.server.getClientVersion?.();
      if (cv?.name) mu.mijoz = `${cv.name}${cv.version ? '/' + cv.version : ''}`.slice(0, 80);
      return toolChaqir(t, mu, args);
    });
  }
  return s;
}
