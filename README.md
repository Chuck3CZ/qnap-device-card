# QNAP Device Card

Lovelace karta pro QNAP NAS (testováno na TVS-473) s entitami integrace **QNAP** (`Chuck3CZ/qnap`, fork `disforw/qnap`).
Čelní panel s disky (stav, model, teplota), M.2 SSD, vytížení CPU/RAM, zaplnění svazků, teploty a síťové porty. Klik na prvek otevře detail entity.

Dosud běžela v Home Assistantu jako inline dashboard resource; tady je její zdroj.

## Instalace přes HACS
1. HACS → ⋮ → **Custom repositories** → přidat `https://github.com/Chuck3CZ/qnap-device-card`, kategorie **Dashboard**
   (HACS potřebuje veřejný repozitář).
2. Stáhnout **QNAP Device Card** a obnovit prohlížeč.

## Použití
```yaml
type: custom:qnap-device-card
name: QNAP TVS-473
prefix: qnap_tvs               # sensor.<prefix>_cpu_usage …
drive_prefix: server_qnap_tvs  # sensor.<drive_prefix>_drive_0_1_status …
bays: ["0:3", null, "0:5", "0:6"]   # čelní šachty 1–4 (null = prázdná)
ssds: ["0:1"]                       # M.2 sloty
temp_warn: 45
temp_hot: 55
```
