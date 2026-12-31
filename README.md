# RNB-REUNCOVERED
Best Music on Earth

The Underground R&B Archive · 2007–2011

Historisches Musikarchiv mit dem Schwerpunkt auf Demos, Leaks und unbekannten R&B-Aufnahmen. Der Pilot enthält 117 kuratierte Einträge aus März und April 2009, keine vollständigen Monatsarchive.

## Struktur

- `index.html`: mobile Website mit Suche, Künstler-/Jahr-/Statusfilter, Zufallsauswahl und lokalen Favoriten.
- `songs.json`: zentrale Datenbank. IDs bleiben dauerhaft stabil; neue IDs fortlaufend vergeben. Blogdatum ist nicht das offizielle Veröffentlichungsdatum. YouTube-Suchlinks sind noch nicht einzeln verifiziert.

## Erweiterung

Historische Quellen prüfen, neue Einträge mit Künstler, Titel, Blogdatum und Quellenlink ergänzen, Duplikate überprüfen und vorhandene IDs erhalten. Persönliche Markierungen nicht im Repository speichern. Keine Audiodateien veröffentlichen.

## Hosting

GitHub Pages: Settings → Pages → Deploy from a branch → main → / (root) → Save.

## V1.2 – Bewertungen und Spotify

Schwarz-grüne mobile Oberfläche. Sternebewertungen 1–10, Top-Hits ab 8 Sternen, Filter 8+/9+/10 und Sortierung nach Bewertung. Persönliche Bewertungen, Favoriten und manuelle Spotify-Prüfungen bleiben im Browser (localStorage); bestehende Favoriten nutzen denselben Schlüssel wie zuvor.

`songs.json`: `spotifyAvailable` ist boolean (`true` gefunden, `false` nach Prüfung nicht gefunden) oder `null` (noch nicht geprüft). `spotifyUrl` und `spotifyCheckedAt` sind optional und bleiben bis zur verifizierten Prüfung null. Spotify-Suchlinks helfen bei der manuellen Prüfung; die Auswahl überschreibt den Archivwert nur lokal. Automatischer Katalogabgleich erfordert eine authentifizierte Spotify Web API; keine Secrets im öffentlichen Repository speichern.

## V1.3 – YouTube-Playlist-Integration

`youtube.js` nutzt Google Identity Services (OAuth-Tokenmodell) und die YouTube Data API v3. Google Cloud: Web-Client mit JavaScript-Origin `https://barnetta007.github.io`, Scope `https://www.googleapis.com/auth/youtube.force-ssl`, eigenes Konto als Testnutzer hinterlegen. Client-ID ist eine öffentliche Kennung; keine Client-Secrets, API-Tokens oder privaten Playlist-Daten im Repository. Zugriffstoken werden nur im Arbeitsspeicher gehalten. Google-Anmeldung direkt in Safari öffnen. Playlist auswählen, Song öffnen, Video suchen oder Videolink prüfen und konkreten Upload hinzufügen. Vor dem Schreibzugriff wird die Playlist nach der Video-ID durchsucht. Kein automatischer Transfer, keine Löschfunktion. End-to-End-Test benötigt ein autorisiertes Google-Konto. Die statische Website bleibt ohne Anmeldung nutzbar.
