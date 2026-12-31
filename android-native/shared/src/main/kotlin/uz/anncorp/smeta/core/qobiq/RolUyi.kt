package uz.anncorp.smeta.core.qobiq

/*
 * Narrow home for field roles: the person sees only their own few actions (the driver has a whole shell of their own, [TorRollar.HAYDOVCHI]).
 * Roles and actions mirror the site: `frontend/src/lib/reestr/tomonProfil.ts` (ROL_PROFILLARI, bugunEkrani).
 */

enum class RolTugma(val nom: String) {
    FAKT("Fakt kiritish"),
    FOTO("Foto"),
    M29("M-29"),
    IMZO("Naryad imzolari"),
    DARVOZA("Darvoza"),
    BUGUN("Bugun"),
    SUHBAT("Suhbat"),
    BILDIRISHNOMA("Bildirishnomalar"),
}

/** Null: this role keeps the full shell. */
fun rolUyi(rol: String?): List<RolTugma>? = when (rol?.trim()?.lowercase()) {
    "usta", "brigadir" -> listOf(RolTugma.FAKT, RolTugma.FOTO, RolTugma.M29, RolTugma.IMZO, RolTugma.SUHBAT)
    "qorovul" -> listOf(RolTugma.DARVOZA, RolTugma.SUHBAT, RolTugma.BILDIRISHNOMA)
    "ishchi" -> listOf(RolTugma.BUGUN, RolTugma.SUHBAT, RolTugma.BILDIRISHNOMA)
    else -> null
}

/** Bottom tabs a narrow role keeps. */
val ROL_UYI_BOLIMLAR: Set<String> = setOf("bosh", "suhbat", "men")