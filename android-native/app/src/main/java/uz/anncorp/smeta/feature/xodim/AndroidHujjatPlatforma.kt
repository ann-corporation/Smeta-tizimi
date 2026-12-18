package uz.anncorp.smeta.feature.xodim

import android.content.Context
import android.net.Uri
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonObject
import uz.anncorp.qurai.ui.hujjat.HujjatPlatforma
import uz.anncorp.qurai.ui.hujjat.HujjatSaqlash
import uz.anncorp.qurai.ui.hujjat.HujjatXlsx
import uz.anncorp.smeta.core.data.safeFileName
import uz.anncorp.smeta.core.xlsx.RasmiyTavsif
import uz.anncorp.smeta.feature.docs.DocFiles

const val XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"

/**
 * Android: hujjatni `:shared` yozuvchisi bilan yasaydi, SAF `CreateDocument` bilan saqlaydi, so'ng ochadi (ilova bo'lmasa ulashish oynasi).
 * [launcher] / [natija] ni ekran (`rememberLauncherForActivityResult`) ulaydi: oyna yopilsa [natija] (null = bekor) saqlashni davom ettiradi.
 */
class AndroidHujjatPlatforma(private val context: Context, private val api: uz.anncorp.smeta.core.data.BffApi? = null) : HujjatPlatforma {
    /** Diskka saqlash: saytdagi `diskkaSaqla` bilan bir xil maydonlar (POST /api/mobil/yukla); [api] berilmasa saqlanmaydi. */
    override suspend fun diskkaSaqla(disk: uz.anncorp.qurai.ui.hujjat.HujjatDisk, bytes: ByteArray): Boolean = api?.let {
        uz.anncorp.smeta.core.data.TizimHujjatYuklash.yukla(it, uz.anncorp.smeta.core.data.TizimHujjatYuklash.Param(disk.kompaniyaId, disk.obyektId, disk.loyihaId, disk.turi, disk.davr, disk.manba.turi, disk.manba.id, disk.manba.kalit, disk.manba.nom, disk.manba.shartnomaId, disk.faylNomi, bytes))
    } ?: false

    @Volatile var launcher: ((String) -> Unit)? = null
    @Volatile private var kutish: CompletableDeferred<Uri?>? = null

    fun natija(uri: Uri?) { kutish?.complete(uri) }

    override suspend fun xlsxYasa(tavsif: JsonObject): HujjatXlsx = withContext(Dispatchers.Default) {
        val n = RasmiyTavsif.yoz(tavsif)
        HujjatXlsx(n.bytes, n.yacheykalar, n.xesh)
    }

    override suspend fun saqla(faylNomi: String, bytes: ByteArray): HujjatSaqlash {
        val l = launcher ?: return HujjatSaqlash.Xato("Saqlash oynasini ochib bo‘lmadi")
        val nom = safeFileName(faylNomi, "hujjat.xlsx")
        val d = CompletableDeferred<Uri?>()
        kutish = d
        withContext(Dispatchers.Main) { l(nom) }
        val uri = d.await() ?: return HujjatSaqlash.Bekor
        try {
            withContext(Dispatchers.IO) { (context.contentResolver.openOutputStream(uri) ?: error("Fayl ochilmadi")).use { it.write(bytes) } }
        } catch (e: Exception) {
            return HujjatSaqlash.Xato(e.message ?: "Fayl yozilmadi")
        }
        withContext(Dispatchers.Main) { if (!DocFiles.openWith(context, nom, XLSX_MIME, bytes)) DocFiles.share(context, nom, XLSX_MIME, bytes) }
        return HujjatSaqlash.Saqlandi
    }
}
