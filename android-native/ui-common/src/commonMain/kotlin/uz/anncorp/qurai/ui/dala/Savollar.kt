package uz.anncorp.qurai.ui.dala

/*
 * «Keyingi qadam»: the role's free questions, in the site's order (`frontend/src/lib/raqam-manba/tez-rol.ts`, ROL_QADAMI). Every string is one the
 * server answers without a model and without tokens (pinned against `functions/api/ai-savol.rol.test.ts` and BEPUL_SAVOLLAR); a test fails otherwise.
 */
private const val ZAYAVKA = "ochiq zayavkalar qancha?"
private const val PREDPISANIYA = "ochiq predpisaniyalar qancha?"
private const val OBYEKT = "Nechta obyekt bor?"

val ROL_SAVOLLARI: Map<String, List<String>> = mapOf(
    "superadmin" to listOf("asosiy xavflar qaysi?", "shu haftada qaysi to‘lovlar bor?"),
    "admin" to listOf("asosiy xavflar qaysi?", "shu haftada qaysi to‘lovlar bor?"),
    "boss" to listOf("asosiy xavflar qaysi?", "shu haftada qaysi to‘lovlar bor?", "Kassa va bankda qancha pul bor?"),
    "rahbar" to listOf("asosiy xavflar qaysi?", "Kassa va bankda qancha pul bor?"),
    "bugalter" to listOf("shu haftada qaysi to‘lovlar bor?", "Kassa va bankda qancha pul bor?", "Buyurtmachi qarzi qancha?"),
    "pto" to listOf("bu oy F-2 aktlari tayyormi?", "narxsiz qatorlar nechta?"),
    "prorab" to listOf(ZAYAVKA, "bugun omborga nima keldi?"),
    "taminotchi" to listOf(ZAYAVKA, "jo‘natiladigan buyurtmalar qancha?"),
    "omborchi" to listOf(ZAYAVKA, "bugun omborga nima keldi?"),
    "kadr" to listOf("bugun kim kelmadi?"),
    "buyurtmachi" to listOf("tasdiqimni nima kutyapti?", "qabul qilingan va to‘langan qancha?"),
    "inspektor" to listOf(PREDPISANIYA),
    "sifat" to listOf(PREDPISANIYA),
    "loyihachi" to listOf("javobsiz RFI qancha?"),
    "laborant" to listOf("shu haftada qaysi namunalar sinaladi?"),
    "pudratchi" to listOf("javob kutayotgan takliflar qancha?"),
    "dispetcher" to listOf("bugungi reyslar qancha?"),
    "haydovchi" to listOf("bugungi reyslar qancha?"),
    "usta" to listOf(OBYEKT),
    "brigadir" to listOf(OBYEKT),
)

fun rolSavollari(rol: String?): List<String> = ROL_SAVOLLARI[rol?.trim()?.lowercase()] ?: listOf(OBYEKT)

/** Which of the new screens a role gets a shortcut to (the server still checks every read and write). */
enum class DalaBolim(val kod: String, val nom: String) {
    F2_IZOH("f2-izoh", "F-2 izohlari"),
    KASSA("kassa", "Kassa"),
    CHEGARA("chegara", "Narx chegarasi"),
    SVERKA("sverka", "Akt-sverka"),
}

fun dalaBolimlar(rol: String?): List<DalaBolim> = when (rol?.trim()?.lowercase()) {
    "superadmin", "admin", "boss", "rahbar" -> DalaBolim.entries
    "bugalter" -> listOf(DalaBolim.KASSA, DalaBolim.SVERKA, DalaBolim.F2_IZOH)
    "pto", "prorab", "buyurtmachi", "inspektor" -> listOf(DalaBolim.F2_IZOH)
    "omborchi", "taminotchi" -> listOf(DalaBolim.CHEGARA)
    else -> emptyList()
}