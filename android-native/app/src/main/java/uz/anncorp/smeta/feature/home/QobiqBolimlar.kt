package uz.anncorp.smeta.feature.home

import android.content.Context
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.compose.foundation.layout.height
import uz.anncorp.qurai.ui.icons.QIcons
import uz.anncorp.qurai.ui.icons.QobiqIkon
import uz.anncorp.qurai.ui.nav.QBugunOyna
import uz.anncorp.qurai.ui.nav.QHolatKarta
import uz.anncorp.qurai.ui.nav.QOxirgi
import uz.anncorp.qurai.ui.nav.QTezAmal
import uz.anncorp.qurai.ui.screens.QSuhbatHolat
import uz.anncorp.smeta.core.qobiq.QobiqBoshTarkib
import uz.anncorp.smeta.core.qobiq.QobiqPlatforma
import uz.anncorp.qurai.ui.nav.QBoshAmal
import uz.anncorp.qurai.ui.nav.QBoshRoyxat
import uz.anncorp.qurai.ui.nav.QKutilmoqdaBlok
import uz.anncorp.qurai.ui.nav.QKutilmoqdaKarta
import uz.anncorp.qurai.ui.nav.QKutilmoqdaMatn
import uz.anncorp.qurai.ui.nav.QMenQator
import uz.anncorp.qurai.ui.nav.QMenQatorUi
import uz.anncorp.qurai.ui.nav.QQobiqChip
import uz.anncorp.qurai.ui.nav.QRoyxatMatn
import uz.anncorp.qurai.ui.nav.QSahifaSarlavha
import uz.anncorp.qurai.ui.nav.QTepaQator
import uz.anncorp.qurai.ui.screens.QSuhbatQator
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.smeta.R
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.core.qobiq.QobiqBitim
import uz.anncorp.smeta.core.qobiq.QobiqChiplar
import uz.anncorp.smeta.core.qobiq.QobiqNav
import uz.anncorp.smeta.core.qobiq.QobiqNishon
import uz.anncorp.smeta.core.suhbat.BoshMatn
import uz.anncorp.smeta.core.suhbat.SuhbatRoyxat
import uz.anncorp.smeta.core.suhbat.SuhbatYol
import uz.anncorp.smeta.feature.suhbat.SuhbatRoyxatViewModel

/*
 * Qobiq bo'limlari (saytdagi `frontend/src/qobiq/bolimlar.tsx` ning telefon ko'rinishi):
 *  - Bosh: tepa qatorlar (Kutilmoqda + soni, QURAI AI, Barcha obyektlar, Bugun) -> chiplar (reestr `boshChiplari`) -> obyektlar va suhbatlar BITTA ro'yxatda;
 *  - Suhbat: «Bitimlar» qatori -> chiplar (reestr `suhbatChiplari`) -> faqat suhbatlar.
 * Nomlar saytning o'z i18n nusxasidan (kalit = o'zbekcha matn). Suhbat oynasi ilovada yo'q: qator sayt sahifasini QOBIQ ICHIDA ochadi.
 */

@Composable
private fun royxatMatn() = QRoyxatMatn(
    bosh = stringResource(R.string.qn_bosh_bosh), oflayn = stringResource(R.string.suhbat_r_oflayn), yopiq = stringResource(R.string.suhbat_r_yopiq),
    xato = stringResource(R.string.suhbat_r_xato), yangilash = stringResource(R.string.suhbat_r_yangilash),
)

@Composable
private fun boshMatn(ctx: Context) = BoshMatn(
    kecha = stringResource(R.string.suhbat_r_kecha), siz = stringResource(R.string.suhbat_r_siz),
    narxsiz = { ctx.getString(R.string.suhbat_r_narxsiz, it) }, qator = { ctx.getString(R.string.suhbat_r_qator, it) },
    smetaYoq = stringResource(R.string.suhbat_r_smeta_yoq),
)

private fun ochQator(q: QSuhbatQator, onOch: (QobiqNishon) -> Unit) {
    when {
        q.kalit.startsWith("o:") -> q.kalit.removePrefix("o:").toLongOrNull()?.let { onOch(QobiqNishon.Obyekt(it)) }
        q.kalit.startsWith("c:") -> SuhbatYol.bilet(q.kalit.removePrefix("c:"))?.let { onOch(QobiqNishon.Veb(it, q.nom)) }
    }
}

/**
 * Bosh — birinchi ekran (reestrning uy bo'limi), hamma rol uchun. Tepa qatorlar Windows bilan BITTA ro'yxatdan (shared [QobiqBoshTarkib.tepa], bitta
 * ustun: Kutilmoqda, QURAI AI, Tarmoq va hamkorlar, Barcha obyektlar, Bugun); qatorlarni qadash (pin) ham Windows'dagidek. [cid] — joriy kompaniya.
 */
@Composable
internal fun QobiqBoshTab(
    cid: Long?, onOch: (QobiqNishon) -> Unit, onKutilmoqda: () -> Unit, onObyektlar: () -> Unit, onBugun: () -> Unit, onTaklif: () -> Unit,
    ust: QobiqUstViewModel = hiltViewModel(), vm: SuhbatRoyxatViewModel = hiltViewModel(),
) {
    val ctx = LocalContext.current
    val til = ctx.til
    val holat by vm.holat.collectAsStateWithLifecycle()
    val natija by vm.natija.collectAsStateWithLifecycle()
    val obyektlar by vm.obyektlar.collectAsStateWithLifecycle()
    val kut by ust.kut.collectAsStateWithLifecycle()
    val nomalum = stringResource(R.string.suhbat_r_nomalum)
    val bm = boshMatn(ctx)
    var chip by rememberSaveable { mutableStateOf("hammasi") }
    val hammasi = remember(holat, obyektlar, nomalum, bm.kecha, bm.siz, bm.smetaYoq) {
        SuhbatRoyxat.aralash(SuhbatRoyxat.qatorlar(holat, "", nomalum, System.currentTimeMillis()), obyektlar)
            .map { SuhbatRoyxat.korinish(it, bm) }
            .map { QSuhbatQator(it.kalit, it.nom, it.korinish, it.vaqt, it.oqilmagan, it.guruh, it.obyekt) }
    }
    val chiplar = remember(hammasi, til) { QobiqChiplar.bosh(hammasi.count { it.obyekt }, hammasi.count { !it.obyekt }).map { QQobiqChip(it.kod, SiteI18n.t(it.nom, til), it.soni) } }
    val faolChip = chip.takeIf { c -> chiplar.any { it.kod == c } } ?: "hammasi"
    var pinlar by remember(cid) { mutableStateOf(QobiqXotira.pinlar(ctx, cid)) }
    val qatorlar = remember(hammasi, faolChip, pinlar) { QobiqBoshTarkib.pinlabTartib(QobiqChiplar.boshFiltr(hammasi, faolChip) { it.obyekt }, pinlar) { it.kalit } }
    val tepa = QobiqBoshTarkib.tepa(birUstun = true).map { t ->
        QTepaQator(t.kod, SiteI18n.t(t.nom, til), QobiqIkon.nom(t.belgi, QIcons.House), if (t.kod == QobiqBoshTarkib.KUTILMOQDA) kut.size else 0)
    }
    QBoshRoyxat(
        tepa = tepa,
        onTepa = { q ->
            when (q.kalit) {
                QobiqBoshTarkib.KUTILMOQDA -> onKutilmoqda()
                QobiqBoshTarkib.OBYEKTLAR -> onObyektlar()
                QobiqBoshTarkib.BUGUN -> onBugun()
                else -> QobiqBoshTarkib.tepaNishon(q.kalit)?.let(onOch)
            }
        },
        chiplar = chiplar, chip = faolChip, onChip = { chip = it },
        qatorlar = qatorlar, holat = natija, matn = royxatMatn(),
        onOch = { q ->
            if (q.obyekt) QobiqXotira.oxirgiYoz(ctx, cid, QobiqBoshTarkib.Oxirgi(QobiqBoshTarkib.OBYEKT, q.kalit.removePrefix("o:"), q.nom))
            ochQator(q, onOch)
        },
        pinlar = pinlar.toSet(), onPin = { q -> pinlar = QobiqXotira.pinAlmashtir(ctx, cid, q.kalit) }, pinMatn = SiteI18n.t("Qadab qo‘yish", til),
        // Bo'sh Bosh (saytdagi `BoshEkran`): obyekt ochish, odam yoki tashkilot topish, taklif havolasi.
        boshAmallar = listOf(
            QBoshAmal("obyekt", SiteI18n.t("Obyekt ochish", til)), QBoshAmal("odam", SiteI18n.t("Odam yoki tashkilot topish", til)), QBoshAmal("taklif", SiteI18n.t("Taklif havolam bor", til)),
        ),
        onAmal = { a ->
            when (a.kalit) {
                "obyekt" -> onOch(QobiqNishon.Veb("/admin/obyektlar?yangi=1", a.nom))
                "odam" -> onOch(QobiqNishon.Veb(QobiqNav.YANGI_SUHBAT, a.nom))
                else -> onTaklif()
            }
        },
        onYangila = vm::yangila,
    )
}

/** Suhbat: tepada «Bitimlar» (native bitim ekrani), ostida faqat suhbatlar. */
@Composable
internal fun QobiqSuhbatTab(onOch: (QobiqNishon) -> Unit, vm: SuhbatRoyxatViewModel = hiltViewModel()) {
    val ctx = LocalContext.current
    val til = ctx.til
    val holat by vm.holat.collectAsStateWithLifecycle()
    val natija by vm.natija.collectAsStateWithLifecycle()
    val nomalum = stringResource(R.string.suhbat_r_nomalum)
    val bm = boshMatn(ctx)
    var chip by rememberSaveable { mutableStateOf("hammasi") }
    val hammasi = remember(holat, nomalum, bm.kecha, bm.siz) {
        SuhbatRoyxat.aralash(SuhbatRoyxat.qatorlar(holat, "", nomalum, System.currentTimeMillis()), emptyList())
            .map { SuhbatRoyxat.korinish(it, bm) }
            .map { QSuhbatQator(it.kalit, it.nom, it.korinish, it.vaqt, it.oqilmagan, it.guruh, it.obyekt) }
    }
    val chiplar = remember(hammasi, til) { QobiqChiplar.suhbat(hammasi.size, hammasi.count { !it.guruh }).map { QQobiqChip(it.kod, SiteI18n.t(it.nom, til), it.soni) } }
    val faolChip = chip.takeIf { c -> chiplar.any { it.kod == c } } ?: "hammasi"
    val qatorlar = remember(hammasi, faolChip) { if (faolChip == "shaxsiy") hammasi.filter { !it.guruh } else hammasi }
    QBoshRoyxat(
        tepa = listOf(QTepaQator("bitim", SiteI18n.t(QobiqBitim.GURUH_NOMI, til), QIcons.FileSignature)),
        onTepa = { onOch(QobiqNishon.Bitim(null)) },
        chiplar = chiplar, chip = faolChip, onChip = { chip = it },
        qatorlar = qatorlar, holat = natija, onOch = { ochQator(it, onOch) },
        matn = royxatMatn().copy(bosh = stringResource(R.string.suhbat_r_bosh)),
        boshAmallar = listOf(QBoshAmal("yangi", stringResource(R.string.suhbat_r_yangi))),
        onAmal = { a -> onOch(QobiqNishon.Veb(QobiqNav.YANGI_SUHBAT, a.nom)) },
        onYangila = vm::yangila,
    )
}

private fun Context.kutString(key: String, fallback: String): String {
    val n = resources.getIdentifier(key, "string", packageName)
    return if (n != 0) getString(n) else fallback
}

/**
 * «Kutilmoqda» sahifasi (Bosh ichida, saytdagi `KutilmoqdaOyna`): mendan nima kutilyapti. Karta hech narsani qaror qilmaydi — bosilganda o'sha ishning joyi ochiladi:
 * ilovada ekrani bo'lsa native, aniq hujjat bo'lsa (yoki ekrani yo'q bo'lsa) sayt sahifasi qobiq ichida ([yol] sahifa yo'lini nishonga aylantiradi).
 */
@Composable
internal fun QobiqKutilmoqdaOyna(onOrqaga: () -> Unit, yol: (String) -> QobiqNishon, onOch: (QobiqNishon) -> Unit, vm: QobiqUstViewModel = hiltViewModel()) {
    val ctx = LocalContext.current
    val kut by vm.kut.collectAsStateWithLifecycle()
    val holat by vm.kutHolat.collectAsStateWithLifecycle()
    val kartalar = remember(kut) { kut.map { it.uiKarta(ctx) } }
    val matn = QKutilmoqdaMatn(
        stringResource(R.string.qu_kut_sarlavha), stringResource(R.string.qu_kut_bosh), stringResource(R.string.qu_kut_oflayn), stringResource(R.string.qu_kut_xato),
        stringResource(R.string.qu_kut_yangila), stringResource(R.string.qu_kut_kechikkan), stringResource(R.string.qu_kut_yangi),
    )
    Column(Modifier.fillMaxSize()) {
        QSahifaSarlavha(SiteI18n.t("Kutilmoqda", ctx.til), onOrqaga, orqagaMatn = stringResource(R.string.p1_back))
        Box(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = Q.layout.gutter, vertical = 8.dp)) {
            QKutilmoqdaBlok(
                kartalar, holat,
                onOch = { q -> kut.firstOrNull { "${it.manbaJadval}:${it.manbaId}" == q.kalit }?.let { k -> yol(k.sahifa).takeIf { it != QobiqNishon.Yoq }?.let(onOch) } },
                onYangila = vm::yangila, matn = matn, chegara = Int.MAX_VALUE,
            )
        }
    }
}

/**
 * «Bugun» (Bosh → Bugun) — Windows'dagi Bosh o'ng oynasining AYNI tarkibi va chizmasi (shared [QobiqBoshTarkib] + ui-common [QBugunOyna]): Holat kartalari,
 * Sizdan kutilmoqda, Oxirgi ochilganlar, Tez amallar; ostida ilovaning o'z «bugungi ishlar» bloki ([qoshimcha]) — Windows ham shunday qiladi.
 */
@Composable
internal fun QobiqBugunSahifa(
    cid: Long?, k: QobiqKorinish, onOch: (QobiqNishon) -> Unit, onKutilmoqda: () -> Unit, qoshimcha: @Composable () -> Unit,
    ustBlok: (@Composable () -> Unit)? = null,
    ust: QobiqUstViewModel = hiltViewModel(), vm: SuhbatRoyxatViewModel = hiltViewModel(),
) {
    val ctx = LocalContext.current
    val til = ctx.til
    val t: (String) -> String = { SiteI18n.t(it, til) }
    val kut by ust.kut.collectAsStateWithLifecycle()
    val kutHolat by ust.kutHolat.collectAsStateWithLifecycle()
    val obyektlar by ust.obyektlar.collectAsStateWithLifecycle()
    val holat by vm.holat.collectAsStateWithLifecycle()
    val oxirgi = remember(cid) { QobiqXotira.oxirgi(ctx, cid) }
    val tez = remember(k) { QobiqBoshTarkib.tezAmallar(k.korinadi, QobiqPlatforma.ANDROID) }
    val qosh = remember(k) { QobiqNav.qoshish(k.korinadi) }
    val tayyor = kutHolat == QSuhbatHolat.Tayyor
    val kartalar = remember(kut) { kut.map { it.uiKarta(ctx) } }
    val holatlar = QobiqBoshTarkib.holat(obyektlar.count { !SuhbatRoyxat.sinovNomiMi(it.second) }, if (tayyor) kut.size else null, kut.count { it.kechikkan }, SuhbatRoyxat.jamiOqilmagan(holat))
        .map { h -> QHolatKarta(h.kod, t(h.nom), h.belgi, h.rang, h.qiymat, h.izohKalit?.let { x -> t(x) + (h.izohSon?.let { ": $it" } ?: "") }, h.bosiladi) }
    val tezUi = tez.map { QTezAmal("t:" + it.kalit, t(it.nom), true) } + qosh.map { QTezAmal("q:" + it.kod, t(it.nom), false) }
    QBugunOyna(
        t, holatlar, kartalar, kutHolat, oxirgi.map { QOxirgi(it.tur, it.kalit, it.nom, it.tur == QobiqBoshTarkib.OBYEKT) }, tezUi,
        onHolat = { onKutilmoqda() },
        onKarta = { q -> kut.firstOrNull { "${it.manbaJadval}:${it.manbaId}" == q.kalit }?.let { c -> QobiqNav.hal(c.sahifa, k.korinadi).takeIf { it != QobiqNishon.Yoq }?.let(onOch) } },
        onKutYangila = ust::yangila,
        onOxirgi = { x ->
            if (x.obyekt) x.kalit.toLongOrNull()?.let { onOch(QobiqNishon.Obyekt(it)) }
            else k.asboblar.firstOrNull { it.id == x.kalit }?.let { onOch(QobiqNav.asbobNishoni(it, k.korinadi)) }
        },
        onTezAmal = { a ->
            tez.firstOrNull { "t:" + it.kalit == a.kalit }?.let { onOch(it.nishon) }
            qosh.firstOrNull { "q:" + it.kod == a.kalit }?.let { b -> onOch((b.nishon as? QobiqNishon.Veb)?.copy(nom = a.nom) ?: b.nishon) }
        },
        sarlavha = false, qoshimcha = { Box(Modifier.fillMaxWidth().height(560.dp)) { qoshimcha() } }, ustBlok = ustBlok,
    )
}

private fun uz.anncorp.smeta.core.qobiq.KutilmoqdaKarta.uiKarta(ctx: Context) = QKutilmoqdaKarta(
    "$manbaJadval:$manbaId", sarlavha, ctx.kutString("qu_kut_tur_$tur", uz.anncorp.smeta.core.qobiq.Kutilmoqda.turNomi(tur)),
    kimdan, muddat, kechikkan, oqilmagan, ctx.kutString("qu_kut_amal_$asosiyAmal", asosiyAmal), tur,
)

/** «+» menyusi: bandlar reestrdan (`qoshish`: Yangi obyekt, Yangi chat), nomlar sayt i18n nusxasidan. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun QobiqQoshishSheet(k: QobiqKorinish, onOch: (QobiqNishon) -> Unit, onYop: () -> Unit) {
    val til = LocalContext.current.til
    val bandlar = remember(k) { QobiqNav.qoshish(k.korinadi) }
    ModalBottomSheet(onDismissRequest = onYop, containerColor = Q.colors.surface) {
        Column(Modifier.fillMaxWidth().navigationBarsPadding().padding(bottom = 8.dp)) {
            bandlar.forEach { b ->
                val nom = SiteI18n.t(b.nom, til)
                val nishon = (b.nishon as? QobiqNishon.Veb)?.copy(nom = nom) ?: b.nishon
                QMenQatorUi(QMenQator(b.kod, nom, belgi = if (b.kod == "chat") QIcons.MessageSquare else QIcons.Building2)) { onYop(); onOch(nishon) }
            }
        }
    }
}
