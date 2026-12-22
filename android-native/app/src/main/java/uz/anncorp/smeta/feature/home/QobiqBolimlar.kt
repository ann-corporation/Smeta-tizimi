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
import uz.anncorp.qurai.ui.icons.QIcons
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

/** Bosh — birinchi ekran (reestrning uy bo'limi), hamma rol uchun. [obyektlarTab] / [bugun] — ilovaning o'z ekranlari (obyektlar ro'yxati, bugungi ishlar). */
@Composable
internal fun QobiqBoshTab(
    onOch: (QobiqNishon) -> Unit, onKutilmoqda: () -> Unit, onObyektlar: () -> Unit, onBugun: () -> Unit, onTaklif: () -> Unit,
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
    val qatorlar = remember(hammasi, faolChip) { QobiqChiplar.boshFiltr(hammasi, faolChip) { it.obyekt } }
    val tepa = listOf(
        QTepaQator("kut", SiteI18n.t("Kutilmoqda", til), QIcons.Inbox, kut.size),
        QTepaQator("ai", SiteI18n.t("QURAI AI", til), QIcons.Sparkles),
        QTepaQator("obyektlar", SiteI18n.t("Barcha obyektlar", til), QIcons.Building2),
        QTepaQator("bugun", stringResource(R.string.nav_today), QIcons.CalendarCheck),
    )
    QBoshRoyxat(
        tepa = tepa,
        onTepa = { q -> when (q.kalit) { "kut" -> onKutilmoqda(); "ai" -> onOch(QobiqNishon.Ai); "obyektlar" -> onObyektlar(); else -> onBugun() } },
        chiplar = chiplar, chip = faolChip, onChip = { chip = it },
        qatorlar = qatorlar, holat = natija, onOch = { ochQator(it, onOch) }, matn = royxatMatn(),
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
    val kartalar = remember(kut) {
        kut.map { k ->
            QKutilmoqdaKarta(
                "${k.manbaJadval}:${k.manbaId}", k.sarlavha, ctx.kutString("qu_kut_tur_${k.tur}", uz.anncorp.smeta.core.qobiq.Kutilmoqda.turNomi(k.tur)),
                k.kimdan, k.muddat, k.kechikkan, k.oqilmagan, ctx.kutString("qu_kut_amal_${k.asosiyAmal}", k.asosiyAmal),
            )
        }
    }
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
