package fr.cali.app

import android.content.Intent
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.net.Uri
import android.os.Bundle
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.addCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.FileProvider
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.ActiveCaloriesBurnedRecord
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.HeartRateRecord
import androidx.health.connect.client.records.TotalCaloriesBurnedRecord
import androidx.health.connect.client.request.AggregateRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import androidx.lifecycle.lifecycleScope
import androidx.webkit.WebViewAssetLoader
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import androidx.webkit.WebViewClientCompat
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.time.Instant
import java.util.Locale
import kotlin.math.roundToInt

/**
 * Cali : l'appli web est embarquée dans l'APK (assets/www) et servie localement,
 * donc 100 % hors ligne. Le pont natif ajoute : partage de fichier, écran allumé,
 * voix du coach (synthèse vocale Android) et lecture des données Garmin via Health Connect.
 */
class MainActivity : ComponentActivity() {

    private companion object {
        const val ADRESSE = "https://appassets.androidplatform.net/assets/www/index.html"
    }

    private lateinit var web: WebView
    private lateinit var audio: AudioManager
    private var choixFichier: ValueCallback<Array<Uri>>? = null
    private var tts: TextToSpeech? = null
    private var ttsPret = false
    private var focus: AudioFocusRequest? = null
    private var actionEnAttente: Pair<String, () -> Unit>? = null
    private var ocrId: String? = null
    private var photoUri: Uri? = null

    private val attributsVoix: AudioAttributes = AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_MEDIA)
        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
        .build()

    private val permsSante = setOf(
        HealthPermission.getReadPermission(HeartRateRecord::class),
        HealthPermission.getReadPermission(ExerciseSessionRecord::class),
        HealthPermission.getReadPermission(ActiveCaloriesBurnedRecord::class),
        HealthPermission.getReadPermission(TotalCaloriesBurnedRecord::class),
    )

    private val demandePerms = registerForActivityResult(
        PermissionController.createRequestPermissionResultContract()
    ) { accordees ->
        val att = actionEnAttente ?: return@registerForActivityResult
        actionEnAttente = null
        if (accordees.contains(HealthPermission.getReadPermission(HeartRateRecord::class))) {
            att.second()
        } else {
            repondreGarmin(att.first, JSONObject().put("erreur", "Autorisation refusée. Ouvre Health Connect › Autorisations des applis › Cali, et autorise la fréquence cardiaque, les exercices et les calories."))
        }
    }

    private val choisirFichier = registerForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        choixFichier?.onReceiveValue(uri?.let { arrayOf(it) })
        choixFichier = null
    }

    private val prendrePhoto = registerForActivityResult(ActivityResultContracts.TakePicture()) { ok ->
        val u = photoUri
        if (ok && u != null) lireTexte(u) else repondreOcr(JSONObject().put("erreur", "Photo annulée"))
    }

    private val choisirImage = registerForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        if (uri != null) lireTexte(uri) else repondreOcr(JSONObject().put("erreur", "Aucune image choisie"))
    }

    /* ---------------- Lecture du menu en photo (ML Kit, sur le téléphone) ---------------- */

    private fun lireTexte(uri: Uri) {
        try {
            val image = InputImage.fromFilePath(this, uri)
            TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
                .process(image)
                .addOnSuccessListener { t -> repondreOcr(JSONObject().put("texte", t.text)) }
                .addOnFailureListener { e -> repondreOcr(JSONObject().put("erreur", "Lecture impossible : ${e.message}")) }
        } catch (e: Exception) {
            repondreOcr(JSONObject().put("erreur", "Image illisible : ${e.message}"))
        }
    }

    private fun repondreOcr(json: JSONObject) {
        val id = ocrId ?: return
        ocrId = null
        val code = "window.caliOcr && window.caliOcr(${JSONObject.quote(id)}, ${JSONObject.quote(json.toString())})"
        runOnUiThread { web.evaluateJavascript(code, null) }
    }

    override fun onCreate(etat: Bundle?) {
        super.onCreate(etat)
        audio = getSystemService(AUDIO_SERVICE) as AudioManager
        volumeControlStream = AudioManager.STREAM_MUSIC

        web = WebView(this)
        web.setBackgroundColor(0xFF06080C.toInt())
        setContentView(web)

        val chargeur = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            @Suppress("DEPRECATION")
            databaseEnabled = true
            mediaPlaybackRequiresUserGesture = false
            allowFileAccess = false
            allowContentAccess = false
        }

        web.webViewClient = object : WebViewClientCompat() {
            override fun shouldInterceptRequest(v: WebView, req: WebResourceRequest): WebResourceResponse? =
                chargeur.shouldInterceptRequest(req.url)

            override fun shouldOverrideUrlLoading(v: WebView, req: WebResourceRequest): Boolean {
                val u = req.url
                if (u.host == "appassets.androidplatform.net") return false
                try { startActivity(Intent(Intent.ACTION_VIEW, u)) } catch (_: Exception) { }
                return true
            }
        }

        web.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                v: WebView, rappel: ValueCallback<Array<Uri>>, params: FileChooserParams
            ): Boolean {
                choixFichier?.onReceiveValue(null)
                choixFichier = rappel
                return try {
                    choisirFichier.launch("*/*"); true
                } catch (_: Exception) {
                    choixFichier = null; false
                }
            }
        }

        web.addJavascriptInterface(Pont(), "CaliAndroid")

        onBackPressedDispatcher.addCallback(this) {
            web.evaluateJavascript("(window.caliRetour && window.caliRetour()) ? 'oui' : 'non'") { valeur ->
                if (valeur == null || !valeur.contains("oui")) finish()
            }
        }

        initVoix()

        if (etat != null) web.restoreState(etat) else web.loadUrl(ADRESSE)
    }

    override fun onSaveInstanceState(sortie: Bundle) {
        super.onSaveInstanceState(sortie)
        web.saveState(sortie)
    }

    override fun onDestroy() {
        tts?.shutdown()
        tts = null
        super.onDestroy()
    }

    /* ---------------- Voix du coach ---------------- */

    private fun initVoix() {
        tts = TextToSpeech(this) { statut ->
            val t = tts ?: return@TextToSpeech
            if (statut != TextToSpeech.SUCCESS) return@TextToSpeech
            t.language = Locale.FRANCE
            // Meilleure voix française disponible hors ligne
            try {
                t.voices
                    ?.filter { it.locale.language == "fr" && !it.isNetworkConnectionRequired }
                    ?.sortedWith(compareByDescending<android.speech.tts.Voice> { it.locale.country == "FR" }.thenByDescending { it.quality })
                    ?.firstOrNull()
                    ?.let { t.voice = it }
            } catch (_: Exception) { }
            t.setSpeechRate(1.05f)
            t.setAudioAttributes(attributsVoix)
            t.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                override fun onStart(id: String?) {}
                override fun onDone(id: String?) { if (tts?.isSpeaking != true) relacherFocus() }
                @Deprecated("Deprecated in Java")
                override fun onError(id: String?) { relacherFocus() }
            })
            ttsPret = true
        }
    }

    private fun prendreFocus() {
        if (focus != null) return
        val r = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
            .setAudioAttributes(attributsVoix)
            .build()
        focus = r
        audio.requestAudioFocus(r)
    }

    private fun relacherFocus() {
        focus?.let { audio.abandonAudioFocusRequest(it) }
        focus = null
    }

    /* ---------------- Garmin via Health Connect ---------------- */

    /** Vérifie Health Connect et les autorisations, puis exécute l'action. */
    private fun avecSante(id: String, action: () -> Unit) {
        val statut = HealthConnectClient.getSdkStatus(this)
        if (statut != HealthConnectClient.SDK_AVAILABLE) {
            val msg = if (statut == HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED)
                "Installe ou mets à jour Health Connect depuis le Play Store, puis réessaie."
            else "Health Connect n'est pas disponible sur ce téléphone (il faut Android 9 minimum et l'appli Health Connect)."
            repondreGarmin(id, JSONObject().put("erreur", msg))
            return
        }
        val client = HealthConnectClient.getOrCreate(this)
        lifecycleScope.launch {
            try {
                val accordees = client.permissionController.getGrantedPermissions()
                if (!accordees.contains(HealthPermission.getReadPermission(HeartRateRecord::class))) {
                    actionEnAttente = id to action
                    demandePerms.launch(permsSante)
                } else action()
            } catch (e: Exception) {
                repondreGarmin(id, JSONObject().put("erreur", "Health Connect : ${e.message}"))
            }
        }
    }

    private fun lireGarmin(debut: Long, fin: Long, id: String) = avecSante(id) { lancerLecture(debut, fin, id) }
    private fun diagGarmin(id: String) = avecSante(id) { lancerDiag(id) }

    /** Lit toutes les pages de fréquence cardiaque d'un créneau. */
    private suspend fun lireFc(client: HealthConnectClient, t0: Instant, t1: Instant): List<HeartRateRecord> {
        val tout = mutableListOf<HeartRateRecord>()
        var jeton: String? = null
        var pages = 0
        do {
            val rep = client.readRecords(
                ReadRecordsRequest(HeartRateRecord::class, TimeRangeFilter.between(t0, t1), pageSize = 1000, pageToken = jeton)
            )
            tout.addAll(rep.records)
            jeton = rep.pageToken
            pages++
        } while (!jeton.isNullOrEmpty() && pages < 10)
        return tout
    }

    private fun heure(ms: Long): String =
        java.time.Instant.ofEpochMilli(ms).atZone(java.time.ZoneId.systemDefault()).toLocalTime().toString().take(5)

    private fun lancerLecture(debutDemande: Long, finDemande: Long, id: String) {
        val client = HealthConnectClient.getOrCreate(this)
        lifecycleScope.launch {
            val res = JSONObject()
            try {
                var debut = debutDemande
                var fin = finDemande
                var ech = lireFc(client, Instant.ofEpochMilli(debut), Instant.ofEpochMilli(fin))
                    .flatMap { it.samples }
                    .filter { it.time.toEpochMilli() in debut..fin }
                // Rien sur le créneau : on cherche l'activité de la montre la plus proche (± 2 h)
                if (ech.isEmpty()) {
                    val large = TimeRangeFilter.between(Instant.ofEpochMilli(debut - 10_800_000L), Instant.ofEpochMilli(fin + 10_800_000L))
                    val sessions = try { client.readRecords(ReadRecordsRequest(ExerciseSessionRecord::class, large)).records } catch (_: Exception) { emptyList() }
                    val proche = sessions.minByOrNull { sess ->
                        val a = sess.startTime.toEpochMilli(); val b = sess.endTime.toEpochMilli()
                        val chevauche = minOf(b, fin) - maxOf(a, debut)
                        if (chevauche > 0) -chevauche else minOf(kotlin.math.abs(a - fin), kotlin.math.abs(b - debut))
                    }
                    if (proche != null) {
                        debut = proche.startTime.toEpochMilli()
                        fin = proche.endTime.toEpochMilli()
                        ech = lireFc(client, proche.startTime, proche.endTime).flatMap { it.samples }
                            .filter { it.time.toEpochMilli() in debut..fin }
                        res.put("ajuste", "Activité de la montre trouvée de ${heure(debut)} à ${heure(fin)}")
                    }
                }
                ech = ech.sortedBy { it.time }
                res.put("n", ech.size)
                if (ech.isNotEmpty()) {
                    val v = ech.map { it.beatsPerMinute }
                    res.put("fcMoy", v.average().roundToInt())
                    res.put("fcMax", v.maxOrNull() ?: 0L)
                    res.put("fcMin", v.minOrNull() ?: 0L)
                    val parMinute = ech.groupBy { (it.time.toEpochMilli() - debut) / 60000L }
                        .toSortedMap().values
                        .map { l -> l.map { it.beatsPerMinute }.average().roundToInt() }
                    res.put("courbe", JSONArray(parMinute))
                }
                try {
                    val agg = client.aggregate(
                        AggregateRequest(
                            setOf(ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL, TotalCaloriesBurnedRecord.ENERGY_TOTAL),
                            TimeRangeFilter.between(Instant.ofEpochMilli(debut), Instant.ofEpochMilli(fin))
                        )
                    )
                    agg[ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL]?.let { res.put("kcalActives", it.inKilocalories.roundToInt()) }
                    agg[TotalCaloriesBurnedRecord.ENERGY_TOTAL]?.let { res.put("kcalTotales", it.inKilocalories.roundToInt()) }
                } catch (_: Exception) { }
            } catch (e: SecurityException) {
                res.put("erreur", "Autorisation Health Connect manquante")
            } catch (e: Exception) {
                res.put("erreur", "Lecture impossible : ${e.message}")
            }
            repondreGarmin(id, res)
        }
    }

    /** Diagnostic : ce que Health Connect contient sur les 48 dernières heures. */
    private fun lancerDiag(id: String) {
        val client = HealthConnectClient.getOrCreate(this)
        lifecycleScope.launch {
            val res = JSONObject().put("ok", true)
            try {
                val maintenant = Instant.now()
                val t0 = maintenant.minusSeconds(48 * 3600L)
                val t1 = maintenant.plusSeconds(24 * 3600L) // au cas où l'heure de la montre est en avance
                val fc = lireFc(client, t0, t1)
                val ech = fc.flatMap { it.samples }
                res.put("fcEchantillons", ech.size)
                ech.maxByOrNull { it.time }?.let { res.put("derniereFc", it.time.toEpochMilli()); res.put("derniereValeur", it.beatsPerMinute) }
                res.put("sources", JSONArray(fc.map { it.metadata.dataOrigin.packageName }.distinct()))
                val sessions = client.readRecords(ReadRecordsRequest(ExerciseSessionRecord::class, TimeRangeFilter.between(t0, t1))).records
                val liste = JSONArray()
                sessions.sortedByDescending { it.startTime }.take(12).forEach { sess ->
                    liste.put(JSONObject()
                        .put("debut", sess.startTime.toEpochMilli())
                        .put("fin", sess.endTime.toEpochMilli())
                        .put("titre", sess.title ?: "")
                        .put("source", sess.metadata.dataOrigin.packageName))
                }
                res.put("activites", liste)
                try {
                    val agg = client.aggregate(AggregateRequest(setOf(TotalCaloriesBurnedRecord.ENERGY_TOTAL), TimeRangeFilter.between(maintenant.minusSeconds(24 * 3600L), maintenant)))
                    agg[TotalCaloriesBurnedRecord.ENERGY_TOTAL]?.let { res.put("kcal24h", it.inKilocalories.roundToInt()) }
                } catch (_: Exception) { }
            } catch (e: SecurityException) {
                res.put("erreur", "Autorisation Health Connect manquante")
            } catch (e: Exception) {
                res.put("erreur", "Lecture impossible : ${e.message}")
            }
            repondreGarmin(id, res)
        }
    }

    private fun repondreGarmin(id: String, json: JSONObject) {
        val code = "window.caliGarmin && window.caliGarmin(${JSONObject.quote(id)}, ${JSONObject.quote(json.toString())})"
        runOnUiThread { web.evaluateJavascript(code, null) }
    }

    /* ---------------- Fonctions appelées depuis la page (window.CaliAndroid) ---------------- */

    inner class Pont {
        @JavascriptInterface
        fun partager(nom: String, contenu: String) {
            runOnUiThread {
                try {
                    val dossier = File(cacheDir, "partage").apply { mkdirs() }
                    val f = File(dossier, nom.replace(Regex("[^A-Za-z0-9._-]"), "_"))
                    f.writeText(contenu, Charsets.UTF_8)
                    val u = FileProvider.getUriForFile(this@MainActivity, "fr.cali.app.fichiers", f)
                    val i = Intent(Intent.ACTION_SEND).apply {
                        type = "text/plain"
                        putExtra(Intent.EXTRA_STREAM, u)
                        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    }
                    startActivity(Intent.createChooser(i, "Envoyer mes données Cali"))
                } catch (e: Exception) {
                    Toast.makeText(this@MainActivity, "Échec de l'envoi : ${e.message}", Toast.LENGTH_LONG).show()
                }
            }
        }

        @JavascriptInterface
        fun ecran(allume: Boolean) {
            runOnUiThread {
                if (allume) window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            }
        }

        @JavascriptInterface
        fun parler(texte: String, prioritaire: Boolean) {
            val t = tts ?: return
            if (!ttsPret) return
            runOnUiThread {
                prendreFocus()
                val p = Bundle().apply { putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, 1f) }
                t.speak(texte, if (prioritaire) TextToSpeech.QUEUE_FLUSH else TextToSpeech.QUEUE_ADD, p, "cali" + System.nanoTime())
            }
        }

        @JavascriptInterface
        fun photoMenu(source: String, id: String) {
            runOnUiThread {
                ocrId = id
                try {
                    if (source == "galerie") {
                        choisirImage.launch("image/*")
                    } else {
                        val dossier = File(cacheDir, "photos").apply { mkdirs() }
                        val f = File(dossier, "menu.jpg")
                        val u = FileProvider.getUriForFile(this@MainActivity, "fr.cali.app.fichiers", f)
                        photoUri = u
                        prendrePhoto.launch(u)
                    }
                } catch (e: Exception) {
                    repondreOcr(JSONObject().put("erreur", "Appareil photo indisponible : ${e.message}"))
                }
            }
        }

        @JavascriptInterface
        fun garminDiag(id: String) {
            runOnUiThread { diagGarmin(id) }
        }

        @JavascriptInterface
        fun garmin(debut: String, fin: String, id: String) {
            runOnUiThread {
                try {
                    lireGarmin(debut.toLong(), fin.toLong(), id)
                } catch (e: Exception) {
                    repondreGarmin(id, JSONObject().put("erreur", "Paramètres invalides"))
                }
            }
        }
    }
}
