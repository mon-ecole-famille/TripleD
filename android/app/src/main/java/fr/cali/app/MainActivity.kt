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
    private var garminEnAttente: Triple<Long, Long, String>? = null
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
        val att = garminEnAttente ?: return@registerForActivityResult
        garminEnAttente = null
        if (accordees.contains(HealthPermission.getReadPermission(HeartRateRecord::class))) {
            lancerLecture(att.first, att.second, att.third)
        } else {
            repondreGarmin(att.third, JSONObject().put("erreur", "Autorisation Health Connect refusée"))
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

    private fun lireGarmin(debut: Long, fin: Long, id: String) {
        val statut = HealthConnectClient.getSdkStatus(this)
        if (statut != HealthConnectClient.SDK_AVAILABLE) {
            val msg = if (statut == HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED)
                "Installe ou mets à jour Health Connect depuis le Play Store"
            else "Health Connect n'est pas disponible sur ce téléphone"
            repondreGarmin(id, JSONObject().put("erreur", msg))
            return
        }
        val client = HealthConnectClient.getOrCreate(this)
        lifecycleScope.launch {
            try {
                val accordees = client.permissionController.getGrantedPermissions()
                if (!accordees.contains(HealthPermission.getReadPermission(HeartRateRecord::class))) {
                    garminEnAttente = Triple(debut, fin, id)
                    demandePerms.launch(permsSante)
                } else {
                    lancerLecture(debut, fin, id)
                }
            } catch (e: Exception) {
                repondreGarmin(id, JSONObject().put("erreur", "Health Connect : ${e.message}"))
            }
        }
    }

    private fun lancerLecture(debut: Long, fin: Long, id: String) {
        val client = HealthConnectClient.getOrCreate(this)
        lifecycleScope.launch {
            val res = JSONObject()
            val t0 = Instant.ofEpochMilli(debut)
            val t1 = Instant.ofEpochMilli(fin)
            val filtre = TimeRangeFilter.between(t0, t1)
            try {
                val enregs = client.readRecords(ReadRecordsRequest(HeartRateRecord::class, filtre)).records
                val ech = enregs.flatMap { it.samples }
                    .filter { !it.time.isBefore(t0) && !it.time.isAfter(t1) }
                    .sortedBy { it.time }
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
                            filtre
                        )
                    )
                    agg[ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL]?.let { res.put("kcalActives", it.inKilocalories.roundToInt()) }
                    agg[TotalCaloriesBurnedRecord.ENERGY_TOTAL]?.let { res.put("kcalTotales", it.inKilocalories.roundToInt()) }
                } catch (_: Exception) { }
                try {
                    val sessions = client.readRecords(ReadRecordsRequest(ExerciseSessionRecord::class, filtre)).records
                    res.put("activites", sessions.size)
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
