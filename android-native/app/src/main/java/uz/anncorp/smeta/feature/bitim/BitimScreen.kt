package uz.anncorp.smeta.feature.bitim

import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import uz.anncorp.qurai.ui.bitim.BITIM_KABINET_NATIV
import uz.anncorp.qurai.ui.bitim.BContext
import uz.anncorp.qurai.ui.bitim.BitimKabinetEkran
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.kabinet.KABINET_NATIV
import uz.anncorp.qurai.ui.kabinet.KabCtx
import uz.anncorp.qurai.ui.kabinet.KabinetApi
import uz.anncorp.qurai.ui.kabinet.KabinetEkrani
import uz.anncorp.qurai.ui.kompaniya.KRes
import uz.anncorp.qurai.ui.asbob.AObyekt
import uz.anncorp.qurai.ui.asbob.AjratishEkran
import uz.anncorp.qurai.ui.asbob.AsbobCtx
import uz.anncorp.qurai.ui.kompaniya.KTransport
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.KabinetEskiQator
import uz.anncorp.smeta.core.data.keshliTransport
import java.util.UUID
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.launch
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
import uz.anncorp.smeta.BuildConfig
import uz.anncorp.smeta.R
import uz.anncorp.smeta.core.bitim.BITIM_CHIPLAR
import uz.anncorp.smeta.core.bitim.Bitim
import uz.anncorp.smeta.core.bitim.BitimEkran
import uz.anncorp.smeta.core.bitim.BitimKlient
import uz.anncorp.smeta.core.bitim.BitimKorinish
import uz.anncorp.smeta.core.bitim.BitimTab
import uz.anncorp.smeta.core.bitim.QadamHolat
import uz.anncorp.smeta.core.bitim.Yuk
import uz.anncorp.smeta.core.data.ApiClient
import uz.anncorp.smeta.core.demo.Demo
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.core.qobiq.QobiqBitim
import uz.anncorp.smeta.core.qobiq.QobiqIlova
import uz.anncorp.smeta.core.suhbat.SuhbatYol
import javax.inject.Inject

/** Bitim ekrani holati va amallari (mavjud `/api/bitim`, qurilma Bearer'i bilan); ekran aylanganda ham saqlanadi. Polling yo'q. */
@HiltViewModel
class BitimViewModel @Inject constructor(@ApplicationContext app: Context, private val api: ApiClient, val bff: BffApi) : ViewModel() {
    val demo = Demo.enabled(app)
    val ekran = BitimEkran(BitimKlient(api), viewModelScope)
    private val base = BuildConfig.API_BASE_URL

}

private val Context.til: String get() = resources.configuration.locales[0].language

/** Bitim ekrani matnlari: saytning o'z i18n nusxasi (kalit = o'zbekcha matn) + bir nechta yangi (Android resurs) matn. */
fun bitimMatn(ctx: Context): QBitimMatn {
    val til = ctx.til
    fun s(k: String) = SiteI18n.t(k, til)
    val d = QBitimMatn()
    return QBitimMatn(
        sarlavha = s(d.sarlavha), yangilash = ctx.getString(R.string.qu_kut_yangila), bosh = s(d.bosh), oflayn = ctx.getString(R.string.qb_oflayn_royxat), xato = s(d.xato), qayta = s(d.qayta),
        yuklanmoqda = s(d.yuklanmoqda), orqaga = s("Orqaga"), tomonlar = s("Tomonlar"), suhbat = s("Suhbat"), filtrOlib = s("Filtrni olib tashlash"),
        imzolash = s("Imzolash"), korildi = s("Ko‘rdim"), javobYozish = s("Javob yozish"), xabarYozing = s("Xabar yozing…"), yuborish = s("Yuborish"),
        javobYozilmoqda = s("Javob yozilmoqda"), bekor = s("Bekor"), yopiq = s(d.yopiq), yopiqIzoh = s(d.yopiqIzoh), bitimlarga = s(d.bitimlarga),
        lentaBosh = s(d.lentaBosh), lentaXato = s(d.lentaXato), oflaynYozish = ctx.getString(R.string.qb_oflayn_yozish),
        vebOch = ctx.getString(R.string.qb_veb_och), ochish = ctx.getString(R.string.qb_ochish), vebIzoh = ctx.getString(R.string.qb_veb_izoh),
        bitimTanlang = s(d.bitimTanlang), bitimTanlangIzoh = s(d.bitimTanlangIzoh), bitimBelgi = s("Bitim"),
    )
}

private fun Yuk.ui(): QBitimYuk = when (this) { Yuk.YUKLANMOQDA -> QBitimYuk.Yuklanmoqda; Yuk.TAYYOR -> QBitimYuk.Tayyor; Yuk.OFLAYN -> QBitimYuk.Oflayn; Yuk.XATO -> QBitimYuk.Xato; Yuk.YOPIQ -> QBitimYuk.Yopiq }

/**
 * Android BITIM ekrani (saytdagi `/q/bitim`): bitimlar ro'yxati (tur chiplari, kabinet filtri) + bitim suhbati (qadalgan sarlavha, zanjir-karta lentasi, imzola / ko'rdim,
 * xabar yozish, 13 kabinet tabi). Yozish faqat onlayn. Kabinet: o'z ekrani bor (nazorat, tekshiruv, jurnal, zakazchik, laboratoriya) -> native [onKabinet]; qolganlari imzolangan veb brauzerda.
 */
@Composable
fun BitimScreen(kompaniyaId: Long?, kabinet: String?, onOrqaga: () -> Unit, onKabinet: (String) -> Unit = {}, vm: BitimViewModel = hiltViewModel()) {
    val ctx = LocalContext.current
    val ekran = vm.ekran
    val h by ekran.holat.collectAsStateWithLifecycle()
    val til = ctx.til
    val matn = remember(til) { bitimMatn(ctx) }
    val t: (String, Map<String, Any>) -> String = { k, p -> SiteI18n.t(k, til, p) }
    val kabinetlar = remember { QobiqBitim.kabinetlar() }
    // Sayt sahifasi qobiq ichida ochiladi (tashqi brauzer emas).
    val vebOch = uz.anncorp.smeta.feature.web.LocalVebOch.current
    LaunchedEffect(kompaniyaId, kabinet) { if (!vm.demo) ekran.ochish(kompaniyaId, kabinet) }

    // Native kabinet (hamma 13 bitim kabineti): shu ekran ichida ochiladi, «Orqaga» bitimga qaytaradi. Faqat nazorat/tekshiruv/jurnal/zakazchik/laboratoriya — onKabinet (KabinetScreen).
    var nativKod by rememberSaveable { mutableStateOf<String?>(null) }
    val nativIdlar = QobiqIlova.BITIM_NATIV_HAMMASI
    fun nativMi(kod: String) = kabinetlar.firstOrNull { it.kod == kod }?.let { BitimTab.nishon(it, nativIdlar) is BitimTab.Nishon.Nativ } == true
    fun ochKabinet(kod: String) {
        val k = kabinetlar.firstOrNull { it.kod == kod } ?: return
        when (val n = BitimTab.nishon(k, nativIdlar)) {
            // QobiqIlova.BITIM_NATIV_HAMMASI: KABINET_NATIV (subpudrat/tender) va BITIM_KABINET_NATIV (taqdimlar/murojaatlar/loyihachi) shu ekran ichida; qolgani (5 ta) — onKabinet.
            is BitimTab.Nishon.Nativ -> if (n.ilovaId in KABINET_NATIV || n.ilovaId in BITIM_KABINET_NATIV) { if (kompaniyaId != null) nativKod = n.ilovaId } else onKabinet(n.ilovaId)
            is BitimTab.Nishon.Veb -> vebOch(n.biletYol, SiteI18n.t(k.nom, til))
        }
    }

    val korinadi = remember(h.royxat, h.chip, h.kabinet, til) { ekran.korinadi(h, kabinetlar) }
    val qatorlar = remember(korinadi, til) {
        korinadi.map { q -> QBitimQator(q.id, Bitim.boshHarf(q), q.nom, BitimKorinish.qatorSub(q, t), q.obyektlar.joinToString(", ").ifBlank { null }, Bitim.joriyQadam(q.holatChizigi)?.let { BitimKorinish.qadamNomi(it, t) }) }
    }
    val chiplar = remember(til) { BITIM_CHIPLAR.map { it.kod to SiteI18n.t(it.nom, til) } }
    val kab = kabinetlar.firstOrNull { it.kod == h.kabinet }
    val royxatHolat = if (vm.demo) QSuhbatHolat.Tayyor else when (h.royxatYuk) {
        Yuk.YUKLANMOQDA -> QSuhbatHolat.Yuklanmoqda; Yuk.TAYYOR -> QSuhbatHolat.Tayyor; Yuk.OFLAYN -> QSuhbatHolat.Oflayn; else -> QSuhbatHolat.Xato
    }
    val b = h.tafsilot
    val sarlavha = remember(b, til) {
        b?.let {
            QBitimSarlavhaUi(
                it.nom, BitimKorinish.sarlavhaSub(it, t), it.tomonlar.map { x -> QBitimTomon(BitimKorinish.tomonMatn(x, t), x.ozimiz) },
                BitimKorinish.shartnomaMatn(it, t), BitimKorinish.summaMatn(it, t),
                Bitim.qadamHolati(it.holatChizigi).map { (k, hh) -> QBitimQadam(BitimKorinish.qadamNomi(k, t), when (hh) { QadamHolat.BAJARILDI -> 2; QadamHolat.JORIY -> 1; QadamHolat.KUTILMOQDA -> 0 }) },
            )
        }
    }
    val tablar = remember(b, til) { ekran.tablar(h).map { QBitimTabUi(it.kod, SiteI18n.t(it.nom, til)) } }
    val kartalar = remember(h.suhbat, til) {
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

    val nk = nativKod
    if (nk != null && kompaniyaId != null) {
        BitimNativKabinet(nk, kompaniyaId, vm, til, matn.orqaga) { nativKod = null }
        return
    }
    QBitimOyna(
        tanlangan = h.tanlangan != null, matn = matn,
        royxat = {
            QBitimRoyxati(
                qatorlar, chiplar, h.chip, ekran::chip, h.tanlangan, { ekran.tanla(it) }, royxatHolat, matn, { if (!vm.demo) ekran.yangila() },
                kab?.let { SiteI18n.t(it.nom, til) }, { ekran.kabinet(null) }, onOrqaga = onOrqaga,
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

/**
 * Native bitim kabineti (ui-common `KabinetEkrani`, Windows bilan bir xil kod): o'qish/yozish mavjud BFF yo'li orqali, saytdagi so'rov tanalari bilan, faqat onlayn.
 * Saytning o'zi ham alohida sahifada qiladigan og'ir qadamlar bitta «saytda» tugmasi (imzolangan veb).
 */
@Composable
private fun KabinetHost(kod: String, kompaniyaId: Long, vm: BitimViewModel, til: String, onOrqaga: () -> Unit) {
    val ctx = LocalContext.current
    val kabinetlar = remember { QobiqBitim.kabinetlar() }
    val vebOch = uz.anncorp.smeta.feature.web.LocalVebOch.current
    // Bayonnoma (Excel): native (token tasdig'i -> yechish -> SAF saqlash -> Disk).
    val hujjatPl = remember(ctx) { uz.anncorp.smeta.feature.xodim.AndroidHujjatPlatforma(ctx, vm.bff) }
    val saqlash = androidx.activity.compose.rememberLauncherForActivityResult(androidx.activity.result.contract.ActivityResultContracts.CreateDocument(uz.anncorp.smeta.feature.xodim.XLSX_MIME)) { hujjatPl.natija(it) }
    androidx.compose.runtime.SideEffect { hujjatPl.launcher = { saqlash.launch(it) } }
    var eski by remember(kompaniyaId) { mutableStateOf<Long?>(null) }
    val oqish = remember(kompaniyaId) { keshliTransport(ctx, vm.bff, kompaniyaId) { eski = it } }
    val keng = Q.layout.wide
    val kabCtx = remember(kompaniyaId, til) {
        val tr = KTransport { path, method, body -> vm.bff.bff(path, method, body).let { KRes(it.status, it.body, it.code) } }
        KabCtx(
            api = KabinetApi(oqish, kompaniyaId) { UUID.randomUUID().toString() },
            t = { SiteI18n.t(it, til) }, nowEpochDay = { System.currentTimeMillis() / 86_400_000L }, newOp = { UUID.randomUUID().toString() },
            openWeb = { sahifa ->
                kabinetlar.firstOrNull { it.kod == sahifa }?.let { k ->
                    vebOch(QobiqBitim.biletYol(k), SiteI18n.t(k.nom, til))
                }
            },
            hujjat = uz.anncorp.qurai.ui.kadr.KadrHujjat.yarat(tr, kompaniyaId, { UUID.randomUUID().toString() }, hujjatPl),
        )
    }
    val nom = kabinetlar.firstOrNull { it.kod == kod }?.nom ?: kod
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        QButton(SiteI18n.t("Orqaga", til), onOrqaga, kind = QButtonKind.Ghost)
        Text(SiteI18n.t(nom, til), style = Q.type.titleLarge, color = Q.colors.text)
        KabinetEskiQator(vm.bff, eski, kabCtx.t)
        KabinetEkrani(kod, kabCtx) { obyektlar, obyektId ->
            AjratishEkran(remember(obyektlar, obyektId, keng) {
                AsbobCtx(
                    oqish, kompaniyaId, kabCtx.t, { java.time.LocalDate.now().toString() }, kabCtx.newOp, obyektlar.map { AObyekt(it.id, it.nom) }, obyektId, keng,
                    openWeb = { k -> vebOch(QobiqIlova.biletYol(k), kabCtx.t(nom)) },
                )
            })
        }
    }
}

/** One native cabinet screen (inside the deal screen or opened straight from a tool). */
@Composable
private fun BitimNativKabinet(nk: String, kompaniyaId: Long, vm: BitimViewModel, til: String, orqaga: String, onOrqaga: () -> Unit) {
    val kabinetlar = remember { QobiqBitim.kabinetlar() }
    val vebOch = uz.anncorp.smeta.feature.web.LocalVebOch.current
    BackHandler { onOrqaga() }
    if (nk in BITIM_KABINET_NATIV) {
        val kbFayl = uz.anncorp.smeta.core.ui.rememberKbFayl(kompaniyaId, vm.bff)
        var eski by remember(kompaniyaId) { mutableStateOf<Long?>(null) }
        val context = LocalContext.current
        val bctx = remember(kompaniyaId, til, kbFayl) { BContext(keshliTransport(context, vm.bff, kompaniyaId) { eski = it }, kompaniyaId, { UUID.randomUUID().toString() }, { SiteI18n.t(it, til) }, fayl = kbFayl, openWeb = { sahifa -> kabinetlar.firstOrNull { it.sahifa == sahifa }?.let { k -> (BitimTab.nishon(k, emptySet()) as? BitimTab.Nishon.Veb)?.let { n -> vebOch(n.biletYol, SiteI18n.t(k.nom, til)) } } }) }
        Column(Modifier.fillMaxSize().navigationBarsPadding().imePadding()) {
            QButton(orqaga, onOrqaga, modifier = Modifier.padding(8.dp), kind = QButtonKind.Ghost)
            KabinetEskiQator(vm.bff, eski) { SiteI18n.t(it, til) }
            BitimKabinetEkran(nk, bctx)
        }
    } else KabinetHost(nk, kompaniyaId, vm, til) { onOrqaga() }
}

@Composable
fun BitimKabinetSahifa(kod: String, onOrqaga: () -> Unit, vm: BitimViewModel = hiltViewModel(), joy: uz.anncorp.smeta.feature.kabinet.KabinetViewModel = hiltViewModel()) {
    val ctx = LocalContext.current
    val til = ctx.til
    val w by joy.place.collectAsStateWithLifecycle()
    val id = w?.companyId
    if (id == null) uz.anncorp.qurai.ui.components.QLoading()
    else BitimNativKabinet(kod, id, vm, til, SiteI18n.t("Orqaga", til), onOrqaga)
}
