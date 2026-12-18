package uz.anncorp.qurai.ui.kompaniya

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QChip
import uz.anncorp.qurai.ui.components.QHint
import uz.anncorp.qurai.ui.components.QInput
import uz.anncorp.qurai.ui.components.QNote
import uz.anncorp.qurai.ui.components.QPanel
import uz.anncorp.qurai.ui.components.QSelect
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.theme.Q

/*
 * «A'zolar» bo'limining ikki bloki, ilgari «saytda» tugmasi bo'lgan: odam taklifi (OdamTaklifForma) va tashqi kompaniya taklifi (KompaniyaTaklifKarta).
 * Sayt bilan bir xil so'rovlar (`/api/company` member_invite, `/api/kirish-taklif` yarat, `/api/kompaniya-taklif`); ruxsatni server hal qiladi; faqat onlayn.
 */

/** Sayt `TAKLIF_ROLLARI` (OdamTaklifForma): odam taklifi orqali beriladigan lavozimlar. */
val ODAM_TAKLIF_ROLLARI = listOf("rahbar", "bugalter", "pto", "prorab", "buyurtmachi", "pudratchi", "kuzatuvchi")

enum class OdamQiymatTuri { USERNAME, TELEFON, EMAIL, NOANIQ }

/** Sayt `qiymatTuri` (lib/username): @ali_01 / +998 90 123 45 67 / ali@firma.uz. */
fun odamQiymatTuri(v: String): OdamQiymatTuri {
    val s = v.trim()
    if (s.isEmpty() || s.length > 254) return OdamQiymatTuri.NOANIQ
    if (s.startsWith("@") || Regex("^[A-Za-z][A-Za-z0-9_]{4,31}$").matches(s)) return OdamQiymatTuri.USERNAME
    if (s.indexOf('@') > 0) return OdamQiymatTuri.EMAIL
    if (Regex("^\\+?[0-9 ()./-]{9,24}$").matches(s)) return OdamQiymatTuri.TELEFON
    return OdamQiymatTuri.NOANIQ
}

/** Sayt `usernameXatoMatn` (api/username.ts): odam taklifi xatolari (umumiy `xatoKaliti` dan farqli, masalan TOPILMADI). */
fun odamTaklifXatoKaliti(code: String?): String? = when (code) {
    "QIYMAT_NOTOGRI" -> "@username, telefon raqami yoki email kiriting."
    "TOPILMADI" -> "Bunday foydalanuvchi topilmadi."
    "ALREADY_MEMBER" -> "Bu odam allaqachon shu kompaniya a’zosi."
    "RUXSAT_YOQ" -> "Odam taklif qilish uchun ruxsatingiz yo‘q."
    "ROL_NOTOGRI" -> "Bu lavozimni taklif orqali berib bo‘lmaydi."
    "LIMIT", "KOP_URINISH" -> "Juda ko‘p so‘rov. Birozdan keyin qayta urinib ko‘ring."
    else -> null
}

/** Sayt `t2-kompaniya-taklif.ts` XATO. */
fun tashqiTaklifXatoKaliti(code: String?): String? = when (code) {
    "KOP_XATO" -> "Juda ko‘p noto‘g‘ri urinish. Bir soatdan keyin qayta urining."
    "INN_KERAK" -> "INN (9 raqam) kiriting."
    "KOP_KOMPANIYA" -> "Taklif orqali 30 kunda 3 tadan ko‘p kompaniya ochib bo‘lmaydi."
    "RUXSAT_YOQ" -> "Bu kompaniyada boshqaruvchi emassiz."
    else -> null
}

private fun KOut.Fail.odamMatn(t: (String) -> String): String = if (kind == KFail.OTHER) (odamTaklifXatoKaliti(code)?.let(t) ?: matn(t)) else matn(t)
private fun KOut.Fail.tashqiMatn(t: (String) -> String): String = if (kind == KFail.OTHER) (tashqiTaklifXatoKaliti(code)?.let(t) ?: matn(t)) else matn(t)

/** Sayt `HOLAT` (KompaniyaTaklifKarta). */
fun tashqiTaklifHolatNomi(t: (String) -> String, x: KTashqiTaklif): String = when {
    x.holat == "qabul" -> t("Qabul qilindi")
    x.holat == "tekshiruvda" -> t("Tekshiruvda")
    x.holat == "bekor" -> t("Bekor qilingan")
    x.muddatiOtgan -> t("Muddati tugagan")
    else -> t("Kutilmoqda")
}

// ---------------------------------------------------------------- Odam taklifi

@Composable
internal fun KOdamTaklifBlok(ctx: KContext) {
    if (!ctx.direktor) return
    val t = ctx.t
    val scope = rememberCoroutineScope()
    val clip = LocalClipboardManager.current
    var qiymat by remember { mutableStateOf("") }
    var rol by remember { mutableStateOf("prorab") }
    var band by remember { mutableStateOf(false) }
    var xato by remember { mutableStateOf<String?>(null) }
    var yuborildi by remember { mutableStateOf<KOdamProfil?>(null) }
    var telefon by remember { mutableStateOf<String?>(null) }
    var ism by remember { mutableStateOf("") }
    var havola by remember { mutableStateOf<KKirishTaklif?>(null) }
    val tur = odamQiymatTuri(qiymat)
    QPanel {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Sarlavha(t("Odam taklifi"), t("Odamni @username, telefon raqami yoki email bo‘yicha toping. U taklifni qabul qilgach a’zo bo‘ladi."))
            QInput(qiymat, { qiymat = it.take(254); yuborildi = null }, Modifier.fillMaxWidth(), label = t("@username, telefon yoki email"))
            QSelect(rol, ODAM_TAKLIF_ROLLARI, { rolNomi(t, it) }, { rol = it }, title = t("Lavozim"), fill = true)
            if (tur != OdamQiymatTuri.NOANIQ) QHint(t("Aniqlandi: {tur}").replace("{tur}", t(when (tur) { OdamQiymatTuri.USERNAME -> "username"; OdamQiymatTuri.TELEFON -> "telefon raqami"; else -> "email" })))
            QButton(t("Taklif yuborish"), {
                band = true; xato = null; yuborildi = null; telefon = null; havola = null
                scope.launch {
                    when (val r = ctx.api.odamTaklifYubor(qiymat, rol)) {
                        is KOdamTaklif.Yuborildi -> { yuborildi = r.profil; qiymat = "" }
                        is KOdamTaklif.TelefonKerak -> telefon = r.telefon
                        is KOdamTaklif.Xato -> xato = r.xato.odamMatn(t)
                    }
                    band = false
                }
            }, kind = QButtonKind.Primary, enabled = !band && tur != OdamQiymatTuri.NOANIQ, loading = band)
            yuborildi?.let { p -> QNote(t("Taklif yuborildi") + ": " + p.ism + (p.username?.let { " @$it" } ?: ""), tone = QTone.Ok) }
            xato?.let { QNote(it, tone = QTone.Danger) }
            val tel = telefon
            if (tel != null && havola == null) {
                QNote(t("Bu raqam bilan hisob topilmadi. Taklif havolasi va kod yaratib, SMS yoki Telegram orqali o‘zingiz yuborishingiz mumkin."), tone = QTone.Info)
                QInput(ism, { ism = it.take(80) }, Modifier.fillMaxWidth(), label = t("Odamning ismi"))
                QButton(t("Havola va kod yaratish"), {
                    band = true; xato = null
                    scope.launch {
                        when (val r = ctx.api.kirishTaklifYarat(ism, tel, rol)) {
                            is KOut.Ok -> havola = r.v
                            is KOut.Fail -> xato = r.odamMatn(t)
                        }
                        band = false
                    }
                }, kind = QButtonKind.Primary, enabled = !band && ism.trim().length >= 2, loading = band)
            }
            havola?.let { h -> HavolaKorsatish(ctx, h.havola, h.kod, clip::setText) }
        }
    }
}

/** Sayt: havola va kod FAQAT bir marta ko'rinadi — nusxalash tugmalari bilan. */
@Composable
private fun HavolaKorsatish(ctx: KContext, havola: String, kod: String, nusxa: (AnnotatedString) -> Unit) {
    val t = ctx.t
    var n1 by remember(havola) { mutableStateOf(false) }
    var n2 by remember(kod) { mutableStateOf(false) }
    QNote(t("Faqat hozir ko‘rinadi — nusxa oling va odamga yuboring."), tone = QTone.Info)
    if (havola.isNotBlank()) {
        Text(havola, style = Q.type.bodyMedium, color = Q.colors.text)
        QButton(if (n1) t("Nusxalandi") else t("Havolani nusxalash"), { nusxa(AnnotatedString(havola)); n1 = true }, kind = QButtonKind.Secondary)
    }
    if (kod.isNotBlank()) {
        Text(t("Kod") + ": " + kod, style = Q.type.bodyMedium, color = Q.colors.text)
        QButton(if (n2) t("Nusxalandi") else t("Kodni nusxalash"), { nusxa(AnnotatedString(kod)); n2 = true }, kind = QButtonKind.Secondary)
    }
}

// ---------------------------------------------------------------- Tashqi kompaniya taklifi

@Composable
internal fun KTashqiTaklifKarta(ctx: KContext) {
    if (!ctx.direktor) return
    val kid = ctx.api.kompaniyaId
    Yukla(ctx, "tashqi-taklif$kid", { tashqiYukla(ctx.api) }) { d, reload -> TashqiMazmun(ctx, d.first, d.second, reload) }
}

private suspend fun tashqiYukla(api: KompaniyaApi): KOut<Pair<List<KTashqiTaklif>, List<KTashqiTomon>>> {
    val a = when (val r = api.tashqiTakliflar()) { is KOut.Fail -> return r; is KOut.Ok -> r.v }
    val b = when (val r = api.tashqiTomonlar()) { is KOut.Fail -> return r; is KOut.Ok -> r.v }
    return KOut.Ok(a to b)
}

@Composable
private fun TashqiMazmun(ctx: KContext, royxat: List<KTashqiTaklif>, tomonlar: List<KTashqiTomon>, reload: () -> Unit) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    val amal = remember { Amal() }
    val clip = LocalClipboardManager.current
    var tomon by remember { mutableStateOf<KTashqiTomon?>(null) }
    var inn by remember { mutableStateOf("") }
    var nom by remember { mutableStateOf("") }
    var rol by remember { mutableStateOf("Pudratchi") }
    var qabulRol by remember { mutableStateOf("Subpudratchi") }
    var yangi by remember { mutableStateOf<KKirishTaklif?>(null) }
    // Bir forma = bir operatsiya kaliti: xato bo'lsa qayta bosish SHU taklifni qayta yuboradi (ikki marta yaratmaydi).
    var op by remember { mutableStateOf(ctx.api.yangiOp()) }
    QPanel {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Sarlavha(t("Tashqi kompaniyani taklif qilish"), t("Shartnomadagi tomonga bir martalik havola yuboring: u o‘z kompaniyasini ochadi, tomon avtomatik ulanadi. Sizning kompaniyangizda unga hech qanday huquq berilmaydi."))
            QSelect(tomon, listOf<KTashqiTomon?>(null) + tomonlar, { x -> if (x == null) t("— INN / nom bo‘yicha —") else x.nom + " · " + x.rol + (x.shartnomaRaqam?.let { " · $it" } ?: "") }, { tomon = it }, title = t("Shartnoma tomoni"), placeholder = t("— INN / nom bo‘yicha —"), fill = true)
            QInput(rol, { rol = it.take(40) }, Modifier.fillMaxWidth(), label = t("Sizning rolingiz"))
            if (tomon == null) {
                QInput(nom, { nom = it.take(200) }, Modifier.fillMaxWidth(), label = t("Tomon nomi"))
                QInput(inn, { inn = it.filter { c -> c.isDigit() }.take(9) }, Modifier.fillMaxWidth(), label = t("STIR (INN)"))
                QInput(qabulRol, { qabulRol = it.take(40) }, Modifier.fillMaxWidth(), label = t("Tomon roli"))
            }
            QButton(t("Havola yaratish"), {
                yangi = null
                amal.bajar(scope, ctx, "Havola tayyor", { ctx.api.tashqiTaklifYarat(tomon?.id, inn.ifBlank { null }, nom, rol, qabulRol, op) }, { r ->
                    yangi = r; tomon = null; inn = ""; nom = ""; op = ctx.api.yangiOp(); reload()
                })
            }, kind = QButtonKind.Primary, enabled = !amal.busy && (tomon != null || nom.trim().length >= 2) && rol.trim().length >= 2, loading = amal.busy)
            amal.xabar?.takeIf { !it.first }?.let { QNote(it.second, tone = QTone.Danger) }
            yangi?.let { h ->
                QHint(t("Havola faqat hozir ko‘rsatiladi (7 kun amal qiladi, bir marta ishlatiladi):"))
                HavolaKorsatish(ctx, h.havola, h.kod, clip::setText)
            }
            royxat.forEach { x ->
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text((x.nom ?: "—") + " · " + x.rol, style = Q.type.bodyMedium, color = Q.colors.text, modifier = Modifier.weight(1f))
                    QChip(tashqiTaklifHolatNomi(t, x), tone = if (x.holat == "qabul") QTone.Ok else QTone.Neutral)
                    if (x.holat == "ochiq" || x.holat == "tekshiruvda") QButton(t("Bekor qilish"), { amal.bajar(scope, ctx, "Saqlandi", { ctx.api.tashqiTaklifBekor(x.id) }, { reload() }) }, kind = QButtonKind.Ghost, enabled = !amal.busy)
                }
            }
        }
    }
}
