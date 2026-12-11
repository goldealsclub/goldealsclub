# Musique de la vidéo de présentation

| Morceau | Auteur | Source | Licence |
|---|---|---|---|
| Urban Hip Hop Beat | prettyjohn1 | https://pixabay.com/fr/music/hip-hop-old-school-urban-hip-hop-beat-523746/ | Licence de contenu Pixabay : usage commercial autorisé, attribution facultative. Pas de mention « Content ID » sur la page du morceau (vérifié le 2 décembre 2026). |

La piste est téléchargée par le workflow « Vidéo de présentation » (elle n'est pas stockée dans le dépôt).
Autres choix possibles au lancement : `lofi` (musique habituelle du projet) ou `lyria` (musique originale générée
par Google Lyria via la clé Gemini — facturation Google activée requise, environ 0,04 $ par morceau).

## Pub « Idées cadeaux de Noël » (`--theme=noel`)

| Morceau | Auteur | Source | Licence |
|---|---|---|---|
| Christmas Event Upbeat (Once Upon a Christmas) | BombinSound | https://pixabay.com/music/christmas-christmas-event-upbeat-once-upon-a-christmas-638761/ | Licence de contenu Pixabay : usage commercial autorisé, attribution facultative. Pas de mention « Content ID » sur la page du morceau (vérifié le 11 décembre 2026). Choisie par Goldy le 11/12/2026 (piste D du storyboard). |

Téléchargée par le workflow quand `theme=noel` ; le rendu échoue si elle manque (pas de repli silencieux).
Le début du morceau est choisi automatiquement (`--music-start=auto`, là où il démarre vraiment) ;
la musique est ramenée à -22 LUFS puis baissée automatiquement sous la voix off (compression déclenchée par la voix).

Ancienne version, abandonnée (qualité sonore jugée insuffisante) : « Jingle Bells » synthétisé par
`scripts/promo/musique-noel.py`, encore utilisé en secours local quand aucun fichier n'est fourni.
Option `--music=lyria` : morceau de Noël original généré par Google Lyria (facturation Google requise).
