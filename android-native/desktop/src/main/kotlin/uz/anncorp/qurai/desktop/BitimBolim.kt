package uz.anncorp.qurai.desktop

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import uz.anncorp.qurai.ui.bitim.BITIM_KABINET_NATIV
import uz.anncorp.qurai.ui.bitim.BContext
import uz.anncorp.qurai.ui.bitim.BitimKabinetEkran
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.kompaniya.KRes
import java.util.UUID
import uz.anncorp.qurai.ui.screens.QBitimKartaUi
import uz.anncorp.qurai.ui.screens.QBitimMatn
import uz.anncorp.qurai.ui.screens.QBitimOyna
import uz.anncorp.qurai.ui.screens.QBitimQadam
import uz.anncorp.qurai.ui.screens.QBitimQator
import uz.anncorp.qurai.ui.screens.QBitimRoyxati
import uz.anncorp.qurai.ui.screens.QBitimSarlavhaUi
import uz.anncorp.qurai.ui.screens.QBitimSuhbati
import uz.anncorp.qurai.ui.screens.QBitimTabUi
import uz.anncorp.qurai.ui.screens.QBitimTomon
import uz.anncorp.qurai.ui.screens.QBitimYuk
import uz.anncorp.qurai.ui.screens.QSuhbatHolat
import uz.anncorp.smeta.core.bitim.BITIM_CHIPLAR
import uz.anncorp.smeta.core.bitim.Bitim
import uz.anncorp.smeta.core.bitim.BitimEkran
import uz.anncorp.smeta.core.bitim.BitimKlient
import uz.anncorp.smeta.core.bitim.BitimKorinish
import uz.anncorp.smeta.core.bitim.BitimTab
import uz.anncorp.smeta.core.bitim.QadamHolat
import uz.anncorp.smeta.core.bitim.Yuk
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.core.qobiq.QobiqBitim

/** Bitim ekrani matnlari: saytning o'z i18n nusxasi (kalit = o'zbekcha matn) + bir nechta yangi (Android resurs) matn. */
fun bitimMatn(lang: String): QBitimMatn {
    fun s(k: String) = SiteI18n.t(k, lang)
    val d = QBitimMatn()
    return QBitimMatn(
        sarlavha = s(d.sarlavha), yangilash = I18n.s("qu_kut_yangila", d.yangilash, lang), bosh = s(d.bosh), oflayn = I18n.s("qb_oflayn_royxat", d.oflayn, lang), xato = s(d.xato), qayta = s(d.qayta),
        yuklanmoqda = s(d.yuklanmoqda), orqaga = s("Orqaga"), tomonlar = s("Tomonlar"), suhbat = s("Suhbat"), filtrOlib = s("Filtrni olib tashlash"),
        imzolash = s("Imzolash"), korildi = s("Ko‘rdim"), javobYozish = s("Javob yozish"), xabarYozing = s("Xabar yozing…"), yuborish = s("Yuborish"),
        javobYozilmoqda = s("Javob yozilmoqda"), bekor = s("Bekor"), yopiq = s(d.yopiq), yopiqIzoh = s(d.yopiqIzoh), bitimlarga = s(d.bitimlarga),
        lentaBosh = s(d.lentaBosh), lentaXato = s(d.lentaXato), oflaynYozish = I18n.s("qb_oflayn_yozish", d.oflaynYozish, lang),
        vebOch = I18n.s("qb_veb_och", d.vebOch, lang), ochish = I18n.s("qb_ochish", d.ochish, lang), vebIzoh = I18n.s("qb_veb_izoh", d.vebIzoh, lang),
        bitimTanlang = s(d.bitimTanlang), bitimTanlangIzoh = s(d.bitimTanlangIzoh), bitimBelgi = s("Bitim"),
    )
}

private fun Yuk.ui(): QBitimYuk = when (this) { Yuk.YUKLANMOQDA -> QBitimYuk.Yuklanmoqda; Yuk.TAYYOR -> QBitimYuk.Tayyor; Yuk.OFLAYN -> QBitimYuk.Oflayn; Yuk.XATO -> QBitimYuk.Xato; Yuk.YOPIQ -> QBitimYuk.Yopiq }

/**
 * Windows BITIM ekrani (saytdagi `/q/bitim`): bitimlar ro'yxati (tur chiplari, kabinet filtri) + bitim suhbati (qadalgan sarlavha, zanjir-karta lentasi, imzola / ko'rdim,
 * xabar yozish, 13 kabinet tabi). Hamma narsa mavjud `/api/bitim` orqali; yozish faqat onlayn. Kabinetning o'z ekrani bo'lsa native ochiladi ([onNativ]), bo'lmasa imzolangan veb.
 */
@Composable
fun BitimBolim(sv: Services, kompaniyaId: Long?, kabinet: String?, tick: Int, onNativ: (String) -> Unit, onOrqaga: () -> Unit, bitimId: Long? = null) {
    val scope = rememberCoroutineScope()
    val ekran = remember(sv) { BitimEkran(BitimKlient(sv.api), scope) }
    val h by ekran.holat.collectAsState()
    val lang = I18n.lang
    val matn = remember(lang) { bitimMatn(lang) }
    val t: (String, Map<String, Any>) -> String = { k, p -> SiteI18n.t(k, lang, p) }
    val kabinetlar = remember { QobiqBitim.kabinetlar() }
    // [bitimId]: opened from the object page «Bitimlar» tab («Suhbat» on a deal card) — the site's `/q/bitim/<id>`.
    LaunchedEffect(sv, kompaniyaId, kabinet, bitimId) { if (!sv.demo) ekran.ochish(kompaniyaId, kabinet, bitimId) }
    var eskiTick by remember { mutableStateOf(tick) }
    LaunchedEffect(tick) { if (tick != eskiTick) { eskiTick = tick; if (!sv.demo) ekran.yangila() } }

    /** taqdimlar / murojaatlar / loyihachi kabinetlari bitim tabi ichida (ui-common `BitimKabinetEkran`) ochiladi. */
    var kabinetEkran by remember { mutableStateOf<String?>(null) }
    val mavjud = remember { Mod.ids + BITIM_KABINET_NATIV }
    fun ochKabinet(kod: String) {
        val k = kabinetlar.firstOrNull { it.kod == kod } ?: return
        when (val n = BitimTab.nishon(k, mavjud)) {
            is BitimTab.Nishon.Nativ -> if (n.ilovaId in BITIM_KABINET_NATIV) kabinetEkran = n.ilovaId else onNativ(n.ilovaId)
            is BitimTab.Nishon.Veb -> scope.launch { openWebSigned(sv, n.biletYol, n.vebYol) }
        }
    }
    fun nativMi(kod: String): Boolean = kabinetlar.firstOrNull { it.kod == kod }?.let { BitimTab.nishon(it, mavjud) is BitimTab.Nishon.Nativ } == true

    val korinadi = remember(h.royxat, h.chip, h.kabinet, lang) { ekran.korinadi(h, kabinetlar) }
    val qatorlar = remember(korinadi, lang) {
        korinadi.map { q -> QBitimQator(q.id, Bitim.boshHarf(q), q.nom, BitimKorinish.qatorSub(q, t), q.obyektlar.joinToString(", ").ifBlank { null }, Bitim.joriyQadam(q.holatChizigi)?.let { BitimKorinish.qadamNomi(it, t) }) }
    }
    val chiplar = remember(lang) { BITIM_CHIPLAR.map { it.kod to SiteI18n.t(it.nom, lang) } }
    val kab = kabinetlar.firstOrNull { it.kod == h.kabinet }
    val royxatHolat = if (sv.demo) QSuhbatHolat.Tayyor else when (h.royxatYuk) {
        Yuk.YUKLANMOQDA -> QSuhbatHolat.Yuklanmoqda; Yuk.TAYYOR -> QSuhbatHolat.Tayyor; Yuk.OFLAYN -> QSuhbatHolat.Oflayn; else -> QSuhbatHolat.Xato
    }
    val b = h.tafsilot
    val sarlavha = remember(b, lang) {
        b?.let {
            QBitimSarlavhaUi(
                it.nom, BitimKorinish.sarlavhaSub(it, t), it.tomonlar.map { x -> QBitimTomon(BitimKorinish.tomonMatn(x, t), x.ozimiz) },
                BitimKorinish.shartnomaMatn(it, t), BitimKorinish.summaMatn(it, t),
                Bitim.qadamHolati(it.holatChizigi).map { (k, hh) -> QBitimQadam(BitimKorinish.qadamNomi(k, t), when (hh) { QadamHolat.BAJARILDI -> 2; QadamHolat.JORIY -> 1; QadamHolat.KUTILMOQDA -> 0 }) },
            )
        }
    }
    val tablar = remember(b, lang) { ekran.tablar(h).map { QBitimTabUi(it.kod, SiteI18n.t(it.nom, lang)) } }
    val kartalar = remember(h.suhbat, lang) {
        val s = h.suhbat
        if (s == null) emptyList() else {
            val daraxt = Bitim.kartaDaraxti(s.kartalar)
            val ajr = Bitim.qadamAjratgichlari(daraxt)
            daraxt.mapIndexed { i, d ->
                val k = d.karta
                QBitimKartaUi(
                    k.id, if (ajr[i]) BitimKorinish.qadamNomi(k.qadam, t) else null, if (k.muallifRol == s.meningRolim) null else k.muallifNom + " · " + BitimKorinish.rolNomi(k.muallifRol, t),
                    k.muallifRol == s.meningRolim, BitimKorinish.kartaBelgi(k, t), k.sarlavha, k.matn, k.turi == "xabar", BitimKorinish.bajarildiMatn(k, t), BitimKorinish.kutilmoqdaMatn(k, t),
                    d.javoblar.map { j -> j.muallifNom + ": " + (j.matn ?: j.sarlavha) },
                    Bitim.menBajaraman(k, s.meningRolim) && k.turi == "imzo", Bitim.menBajaraman(k, s.meningRolim) && k.turi != "imzo", k.turi != "javob", Bitim.vaqtMatn(k.yaratildi),
                )
            }
        }
    }
    val javobMatni = h.javobKarta?.let { matn.javobYozilmoqda }
    val xato = h.xato?.let { if (it.oflayn) matn.oflaynYozish else it.matn }

    val kEkran = kabinetEkran
    if (kEkran != null && kompaniyaId != null) {
        val bctx = remember(sv, kompaniyaId, lang) {
            BContext({ path, method, body -> sv.api.bff(path, method, body).let { KRes(it.status, it.body, it.code) } }, kompaniyaId, { UUID.randomUUID().toString() }, { SiteI18n.t(it, lang) }, openWeb = { sahifa -> kabinetlar.firstOrNull { it.sahifa == sahifa }?.let { k -> (BitimTab.nishon(k, emptySet()) as? BitimTab.Nishon.Veb)?.let { n -> scope.launch { openWebSigned(sv, n.biletYol, n.vebYol) } } } }, fayl = windowsKbFayl(sv, kompaniyaId, lang))
        }
        androidx.compose.foundation.layout.Column(androidx.compose.ui.Modifier.fillMaxSize()) {
            QButton(matn.orqaga, { kabinetEkran = null }, modifier = androidx.compose.ui.Modifier.padding(8.dp), kind = QButtonKind.Ghost)
            BitimKabinetEkran(kEkran, bctx)
        }
        return
    }
    QBitimOyna(
        tanlangan = h.tanlangan != null, matn = matn,
        royxat = {
            QBitimRoyxati(
                qatorlar, chiplar, h.chip, ekran::chip, h.tanlangan, { ekran.tanla(it) }, royxatHolat, matn, { if (!sv.demo) ekran.yangila() },
                kab?.let { SiteI18n.t(it.nom, lang) }, { ekran.kabinet(null) }, onOrqaga = onOrqaga,
                kabinetOchMatn = kab?.let { if (nativMi(it.kod)) matn.ochish else matn.vebOch }, onKabinetOch = kab?.let { k -> { ochKabinet(k.kod) } },
            )
        },
        tafsilot = {
            QBitimSuhbati(
                yuk = h.tafsilotYuk.ui(), sarlavha = sarlavha, tablar = tablar, faolTab = h.tab, onTab = ekran::tab, onTabOch = ::ochKabinet, tabNativ = h.tab?.let(::nativMi) == true,
                lentaYuk = h.suhbatYuk.ui(), kartalar = kartalar, band = h.band, xato = xato, javobMatni = javobMatni, onAmal = { id, imzola -> ekran.amal(id, imzola) },
                onJavob = ekran::javob, onJavobBekor = { ekran.javob(null) }, onYoz = { m, qaytdi -> ekran.yoz(m, qaytdi) }, matn = matn,
                onOrqaga = { ekran.yop() }, onQayta = { ekran.yangila() },
            )
        },
    )
}
