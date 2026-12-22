package uz.anncorp.smeta.feature.jarvis

/**
 * «Ekrandagi obyekt avtomatik kontekst» (owner, 2026-12-05): the floating Jarvis knows which object the user is looking at.
 * Only routes whose `{id}` IS an object id count; routes where `{id}` is a fact row (`draft/`), an approval chain or a photo are not objects.
 */
private val OBJECT_ROUTES = setOf(
    "object/{id}", "fakt/{id}", "smeta/{id}", "f2/{id}", "f2draft/{id}/{akt}", "docs/{id}?f2={f2}", "nakop/{id}", "resurs/{id}",
)

/** The object of the current screen, or null (no object on screen: Jarvis answers about the whole company). */
fun screenObjectId(route: String?, id: Long?): Long? = if (route != null && route in OBJECT_ROUTES) id?.takeIf { it > 0 } else null
