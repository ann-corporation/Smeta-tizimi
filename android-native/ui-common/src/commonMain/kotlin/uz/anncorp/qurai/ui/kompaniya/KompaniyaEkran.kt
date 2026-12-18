package uz.anncorp.qurai.ui.kompaniya

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch
import kotlin.math.roundToLong
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QChip
import uz.anncorp.qurai.ui.components.QDateField
import uz.anncorp.qurai.ui.components.QDialog
import uz.anncorp.qurai.ui.components.QHint
import uz.anncorp.qurai.ui.components.QInput
import uz.anncorp.qurai.ui.components.QKv
import uz.anncorp.qurai.ui.components.QLoading
import uz.anncorp.qurai.ui.components.QNote
import uz.anncorp.qurai.ui.components.QPanel
import uz.anncorp.qurai.ui.components.QSelect
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.theme.Q

/*
 * The seven «Kompaniya» sections of the site (`qobiq/sozlama`, `KompaniyaPage.tsx`) as Compose screens shared by Windows and Android. The platform only gives a
 * [KContext] (transport, who may edit, translator) and chooses WHICH section to show ([KompaniyaBolimi]); the section list/visibility rule is `QobiqKompaniya` in :shared.
 * Every write is online only: an offline answer is shown as a clear message and nothing is queued or guessed. A step-up (STEP_UP_KERAK) is handled by the app's
 * existing lock/confirm mechanism inside the transport; if the user cancels it, the message below says the action was not sent.
 */

/** [direktor] = site's `isDirector` (rahbar / shaxsiy ish joyi): edits the profile, members, modules. [admin] = Korzinka «Butunlay o'chirish». [openWeb] = the few things that stay on the site. */
@Stable
class KContext(
    val api: KompaniyaApi,
    val kompaniyaNom: String,
    val direktor: Boolean,
    val admin: Boolean,
    val t: (String) -> String,
    val nowEpochDay: () -> Long,
    val openWeb: ((String) -> Unit)? = null,
    /** The site's own address (invite links are `<sayt>/qoshil/<kod>`). */
    val saytManzil: String = "",
    /** A cryptographic random source (`SecureRandom`) of the platform; null = temporary passwords are not offered (never a weak fallback). */
    val tasodifiy: ((Int) -> ByteArray)? = null,
    /** Native file picker for the logo: calls back with the picked file, or null when cancelled / unreadable. Null = the platform has none. */
    val logoTanla: (((KFayl?) -> Unit) -> Unit)? = null,
    /** Draws PNG/JPEG bytes (preview of the logo); null = no preview, the size is shown instead. */
    val rasm: (@Composable (ByteArray, Modifier) -> Unit)? = null,
    /** Local zone offset in minutes (east positive) at a UTC instant: the audit date filter works in local days like the site. */
    val utcSiljish: (Long) -> Int = { 0 },
)

/** Which sections have an own native screen; every registry section of the layer is native, [KompaniyaBolimi] draws it. */
val KOMPANIYA_NATIV = setOf("rekvizit", "azolar", "rollar", "hujjatlar", "audit", "integratsiya", "korzinka")

@Composable
fun KompaniyaBolimi(kod: String, ctx: KContext) {
    when (kod) {
        "rekvizit" -> KRekvizit(ctx)
        "azolar" -> KAzolar(ctx)
        "rollar" -> KRollar(ctx)
        "hujjatlar" -> KHujjatlar(ctx)
        "audit" -> KAudit(ctx)
        "integratsiya" -> KIntegratsiya(ctx)
        "korzinka" -> KKorzinka(ctx)
        else -> QHint(ctx.t("Bu bo‘lim hozircha ilovada yo‘q."))
    }
}

// ---------------------------------------------------------------- helpers

@Composable
internal fun <T> Yukla(ctx: KContext, key: Any?, load: suspend () -> KOut<T>, content: @Composable (T, () -> Unit) -> Unit) {
    var nonce by remember { mutableStateOf(0) }
    var res by remember(key) { mutableStateOf<KOut<T>?>(null) }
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

/** One write at a time: [busy] while the call runs, [xabar] = last result (green / red). */
@Stable
class Amal {
    var busy by mutableStateOf(false)
    var xabar by mutableStateOf<Pair<Boolean, String>?>(null)

    fun <R> bajar(scope: CoroutineScope, ctx: KContext, okMatn: String, blok: suspend () -> KOut<R>, onOk: (R) -> Unit = {}) {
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
internal fun AmalXabar(a: Amal) {
    a.xabar?.let { (ok, m) -> QNote(m, tone = if (ok) QTone.Ok else QTone.Danger) }
}

@Composable
internal fun Sarlavha(text: String, sub: String? = null) {
    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Text(text, style = Q.type.titleMedium, color = Q.colors.text)
        if (sub != null) QHint(sub)
    }
}

internal fun rolNomi(t: (String) -> String, rol: String): String = when (rol) {
    "boss" -> t("Rahbar (boss)"); "admin" -> t("Administrator"); "rahbar" -> t("Rahbar"); "bugalter" -> t("Buxgalter"); "pto" -> t("PTO muhandisi")
    "prorab" -> t("Prorab"); "buyurtmachi" -> t("Buyurtmachi"); "pudratchi" -> t("Pudratchi"); "kuzatuvchi" -> t("Kuzatuvchi"); else -> rol
}

private fun mavqeNomi(t: (String) -> String, m: String): String = when (m) {
    "zakazchik" -> t("Buyurtmachi (zakazchik)"); "pudratchi" -> t("Pudratchi"); "loyihachi" -> t("Loyihachi"); else -> "—"
}

@Composable
internal fun SaytdaBtn(ctx: KContext, kod: String, matn: String) {
    ctx.openWeb?.let { QButton(ctx.t(matn), { it(kod) }, kind = QButtonKind.Ghost) }
}

// ---------------------------------------------------------------- Rekvizit

@Composable
private fun KRekvizit(ctx: KContext) {
    Yukla(ctx, ctx.api.kompaniyaId, { ctx.api.profil() }) { p, reload -> RekvizitForma(ctx, p, reload) }
}

@Composable
private fun RekvizitForma(ctx: KContext, p: KProfil, reload: () -> Unit) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    val amal = remember { Amal() }
    val stir = remember { Amal() }
    var d by remember(p) { mutableStateOf(mapOf("toliq_nom" to p.toliqNom, "inn" to p.inn, "manzil" to p.manzil, "rahbar" to p.rahbar, "telefon" to p.telefon, "bank" to p.bank, "hisob_raqam" to p.hisobRaqam, "mfo" to p.mfo, "mavqe" to p.mavqe)) }
    val asl = mapOf("toliq_nom" to p.toliqNom, "inn" to p.inn, "manzil" to p.manzil, "rahbar" to p.rahbar, "telefon" to p.telefon, "bank" to p.bank, "hisob_raqam" to p.hisobRaqam, "mfo" to p.mfo, "mavqe" to p.mavqe)
    val ozgargan = d.filter { (k, v) -> v != asl[k] }
    @Composable fun F(k: String, nom: String) = QInput(d[k].orEmpty(), { v -> d = d + (k to v) }, Modifier.fillMaxWidth(), label = t(nom), enabled = ctx.direktor)
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            Sarlavha(t("Kompaniya rekvizitlari"), t("Hujjatlar (F2, F3, akt-sverka) sarlavhasi va imzolarida ishlatiladi."))
            QChip(t("versiya {v}").replace("{v}", p.versiya.toString()))
        }
        val h = p.stirHolat
        if (h != null) QPanel {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                QKv(t("STIR holati"), when (h) { "tasdiqlangan" -> t("Tasdiqlangan"); "kutilmoqda" -> t("Kutilmoqda"); "rad" -> t("Rad etildi"); else -> t("Tasdiqlanmagan") })
                when (h) {
                    "tasdiqlangan" -> QHint(t("Tender va katta to‘lovlar ochiq."))
                    "kutilmoqda" -> QHint(t("Administrator tekshirmoqda. Shu paytgacha kompaniya boshqa barcha ishlarda ishlaydi; tender va katta to‘lovlar tasdiqdan keyin ochiladi."))
                    "rad" -> QNote(t("Sabab") + ": " + (p.stirSabab ?: "—"), tone = QTone.Danger)
                    else -> QHint(t("Tender va katta to‘lovlar uchun STIR ni kiriting va tekshiruvga yuboring."))
                }
                val stirBor = Regex("^\\d{9}$").matches(p.inn)
                if (ctx.direktor && stirBor && (h == "tasdiqlanmagan" || h == "rad")) {
                    QButton(t("Tekshiruvga yuborish"), { stir.bajar(scope, ctx, "Tekshiruvga yuborildi", { ctx.api.stirYubor(p.inn) }, { reload() }) }, kind = QButtonKind.Primary, loading = stir.busy)
                } else if (ctx.direktor && !stirBor && h != "tasdiqlangan") QHint(t("Avval pastdagi «STIR (INN)» maydoniga 9 raqam yozib saqlang."))
                AmalXabar(stir)
            }
        }
        if (!ctx.direktor) QNote(t("Profilni faqat direktor tahrirlaydi. Quyidagi ma’lumot faqat ko‘rish uchun."))
        QPanel {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                F("toliq_nom", "To‘liq nom"); F("inn", "STIR (INN)"); F("manzil", "Manzil"); F("rahbar", "Rahbar"); F("telefon", "Telefon")
                F("bank", "Bank"); F("hisob_raqam", "Hisob raqam"); F("mfo", "MFO")
                QSelect(d["mavqe"]?.takeIf { it.isNotEmpty() }, MAVQE_VARIANTLAR, { mavqeNomi(t, it) }, { v -> d = d + ("mavqe" to v) }, title = t("Mavqe"), placeholder = "—", enabled = ctx.direktor, fill = true)
            }
        }
        if (ctx.direktor) Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            QButton(t("Saqlash") + if (ozgargan.isNotEmpty()) " (${ozgargan.size})" else "", { amal.bajar(scope, ctx, "Saqlandi", { ctx.api.profilYangila(p, ozgargan) }, { reload() }) },
                kind = QButtonKind.Primary, enabled = ozgargan.isNotEmpty(), loading = amal.busy)
            if (ozgargan.isNotEmpty()) QButton(t("Bekor qilish"), { d = asl })
        }
        AmalXabar(amal)
        if (amal.xabar?.first == false && amal.xabar?.second == t(xatoKaliti("STALE_VERSION")!!)) QButton(t("qayta yuklash"), reload)
        KLogoBlok(ctx)
        KFaoliyatBlok(ctx)
        SaytdaBtn(ctx, "rekvizit", "Ma’lumotlar eksporti — saytda")
    }
}

// ---------------------------------------------------------------- A'zolar

@Composable
private fun KAzolar(ctx: KContext) {
    Yukla(ctx, ctx.api.kompaniyaId, { ctx.api.azolar() }) { royxat, reload -> AzolarMazmun(ctx, royxat.filter { it.holat == "faol" }, reload, rollarRejimi = false) }
}

@Composable
private fun AzolarMazmun(ctx: KContext, azolar: List<KAzo>, reload: () -> Unit, rollarRejimi: Boolean) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    val amal = remember { Amal() }
    var ochirish by remember { mutableStateOf<KAzo?>(null) }
    var login by remember { mutableStateOf("") }
    var yangiRol by remember { mutableStateOf("prorab") }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            Sarlavha(if (rollarRejimi) t("A‘zoga lavozim berish") else t("A‘zolar"), if (rollarRejimi) t("Lavozim boshlang‘ich ruxsatlarni beradi (pastdagi jadvalda ko‘rinadi).") else t("Lavozim boshlang‘ich ruxsatlarni beradi; individual o‘zgarishlar — «Rollar va ruxsatlar» bo‘limida."))
            QChip(t("{n} ta faol").replace("{n}", azolar.size.toString()))
        }
        if (azolar.isEmpty()) QHint(t("Faol a‘zo yo‘q"))
        azolar.forEach { a -> AzoQator(ctx, a, amal, scope, reload, onOchir = { ochirish = a }, ochirKerak = !rollarRejimi) }
        AmalXabar(amal)
        if (ctx.direktor && !rollarRejimi) QPanel {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(t("A‘zo qo‘shish"), style = Q.type.titleMedium, color = Q.colors.text)
                QInput(login, { login = it }, Modifier.fillMaxWidth(), label = t("Login"))
                QSelect(yangiRol, AZO_ROLLAR, { rolNomi(t, it) }, { yangiRol = it }, title = t("Lavozim"), fill = true)
                QButton(t("A‘zo qo‘shish"), { amal.bajar(scope, ctx, "A‘zo qo‘shildi", { ctx.api.azoQosh(login, yangiRol) }, { login = ""; reload() }) },
                    kind = QButtonKind.Primary, enabled = login.isNotBlank(), loading = amal.busy)
                QHint(t("superadmin roli bu yerdan berilmaydi — platforma darajasida."))
            }
        }
        if (!rollarRejimi) {
            KTaklifHavolalari(ctx)
            KBolimlarBlok(ctx)
            KXizmatTakliflari(ctx)
            SaytdaBtn(ctx, "azolar", "Odam taklifi (login bo‘yicha) va kompaniya taklifi — saytda")
        }
    }
    ochirish?.let { a ->
        QDialog(t("A‘zolikni bekor qilish"), { ochirish = null }, confirm = t("A‘zolikni bekor qilish"), danger = true, dismissText = t("bekor"),
            onConfirm = { ochirish = null; amal.bajar(scope, ctx, "A‘zolik bekor qilindi", { ctx.api.azoOchir(a.azolikId) }, { reload() }) }) {
            Text(t("«{n}» a‘zoligi bekor qilinsinmi? Qilgan ishlari saqlanadi.").replace("{n}", a.nom), color = Q.colors.text, style = Q.type.bodyMedium)
        }
    }
}

@Composable
private fun AzoQator(ctx: KContext, a: KAzo, amal: Amal, scope: CoroutineScope, reload: () -> Unit, onOchir: () -> Unit, ochirKerak: Boolean) {
    val t = ctx.t
    var rol by remember(a.azolikId, a.rol) { mutableStateOf(a.rol) }
    QPanel {
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(a.nom, style = Q.type.titleMedium, color = Q.colors.text)
            QHint("@" + a.login + (if (a.email.isNotBlank()) " · " + a.email else ""))
            if (ctx.direktor) {
                val rollar = if (a.rol in AZO_ROLLAR) AZO_ROLLAR else listOf(a.rol) + AZO_ROLLAR
                QSelect(rol, rollar, { rolNomi(t, it) }, { rol = it }, title = t("Lavozim"), fill = true)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (rol != a.rol) {
                        QButton(t("saqlash"), { amal.bajar(scope, ctx, "Lavozim saqlandi", { ctx.api.azoRol(a.azolikId, rol) }, { reload() }) }, kind = QButtonKind.Primary, loading = amal.busy)
                        QButton(t("bekor"), { rol = a.rol })
                    }
                    if (ochirKerak) QButton(t("A‘zolikni bekor qilish"), onOchir, kind = QButtonKind.Danger, enabled = !amal.busy)
                }
                if (ochirKerak) KParolBtn(ctx, a)
            } else QChip(rolNomi(t, a.rol))
        }
    }
}

// ---------------------------------------------------------------- Rollar va modullar

@Composable
private fun KRollar(ctx: KContext) {
    val t = ctx.t
    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Yukla(ctx, ctx.api.kompaniyaId, { ctx.api.azolar() }) { royxat, reload -> AzolarMazmun(ctx, royxat.filter { it.holat == "faol" }, reload, rollarRejimi = true) }
        Yukla(ctx, "ruxsat" + ctx.api.kompaniyaId, { ctx.api.azolikRuxsatlari() }) { royxat, _ ->
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Sarlavha(t("Standart lavozimlar va ularning ruxsatlari"), t("Lavozim — boshlang‘ich shablon. Lavozim A’zolar bo‘limida tayinlanadi; pastdagi konstruktor orqali xodimning huquqini individual yoqish yoki o‘chirish mumkin."))
                royxat.forEach { a -> RuxsatQator(ctx, a) }
            }
        }
        Yukla(ctx, "modul" + ctx.api.kompaniyaId, { ctx.api.modullar() }) { royxat, reload -> ModullarMazmun(ctx, royxat, reload) }
    }
}

@Composable
private fun RuxsatQator(ctx: KContext, a: KRuxsatAzo) {
    var ochiq by remember(a.azolikId) { mutableStateOf(false) }
    QPanel {
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(a.nom, style = Q.type.titleMedium, color = Q.colors.text, modifier = Modifier.weight(1f, fill = false))
                QChip(rolNomi(ctx.t, a.rol)); if (a.himoyalangan) QChip(ctx.t("himoyalangan"), tone = QTone.Info)
                QChip("${a.ruxsatlar.size}")
            }
            QButton(if (ochiq) ctx.t("yopish") else ctx.t("Ruxsatlar"), { ochiq = !ochiq }, kind = QButtonKind.Ghost)
            if (ochiq) Text(if (a.ruxsatlar.isEmpty()) "—" else a.ruxsatlar.joinToString(", "), style = Q.type.bodySmall, color = Q.colors.textDim)
        }
    }
}

@Composable
private fun ModullarMazmun(ctx: KContext, royxat: List<KModul>, reload: () -> Unit) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    val amal = remember { Amal() }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            Sarlavha(t("Kompaniya modullari"), t("Faqat kerakli modullarni yoqing — o‘chirilgan modul menyuda ko‘rinmaydi. Ish (PTO) yadrosi: obyekt, smeta, Fakt, F2, Nakopitelniy, M-29 — doim yoqilgan."))
            QChip(t("{n}/{m} yoqilgan").replace("{n}", royxat.count { it.yoqilgan }.toString()).replace("{m}", royxat.size.toString()), tone = QTone.Accent)
        }
        royxat.forEach { m ->
            QPanel {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(m.nom, style = Q.type.titleMedium, color = Q.colors.text)
                        m.izoh?.let { QHint(it) }
                    }
                    QButton(if (m.yoqilgan) t("Yoqilgan") else t("O‘chirilgan"), { amal.bajar(scope, ctx, "Saqlandi", { ctx.api.modulOzgartir(m, !m.yoqilgan) }, { reload() }) },
                        kind = if (m.yoqilgan) QButtonKind.Primary else QButtonKind.Secondary, enabled = ctx.direktor && !amal.busy)
                }
            }
        }
        if (!ctx.direktor) QHint(t("Modullarni kompaniya rahbari yoki superadmin boshqaradi"))
        AmalXabar(amal)
    }
}

// ---------------------------------------------------------------- Hujjatlar

@Composable
private fun KHujjatlar(ctx: KContext) {
    Yukla(ctx, ctx.api.kompaniyaId, { ctx.api.sozlama() }) { s, reload -> HujjatlarMazmun(ctx, s, reload) }
}

@Composable
private fun HujjatlarMazmun(ctx: KContext, s: KSozlama, reload: () -> Unit) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    val amal = remember { Amal() }
    var rejim by remember(s) { mutableStateOf(s.f2Rejimi) }
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        if (!s.yozishMumkin) QNote(t("Sozlamalarni faqat kompaniya profilini o‘zgartirish huquqi bor xodim tahrirlay oladi. Sizda faqat ko‘rish."))
        QPanel {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Sarlavha(t("Kompaniya turi"), t("Mavqe tizim interfeysi va hujjatlar qaysi tomondan tuzilishini belgilaydi."))
                QKv(t("Mavqe"), s.mavqe?.let { mavqeNomi(t, it) } ?: t("belgilanmagan"))
                QHint(t("Kompaniya turi Rekvizit bo‘limida o‘zgartiriladi."))
            }
        }
        QPanel {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Sarlavha(t("F2 tasdiqlash tartibi"), t("Faqat pudratchining F2 aktlariga tegishli."))
                listOf("shaxsiy" to (t("Shaxsiy") to t("Bir kishi tayyorlaydi va o‘zi tasdiqlaydi — kichik jamoalar uchun.")),
                    "korporativ" to (t("Korporativ") to t("Tayyorlovchi, tekshiruvchi va tasdiqlovchi turli kishilar bo‘lishi shart — buni ma’lumotlar bazasi o‘zi majburlaydi."))).forEach { (k, v) ->
                    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        QButton((if (rejim == k) "● " else "○ ") + v.first, {
                            if (s.yozishMumkin && rejim != k) {
                                val eski = rejim; rejim = k
                                scope.launch { when (val r = ctx.api.f2Rejimi(k)) {
                                    is KOut.Ok -> { amal.xabar = true to t("Saqlandi"); reload() }
                                    is KOut.Fail -> { rejim = eski; amal.xabar = false to r.matn(t) }
                                } }
                            }
                        }, Modifier.fillMaxWidth(), kind = if (rejim == k) QButtonKind.Primary else QButtonKind.Secondary, enabled = s.yozishMumkin)
                        QHint(v.second)
                    }
                }
                AmalXabar(amal)
            }
        }
        QPanel {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Sarlavha(t("Hujjat imzochilari"), t("Hujjat imzo blokida chiqadigan tomonlar."))
                QHint(t("Imzochilar har obyektda alohida — tomonlar o‘zi tayinlaydi") + ". " + t("Buyurtmachi o‘z odamlarini, pudratchi o‘zinikini belgilaydi: hujjat sahifalaridagi «Hujjat imzolari» panelida (loyiha, obyekt yoki razdel darajasida)."))
            }
        }
        QHint(if (s.dizaynBor) t("Kompaniya dizayni serverda saqlangan.") else t("Sukut (kulrang) mavzu qo‘llanmoqda."))
        KDizaynMuharriri(ctx, s, reload)
    }
}

// ---------------------------------------------------------------- Integratsiyalar

@Composable
private fun KIntegratsiya(ctx: KContext) {
    val t = ctx.t
    Yukla(ctx, ctx.api.kompaniyaId, { ctx.api.integratsiyalar() }) { royxat, _ ->
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            QHint(t("Ulanish holati serverdan keladi. Sozlanmagan integratsiya hech qachon «ulangan» deb ko‘rsatilmaydi."))
            if (royxat.isEmpty()) QHint(t("Hozircha ulangan integratsiya yo‘q."))
            royxat.forEach { x ->
                QPanel {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(x.nom, style = Q.type.titleMedium, color = Q.colors.text)
                            QHint(x.oxirgiTekshiruv?.let { t("Oxirgi tekshiruv") + ": " + it } ?: t("Tekshiruv ma’lumoti yo‘q"))
                            x.xato?.let { Text(it, style = Q.type.bodySmall, color = Q.colors.danger) }
                        }
                        val (txt, tone) = integratsiyaHolati(x)
                        QChip(t(txt), tone = tone)
                    }
                }
            }
        }
    }
}

/** A not-configured integration is NEVER shown as connected (site rule: `configured ? status : 'not_configured'`). */
fun integratsiyaHolati(x: KIntegratsiya): Pair<String, QTone> {
    if (!x.sozlangan) return "Sozlanmagan" to QTone.Neutral
    return when (x.holat.lowercase()) {
        "healthy", "ok", "connected" -> "Soz" to QTone.Ok
        "degraded", "warn", "warning" -> "Sekin" to QTone.Warn
        "down", "error", "failed", "unhealthy" -> "Xato" to QTone.Danger
        else -> (x.holat.ifBlank { "Noma’lum" }) to QTone.Neutral
    }
}

// ---------------------------------------------------------------- Audit (faqat o'qish)

@Composable
private fun KAudit(ctx: KContext) {
    val t = ctx.t
    var filtr by remember { mutableStateOf(KAuditFiltr()) }
    var yozuv by remember { mutableStateOf(KAuditFiltr()) }
    var qatorlar by remember { mutableStateOf<List<KAuditQator>>(emptyList()) }
    var modullar by remember { mutableStateOf<List<String>>(emptyList()) }
    var keyingi by remember { mutableStateOf<KAuditKursor?>(null) }
    var yana by remember { mutableStateOf(false) }
    var holat by remember { mutableStateOf<KOut.Fail?>(null) }
    var yuklanmoqda by remember { mutableStateOf(true) }
    var nonce by remember { mutableStateOf(0) }
    var ochiq by remember { mutableStateOf<Long?>(null) }
    val scope = rememberCoroutineScope()
    val kun: (String, Boolean) -> String? = { d, k -> kunChegarasi(d, k, ctx.utcSiljish) }
    LaunchedEffect(filtr, nonce) {
        yuklanmoqda = true; holat = null
        when (val r = ctx.api.audit(filtr, null, kun)) {
            is KOut.Ok -> { qatorlar = r.v.qatorlar; keyingi = r.v.keyingi; yana = r.v.yanaBor; if (r.v.modullar.isNotEmpty()) modullar = r.v.modullar }
            is KOut.Fail -> { qatorlar = emptyList(); holat = r }
        }
        yuklanmoqda = false
    }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Sarlavha(t("Audit"), t("Kim nima qildi"))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.Bottom) {
            QInput(yozuv.kim, { yozuv = yozuv.copy(kim = it) }, Modifier.weight(1f), label = t("Kim"), placeholder = t("Ism yoki ID"))
            QInput(yozuv.hujjat, { yozuv = yozuv.copy(hujjat = it) }, Modifier.weight(1f), label = t("Hujjat"))
        }
        if (modullar.isNotEmpty()) QSelect(yozuv.modul.ifBlank { null }, listOf("") + modullar, { if (it.isBlank()) t("Barchasi") else it }, { yozuv = yozuv.copy(modul = it) }, title = t("Bo‘lim"), placeholder = t("Barchasi"), fill = true)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.Bottom) {
            QDateField(yozuv.dan, { yozuv = yozuv.copy(dan = it) }, Modifier.weight(1f), label = t("Dan"))
            QDateField(yozuv.gacha, { yozuv = yozuv.copy(gacha = it) }, Modifier.weight(1f), label = t("Gacha"))
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            QButton(t("Qidirish"), { if (yozuv == filtr) nonce++ else filtr = yozuv }, kind = QButtonKind.Primary)
            QButton(t("Tozalash"), { yozuv = KAuditFiltr(); filtr = KAuditFiltr() })
        }
        holat?.let { QNote(it.matn(t), tone = if (it.kind == KFail.OFFLINE) QTone.Warn else QTone.Danger) }
        if (yuklanmoqda && qatorlar.isEmpty()) QLoading()
        if (!yuklanmoqda && holat == null && qatorlar.isEmpty()) QHint(t("Yozuv topilmadi."))
        qatorlar.forEach { q -> AuditQatori(ctx, q, ochiq == q.id) { ochiq = if (ochiq == q.id) null else q.id } }
        if (yana) QButton(t("Yana yuklash"), {
            val k = keyingi ?: return@QButton
            scope.launch {
                yuklanmoqda = true
                when (val r = ctx.api.audit(filtr, k, kun)) {
                    is KOut.Ok -> { qatorlar = qatorlar + r.v.qatorlar; keyingi = r.v.keyingi; yana = r.v.yanaBor }
                    is KOut.Fail -> holat = r
                }
                yuklanmoqda = false
            }
        }, loading = yuklanmoqda)
    }
}

@Composable
private fun AuditQatori(ctx: KContext, q: KAuditQator, ochiq: Boolean, bos: () -> Unit) {
    val t = ctx.t
    QPanel(Modifier.fillMaxWidth()) {
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(listOfNotNull(q.kim.ifBlank { null }, q.amal).joinToString(" · "), style = Q.type.titleMedium, color = Q.colors.text)
            QHint(listOfNotNull(q.vaqt.replace('T', ' ').take(19), q.modul, q.hujjat, q.kanal.ifBlank { null }).joinToString(" · "))
            if (q.pulKeyin != null || q.pulOldin != null) QHint(listOfNotNull(q.pulOldin?.let(::pulMatn), q.pulKeyin?.let(::pulMatn)).joinToString(" → "))
            q.sabab?.let { QHint(it) }
            QButton(if (ochiq) t("yopish") else t("Batafsil"), bos, kind = QButtonKind.Ghost)
            if (ochiq) Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                q.operationId?.let { QKv(t("Operatsiya ID"), it) }
                q.sessiya?.let { QKv(t("Sessiya"), it) }
                q.ip?.let { QKv(t("IP manzil"), it) }
                q.tafsilot?.let { QKv(t("Tafsilot"), it) }
                if (q.oldin != null || q.keyin != null) { QKv(t("Oldin"), q.oldin ?: "—"); QKv(t("Keyin"), q.keyin ?: "—") }
                else QHint(t("Oldin/keyin qiymatlari saqlanmagan."))
            }
        }
    }
}

/** The journal's recorded value, shown as stored (never recomputed): thousands grouped with a space, up to 2 decimals only if present. */
fun pulMatn(v: Double): String {
    val neg = v < 0
    val tiyin = (kotlin.math.abs(v) * 100).roundToLong()
    val butun = (tiyin / 100).toString().reversed().chunked(3).joinToString(" ").reversed()
    val kasr = (tiyin % 100).toInt()
    return (if (neg) "-" else "") + butun + if (kasr == 0) "" else "," + kasr.toString().padStart(2, '0')
}

// ---------------------------------------------------------------- Korzinka

@Composable
private fun KKorzinka(ctx: KContext) {
    Yukla(ctx, ctx.api.kompaniyaId, { ctx.api.korzinka() }) { royxat, reload -> KorzinkaMazmun(ctx, royxat, reload) }
}

private val KORZINKA_TUR = mapOf(
    "t2_loyiha" to "Loyiha", "t2_obyekt" to "Obyekt", "t2_shartnoma" to "Shartnoma", "t2_kontragent" to "Kontragent", "t2_aosr" to "AOSR qoralama",
    "t2_akt" to "F2 qoralama", "t2_shaxsiy_smeta" to "Smeta", "t2_sklad_harakat" to "Sklad hujjati",
)

@Composable
private fun KorzinkaMazmun(ctx: KContext, royxat: List<KKorzinka>, reload: () -> Unit) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    val amal = remember { Amal() }
    var ochirish by remember { mutableStateOf<KKorzinka?>(null) }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Sarlavha(t("Kompaniya korzinkasi"), t("Korzinkadagi yozuv {n} kun saqlanadi, keyin avtomatik tozalanadi. Tiklash — istalgan paytda.").replace("{n}", KORZINKA_KUN.toString()))
        if (royxat.isEmpty()) QHint(t("Korzinka bo‘sh"))
        royxat.forEach { r ->
            val kun = if (r.jadval in ARXIV_JADVAL) korzinkaQolganKun(r.ochirilgan, ctx.nowEpochDay()) else null
            QPanel {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(r.nomi.ifBlank { t("Nomsiz") }, style = Q.type.titleMedium, color = Q.colors.text)
                    QHint(t(KORZINKA_TUR[r.jadval] ?: r.jadval) + " · " + (if (kun == null) t("qo‘lda") else t("{n} kun").replace("{n}", kun.toString())))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        QButton(t("Tiklash"), { amal.bajar(scope, ctx, "Muvaffaqiyatli tiklandi", { ctx.api.korzinkaTiklash(r) }, { reload() }) }, loading = amal.busy)
                        if (ctx.admin) QButton(t("Butunlay o‘chirish"), { ochirish = r }, kind = QButtonKind.Danger, enabled = !amal.busy)
                    }
                }
            }
        }
        AmalXabar(amal)
    }
    ochirish?.let { r ->
        QDialog(t("Butunlay o‘chirish"), { ochirish = null }, confirm = t("Butunlay o‘chirish"), danger = true, dismissText = t("bekor"),
            onConfirm = { ochirish = null; amal.bajar(scope, ctx, "Butunlay o‘chirildi", { ctx.api.korzinkaButunlay(r) }, { reload() }) }) {
            Text(t("«{n}» butunlay o‘chirilsinmi? Tiklab bo‘lmaydi.").replace("{n}", r.nomi), color = Q.colors.text, style = Q.type.bodyMedium)
        }
    }
}
