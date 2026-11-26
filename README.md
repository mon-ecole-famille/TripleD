# Cali – calisthénie hors ligne

Fichiers : `index.html`, `app.js`, `style.css`, `manifest.json`, `service-worker.js`, `icon-192.png`, `icon-512.png`.

## Mettre en ligne (une seule fois, avec Internet)

**GitHub Pages (depuis le téléphone) :**
1. Crée un compte sur github.com, puis **+ › New repository**, nommé `cali`, en mode **Public**.
2. **Add file › Upload files** : sélectionne les 7 fichiers, puis **Commit changes**.
3. **Settings › Pages** : Source « Deploy from a branch », branche `main`, dossier `/ (root)`, puis **Save**.
4. Après environ 1 minute, l'appli est disponible à l'adresse `https://TON-PSEUDO.github.io/cali/`.

**Netlify (depuis un ordinateur) :** va sur app.netlify.com/drop et glisse le dossier.

## Installer sur le téléphone

- **Android (Chrome)** : ouvre l'adresse, puis **⋮ › Installer l'application** (ou « Ajouter à l'écran d'accueil »).
- **iPhone (Safari)** : ouvre l'adresse, puis **Partager › Sur l'écran d'accueil**.
- Ouvre l'appli une fois avec du réseau, ensuite elle marche **sans Internet**.
- Sur le téléphone de ton pote : même adresse, puis choisis son profil en haut.

## Échanger les données sans réseau

Va dans **Plus › Envoyer mes données**. Le fichier part par Bluetooth, AirDrop ou Partage à proximité. Ton pote fait ensuite **Importer un fichier reçu**, et la version la plus récente de chaque élément l'emporte.

## Supabase (facultatif)

1. Crée un projet gratuit sur supabase.com.
2. Ouvre **SQL Editor** et colle le script affiché dans l'appli (**Plus › Script SQL**), puis lance **Run**.
3. Dans **Authentication › Users › Add user**, crée **un seul** compte pour vous deux.
4. Dans **Project Settings › API**, copie l'URL et la clé `anon`, puis colle-les dans l'appli et connecte-toi.
5. La synchro se lance seule quand le réseau revient.

## Mettre à jour l'appli

Change `VERSION` dans `service-worker.js`, puis remplace les fichiers sur GitHub. Les téléphones récupèrent la nouvelle version à la prochaine ouverture avec du réseau.
