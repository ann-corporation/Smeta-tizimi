package uz.anncorp.qurai.ui.nazorat

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.launch
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QDialog
import uz.anncorp.qurai.ui.icons.QIcons
import uz.anncorp.qurai.ui.screens.QSuhbatHolat
import uz.anncorp.qurai.ui.screens.QSuhbatOyna
import uz.anncorp.qurai.ui.screens.QSuhbatOynaMatn
import uz.anncorp.qurai.ui.screens.QXabarHolat
import uz.anncorp.qurai.ui.screens.QXabarUi
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.smeta.core.data.formatDate
import uz.anncorp.smeta.core.i18n.Lang
import uz.anncorp.smeta.core.nazorat.NMatn
import uz.anncorp.smeta.core.suhbat.KartaHavola
import uz.anncorp.smeta.core.suhbat.KartaKorinish
import uz.anncorp.smeta.core.suhbat.KartaRang
import uz.anncorp.smeta.core.suhbat.NavbatXabar
import uz.anncorp.smeta.core.suhbat.PushHodisa
import uz.anncorp.smeta.core.suhbat.SozlamaJavob
import uz.anncorp.smeta.core.suhbat.SuhbatKarta
import uz.anncorp.smeta.core.suhbat.SuhbatMedia
import uz.anncorp.smeta.core.suhbat.SuhbatMediaYol
import uz.anncorp.smeta.core.suhbat.SuhbatNatija
import uz.anncorp.smeta.core.suhbat.SuhbatNavbat
import uz.anncorp.smeta.core.suhbat.SuhbatOynaHolat
import uz.anncorp.smeta.core.suhbat.SuhbatOynaMantiq
import uz.anncorp.smeta.core.suhbat.SuhbatProfil
import uz.anncorp.smeta.core.suhbat.SuhbatRoyxatHolat
import uz.anncorp.smeta.core.suhbat.SuhbatSozlama
import uz.anncorp.smeta.core.suhbat.SuhbatXabar
import uz.anncorp.smeta.core.suhbat.SuhbatXabarKlient
import uz.anncorp.smeta.core.suhbat.info
import uz.anncorp.smeta.core.suhbat.kartaHavola
import uz.anncorp.smeta.core.suhbat.kartalar
import uz.anncorp.smeta.core.suhbat.oqilganGacha
import uz.anncorp.smeta.core.suhbat.sozla
import uz.anncorp.smeta.core.suhbat.suhbatMedia
import uz.anncorp.smeta.core.suhbat.xabarMatni
import java.time.Instant
import java.time.ZoneId
import java.util.Locale

/*
 * Ilovaning O'Z suhbat oynasi (Android va Windows bitta manba): matn, javob, o'qilgan belgisi, QURAI hujjati kartasi, rasm / fayl,
 * aloqasiz navbat («yuborilmadi — qayta»). Server — saytniki (/api/suhbat, /api/suhbat-media, /api/suhbat-ws); polling yo'q, faqat
 * push hodisasi, ochish va yangilash tugmasi.
 */

/** Platforma beradigan ishlar. */
class SuhbatPlatforma(
    /** Rasm baytlari -> chizishga tayyor (uzun tomoni <= px). null — ochilmadi. */
    val rasmOch: (ByteArray, Int) -> ImageBitmap?,
    /** Rasm bo'lmagan faylni tizim dasturida ochish. false — ochilmadi. */
    val faylOch: (nom: String, mime: String, bytes: ByteArray) -> Boolean,
)

private const val RASM_PUFAK_PX = 720
private const val RASM_KATTA_PX = 2400
private const val AVTO_RASM_BAYT = 6L * 1024 * 1024

fun suhbatVaqt(ms: Long, zona: ZoneId = ZoneId.systemDefault()): String =
    if (ms <= 0) "" else Instant.ofEpochMilli(ms).atZone(zona).let { String.format(Locale.ROOT, "%02d:%02d", it.hour, it.minute) }

private fun kunNomi(ms: Long, hozir: Long, zona: ZoneId, t: NMatn): String {
    val d = Instant.ofEpochMilli(ms).atZone(zona).toLocalDate()
    val bugun = Instant.ofEpochMilli(hozir).atZone(zona).toLocalDate()
    return when (d) {
        bugun -> t("Bugun")
        bugun.minusDays(1) -> t("Kecha")
        else -> String.format(Locale.ROOT, "%02d.%02d.%04d", d.dayOfMonth, d.monthValue, d.year)
    }
}

/**
 * Oyna holati -> pufaklar (sof, test qilinadi): server xabarlari seq bo'yicha, ostida navbatdagilar. [oqilgan] — boshqalar qayergacha o'qigan.
 * Javob iqtibosi yuklangan xabarlardan olinadi; topilmasa «#seq».
 */
fun suhbatPufaklar(
    h: SuhbatOynaHolat, navbat: List<NavbatXabar>, men: Long?, profillar: Map<String, SuhbatProfil>, guruh: Boolean, oqilgan: Long, hozir: Long, t: NMatn,
    zona: ZoneId = ZoneId.systemDefault(),
): List<QXabarUi> {
    val seqBoyicha = h.xabarlar.associateBy { it.seq }
    fun muallif(id: Long) = if (id == men) t("Siz") else SuhbatOynaMantiq.muallif(profillar, id)
    fun qisqa(x: SuhbatXabar): String {
        if (x.ochirildi) return t("Xabar o‘chirildi")
        val m = suhbatMedia(x)
        val matn = xabarMatni(x)
        return when {
            matn.isNotBlank() -> matn
            m != null -> if (m.rasm) t("Rasm") else m.nom ?: t("Fayl")
            x.karta != null -> x.matn.orEmpty()
            else -> x.matn.orEmpty()
        }.take(160)
    }
    fun iqtibos(seq: Long?) = seq?.let { s -> seqBoyicha[s]?.let { muallif(it.muallif) to qisqa(it) } ?: (t("Javob") to "#$s") }
    var oldingiKun = ""
    fun kun(ms: Long): String? {
        val k = kunNomi(ms, hozir, zona, t)
        return if (k == oldingiKun) null else k.also { oldingiKun = it }
    }
    val server = h.xabarlar.map { x ->
        val meniki = men != null && x.muallif == men
        val media = suhbatMedia(x)
        val karta = kartaHavola(x)
        val matn = when {
            x.ochirildi -> t("Xabar o‘chirildi")
            x.karta != null && karta == null -> x.matn.orEmpty()
            x.karta != null -> xabarMatni(x)
            media != null -> x.matn.orEmpty()
            x.turi == "media" -> x.matn?.takeIf { it.isNotBlank() } ?: t("Fayl")
            else -> x.matn.orEmpty()
        }
        QXabarUi(
            kalit = "s" + x.seq, matn = matn, meniki = meniki, muallif = if (guruh && !meniki) SuhbatOynaMantiq.muallif(profillar, x.muallif) else null,
            vaqt = suhbatVaqt(x.vaqt, zona), ochirilgan = x.ochirildi, tahrirlangan = x.tahrirlandi != null && !x.ochirildi,
            javob = if (x.ochirildi) null else iqtibos(x.javobSeq), uzatilgan = if (x.forward != null && !x.ochirildi) t("Uzatilgan") else null,
            kun = kun(x.vaqt), oqilgan = if (meniki && !x.ochirildi) x.seq <= oqilgan else null, ilova = media != null || karta != null,
        )
    }
    val kutilayotgan = navbat.filter { k -> h.xabarlar.none { it.klientId == k.klientId } }.map { k ->
        QXabarUi(
            kalit = k.klientId, matn = k.matn.ifBlank { k.faylNom.orEmpty() }, meniki = true, muallif = null, vaqt = suhbatVaqt(k.vaqt, zona),
            holat = if (k.xato == null) QXabarHolat.Yuborilmoqda else QXabarHolat.Xato, javob = iqtibos(k.javobSeq), kun = kun(k.vaqt),
            xatoIzoh = SuhbatNavbat.xatoMatni(k.xato)?.let { t(it) } ?: if (k.xato == SuhbatNavbat.TARMOQ) t("Aloqa yo‘q") else null,
        )
    }
    return server + kutilayotgan
}

fun suhbatOynaMatni(t: NMatn) = QSuhbatOynaMatn(
    xabarYozing = t("Xabar yozing…"), yuborish = t("Yuborish"), orqaga = t("Orqaga"), yangilash = t("Yangilash"), eski = t("Oldingi xabarlar"),
    bosh = t("Hali xabar yo‘q. Birinchi bo‘lib yozing."), xato = t("Xabarlarni yuklab bo‘lmadi."), oflayn = t("Aloqa yo‘q. Yozgan xabaringiz navbatda turadi."),
    yopiq = t("Suhbatlar hali yoqilmagan. Tez orada ishga tushadi."), yuborilmoqda = t("yuborilmoqda…"), yuborilmadi = t("yuborilmadi"),
    qayta = t("Qayta yuborish"), tahrirlangan = t("tahrirlangan"), javob = t("Javob berish"), nusxa = t("Nusxa olish"),
    olibTashlash = t("Olib tashlash"), bekor = t("Bekor qilish"), biriktirish = t("Biriktirish"), oqildi = t("O‘qildi"), yetkazildi = t("Yuborildi"),
)

private fun natijaHolati(r: SuhbatNatija<*>) = when (r) {
    is SuhbatNatija.Tayyor -> QSuhbatHolat.Tayyor
    SuhbatNatija.Yopiq -> QSuhbatHolat.Yopiq
    SuhbatNatija.Tarmoq -> QSuhbatHolat.Oflayn
    is SuhbatNatija.Xato -> QSuhbatHolat.Xato
}

private fun hajm(b: Long): String = when {
    b <= 0 -> "—"
    b < 1024 * 1024 -> "${(b + 1023) / 1024} KB"
    else -> String.format(Locale.ROOT, "%.1f MB", b / 1048576.0)
}

private sealed interface RasmHolat {
    data class Tayyor(val rasm: ImageBitmap) : RasmHolat
    data object Xato : RasmHolat
}

@Composable
fun SuhbatOynaEkran(
    chatId: String, nom: String, royxat: SuhbatRoyxatHolat, lang: Lang, klient: SuhbatXabarKlient, media: SuhbatMediaYol, navbat: SuhbatNavbat,
    push: Flow<PushHodisa>?, onlayn: Boolean, platforma: SuhbatPlatforma, onOrqaga: (() -> Unit)?, onRoyxatYangila: () -> Unit,
    onKarta: (SuhbatKarta) -> Unit, modifier: Modifier = Modifier, biriktirish: List<Pair<String, () -> Unit>> = emptyList(), tick: Int = 0,
    onVeb: (() -> Unit)? = null,
) {
    val t = remember(lang) { NMatn(lang) }
    val scope = rememberCoroutineScope()
    val clipboard = LocalClipboardManager.current
    var h by remember(chatId) { mutableStateOf(SuhbatOynaHolat(chatId)) }
    var yuk by remember(chatId) { mutableStateOf(QSuhbatHolat.Yuklanmoqda) }
    var kirishKerak by remember(chatId) { mutableStateOf(false) }
    var matn by remember(chatId) { mutableStateOf(navbat.qoralama(chatId)) }
    var javobSeq by remember(chatId) { mutableStateOf<Long?>(null) }
    var qayta by remember(chatId) { mutableIntStateOf(0) }
    val kursorlar = remember(chatId) { mutableStateMapOf<Long, Long>() }
    val kartalar = remember(chatId) { mutableStateMapOf<String, SuhbatKarta>() }
    var kartaXato by remember(chatId) { mutableStateOf(false) }
    val rasmlar = remember(chatId) { mutableStateMapOf<Long, RasmHolat>() }
    var katta by remember(chatId) { mutableStateOf<SuhbatXabar?>(null) }
    var menyu by remember(chatId) { mutableStateOf(false) }
    var ogoh by remember(chatId) { mutableStateOf<String?>(null) }
    val guruh = chatId.startsWith("g-")
    val element = royxat.royxat.firstOrNull { it.suhbat == chatId }
    val xotira by navbat.holat.collectAsState()

    LaunchedEffect(chatId, qayta, tick) {
        val r = klient.tarix(chatId, null)
        yuk = natijaHolati(r)
        kirishKerak = r is SuhbatNatija.Xato && r.status == 401
        if (r !is SuhbatNatija.Tayyor) return@LaunchedEffect
        h = SuhbatOynaMantiq.tarixKeldi(h, r.qiymat, eski = false)
        kartalar.clear()
        (klient.info(chatId) as? SuhbatNatija.Tayyor)?.let { i -> i.qiymat.info.azolar.forEach { kursorlar[it.u] = it.oqilgan } }
        val seq = SuhbatOynaMantiq.oqildiSeq(h)
        if (seq != null && (element == null || element.oqilgan < seq)) {
            if (klient.oqildi(chatId, seq) is SuhbatNatija.Tayyor) onRoyxatYangila()
        }
    }
    // Ochilganda navbatdagilar ketadi; tarmoq xatosi qolsa har 15 soniyada (faqat navbat bo'sh bo'lmasa) yana.
    LaunchedEffect(chatId, onlayn, qayta) {
        navbat.hammasiniYubor()
        var ketma = 0
        while (navbat.kutilayotgan(chatId).any { it.xato == null || it.xato == SuhbatNavbat.TARMOQ }) {
            delay(uz.anncorp.smeta.core.data.RetryLimits.backoffMs(++ketma, 15_000, kotlin.random.Random.nextDouble()))
            navbat.hammasiniYubor()
        }
    }
    LaunchedEffect(chatId, push) {
        push?.collect { e ->
            if (e is PushHodisa.Kursor && e.suhbat == chatId) kursorlar[e.u] = maxOf(kursorlar[e.u] ?: 0L, e.seq)
            if ((e is PushHodisa.Xabar && e.suhbat == chatId) || e is PushHodisa.Qayta) qayta++
        }
    }
    LaunchedEffect(chatId) {
        navbat.yuborildi.collect { x -> if (x.suhbat == chatId) { h = SuhbatOynaMantiq.qabulQilindi(h, x); onRoyxatYangila() } }
    }
    // Hujjat kartalari: har ko'ruvchi o'z huquqi bo'yicha, faqat hali olinmaganlari.
    val kerak = h.xabarlar.mapNotNull(::kartaHavola).distinct().filter { it.kalit !in kartalar }
    LaunchedEffect(chatId, kerak.joinToString { it.kalit }) {
        if (kerak.isEmpty()) return@LaunchedEffect
        kartaXato = false
        kerak.chunked(50).forEach { q ->
            when (val r = klient.kartalar(q)) {
                is SuhbatNatija.Tayyor -> r.qiymat.forEach { kartalar["${it.jadval}:${it.id}"] = it }
                else -> kartaXato = true
            }
        }
    }

    val navbatBu = xotira.navbat.filter { it.suhbat == chatId }
    val oqilgan = oqilganGacha(kursorlar, h.xabarlar, royxat.men)
    val pufak = remember(h, navbatBu, oqilgan, royxat.men, royxat.profillar, lang) {
        suhbatPufaklar(h, navbatBu, royxat.men, royxat.profillar, guruh, oqilgan, System.currentTimeMillis(), t)
    }
    val xabarBoyicha = remember(h) { h.xabarlar.associateBy { "s" + it.seq } }

    fun yubor() {
        val s = matn.trim()
        if (!SuhbatOynaMantiq.yaroqli(s) || yuk == QSuhbatHolat.Yopiq) return
        val id = navbat.qosh(chatId, s, javobSeq)
        matn = ""; javobSeq = null
        scope.launch { navbat.yubor(id) }
    }

    fun rasmYukla(x: SuhbatXabar) {
        if (rasmlar[x.seq] is RasmHolat.Tayyor) return
        rasmlar.remove(x.seq)
        scope.launch {
            val r = media.ol(chatId, x.seq)
            rasmlar[x.seq] = (r as? SuhbatNatija.Tayyor)?.let { platforma.rasmOch(it.qiymat, RASM_PUFAK_PX) }?.let { RasmHolat.Tayyor(it) } ?: RasmHolat.Xato
        }
    }

    fun faylOch(x: SuhbatXabar, m: SuhbatMedia) {
        ogoh = null
        scope.launch {
            val r = media.ol(chatId, x.seq)
            val ochildi = r is SuhbatNatija.Tayyor && platforma.faylOch(m.nom ?: "fayl", m.mime, r.qiymat)
            if (!ochildi) ogoh = t("Fayl ochilmadi.")
        }
    }

    val izoh = ogoh ?: when {
        kirishKerak -> t("Tizimga qayta kiring.")
        !onlayn -> t("Aloqa yo‘q")
        guruh -> t("Guruh")
        else -> element?.hamroh?.let { royxat.profillar[it.toString()]?.username }?.let { "@$it" }
    }

    QSuhbatOyna(
        sarlavha = nom, guruh = guruh, xabarlar = pufak, yuk = yuk, yana = h.yana, matnQiymat = matn,
        onMatn = { matn = it; navbat.qoralamaYoz(chatId, it) }, onYubor = ::yubor,
        yuborsaBoladi = yuk != QSuhbatHolat.Yopiq && SuhbatOynaMantiq.yaroqli(matn), modifier = modifier, izoh = izoh, matn = suhbatOynaMatni(t),
        onOrqaga = onOrqaga, onYangila = { qayta++ },
        onEski = {
            val o = SuhbatOynaMantiq.oldin(h)
            if (o != null) scope.launch { (klient.tarix(chatId, o) as? SuhbatNatija.Tayyor)?.let { h = SuhbatOynaMantiq.tarixKeldi(h, it.qiymat, eski = true) } }
        },
        onQayta = { id -> scope.launch { navbat.yubor(id) } },
        onOlibTashla = { navbat.olibTashla(it) },
        onJavob = { kalit -> javobSeq = xabarBoyicha[kalit]?.seq },
        onNusxa = { kalit -> pufak.firstOrNull { it.kalit == kalit }?.let { clipboard.setText(AnnotatedString(it.matn)) } },
        javobQator = javobSeq?.let { s -> h.xabarlar.firstOrNull { it.seq == s } }?.let { x ->
            (if (x.muallif == royxat.men) t("Siz") else SuhbatOynaMantiq.muallif(royxat.profillar, x.muallif)) to
                xabarMatni(x).ifBlank { suhbatMedia(x)?.let { m -> if (m.rasm) t("Rasm") else m.nom ?: t("Fayl") } ?: x.matn.orEmpty() }
        },
        onJavobBekor = { javobSeq = null }, biriktirish = biriktirish,
        amallar = { QButton("⋯", { menyu = true }, kind = QButtonKind.Ghost) },
        ilovaUi = ilova@{ kalit ->
            val x = xabarBoyicha[kalit] ?: return@ilova
            val m = suhbatMedia(x)
            val k = kartaHavola(x)
            if (m != null && m.rasm) {
                if (m.bayt <= AVTO_RASM_BAYT) LaunchedEffect(x.seq, qayta) { rasmYukla(x) }
                SuhbatRasm(rasmlar[x.seq], m, platforma, t) {
                    when (rasmlar[x.seq]) { is RasmHolat.Tayyor -> katta = x; else -> rasmYukla(x) }
                }
            } else if (m != null) Row(
                Modifier.clip(RoundedCornerShape(8.dp)).background(Q.colors.surface3).clickable { faylOch(x, m) }.padding(10.dp),
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Icon(QIcons.Download, null, Modifier.size(20.dp), tint = Q.colors.accentText)
                Column {
                    Text(m.nom ?: t("Fayl"), style = Q.type.bodyMedium, color = Q.colors.text, maxLines = 2, overflow = TextOverflow.Ellipsis)
                    Text(hajm(m.bayt), style = Q.type.labelSmall, color = Q.colors.textDim)
                }
            }
            if (k != null) SuhbatKartaUi(k, kartalar[k.kalit], kartaXato, t, onKarta)
        },
    )

    katta?.let { x ->
        var rasm by remember(x.seq) { mutableStateOf<ImageBitmap?>((rasmlar[x.seq] as? RasmHolat.Tayyor)?.rasm) }
        LaunchedEffect(x.seq) { (media.ol(chatId, x.seq) as? SuhbatNatija.Tayyor)?.let { r -> platforma.rasmOch(r.qiymat, RASM_KATTA_PX)?.let { rasm = it } } }
        KattaRasm(
            sarlavha = if (x.muallif == royxat.men) t("Siz") else SuhbatOynaMantiq.muallif(royxat.profillar, x.muallif),
            izoh = suhbatVaqt(x.vaqt), tavsif = x.matn?.takeIf { it.isNotBlank() }, rasm = rasm, xato = false, t = t, onQayta = null,
        ) { katta = null }
    }

    if (menyu) SuhbatMenyu(
        chatId, royxat.sozlama[chatId] ?: SuhbatSozlama(), element?.hamroh?.takeIf { !guruh }, klient, onlayn, t, onRoyxatYangila, onVeb,
    ) { menyu = false }
}

@Composable
private fun SuhbatRasm(holat: RasmHolat?, m: SuhbatMedia, platforma: SuhbatPlatforma, t: NMatn, onBos: () -> Unit) {
    val eskiz = remember(m.eskiz) {
        m.eskiz?.substringAfter("base64,", "")?.takeIf { it.isNotEmpty() }?.let { s -> runCatching { platforma.rasmOch(java.util.Base64.getDecoder().decode(s), 320) }.getOrNull() }
    }
    val rasm = (holat as? RasmHolat.Tayyor)?.rasm ?: eskiz
    Box(Modifier.size(width = 240.dp, height = 180.dp).clip(RoundedCornerShape(8.dp)).background(Q.colors.surface3).clickable(onClick = onBos), contentAlignment = Alignment.Center) {
        if (rasm != null) Image(rasm, m.nom ?: t("Rasm"), Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
        else Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Icon(QIcons.Camera, null, Modifier.size(24.dp), tint = Q.colors.textMute)
            Text(if (holat == RasmHolat.Xato) t("Yuklanmadi. Qayta urinish uchun bosing") else hajm(m.bayt), style = Q.type.labelSmall, color = Q.colors.textDim)
        }
    }
}

/** QURAI hujjati kartasi: nomi va holati serverdan (ko'ruvchi huquqi bo'yicha). Yopiq bo'lsa faqat tur va izoh. */
@Composable
fun SuhbatKartaUi(havola: KartaHavola, k: SuhbatKarta?, xato: Boolean, t: NMatn, onKarta: (SuhbatKarta) -> Unit) {
    val c = Q.colors
    val bosiladi = k != null && k.ochiq
    Column(
        Modifier.widthIn(min = 220.dp).heightIn(min = 56.dp).clip(RoundedCornerShape(8.dp)).background(c.bg).let { if (bosiladi) it.clickable { onKarta(k!!) } else it }.padding(10.dp),
        verticalArrangement = Arrangement.spacedBy(3.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            Icon(QIcons.FileText, null, Modifier.size(16.dp), tint = c.accentText)
            Text(
                listOfNotNull(KartaKorinish.turi(havola.jadval), k?.takeIf { it.ochiq }?.raqam?.takeIf { it.isNotBlank() }?.let { "№$it" }).joinToString(" "),
                style = Q.type.labelLarge, fontWeight = FontWeight.SemiBold, color = c.text,
            )
        }
        when {
            k == null -> Text(if (xato) t("Hozircha holatini ko‘rsatib bo‘lmadi.") else t("Yuklanmoqda…"), style = Q.type.bodySmall, color = c.textDim)
            !k.ochiq -> Text(t("Bu hujjat sizga ochilmagan. Egasidan taqdim qilishni so‘rang."), style = Q.type.bodySmall, color = c.textDim)
            else -> {
                k.nom?.takeIf { it.isNotBlank() }?.let { Text(it, style = Q.type.bodyMedium, color = c.text, maxLines = 2, overflow = TextOverflow.Ellipsis) }
                val qator = listOfNotNull(k.obyekt?.takeIf { it.isNotBlank() }, (k.sana ?: k.oy)?.takeIf { it.isNotBlank() }?.let { formatDate(it) }).joinToString(" · ")
                if (qator.isNotEmpty()) Text(qator, style = Q.type.bodySmall, color = c.textDim, maxLines = 2, overflow = TextOverflow.Ellipsis)
                KartaKorinish.holat(k)?.let {
                    val rang = when (it.rang) { KartaRang.OK -> c.ok; KartaRang.OGOH -> c.warn; KartaRang.XAVF -> c.danger; KartaRang.INFO -> c.info }
                    Text("● " + t(it.matn), style = Q.type.labelMedium, color = rang)
                }
                Text(if (KartaKorinish.amalYoli(k) != null) t("Ko‘rib chiqish") else t("Ochish"), style = Q.type.labelMedium, fontWeight = FontWeight.SemiBold, color = c.accentText)
            }
        }
    }
}

/** «⋯»: qadash / ovozsiz / arxiv; 1:1 da kontakt va blok. Faqat onlayn; server tasdiqlagandan keyin ko'rinadi. */
@Composable
private fun SuhbatMenyu(
    chatId: String, s: SuhbatSozlama, hamroh: Long?, klient: SuhbatXabarKlient, onlayn: Boolean, t: NMatn, onYangila: () -> Unit, onVeb: (() -> Unit)?, onYop: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    var band by remember { mutableStateOf(false) }
    var xato by remember { mutableStateOf(false) }
    var maxfiy by remember(hamroh) { mutableStateOf<SozlamaJavob?>(null) }
    var qayta by remember { mutableIntStateOf(0) }
    LaunchedEffect(hamroh, qayta) { if (hamroh != null) (klient.sozlama() as? SuhbatNatija.Tayyor)?.let { maxfiy = it.qiymat } }
    fun bajar(yop: Boolean, amal: suspend () -> SuhbatNatija<Unit>) {
        band = true; xato = false
        scope.launch {
            if (amal() is SuhbatNatija.Tayyor) { onYangila(); qayta++; if (yop) onYop() } else xato = true
            band = false
        }
    }
    QDialog(t("Suhbat"), onYop, dismissText = t("Yopish")) {
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            val yoq = onlayn && !band
            QButton(t(if (s.qadalgan) "Qadashni olib tashlash" else "Qadab qo‘yish"), { bajar(true) { klient.sozla(chatId, qadalgan = !s.qadalgan) } }, enabled = yoq, fill = true)
            QButton(t(if (s.ovozsiz) "Ovozini yoqish" else "Ovozsiz qilish"), { bajar(true) { klient.sozla(chatId, ovozsiz = !s.ovozsiz) } }, enabled = yoq, fill = true)
            QButton(t(if (s.arxiv) "Arxivdan chiqarish" else "Arxivlash"), { bajar(true) { klient.sozla(chatId, arxiv = !s.arxiv) } }, enabled = yoq, fill = true, icon = QIcons.Archive)
            val m = maxfiy
            if (hamroh != null && m != null) {
                val kontakt = m.kontaktlar.any { it.id == hamroh }
                val blok = m.bloklangan.any { it.id == hamroh }
                QButton(t(if (kontakt) "Kontaktdan olib tashlash" else "Kontaktga qo'shish"), { bajar(false) { klient.kontakt(hamroh, !kontakt) } }, enabled = yoq, fill = true)
                QButton(t(if (blok) "Blokdan chiqarish" else "Bloklash"), { bajar(false) { klient.blok(hamroh, !blok) } }, enabled = yoq, fill = true, kind = QButtonKind.Ghost)
            }
            if (!onlayn) Text(t("Aloqa yo‘q: o‘zgartirish faqat onlayn saqlanadi."), style = Q.type.bodySmall, color = Q.colors.warn)
            if (xato) Text(t("Amal bajarilmadi."), style = Q.type.bodySmall, color = Q.colors.danger)
            // Ehtiyot yo'li: ilova oynasida muammo bo'lsa suhbat sayt ko'rinishida ochiladi.
            if (onVeb != null) QButton(t("Veb ko‘rinishda ochish"), { onYop(); onVeb() }, fill = true, kind = QButtonKind.Ghost)
        }
    }
}
