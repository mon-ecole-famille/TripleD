package fr.cali.app;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.Toast;

import androidx.core.content.FileProvider;
import androidx.webkit.WebViewAssetLoader;
import androidx.webkit.WebViewClientCompat;

import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;

/**
 * Cali : l'appli web est embarquée dans l'APK (dossier assets/www)
 * et servie localement : elle fonctionne entièrement sans Internet.
 */
public class MainActivity extends Activity {

    private static final String ADRESSE = "https://appassets.androidplatform.net/assets/www/index.html";
    private static final int REQ_FICHIER = 42;

    private WebView web;
    private ValueCallback<Uri[]> choixFichier;

    @Override
    protected void onCreate(Bundle etat) {
        super.onCreate(etat);
        web = new WebView(this);
        web.setBackgroundColor(0xFF0B0F14);
        setContentView(web);

        final WebViewAssetLoader chargeur = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        WebSettings r = web.getSettings();
        r.setJavaScriptEnabled(true);
        r.setDomStorageEnabled(true);
        r.setDatabaseEnabled(true);
        r.setMediaPlaybackRequiresUserGesture(false);
        r.setAllowFileAccess(false);
        r.setAllowContentAccess(false);

        web.setWebViewClient(new WebViewClientCompat() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest req) {
                return chargeur.shouldInterceptRequest(req.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                Uri u = req.getUrl();
                if ("appassets.androidplatform.net".equals(u.getHost())) return false;
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, u));
                } catch (Exception e) {
                    // aucune appli pour ouvrir ce lien
                }
                return true;
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> rappel, FileChooserParams params) {
                if (choixFichier != null) choixFichier.onReceiveValue(null);
                choixFichier = rappel;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                try {
                    startActivityForResult(Intent.createChooser(i, "Choisir le fichier Cali"), REQ_FICHIER);
                } catch (Exception e) {
                    choixFichier = null;
                    return false;
                }
                return true;
            }
        });

        web.addJavascriptInterface(new Pont(), "CaliAndroid");

        if (etat != null) web.restoreState(etat);
        else web.loadUrl(ADRESSE);
    }

    @Override
    protected void onActivityResult(int code, int resultat, Intent donnees) {
        if (code == REQ_FICHIER) {
            Uri[] choix = null;
            if (resultat == RESULT_OK && donnees != null && donnees.getData() != null) {
                choix = new Uri[]{donnees.getData()};
            }
            if (choixFichier != null) choixFichier.onReceiveValue(choix);
            choixFichier = null;
            return;
        }
        super.onActivityResult(code, resultat, donnees);
    }

    @Override
    protected void onSaveInstanceState(Bundle sortie) {
        super.onSaveInstanceState(sortie);
        web.saveState(sortie);
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        web.evaluateJavascript("(window.caliRetour && window.caliRetour()) ? 'oui' : 'non'", valeur -> {
            if (valeur == null || !valeur.contains("oui")) finish();
        });
    }

    /** Fonctions natives appelées depuis la page (window.CaliAndroid). */
    private class Pont {
        @JavascriptInterface
        public void partager(final String nom, final String contenu) {
            runOnUiThread(() -> {
                try {
                    File dossier = new File(getCacheDir(), "partage");
                    dossier.mkdirs();
                    File f = new File(dossier, nom.replaceAll("[^A-Za-z0-9._-]", "_"));
                    FileOutputStream sortie = new FileOutputStream(f);
                    sortie.write(contenu.getBytes(StandardCharsets.UTF_8));
                    sortie.close();
                    Uri u = FileProvider.getUriForFile(MainActivity.this, "fr.cali.app.fichiers", f);
                    Intent i = new Intent(Intent.ACTION_SEND);
                    i.setType("text/plain");
                    i.putExtra(Intent.EXTRA_STREAM, u);
                    i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    startActivity(Intent.createChooser(i, "Envoyer mes données Cali"));
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this, "Échec de l'envoi : " + e.getMessage(), Toast.LENGTH_LONG).show();
                }
            });
        }

        @JavascriptInterface
        public void ecran(final boolean allume) {
            runOnUiThread(() -> {
                if (allume) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            });
        }
    }
}
