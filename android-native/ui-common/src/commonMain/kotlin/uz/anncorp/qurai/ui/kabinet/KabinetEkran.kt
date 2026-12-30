package uz.anncorp.qurai.ui.kabinet

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QChip
import uz.anncorp.qurai.ui.components.QDateField
import uz.anncorp.qurai.ui.components.QHint
import uz.anncorp.qurai.ui.components.QInput
import uz.anncorp.qurai.ui.components.QKv
import uz.anncorp.qurai.ui.components.QLoading
import uz.anncorp.qurai.ui.components.QNote
import uz.anncorp.qurai.ui.components.QPanel
import uz.anncorp.qurai.ui.components.QSelect
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.kompaniya.KFail
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.KTransport
import uz.anncorp.qurai.ui.kompaniya.isoEpochDay
import uz.anncorp.qurai.ui.kompaniya.matn
import uz.anncorp.qurai.ui.theme.Q

/*
 * Bitim kabinetlari (texnik nazorat, tekshiruv, jurnal, buyurtmachi, laboratoriya) Windows va Android uchun BITTA ekran. Platforma [KbContext] beradi
 * (transport KabinetApi ichida, fayl yuklash, tarjimon) va qaysi kabinet ([KB_KODLAR]) ochilishini tanlaydi; tarkibni shu fayl chizadi.
 * Yozish faqat onlayn: offline javobi aniq xabar bilan ko'rsatiladi, terilgan ma'lumot ekranda qoladi (hech narsa navbatga qo'yilmaydi).
 * Pul/hajm hisob-kitobi YO'Q: faqat server javobi ko'rsatiladi, null = «—».
 */

/** Site `/admin/<sahifa>` kalitlari (QobiqIlova.ILOVA_ID kalitlari bilan bir xil). */
val KB_KODLAR = listOf("nazorat", "nazorat/tekshiruv", "nazorat/jurnal", "zakazchik", "laboratoriya")

/**
 * Faylni tanlash va yuklash (platformaga xos). [turi] = saytdagi hujjat turi (`document_type`, [KbTuri]); [kamera] = true bo'lsa fayl o'rniga kamera (faqat [kameraBor] bo'lsa).
 * null = foydalanuvchi bekor qildi; Ok = hujjat id.
 */
fun interface KbFayl {
    suspend fun tanlaVaYukla(obyektId: Long, turi: String, kamera: Boolean): KOut<Long>?

    /** Qurilmada kamera bor (Android); Windows'da fayl tanlagich. */
    val kameraBor: Boolean get() = false
}

/** Saytning `hujjatYukla({ documentType })` qiymatlari: shu joyda saytda qaysi tur ishlatilsa, native ham shuni yuboradi. */
object KbTuri {
    const val LAB_PROTOKOL = "lab_protokol"       // laboratoriya protokoli (ProtokolForma, LabProtokolYuklash)
    const val TEKSHIRUV_FOTO = "tekshiruv_foto"   // texnik nazorat tekshiruv bandi fotosi (FotoYuklash)
    const val CHIZMA = "chizma"                   // loyihachi chizma fayli (ChizmaReestri)
    const val MUROJAAT_DALIL = "murojaat_dalil"   // murojaat foto / fayl dalili (murojaat-dalil.ts)
    const val HUJJAT = "hujjat"                   // umumiy hujjat (saytda turi berilmasa shu)
}

/** [bugun] = "yyyy-MM-dd"; [openWeb] = saytda qoladigan amallar (kabinet kodi bilan); [qabulOch] != null bo'lsa hujjat qabuli shu ekranda (Android'ning NazoratScreen'i) ochiladi. */
@Stable
class KbContext(
    val api: KabinetApi,
    val t: (String) -> String,
    val bugun: () -> String,
    val fayl: KbFayl? = null,
    val openWeb: ((String) -> Unit)? = null,
    val qabulOch: (() -> Unit)? = null,
    /** Excel hujjat (token oqimi + fayl saqlash). null = platforma bermagan: tugma o'rniga «saytda». */
    val hujjat: uz.anncorp.qurai.ui.kadr.KadrHujjat? = null,
    /** Joriy kompaniya nomi (jurnalda «Инспектор:», hisobotda «Заказчик»). */
    val kompaniyaNom: String? = null,
    /** Transport for sections with their own API class (customer: row volumes, akt-sverka); null = those sections are not shown. */
    val tr: KTransport? = null,
)

@Composable
fun KabinetEkran(kod: String, ctx: KbContext) {
    when (kod) {
        "nazorat" -> NazoratHost(ctx, "pult")
        "nazorat/tekshiruv" -> NazoratHost(ctx, "tekshiruv")
        "nazorat/jurnal" -> NazoratHost(ctx, "jurnal")
        "zakazchik" -> ZakazchikToliq(ctx)
        "laboratoriya" -> LabEkran(ctx)
        else -> QHint(ctx.t("Bu bo‘lim hozircha ilovada yo‘q."))
    }
}

// ---------------------------------------------------------------- umumiy yordamchilar

@Composable
internal fun <T> KbYukla(ctx: KbContext, key: Any?, load: suspend () -> KOut<T>, content: @Composable (T, () -> Unit) -> Unit) {
    var nonce by remember { mutableStateOf(0) }
    var res by remember(key, nonce) { mutableStateOf<KOut<T>?>(null) }
    LaunchedEffect(key, nonce) { res = load() }
    val reload: () -> Unit = { nonce++ }
    when (val r = res) {
        null -> QLoading()
        is KOut.Ok -> content(r.v, reload)
        is KOut.Fail -> Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            QNote(r.matn(ctx.t), tone = if (r.kind == KFail.OFFLINE) QTone.Warn else QTone.Danger)
            if (r.kind != KFail.FORBIDDEN) QButton(ctx.t("Qayta urinish"), reload)
        }
    }
}

internal fun <A, B> kbBirga(a: KOut<A>, b: KOut<B>): KOut<Pair<A, B>> = when {
    a is KOut.Fail -> a
    b is KOut.Fail -> b
    a is KOut.Ok && b is KOut.Ok -> KOut.Ok(a.v to b.v)
    else -> KOut.Fail(KFail.OTHER)
}

/** Bir vaqtda bitta yozish: [busy] davomida; [xabar] = oxirgi natija (yashil / qizil). */
@Stable
class KbAmal {
    var busy by mutableStateOf(false)
    var xabar by mutableStateOf<Pair<Boolean, String>?>(null)

    fun <R> bajar(scope: CoroutineScope, ctx: KbContext, okMatn: String, blok: suspend () -> KOut<R>, onOk: (R) -> Unit = {}) {
        if (busy) return
        busy = true; xabar = null
        scope.launch {
            val r = blok()
            busy = false
            when (r) {
                is KOut.Ok -> { xabar = true to ctx.t(okMatn); onOk(r.v) }
                is KOut.Fail -> xabar = false to r.matn(ctx.t)
            }
        }
    }
}

@Composable
internal fun KbXabar(a: KbAmal) {
    a.xabar?.let { (ok, m) -> QNote(m, tone = if (ok) QTone.Ok else QTone.Danger) }
}

@Composable
internal fun KbSarlavha(text: String, sub: String? = null) {
    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Text(text, style = Q.type.titleMedium, color = Q.colors.text)
        if (sub != null) QHint(sub)
    }
}

@Composable
internal fun KbSaytda(ctx: KbContext, kod: String, matn: String) {
    ctx.openWeb?.let { QButton(ctx.t(matn), { it(kod) }, kind = QButtonKind.Ghost) }
}

/** Butun son yoki «—» (null = noma'lum, 0 emas). */
internal fun kbSon(v: Int?): String = v?.toString() ?: "—"

/** Ikki sonning yig'indisi; ikkalasi ham noma'lum bo'lsa null (0 emas). */
fun kbJami(a: Int?, b: Int?): Int? = if (a == null && b == null) null else (a ?: 0) + (b ?: 0)

/** epoch kun -> "yyyy-MM-dd" (isoEpochDay teskarisi). */
fun kbKundan(epochDay: Long): String {
    val z = epochDay + 719468
    val era = (if (z >= 0) z else z - 146096) / 146097
    val doe = z - era * 146097
    val yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365
    val doy = doe - (365 * yoe + yoe / 4 - yoe / 100)
    val mp = (5 * doy + 2) / 153
    val d = doy - (153 * mp + 2) / 5 + 1
    val m = if (mp < 10) mp + 3 else mp - 9
    val y = yoe + era * 400 + (if (m <= 2) 1 else 0)
    return y.toString().padStart(4, '0') + "-" + m.toString().padStart(2, '0') + "-" + d.toString().padStart(2, '0')
}

/** `iso` dan [kun] kun oldin (o'qib bo'lmasa o'zi). */
fun kbKunOldin(iso: String, kun: Int): String = isoEpochDay(iso)?.let { kbKundan(it - kun) } ?: iso

private fun holatNomi(t: (String) -> String, h: String): String = when (h) {
    "yuborilgan" -> t("Yuborilgan"); "ko_rilmoqda" -> t("Ko‘rilmoqda"); "qabul" -> t("Qabul qilindi"); "tuzatish" -> t("Tuzatish kerak"); "rad" -> t("Rad etildi")
    "ochiq" -> t("Ochiq"); "bajarildi" -> t("Bajarildi"); "yakunlandi" -> t("Yakunlandi"); "qoralama" -> t("Qoralama"); else -> h
}
private fun holatTone(h: String): QTone = when (h) { "qabul", "yakunlandi", "bajarildi" -> QTone.Ok; "rad" -> QTone.Danger; "tuzatish", "qoralama" -> QTone.Warn; else -> QTone.Info }

internal fun natijaNomi(t: (String) -> String, n: String?): String = when (n) { "mos" -> t("Mos"); "mos_emas" -> t("Mos emas"); "nomalum" -> t("Noma‘lum"); "kutilmoqda" -> t("Kutilmoqda"); null -> "—"; else -> n }
internal fun natijaTone(n: String?): QTone = when (n) { "mos" -> QTone.Ok; "mos_emas" -> QTone.Danger; else -> QTone.Neutral }

// ---------------------------------------------------------------- texnik nazorat (ichki navigatsiya)

@Composable
private fun NazoratHost(ctx: KbContext, boshlang: String) {
    var ichki by remember(boshlang) { mutableStateOf(boshlang) }
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        if (ichki != "pult") QButton(ctx.t("← Texnik nazorat"), { ichki = "pult" }, kind = QButtonKind.Ghost)
        when (ichki) {
            "tekshiruv" -> key("tekshiruv") { TekshiruvForma(ctx) }
            "jurnal" -> JurnalEkran(ctx)
            "qabul" -> QabulEkran(ctx, buyurtmachi = false)
            else -> NazoratPult(ctx) { ichki = it }
        }
    }
}

@Composable
private fun NazoratPult(ctx: KbContext, go: (String) -> Unit) {
    val t = ctx.t
    KbYukla(ctx, ctx.api.kompaniyaId, { kbBirga(ctx.api.nazoratUy(), ctx.api.obyektlar()) }) { (uy, obyektlar), _ ->
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            KbSarlavha(t("Texnik nazorat"), t("Bugungi ishlaringiz: tekshiruv, hujjat qabuli, jurnal."))
            uy.jami?.let { j ->
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                    QChip(t("Hujjat kutmoqda") + ": " + kbSon(kbJami(j.aosrKutayotgan, j.f2Kutayotgan)), tone = QTone.Warn)
                    QChip(t("Predpisaniya ochiq") + ": " + kbSon(j.predOchiq), tone = QTone.Info)
                    QChip(t("Kechikkan") + ": " + kbSon(j.predKechikkan), tone = QTone.Danger)
                }
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                    QChip(t("Bugungi tekshiruv") + ": " + kbSon(j.bugungi))
                    QChip(t("Qoralama") + ": " + kbSon(j.qoralama))
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                QButton(t("Yangi tekshiruv"), { go("tekshiruv") }, kind = QButtonKind.Primary)
                QButton(t("Tekshiruv jurnali"), { go("jurnal") })
                QButton(t("Hujjat qabuli"), { ctx.qabulOch?.invoke() ?: go("qabul") })
            }
            KbSaytda(ctx, "nazorat", "Predpisaniyalar va tayinlashlar — saytda")
            val royxat = obyektlar.distinctBy { it.obyektId }
            if (royxat.isEmpty()) QHint(t("Sizga ochilgan obyekt yo‘q."))
            royxat.forEach { o ->
                val x = uy.obyektlar.firstOrNull { it.obyektId == o.obyektId }
                QPanel {
                    Text(o.obyektNom, style = Q.type.titleSmall, color = Q.colors.text)
                    QHint(o.qarshiNom)
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        QChip(t("Predpisaniya") + ": " + kbSon(x?.ochiqPred), tone = QTone.Info)
                        QChip(t("Kechikkan") + ": " + kbSon(x?.kechikkan), tone = QTone.Danger)
                        QChip(t("Hujjat") + ": " + kbSon(x?.let { kbJami(it.aosrKutayotgan, it.f2Kutayotgan) }), tone = QTone.Warn)
                    }
                    QHint(t("Oxirgi tekshiruv") + ": " + (x?.oxirgiTekshiruv?.take(10) ?: "—"))
                }
            }
        }
    }
}

// ---------------------------------------------------------------- tekshiruv yozish

@Composable
private fun TekshiruvForma(ctx: KbContext) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    val opId = remember { ctx.api.yangiOp() }
    val amal = remember { KbAmal() }
    var tanlov by remember { mutableStateOf<KbObyekt?>(null) }
    var shablon by remember { mutableStateOf("beton") }
    var bandlar by remember { mutableStateOf(boshBandlar("beton")) }
    var joy by remember { mutableStateOf("") }
    var sana by remember { mutableStateOf(ctx.bugun()) }
    var izoh by remember { mutableStateOf("") }
    var muddat by remember { mutableStateOf("") }
    var qosh by remember { mutableStateOf("") }
    var id by remember { mutableStateOf<Long?>(null) }
    var yakun by remember { mutableStateOf<KbYozNatija?>(null) }
    var fotoXabar by remember { mutableStateOf<String?>(null) }
    var fotoBand by remember { mutableStateOf(false) }
    val xulosa = kbXulosa(bandlar)

    KbYukla(ctx, ctx.api.kompaniyaId, { ctx.api.obyektlar() }) { obyektlar, _ ->
        val yak = yakun
        if (yak != null) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                KbSarlavha(t("Tekshiruv yakunlandi"), tanlov?.obyektNom)
                if (yak.natija == "mos") QNote(t("Hammasi mos. Kamchilik yo‘q."), tone = QTone.Ok)
                else QNote(t("Kamchiliklar topildi. Pudratchiga predpisaniya berildi") + ": " + yak.predpisaniyalar, tone = QTone.Warn)
                if (yak.yaratilmadi) QNote(t("Predpisaniya yaratilmadi. Saytda tekshiring."), tone = QTone.Warn)
                KbSaytda(ctx, "nazorat", "Predpisaniyalarni ko‘rish — saytda")
            }
            return@KbYukla
        }
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            KbSarlavha(t("Yangi tekshiruv"), t("Obyektni tanlang, ish turini belgilang, har bandni tekshiring"))
            QPanel {
                QSelect(tanlov, obyektlar, { it.obyektNom + " — " + it.qarshiNom }, { tanlov = it }, title = t("Obyekt"), placeholder = t("Tanlang…"), fill = true)
                QSelect(shablon, KbShablonlar.HAMMASI.map { it.kalit }, { k -> t(KbShablonlar.top(k)?.nom ?: k) }, { k ->
                    if (k != shablon) { shablon = k; bandlar = boshBandlar(k) }
                }, title = t("Ish turi"), fill = true)
                if (bandlar.any { it.natija != "yoq" }) QHint(t("Ish turini almashtirsangiz joriy belgilar o‘chadi."))
                QDateField(sana, { sana = it }, Modifier.fillMaxWidth(), label = t("Sana"))
                QInput(joy, { joy = it }, Modifier.fillMaxWidth(), label = t("Joy (qavat, o‘q, uchastka)"))
            }
            bandlar.forEachIndexed { i, b ->
                QPanel {
                    Text(b.nom, style = Q.type.titleSmall, color = Q.colors.text)
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf("mos" to "Mos", "mos_emas" to "Mos emas", "yoq" to "Tekshirilmadi").forEach { (v, nom) ->
                            QButton(t(nom), { bandlar = bandlar.mapIndexed { k, x -> if (k == i) x.copy(natija = v) else x }; yakun = null },
                                kind = if (b.natija == v) QButtonKind.Primary else QButtonKind.Secondary)
                        }
                    }
                    if (b.natija == "mos_emas") {
                        QInput(b.izoh, { v -> bandlar = bandlar.mapIndexed { k, x -> if (k == i) x.copy(izoh = v) else x } }, Modifier.fillMaxWidth(), label = t("Nima to‘g‘ri emas"), singleLine = false, minLines = 2)
                        QSelect(b.muhimlik, listOf("past", "oddiy", "yuqori", "kritik"), { m -> t(muhimlikNomi(m)) }, { m -> bandlar = bandlar.mapIndexed { k, x -> if (k == i) x.copy(muhimlik = m) else x } }, title = t("Muhimligi"), fill = true)
                        val fayl = ctx.fayl
                        if (fayl != null && tanlov != null) Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                            val foto: (Boolean) -> Unit = foto@{ kamera ->
                                val ob = tanlov ?: return@foto
                                if (fotoBand) return@foto
                                fotoBand = true; fotoXabar = null
                                scope.launch {
                                    val r = fayl.tanlaVaYukla(ob.obyektId, KbTuri.TEKSHIRUV_FOTO, kamera)
                                    fotoBand = false
                                    when (r) {
                                        null -> Unit
                                        is KOut.Ok -> bandlar = bandlar.mapIndexed { k, x -> if (k == i) x.copy(hujjatlar = x.hujjatlar + r.v) else x }
                                        is KOut.Fail -> fotoXabar = r.matn(t)
                                    }
                                }
                            }
                            QButton(t("Foto qo‘shish") + " (${b.hujjatlar.size})", { foto(false) }, loading = fotoBand)
                            if (fayl.kameraBor) QButton(t("Kamera"), { foto(true) }, kind = QButtonKind.Secondary, enabled = !fotoBand)
                        } else if (tanlov == null) QHint(t("Foto qo‘shish uchun avval obyektni tanlang."))
                    }
                }
            }
            fotoXabar?.let { QNote(it, tone = QTone.Danger) }
            QPanel {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                    QInput(qosh, { qosh = it }, Modifier.weight(1f), label = t("Qo‘shimcha band"))
                    QButton(t("Qo‘shish"), {
                        val nom = qosh.trim()
                        if (nom.length >= 2) { bandlar = bandlar + KbBand("x${bandlar.size + 1}", nom, "yoq", "", "yuqori", emptyList()); qosh = "" }
                    })
                }
            }
            QInput(izoh, { izoh = it }, Modifier.fillMaxWidth(), label = t("Umumiy izoh"), singleLine = false, minLines = 2)
            if (xulosa.mosEmas > 0) QInput(muddat, { muddat = it.filter { c -> c.isDigit() }.take(2) }, Modifier.fillMaxWidth(),
                label = t("Kamchilikni bartaraf etish muddati (kun)"), placeholder = kbMuddatTaklif(bandlar.firstOrNull { it.natija == "mos_emas" }?.muhimlik).toString())
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                QChip(t("Mos") + ": ${xulosa.mos}", tone = QTone.Ok); QChip(t("Mos emas") + ": ${xulosa.mosEmas}", tone = QTone.Danger); QChip(t("Tekshirilmadi") + ": ${xulosa.yoq}")
            }
            if (!xulosa.tayyor) xulosa.muammolar.take(4).forEach { QHint("• " + it) }
            KbXabar(amal)
            fun yoz(yakunla: Boolean) {
                val ob = tanlov
                if (ob == null) { amal.xabar = false to t("Avval obyektni tanlang"); return }
                val y = KbTekshiruvYozuv(id, ob.aloqaId, ob.obyektId, sana, KbShablonlar.top(shablon)?.nom ?: "Boshqa ish", joy, bandlar, izoh, yakunla, muddat.toIntOrNull())
                amal.bajar(scope, ctx, if (yakunla) "Tekshiruv yakunlandi" else "Qoralama saqlandi", { ctx.api.tekshiruvYoz(y, opId) }) { r ->
                    id = r.id
                    if (yakunla && r.holat == "yakunlandi") yakun = r
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                QButton(t("Qoralama saqlash"), { yoz(false) }, enabled = !amal.busy)
                QButton(t("Yakunlash"), { yoz(true) }, kind = QButtonKind.Primary, enabled = xulosa.tayyor && !amal.busy, loading = amal.busy)
            }
        }
    }
}

private fun boshBandlar(kalit: String): List<KbBand> = KbShablonlar.top(kalit)?.bandlar.orEmpty().map { KbBand(it.kod, it.nom, "yoq", "", "yuqori", emptyList()) }

private fun muhimlikNomi(m: String): String = when (m) { "past" -> "Past"; "oddiy" -> "Oddiy"; "yuqori" -> "Yuqori"; "kritik" -> "Kritik"; else -> m }

// ---------------------------------------------------------------- jurnal

@Composable
private fun JurnalEkran(ctx: KbContext) {
    val t = ctx.t
    var dan by remember { mutableStateOf(kbKunOldin(ctx.bugun(), 30)) }
    var gacha by remember { mutableStateOf(ctx.bugun()) }
    var qo by remember { mutableStateOf(Pair(dan, gacha)) }
    var ochiq by remember { mutableStateOf<Long?>(null) }
    KbSarlavha(t("Tekshiruv jurnali"), t("Davr bo‘yicha o‘tkazilgan tekshiruvlar."))
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
        QDateField(dan, { dan = it }, Modifier.fillMaxWidth(0.4f), label = t("Dan"))
        QDateField(gacha, { gacha = it }, Modifier.fillMaxWidth(0.5f), label = t("Gacha"))
    }
    QButton(t("Ko‘rsatish"), { qo = dan to gacha; ochiq = null }, kind = QButtonKind.Primary)
    KbYukla(ctx, qo, { ctx.api.tekshiruvlar(qo.first, qo.second) }) { royxat, _ ->
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (royxat.isEmpty()) QHint(t("Bu davrda tekshiruv yo‘q."))
            royxat.forEach { x ->
                QPanel {
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text(x.sana.take(10) + " · " + (x.obyektNom ?: "—"), style = Q.type.titleSmall, color = Q.colors.text)
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        QChip(holatNomi(t, x.holat), tone = holatTone(x.holat))
                        if (x.natija != null) QChip(natijaNomi(t, x.natija), tone = natijaTone(x.natija))
                        QChip(t("Predpisaniya") + ": ${x.predpisaniyaSoni}")
                    }
                    QHint(x.ishTuri + (x.joy?.let { " · $it" } ?: ""))
                    QButton(if (ochiq == x.id) t("Yopish") else t("Batafsil"), { ochiq = if (ochiq == x.id) null else x.id }, kind = QButtonKind.Ghost)
                    if (ochiq == x.id) TekshiruvTafsilot(ctx, x.id)
                }
            }
            val h = ctx.hujjat
            if (h == null) KbSaytda(ctx, "nazorat/jurnal", "Excel jurnal — saytda")
            else {
                val dan0 = qo.first; val gacha0 = qo.second
                uz.anncorp.qurai.ui.hujjat.HujjatTugma(
                    t, h, t("Excel jurnal"), t("Excel jurnal yuklab olinsinmi?"), listOf("${kbKunMatn(dan0)} - ${kbKunMatn(gacha0)}"),
                    { dz -> NazoratJurnal.spec(royxat, dan0, gacha0, ctx.api.kompaniyaId, ctx.kompaniyaNom, ctx.bugun(), dz) },
                    enabled = royxat.any { it.holat == "yakunlandi" },
                )
            }
        }
    }
}

@Composable
private fun TekshiruvTafsilot(ctx: KbContext, id: Long) {
    val t = ctx.t
    KbYukla(ctx, id, { ctx.api.tekshiruvTafsilot(id) }) { d, _ ->
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            d.tekshiruv.bandlar.forEach { b ->
                Column {
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                        QChip(natijaNomi(t, if (b.natija == "yoq") null else b.natija), tone = natijaTone(b.natija))
                        Text(b.nom, style = Q.type.bodySmall, color = Q.colors.text)
                    }
                    if (b.izoh.isNotBlank()) QHint(b.izoh)
                }
            }
            if (!d.tekshiruv.izoh.isNullOrBlank()) QKv(t("Izoh"), d.tekshiruv.izoh)
            d.predpisaniyalar.forEach { p ->
                QHint("• " + p.sarlavha + " — " + holatNomi(t, p.holat) + (p.muddat?.let { " · " + it.take(10) } ?: "") + if (p.kechikkan) " · " + t("kechikkan") else "")
            }
            if (d.fotolar.isNotEmpty()) QHint(t("Fotolar") + ": ${d.fotolar.size} " + t("(saytda ko‘rinadi)"))
        }
    }
}

// ---------------------------------------------------------------- hujjat qabuli (taqdimlar) — texnadzor va buyurtmachi

@Composable
internal fun QabulEkran(ctx: KbContext, buyurtmachi: Boolean) {
    val t = ctx.t
    KbYukla(ctx, buyurtmachi, { ctx.api.taqdimlar() }) { royxat, reload ->
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            KbSarlavha(t("Hujjat qabuli"), t("Sizga yuborilgan hujjatlar. Qaror serverda tekshiriladi."))
            if (royxat.isEmpty()) QHint(t("Hujjat yo‘q."))
            royxat.forEach { x -> key(x.id) { TaqdimKarta(ctx, x, buyurtmachi, reload) } }
        }
    }
}

private val QARORLAR = listOf("qabul" to "Qabul qilish", "tuzatish" to "Tuzatishga", "rad" to "Rad etish")

@Composable
private fun TaqdimKarta(ctx: KbContext, x: KbTaqdim, buyurtmachi: Boolean, reload: () -> Unit) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    val amal = remember { KbAmal() }
    var ochiq by remember { mutableStateOf(false) }
    var izoh by remember { mutableStateOf("") }
    QPanel {
        Text(x.nom + (x.oy?.let { " · " + it.take(7) } ?: ""), style = Q.type.titleSmall, color = Q.colors.text)
        QHint((x.qarshiNom ?: "—") + " · " + (x.obyektNom ?: "—"))
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
            QChip(holatNomi(t, x.holat), tone = holatTone(x.holat))
            QChip(kbPul(x.summa))
        }
        if (!x.qarorIzoh.isNullOrBlank()) QHint(t("Qaror izohi") + ": " + x.qarorIzoh)
        if (x.kutmoqda && buyurtmachi) {
            // Buyurtmachining hujjat qarori (`qaror`) qurilmaga ochilmagan: imzolangan sayt sahifasi.
            KbSaytda(ctx, "zakazchik", "Qaror berish — saytda")
        } else if (x.kutmoqda) {
            QButton(if (ochiq) t("Yopish") else t("Ko‘rish va qaror"), { ochiq = !ochiq }, kind = QButtonKind.Ghost)
            if (ochiq) {
                if (x.resurs == "f2") F2Tekshiruv(ctx, x.id)
                QInput(izoh, { izoh = it }, Modifier.fillMaxWidth(), label = t("Izoh (tuzatish va rad etishda majburiy)"), singleLine = false, minLines = 2)
                KbXabar(amal)
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    QARORLAR.forEach { (q, nom) ->
                        val kerak = q != "qabul"
                        val yaroqli = !kerak || izoh.trim().length >= 3
                        QButton(t(nom), {
                            amal.bajar(scope, ctx, "Qaror yuborildi", { ctx.api.nazoratQaror(x.id, q, izoh) }, { reload() })
                        }, kind = if (q == "qabul") QButtonKind.Primary else if (q == "rad") QButtonKind.Danger else QButtonKind.Secondary, enabled = yaroqli && !amal.busy)
                    }
                }
            }
        }
    }
}

@Composable
private fun F2Tekshiruv(ctx: KbContext, taqdimId: Long) {
    val t = ctx.t
    KbYukla(ctx, taqdimId, { ctx.api.f2Tekshiruv(taqdimId) }) { c, _ ->
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            QNote(
                if (c.toza) t("Tekshiruv: muammo topilmadi.") else t("Tekshiruv: e’tibor talab qiladigan joylar bor."),
                tone = if (c.toza) QTone.Ok else QTone.Warn,
            )
            QHint(t("Qatorlar") + ": ${c.qator} · " + t("Yashirin ish") + ": ${c.yashirin} · " + t("Akt yo‘q") + ": ${c.aktYoq} · " + t("Akt kutmoqda") + ": ${c.aktKutmoqda} · " + t("Hajm oshgan") + ": " + kbSon(c.hajmOshgan))
            c.muammolar.take(8).forEach { m ->
                QHint("• " + (m.nom ?: m.kod ?: "—") + ": " + m.turi + (if (m.f2Hajm != null || m.faktHajm != null) " (F-2 ${kbHajm(m.f2Hajm)} / " + t("fakt") + " ${kbHajm(m.faktHajm)}${m.birlik?.let { " $it" } ?: ""})" else ""))
            }
        }
    }
}
