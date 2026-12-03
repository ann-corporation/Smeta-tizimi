package uz.anncorp.smeta.core.db

/** Outbox entry states. Moved mechanically from :app (Entities.kt) so Android (Room) and Windows (encrypted file) share one vocabulary. Package kept so existing imports stay valid. */
object OutboxState {
    const val PENDING = "PENDING"
    const val FAILED = "FAILED"
    const val PAUSED = "PAUSED"
    const val DONE = "DONE"
}
