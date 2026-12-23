package uz.anncorp.smeta.core.qobiq

import uz.anncorp.smeta.core.data.Workplace

/*
 * Narrow-role shell («tor rol qobig'i»): one app, but a person with a single narrow job sees only that job. A definition is a role, its bottom
 * tabs and the few routes that stay reachable. It only HIDES: every tab draws screens the normal shell already gives this person, so it can
 * never widen what a role reaches (the server decides every read and write as before). Another narrow role (qorovul, ishchi) = one more
 * [TorQobiq] in [TorRollar.hammasi] plus the screens for its tabs.
 */

enum class TorTab(val kod: String, val nom: String, val belgi: String) {
    YUKLAR("yuklar", "Yuklar", "Package"), REYS("reys", "Reys", "Truck"), DAROMAD("daromad", "Daromad", "Wallet"), MEN("men", "Men", "User"),
}

data class TorQobiq(
    /** Workplace role that means this job. */
    val rol: String,
    val nom: String,
    val tablar: List<TorTab>,
    /** NavHost route bases (the part before `?` and `/`) that stay reachable; everything else is absent. */
    val marshrutlar: Set<String>,
    /** In-app web pages that stay reachable (exact path before `?`). */
    val vebYollar: Set<String>,
)

object TorRollar {
    val HAYDOVCHI = TorQobiq(
        rol = "haydovchi", nom = "Haydovchi rejimi", tablar = listOf(TorTab.YUKLAR, TorTab.REYS, TorTab.DAROMAD, TorTab.MEN),
        marshrutlar = setOf("splash", "login", "signup", "invite", "home", "haydovchi", "veb"),
        vebYollar = setOf(QobiqIlova.biletYol("haydovchi").substringBefore('?')),
    )
    val hammasi: List<TorQobiq> = listOf(HAYDOVCHI)
}

enum class TorHolat {
    /** No such job: the normal shell, nothing changes. */
    YOQ,

    /** This job is the only one: the app opens straight into the narrow shell. */
    FAQAT,

    /** This job and others: normal shell, with a switch to the narrow one. */
    ARALASH,
}

/** A personal workspace nobody built anything in (every account may have one): it is not a second job. */
private fun boshShaxsiy(w: Workplace) = w.turi == "shaxsiy" && w.obyektlar == 0 && w.azolar <= 1

/**
 * From server data only: the workplaces of `/api/ish-joyi`, the global session role and, for the driver, whether `/api/yuk-tashish profil`
 * returned a carrier profile ([profilBor]).
 */
fun torHolat(q: TorQobiq, sessiyaRol: String?, joylar: List<Workplace>, profilBor: Boolean): TorHolat {
    fun shu(w: Workplace) = w.rol.trim().lowercase() == q.rol
    if (!profilBor && joylar.none(::shu)) return TorHolat.YOQ
    val boshqa = sessiyaRol?.trim()?.lowercase() == "superadmin" || joylar.any { !shu(it) && !boshShaxsiy(it) }
    return if (boshqa) TorHolat.ARALASH else TorHolat.FAQAT
}

/** The narrow shell to draw now, or null for the normal one. [tanlov] = the «Haydovchi rejimi» switch remembered on this device. */
fun torQobiqTanla(q: TorQobiq, holat: TorHolat, tanlov: Boolean): TorQobiq? =
    q.takeIf { holat == TorHolat.FAQAT || (holat == TorHolat.ARALASH && tanlov) }

/** May [route] (a NavHost route pattern or a concrete route; [vebYol] for the web-page route) be shown inside the narrow shell. */
fun torMarshrutMumkin(q: TorQobiq, route: String, vebYol: String? = null): Boolean {
    if (route.isEmpty()) return true
    val asos = route.substringBefore('?').substringBefore('/')
    if (asos !in q.marshrutlar) return false
    return asos != "veb" || (vebYol != null && vebYol.substringBefore('?') in q.vebYollar)
}
