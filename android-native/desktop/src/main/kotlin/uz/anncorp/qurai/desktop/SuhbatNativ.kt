package uz.anncorp.qurai.desktop

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.put
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QCard
import uz.anncorp.qurai.ui.components.QDialog
import uz.anncorp.qurai.ui.components.QEmpty
import uz.anncorp.qurai.ui.components.QError
import uz.anncorp.qurai.ui.components.QInput
import uz.anncorp.qurai.ui.components.QLoading
import uz.anncorp.qurai.ui.components.QNote
import uz.anncorp.qurai.ui.components.QSelect
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.icons.QIcons
import uz.anncorp.qurai.ui.screens.QSuhbatHolat
import uz.anncorp.qurai.ui.screens.QSuhbatOyna
import uz.anncorp.qurai.ui.screens.QSuhbatOynaMatn
import uz.anncorp.qurai.ui.screens.QXabarHolat
import uz.anncorp.qurai.ui.screens.QXabarUi
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.smeta.core.bitim.Bitim
import uz.anncorp.smeta.core.bitim.BitimKorinish
import uz.anncorp.smeta.core.bitim.BitimQator
import uz.anncorp.smeta.core.data.HLoyiha
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.core.suhbat.KutilayotganXabar
import uz.anncorp.smeta.core.suhbat.PushHodisa
import uz.anncorp.smeta.core.suhbat.QidirJavob
import uz.anncorp.smeta.core.suhbat.RoyxatElement
import uz.anncorp.smeta.core.suhbat.RoyxatJavob
import uz.anncorp.smeta.core.suhbat.SozlamaJavob
import uz.anncorp.smeta.core.suhbat.SuhbatInfo
import uz.anncorp.smeta.core.suhbat.SuhbatInfoJavob
import uz.anncorp.smeta.core.suhbat.SuhbatMaxfiylik
import uz.anncorp.smeta.core.suhbat.SuhbatNatija
import uz.anncorp.smeta.core.suhbat.SuhbatOdam
import uz.anncorp.smeta.core.suhbat.SuhbatOynaHolat
import uz.anncorp.smeta.core.suhbat.SuhbatOynaMantiq
import uz.anncorp.smeta.core.suhbat.SuhbatProfil
import uz.anncorp.smeta.core.suhbat.SuhbatQoida
import uz.anncorp.smeta.core.suhbat.SuhbatXabar
import uz.anncorp.smeta.core.suhbat.SuhbatXabarKlient
import uz.anncorp.smeta.core.suhbat.TarixJavob
import uz.anncorp.smeta.core.suhbat.YuborJavob
import java.time.Instant
import java.time.ZoneId
import java.util.UUID

/*
 * NATIVE chat on Windows (before: the site page inside a web view). Same data as the site: POST /api/suhbat (`tarix`, `yubor`, `oqildi`, `dm`,
 * `guruh`, `qidir`, `sozlama`, `sozlama_yoz`) through the shared [SuhbatXabarKlient]; the bubbles/input are the shared ui-common [QSuhbatOyna].
 * No polling: a chat is read when opened, on F5 / «Yangilash» and on the WS push for this chat. Writes are online only; an unsent message stays
 * in the window with «Qayta yuborish» (same klient_id = the server keeps one copy), the typed text is never lost.
 * Also here: «Yangi suhbat» / «Yangi obyekt» dialogs (the two «+» actions), the object page «Bitimlar» tab and «Men → Maxfiylik».
 */

/**
 * What the Windows shell draws itself on top of the shared registry resolution (the parity table [WindowsParitetInventarTest] reads THIS,
 * the shell renders from THIS — one source, so the table cannot claim a native place the shell does not draw).
 */
object WinNativ {
    /** Object page tabs drawn natively although the registry page has no own app screen: «Bitimlar» ([ObyektBitimlar]). */
    val OBYEKT_TAB = setOf("bitimlar")
    /** «+» items opened as native dialogs ([YangiObyektDialog], [YangiSuhbatDialog]). */
    val QOSHISH = setOf("obyekt", "chat")
    /** The chat window is native ([ChatOynaNativ]). */
    const val CHAT = true

    fun obyektTablari(mavjud: Set<String>): List<uz.anncorp.smeta.core.qobiq.IlovaObyektTab> =
        uz.anncorp.smeta.core.qobiq.QobiqIlova.obyektSahifaTablari(mavjud).filter { it.sahifa.native || it.kod in OBYEKT_TAB }
}

/** Pure helpers of the native chat (unit-tested in SuhbatNativTest). */
object SuhbatNativ {
    fun natija(r: SuhbatNatija<*>): QSuhbatHolat = when (r) {
        is SuhbatNatija.Tayyor -> QSuhbatHolat.Tayyor
        SuhbatNatija.Yopiq -> QSuhbatHolat.Yopiq
        SuhbatNatija.Tarmoq -> QSuhbatHolat.Oflayn
        is SuhbatNatija.Xato -> QSuhbatHolat.Xato
    }

    /** «14:05» today, «21.12 14:05» otherwise (local time); 0 = no label. */
    fun vaqt(ms: Long, hozir: Long, zona: ZoneId = ZoneId.systemDefault()): String {
        if (ms <= 0) return ""
        val t = Instant.ofEpochMilli(ms).atZone(zona)
        val bugun = Instant.ofEpochMilli(hozir).atZone(zona).toLocalDate()
        val soat = String.format("%02d:%02d", t.hour, t.minute)
        return if (t.toLocalDate() == bugun) soat else String.format("%02d.%02d %s", t.dayOfMonth, t.monthValue, soat)
    }

    /** Window state -> bubbles: server messages by seq, then the ones still being sent (or failed) at the bottom. */
    fun pufaklar(h: SuhbatOynaHolat, men: Long?, profillar: Map<String, SuhbatProfil>, guruh: Boolean, hozir: Long, ochirildi: String, media: String, zona: ZoneId = ZoneId.systemDefault()): List<QXabarUi> =
        h.xabarlar.map { x ->
            val meniki = men != null && x.muallif == men
            QXabarUi(
                kalit = "s" + x.seq, matn = SuhbatOynaMantiq.korinish(x, ochirildi, media).orEmpty(), meniki = meniki,
                muallif = if (guruh && !meniki) SuhbatOynaMantiq.muallif(profillar, x.muallif) else null, vaqt = vaqt(x.vaqt, hozir, zona),
                ochirilgan = x.ochirildi, tahrirlangan = x.tahrirlandi != null && !x.ochirildi,
            )
        } + h.kutilayotgan.map { k ->
            QXabarUi(k.klientId, k.matn, true, null, vaqt(k.vaqt, hozir, zona), if (k.xato == null) QXabarHolat.Yuborilmoqda else QXabarHolat.Xato)
        }

    /** Should the read cursor be moved (only forward, only when the list says it is behind). */
    fun oqildiKerak(element: RoyxatElement?, seq: Long?): Boolean = seq != null && (element == null || element.oqilgan < seq)

    /** The site's object page «Bitimlar» tab read: GET /api/bitim?kompaniya_id&obyekt_id&sarlavha=1 (same path as `api.ts sarlavhaOl`). */
    fun obyektBitimYoli(kompaniyaId: Long, obyektId: Long): String = "/api/bitim?kompaniya_id=$kompaniyaId&obyekt_id=$obyektId&sarlavha=1"

    /** The site's «Yangi obyekt» body (`sbT2ObyektYarat`): /api/sb-yoz `obyekt_yarat`, loyiha optional, one operation_id per attempt. */
    fun obyektYaratTana(kompaniyaId: Long, loyihaId: Long?, nom: String, operationId: String): JsonObject = buildJsonObject {
        put("amal", "obyekt_yarat"); put("kompaniya_id", kompaniyaId); put("loyiha_id", loyihaId?.let(::JsonPrimitive) ?: kotlinx.serialization.json.JsonNull)
        put("nom", nom.trim().take(300)); put("operation_id", operationId)
    }

    sealed interface ObyektNatija {
        data class Yaratildi(val id: Long) : ObyektNatija
        data object Oflayn : ObyektNatija
        data class Xato(val matn: String) : ObyektNatija
    }

    /** sb-yoz answers 200 even for a rejection (`ok:false`, `error`/`xato`/`code`): only `ok:true` + `obyekt_id` is success. */
    fun obyektNatija(status: Int, body: JsonElement?): ObyektNatija {
        if (status == 0) return ObyektNatija.Oflayn
        val o = body as? JsonObject
        val ok = (o?.get("ok") as? JsonPrimitive)?.content == "true"
        val id = (o?.get("obyekt_id") as? JsonPrimitive)?.content?.toLongOrNull()
        if (status in 200..299 && ok && id != null) return ObyektNatija.Yaratildi(id)
        val m = listOf("xato", "error", "code").firstNotNullOfOrNull { k -> (o?.get(k) as? JsonPrimitive)?.content?.takeIf { it.isNotBlank() } }
        return ObyektNatija.Xato(m ?: "HTTP $status")
    }
}

/** Synthetic chats of the demo (never a real account): in-memory, answers the same `/api/suhbat` shapes as the server. */
object DemoSuhbat {
    private val json = Json { ignoreUnknownKeys = true; encodeDefaults = true }
    private const val MEN = 1L
    private val boshlangich = System.currentTimeMillis()
    private val profillar = mapOf(
        "1" to SuhbatProfil(1, "Demo foydalanuvchi"), "2" to SuhbatProfil(2, "Aziz (prorab)", "demo_prorab"),
        "3" to SuhbatProfil(3, "Dilnoza (PTO)", "demo_pto"), "4" to SuhbatProfil(4, "Sardor (ta'minot)"), "5" to SuhbatProfil(5, "Malika (texnadzor)"),
    )
    private const val GURUH = "g-0d0e0f10-1112-4314-8516-171819202122"
    private data class Chat(val id: String, val turi: String, val nom: String?, val hamroh: Long?, val xabarlar: MutableList<SuhbatXabar>, var oqilgan: Long)
    private fun x(s: String, seq: Long, m: Long, daq: Long, matn: String) = SuhbatXabar(s, seq, "demo-$s-$seq", m, boshlangich - daq * 60_000, "matn", matn)
    private val chatlar = mutableListOf(
        Chat("dm-1-2", "dm", null, 2, mutableListOf(
            x("dm-1-2", 1, 2, 95, "Assalomu alaykum. Bugun 2-qavat plitasiga beton quyamiz."),
            x("dm-1-2", 2, 1, 90, "Va alaykum assalom. Armatura aktini texnadzor imzoladimi?"),
            x("dm-1-2", 3, 2, 40, "Ha, imzoladi. Rasmni fakt bilan birga yukladim."),
        ), 2),
        Chat(GURUH, "guruh", "Demo obyekt — brigada", null, mutableListOf(
            x(GURUH, 1, 3, 300, "Ertaga ertalab soat 8:00 da yig'ilish."),
            x(GURUH, 2, 4, 200, "Sement kelishi kechikadi, tushdan keyin bo'ladi."),
            x(GURUH, 3, 5, 15, "Yashirin ishlar aktini ko'rib chiqdim, izoh qoldirdim."),
        ), 1),
        Chat("dm-1-3", "dm", null, 3, mutableListOf(x("dm-1-3", 1, 3, 1500, "F-2 qoralamasi tayyor, ko'rib chiqing.")), 1),
    )

    @Synchronized fun royxat(): RoyxatJavob = RoyxatJavob(MEN, chatlar.map { c ->
        val o = c.xabarlar.last()
        RoyxatElement(c.id, c.turi, c.nom, null, c.hamroh, o.seq, o.vaqt, o.muallif, o.matn, c.oqilgan, (o.seq - c.oqilgan).toInt().coerceAtLeast(0))
    }, profillar)

    private fun ok(e: JsonElement): SuhbatNatija<JsonObject> = SuhbatNatija.Tayyor(JsonObject(e.jsonObject + ("ok" to JsonPrimitive(true))))
    private fun s(b: JsonObject, k: String) = (b[k] as? JsonPrimitive)?.content

    @Synchronized private fun javob(b: JsonObject): SuhbatNatija<JsonObject> {
        val c = chatlar.firstOrNull { it.id == s(b, "suhbat") }
        return when (s(b, "amal")) {
            "tarix" -> if (c == null) SuhbatNatija.Xato("TOPILMADI", 404) else {
                val oldin = s(b, "oldin")?.toLongOrNull()
                val r = c.xabarlar.filter { oldin == null || it.seq < oldin }.takeLast(50)
                ok(json.encodeToJsonElement(TarixJavob.serializer(), TarixJavob(r, yana = false)))
            }
            "yubor" -> if (c == null) SuhbatNatija.Xato("TOPILMADI", 404) else {
                val kid = s(b, "klient_id").orEmpty()
                val x = c.xabarlar.firstOrNull { it.klientId == kid }
                    ?: SuhbatXabar(c.id, (c.xabarlar.maxOfOrNull { it.seq } ?: 0) + 1, kid, MEN, System.currentTimeMillis(), "matn", s(b, "matn")).also { c.xabarlar += it; c.oqilgan = it.seq }
                ok(json.encodeToJsonElement(YuborJavob.serializer(), YuborJavob(x)))
            }
            "oqildi" -> { c?.let { it.oqilgan = maxOf(it.oqilgan, s(b, "seq")?.toLongOrNull() ?: 0) }; ok(JsonObject(emptyMap())) }
            "qidir" -> {
                val q = s(b, "soz").orEmpty().trim().lowercase().removePrefix("@")
                val r = profillar.values.filter { it.id != MEN && (it.ism.lowercase().contains(q) || it.username?.contains(q) == true) }.map { SuhbatOdam(it.id, it.ism, it.username, true) }
                ok(json.encodeToJsonElement(QidirJavob.serializer(), QidirJavob(r)))
            }
            "dm" -> {
                val h = s(b, "hamroh")?.toLongOrNull() ?: return SuhbatNatija.Xato("TALAB_NOTOGRI", 400)
                val id = "dm-${minOf(MEN, h)}-${maxOf(MEN, h)}"
                if (chatlar.none { it.id == id }) chatlar += Chat(id, "dm", null, h, mutableListOf(), 0)
                ok(json.encodeToJsonElement(SuhbatInfoJavob.serializer(), SuhbatInfoJavob(SuhbatInfo(id, "dm"), profillar.filterKeys { it == h.toString() })))
            }
            "guruh" -> {
                val id = "g-" + (s(b, "klient_id") ?: UUID.randomUUID().toString())
                if (chatlar.none { it.id == id }) chatlar += Chat(id, "guruh", s(b, "nom"), null, mutableListOf(), 0)
                ok(json.encodeToJsonElement(SuhbatInfoJavob.serializer(), SuhbatInfoJavob(SuhbatInfo(id, "guruh", s(b, "nom")))))
            }
            "sozlama" -> ok(json.encodeToJsonElement(SozlamaJavob.serializer(), SozlamaJavob(sozlama.toMap(), bloklar.mapNotNull { profillar[it.toString()] }, kontaktlar.mapNotNull { profillar[it.toString()] })))
            "blok", "kontakt" -> {
                val id = s(b, "id")?.toLongOrNull() ?: return SuhbatNatija.Xato("TALAB_NOTOGRI", 400)
                val set = if (s(b, "amal") == "blok") bloklar else kontaktlar
                if (s(b, "yoq") == "true") set += id else set -= id
                ok(JsonObject(emptyMap()))
            }
            "sozlama_yoz" -> {
                (b["sozlama"] as? JsonObject)?.forEach { (k, v) -> runCatching { sozlama[k] = json.decodeFromJsonElement(SuhbatQoida.serializer(), v) } }
                ok(JsonObject(emptyMap()))
            }
            else -> SuhbatNatija.Xato("TALAB_NOTOGRI", 400)
        }
    }
    private val kontaktlar = mutableSetOf(2L, 3L)
    private val bloklar = mutableSetOf<Long>()
    private val sozlama = SuhbatMaxfiylik.QATORLAR.associate { it.kalit to SuhbatQoida(if (it.kalit == "yozish" || it.kalit == "guruh") "kontakt" else "hamma") }.toMutableMap()

    /** [oflayn] = the demo's offline switch: then every call is a network error (the offline state can be seen without a real network). */
    fun klient(oflayn: () -> Boolean): SuhbatXabarKlient = SuhbatXabarKlient({ b -> delay(150); if (oflayn()) SuhbatNatija.Tarmoq else javob(b) })
}

/** Text typed in a chat but not sent yet survives switching chats / sections (memory only, per chat). */
private object ChatQoralama { val matn = HashMap<String, String>() }

/** The native conversation pane (replaces the site page in the web view). */
@Composable
fun ChatOynaNativ(sv: Services, chatId: String, nom: String, royxat: SuhbatHolati, onlayn: Boolean, onOrqaga: (() -> Unit)?, tick: Int) {
    val klient = sv.suhbatIchi
    val scope = rememberCoroutineScope()
    var h by remember(chatId) { mutableStateOf(SuhbatOynaHolat(chatId)) }
    var yuk by remember(chatId) { mutableStateOf(QSuhbatHolat.Yuklanmoqda) }
    var matn by remember(chatId) { mutableStateOf(ChatQoralama.matn[chatId].orEmpty()) }
    var qayta by remember(chatId) { mutableIntStateOf(0) }
    val guruh = chatId.startsWith("g-")
    val element = royxat.holat.royxat.firstOrNull { it.suhbat == chatId }

    LaunchedEffect(chatId, qayta, tick, sv.demo) {
        val r = klient.tarix(chatId, null)
        yuk = SuhbatNativ.natija(r)
        if (r is SuhbatNatija.Tayyor) {
            h = SuhbatOynaMantiq.tarixKeldi(h, r.qiymat, eski = false)
            val seq = SuhbatOynaMantiq.oqildiSeq(h)
            if (SuhbatNativ.oqildiKerak(royxat.holat.royxat.firstOrNull { it.suhbat == chatId }, seq) && seq != null) {
                if (klient.oqildi(chatId, seq) is SuhbatNatija.Tayyor) royxat.yangila()
            }
        } else if (r is SuhbatNatija.Xato) Log.i("suhbat tarix ${r.status} ${r.kod}")
    }
    // A new message of THIS chat (WS push) or a reconnect: read the latest page once (no polling).
    LaunchedEffect(chatId, sv) { if (!sv.demo) sv.push.hodisa.collect { e -> if ((e is PushHodisa.Xabar && e.suhbat == chatId) || e is PushHodisa.Qayta) qayta++ } }

    fun yubor(k: KutilayotganXabar) {
        scope.launch {
            when (val r = klient.yubor(k.suhbat, k.klientId, k.matn, k.javobSeq)) {
                is SuhbatNatija.Tayyor -> { h = SuhbatOynaMantiq.qabulQilindi(h, r.qiymat); royxat.yangila() }
                SuhbatNatija.Tarmoq -> h = SuhbatOynaMantiq.xato(h, k.klientId, "TARMOQ")
                SuhbatNatija.Yopiq -> h = SuhbatOynaMantiq.xato(h, k.klientId, "YOPIQ")
                is SuhbatNatija.Xato -> { Log.i("suhbat yubor ${r.status} ${r.kod}"); h = SuhbatOynaMantiq.xato(h, k.klientId, r.kod) }
            }
        }
    }
    val yuborsaBoladi = onlayn && yuk != QSuhbatHolat.Yopiq && SuhbatOynaMantiq.yaroqli(matn)
    val hozir = System.currentTimeMillis()
    val pufak = remember(h, royxat.holat, I18n.lang) { SuhbatNativ.pufaklar(h, royxat.holat.men, royxat.holat.profillar, guruh, hozir, st("Xabar o‘chirildi"), st("Fayl")) }
    val izoh = when {
        !onlayn -> st("Aloqa yo‘q: xabar yuborib bo‘lmaydi.")
        guruh -> st("Guruh")
        else -> element?.hamroh?.let { royxat.holat.profillar[it.toString()]?.username }?.let { "@$it" }
    }
    QSuhbatOyna(
        sarlavha = nom, guruh = guruh, xabarlar = pufak, yuk = if (!onlayn && yuk == QSuhbatHolat.Tayyor) QSuhbatHolat.Tayyor else yuk, yana = h.yana,
        matnQiymat = matn, onMatn = { matn = it; ChatQoralama.matn[chatId] = it },
        onYubor = {
            val t = matn.trim()
            if (yuborsaBoladi) {
                val k = KutilayotganXabar(UUID.randomUUID().toString(), chatId, t, null, System.currentTimeMillis())
                h = SuhbatOynaMantiq.kutilmoqda(h, k); matn = ""; ChatQoralama.matn.remove(chatId); yubor(k)
            }
        },
        yuborsaBoladi = yuborsaBoladi, izoh = izoh, matn = suhbatOynaMatn(), onOrqaga = onOrqaga, onYangila = { qayta++ },
        onEski = {
            val o = SuhbatOynaMantiq.oldin(h)
            if (o != null) scope.launch { (klient.tarix(chatId, o) as? SuhbatNatija.Tayyor)?.let { h = SuhbatOynaMantiq.tarixKeldi(h, it.qiymat, eski = true) } }
        },
        onQayta = { kid -> if (onlayn) h.kutilayotgan.firstOrNull { it.klientId == kid }?.let { k -> h = SuhbatOynaMantiq.qayta(h, kid); yubor(k) } },
        amallar = element?.hamroh?.takeIf { !guruh }?.let { id -> { KontaktAmallar(klient, id, onlayn) } },
    )
}

/** «Kontaktga qo'shish» / «Bloklash» in a 1:1 chat (the server's kontakt / blok actions). Nothing is shown until the server said the current state. */
@Composable
private fun KontaktAmallar(klient: SuhbatXabarKlient, id: Long, onlayn: Boolean) {
    val scope = rememberCoroutineScope()
    var s by remember(id) { mutableStateOf<SozlamaJavob?>(null) }
    var qayta by remember(id) { mutableIntStateOf(0) }
    var band by remember(id) { mutableStateOf(false) }
    var xato by remember(id) { mutableStateOf(false) }
    LaunchedEffect(id, qayta, onlayn) { (klient.sozlama() as? SuhbatNatija.Tayyor)?.let { s = it.qiymat } }
    val v = s ?: return
    val kontakt = v.kontaktlar.any { it.id == id }
    val blok = v.bloklangan.any { it.id == id }
    fun bajar(amal: suspend () -> SuhbatNatija<Unit>) {
        band = true; xato = false
        scope.launch { if (amal() is SuhbatNatija.Tayyor) qayta++ else xato = true; band = false }
    }
    if (xato) Text(st("Amal bajarilmadi."), style = Q.type.bodySmall, color = Q.colors.danger)
    QButton(if (kontakt) st("Kontaktdan olib tashlash") else st("Kontaktga qo'shish"), { bajar { klient.kontakt(id, !kontakt) } }, kind = QButtonKind.Ghost, enabled = onlayn && !band)
    QButton(if (blok) st("Blokdan chiqarish") else st("Bloklash"), { bajar { klient.blok(id, !blok) } }, kind = if (blok) QButtonKind.Secondary else QButtonKind.Ghost, enabled = onlayn && !band)
}

private fun suhbatOynaMatn() = QSuhbatOynaMatn(
    xabarYozing = st("Xabar yozing…"), yuborish = st("Yuborish"), orqaga = st("Orqaga"), yangilash = st("Yangilash"), eski = st("Oldingi xabarlar"),
    bosh = st("Hali xabar yo‘q. Birinchi bo‘lib yozing."), xato = st("Xabarlarni yuklab bo‘lmadi."), oflayn = st("Aloqa yo‘q: xabar yuborib bo‘lmaydi."),
    yopiq = st("Suhbatlar hali yoqilmagan. Tez orada ishga tushadi."), yuborilmoqda = st("yuborilmoqda…"), yuborilmadi = st("yuborilmadi"),
    qayta = st("Qayta yuborish"), tahrirlangan = st("tahrirlangan"),
)

/** «+ → Yangi chat» (the site's «Yangi suhbat»): find a person (`qidir`) -> 1:1 (`dm`), or pick several + a name -> group (`guruh`). Online only. */
@Composable
fun YangiSuhbatDialog(sv: Services, onlayn: Boolean, onOchildi: (id: String, nom: String) -> Unit, onYop: () -> Unit) {
    val klient = sv.suhbatIchi
    val scope = rememberCoroutineScope()
    var soz by remember { mutableStateOf("") }
    var topildi by remember { mutableStateOf<List<SuhbatOdam>?>(null) }
    var qidirXato by remember { mutableStateOf<String?>(null) }
    var guruh by remember { mutableStateOf(false) }
    var tanlangan by remember { mutableStateOf<List<SuhbatOdam>>(emptyList()) }
    var guruhNom by remember { mutableStateOf("") }
    var band by remember { mutableStateOf(false) }
    var xato by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(soz) {
        qidirXato = null
        if (!SuhbatOynaMantiq.qidirsaBoladi(soz)) { topildi = null; return@LaunchedEffect }
        delay(300)
        when (val r = klient.qidir(soz.trim())) {
            is SuhbatNatija.Tayyor -> topildi = r.qiymat
            SuhbatNatija.Tarmoq -> { topildi = null; qidirXato = st("Aloqa yo‘q") }
            else -> { topildi = null; qidirXato = st("Amal bajarilmadi.") }
        }
    }
    fun xatoMatn(r: SuhbatNatija<*>) = when (r) {
        SuhbatNatija.Tarmoq -> st("Aloqa yo‘q"); SuhbatNatija.Yopiq -> st("Suhbatlar hali yoqilmagan. Tez orada ishga tushadi.")
        is SuhbatNatija.Xato -> if (r.kod == "RUXSAT_YOQ") st("Bu odam bilan yozishib bo‘lmaydi (maxfiylik sozlamasi).") else st("Amal bajarilmadi.")
        else -> null
    }
    fun dm(o: SuhbatOdam) {
        if (band || !onlayn) return
        band = true; xato = null
        scope.launch {
            val r = klient.dm(o.id)
            band = false
            if (r is SuhbatNatija.Tayyor) onOchildi(r.qiymat.info.id, o.ism.ifBlank { "#${o.id}" }) else xato = xatoMatn(r)
        }
    }
    val opId = remember { UUID.randomUUID().toString() }
    QDialog(
        st("Yangi suhbat"), onYop, dismissText = st("Bekor qilish"),
        confirm = if (guruh) st("Guruh yaratish") else null,
        confirmEnabled = onlayn && !band && guruhNom.isNotBlank() && tanlangan.isNotEmpty(),
        onConfirm = {
            band = true; xato = null
            scope.launch {
                val r = klient.guruh(opId, guruhNom.trim(), tanlangan.map { it.id }, null)
                band = false
                if (r is SuhbatNatija.Tayyor) onOchildi(r.qiymat.info.id, r.qiymat.info.nom ?: guruhNom.trim()) else xato = xatoMatn(r)
            }
        },
    ) {
        Column(Modifier.widthIn(min = 320.dp).heightIn(max = 460.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (!onlayn) QNote(st("Aloqa yo‘q: suhbat ochish uchun internet kerak."), tone = QTone.Warn)
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                QButton(st("Shaxsiy"), { guruh = false }, kind = if (!guruh) QButtonKind.Primary else QButtonKind.Secondary, icon = QIcons.User)
                QButton(st("Guruh"), { guruh = true }, kind = if (guruh) QButtonKind.Primary else QButtonKind.Secondary, icon = QIcons.Users)
            }
            if (guruh) {
                QInput(guruhNom, { guruhNom = it.take(120) }, label = st("Guruh nomi"))
                if (tanlangan.isNotEmpty()) Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    tanlangan.forEach { o -> QButton(o.ism, { tanlangan = tanlangan - o }, kind = QButtonKind.Ghost, icon = QIcons.X) }
                }
            }
            QInput(soz, { soz = it.take(80) }, placeholder = st("Ism, @username yoki telefon"), leading = QIcons.Search)
            qidirXato?.let { Text(it, style = Q.type.bodySmall, color = Q.colors.danger) }
            Column(Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                val r = topildi
                when {
                    r == null -> Text(st("Kamida 3 harf yozing."), style = Q.type.bodySmall, color = Q.colors.textDim)
                    r.isEmpty() -> Text(st("Hech kim topilmadi."), style = Q.type.bodySmall, color = Q.colors.textDim)
                    else -> r.forEach { o ->
                        Row(
                            Modifier.fillMaxWidth().clickable(enabled = onlayn && !band) { if (guruh) { if (o !in tanlangan) tanlangan = tanlangan + o } else dm(o) }.padding(vertical = 8.dp, horizontal = 4.dp),
                            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Text(o.ism.ifBlank { "#${o.id}" }, Modifier.weight(1f), style = Q.type.bodyMedium, color = Q.colors.text, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            o.username?.let { Text("@$it", style = Q.type.bodySmall, color = Q.colors.textDim) }
                            if (o.umumiyKompaniya) Text(st("Hamkasb"), style = Q.type.labelSmall, color = Q.colors.accentText)
                        }
                    }
                }
            }
            if (band) QLoading()
            xato?.let { Text(it, style = Q.type.bodySmall, color = Q.colors.danger) }
        }
    }
}

/** «+ → Yangi obyekt» (the site's TestObyektlar «Yangi obyekt»): name + optional project; /api/sb-yoz `obyekt_yarat`, online only. */
@Composable
fun YangiObyektDialog(sv: Services, kompaniyaId: Long?, loyihalar: List<HLoyiha>, onlayn: Boolean, onYaratildi: (Long) -> Unit, onYop: () -> Unit) {
    val scope = rememberCoroutineScope()
    var nom by remember { mutableStateOf("") }
    var loyiha by remember { mutableStateOf<HLoyiha?>(null) }
    var band by remember { mutableStateOf(false) }
    var xato by remember { mutableStateOf<String?>(null) }
    // One operation_id per dialog: a retry after a lost answer cannot create the object twice.
    val opId = remember { UUID.randomUUID().toString() }
    val yoq = HLoyiha(-1, st("Loyihasiz"))
    QDialog(
        st("Yangi obyekt"), onYop, dismissText = st("Bekor qilish"), confirm = st("Yaratish"),
        confirmEnabled = onlayn && !band && kompaniyaId != null && nom.isNotBlank(),
        onConfirm = {
            val cid = kompaniyaId ?: return@QDialog
            band = true; xato = null
            scope.launch {
                val r = runCatching { sv.api.bff("/api/sb-yoz", "POST", SuhbatNativ.obyektYaratTana(cid, loyiha?.id?.takeIf { it > 0 }, nom, opId)) }.getOrNull()
                band = false
                when (val n = SuhbatNativ.obyektNatija(r?.status ?: 0, r?.body)) {
                    is SuhbatNativ.ObyektNatija.Yaratildi -> onYaratildi(n.id)
                    SuhbatNativ.ObyektNatija.Oflayn -> xato = st("Aloqa yo‘q. Ulanish tiklangach qayta urinib ko‘ring.")
                    is SuhbatNativ.ObyektNatija.Xato -> { Log.i("obyekt_yarat rad"); xato = st("Amal bajarilmadi.") + " " + n.matn }
                }
            }
        },
    ) {
        Column(Modifier.widthIn(min = 320.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (!onlayn) QNote(st("Aloqa yo‘q: obyekt faqat onlayn yaratiladi. Yozganingiz saqlanib turadi."), tone = QTone.Warn)
            QInput(nom, { nom = it.take(300) }, label = st("Obyekt nomi"))
            if (loyihalar.isNotEmpty()) QSelect(loyiha ?: yoq, listOf(yoq) + loyihalar, { it.nom }, { loyiha = it.takeIf { l -> l.id > 0 } }, placeholder = st("Loyiha"))
            Text(st("Smeta, fakt va hujjatlar obyekt ochilgandan keyin qo‘shiladi."), style = Q.type.bodySmall, color = Q.colors.textDim)
            if (band) QLoading()
            xato?.let { Text(it, style = Q.type.bodySmall, color = Q.colors.danger) }
        }
    }
}

/** Object page «Bitimlar» tab (the site's `ObyektSahifa` BitimlarTab): deals of this object where we are a party; «Suhbat» opens the deal chat. */
@Composable
fun ObyektBitimlar(sv: Services, kompaniyaId: Long, obyektId: Long, tick: Int, onSuhbat: (Long) -> Unit) {
    var qayta by remember { mutableIntStateOf(0) }
    var r by remember(kompaniyaId, obyektId) { mutableStateOf<Pair<Int, List<BitimQator>?>?>(null) }
    LaunchedEffect(kompaniyaId, obyektId, tick, qayta) {
        val a = runCatching { sv.api.bff(SuhbatNativ.obyektBitimYoli(kompaniyaId, obyektId)) }.getOrNull()
        r = (a?.status ?: 0) to (if (a?.ok == true) Bitim.royxat(a.body) else null)
    }
    val t: (String, Map<String, Any>) -> String = { k, p -> SiteI18n.t(k, I18n.lang, p) }
    val v = r
    when {
        v == null -> QLoading()
        v.second == null && v.first == 0 -> QError(st("Aloqa yo‘q. Ulanish tiklangach qayta urinib ko‘ring."), onRetry = { qayta++ })
        v.second == null && v.first == 403 -> QNote(st("Bu bo‘limni ko‘rish huquqi yo‘q."))
        v.second == null -> QError(st("Ma’lumotni yuklab bo‘lmadi."), onRetry = { qayta++ })
        v.second!!.isEmpty() -> QEmpty(st("Bu yerda siz tomon bo‘lgan bitim hali yo‘q"), icon = QIcons.Briefcase)
        else -> Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            v.second!!.forEach { b ->
                QCard(Modifier.fillMaxWidth()) {
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(b.nom.ifBlank { BitimKorinish.turNomi(b.turi, b.turiNom, t) }, style = Q.type.titleSmall, fontWeight = FontWeight.SemiBold, color = Q.colors.text)
                        Text(BitimKorinish.turNomi(b.turi, b.turiNom, t) + " · " + BitimKorinish.rolNomi(b.meningRolim, t), style = Q.type.bodySmall, color = Q.colors.textDim)
                        Text(st("Qarshi tomon") + ": " + (b.qarshiTomon?.takeIf { it.isNotBlank() } ?: T_DASH), style = Q.type.bodySmall, color = Q.colors.textDim)
                        Bitim.joriyQadam(b.holatChizigi)?.let { Text(BitimKorinish.qadamNomi(it, t), style = Q.type.labelMedium, color = Q.colors.accentText) }
                        Row(Modifier.padding(top = 4.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            QButton(st("Suhbat"), { onSuhbat(b.id) }, kind = QButtonKind.Primary, icon = QIcons.MessageSquare)
                        }
                    }
                }
            }
        }
    }
}

/**
 * «Men → Tokenlar» native part: the two balances the header already reads (server values, formatted only; unknown = «—») and the subscription.
 * Top-up and the history are site-only (no device reader for the ledger; buying is never done by the app) — one button opens that page in the window.
 */
@Composable
fun MenTokenNativ(menNom: String, men: String, kompaniya: Pair<String, String>?, onObuna: () -> Unit, onSayt: () -> Unit) {
    Column(Modifier.fillMaxWidth().widthIn(max = 640.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(st("Tokenlar"), style = Q.type.titleMedium, color = Q.colors.text)
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            QCard(Modifier.weight(1f), title = menNom) { Text(men, style = Q.type.headlineSmall, color = Q.colors.text) }
            if (kompaniya != null) QCard(Modifier.weight(1f), title = kompaniya.first) { Text(kompaniya.second, style = Q.type.headlineSmall, color = Q.colors.text) }
        }
        Text(st("Amal tanlangan ish joyi hisobidan yechiladi: shaxsiy joyda — sizdan, tashkilotda — kompaniyadan."), style = Q.type.bodySmall, color = Q.colors.textDim)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            QButton(st("Obuna"), onObuna, kind = QButtonKind.Secondary, icon = QIcons.Crown)
            QButton(st("To‘ldirish va tarix"), onSayt, kind = QButtonKind.Primary, icon = QIcons.Coins)
        }
    }
}

/** «Men → Maxfiylik» (the site's Maxfiylik.tsx inside settings): who may write / add to groups / find by phone …; each change is saved at once. */
@Composable
fun MaxfiylikNativ(sv: Services, onlayn: Boolean) {
    val klient = sv.suhbatIchi
    val scope = rememberCoroutineScope()
    var qayta by remember { mutableIntStateOf(0) }
    var s by remember { mutableStateOf<SozlamaJavob?>(null) }
    var yuk by remember { mutableStateOf(QSuhbatHolat.Yuklanmoqda) }
    var xato by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(qayta) {
        val r = klient.sozlama()
        yuk = SuhbatNativ.natija(r)
        if (r is SuhbatNatija.Tayyor) s = r.qiymat
    }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).widthIn(max = 640.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(st("Suhbat maxfiyligi"), style = Q.type.titleMedium, color = Q.colors.text)
        if (!onlayn) QNote(st("Aloqa yo‘q: o‘zgartirish faqat onlayn saqlanadi."), tone = QTone.Warn)
        val v = s
        when {
            v == null && yuk == QSuhbatHolat.Yuklanmoqda -> QLoading()
            v == null && yuk == QSuhbatHolat.Oflayn -> QError(st("Aloqa yo‘q. Ulanish tiklangach qayta urinib ko‘ring."), onRetry = { qayta++ })
            v == null && yuk == QSuhbatHolat.Yopiq -> QNote(st("Suhbatlar hali yoqilmagan. Tez orada ishga tushadi."))
            v == null -> QError(st("Amal bajarilmadi."), onRetry = { qayta++ })
            else -> {
                SuhbatMaxfiylik.QATORLAR.forEach { q ->
                    val joriy = v.sozlama[q.kalit]
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(st(q.sarlavha), style = Q.type.labelLarge, color = Q.colors.text)
                        // Unknown (the server did not send this rule) stays unknown: a dash, no guessed default.
                        if (joriy == null) Text(T_DASH, color = Q.colors.textDim) else QSelect(
                            joriy.m, q.rejimlar, { st(SuhbatMaxfiylik.REJIM_NOM[it] ?: it) },
                            { m ->
                                if (onlayn && m != joriy.m) {
                                    val yangi = joriy.copy(m = m)
                                    val eski = v
                                    s = v.copy(sozlama = v.sozlama + (q.kalit to yangi)); xato = null
                                    scope.launch { if (klient.sozlamaYoz(q.kalit, yangi) !is SuhbatNatija.Tayyor) { s = eski; xato = st("Amal bajarilmadi.") } }
                                }
                            },
                        )
                    }
                }
                xato?.let { Text(it, style = Q.type.bodySmall, color = Q.colors.danger) }
                Text(st("Kontaktlarim"), style = Q.type.labelLarge, color = Q.colors.text)
                if (v.kontaktlar.isEmpty()) Text(st("Kontaktlar yo‘q."), style = Q.type.bodySmall, color = Q.colors.textDim)
                v.kontaktlar.forEach { p -> Text(p.ism + (p.username?.let { " @$it" } ?: ""), style = Q.type.bodyMedium, color = Q.colors.text) }
                Text(st("Bloklangan foydalanuvchilar"), style = Q.type.labelLarge, color = Q.colors.text)
                if (v.bloklangan.isEmpty()) Text(st("Hech kim bloklanmagan."), style = Q.type.bodySmall, color = Q.colors.textDim)
                v.bloklangan.forEach { p -> Text(p.ism + (p.username?.let { " @$it" } ?: ""), style = Q.type.bodyMedium, color = Q.colors.text) }
                Box(Modifier.padding(top = 4.dp)) {
                    Text(st("Kontakt va blokni boshqarish — shaxsiy suhbat oynasining yuqorisidan."),style = Q.type.bodySmall, color = Q.colors.textDim)
                }
            }
        }
    }
}
