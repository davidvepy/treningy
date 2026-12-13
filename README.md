# Tréningy

Osobný mobilný tréningový denník s dátami v Supabase.

## Nové používanie

- Kliknutie na jednotku otvorí náhľad. Tréning vytvorí až tlačidlo **Začať tento tréning**.
- V náhľade môžeš vytvoriť kópiu alebo otvoriť editor.
- Editor obsahuje vyhľadávanie cvikov, hromadné vyplnenie parametrov a príkazy ako **Nastav pauzu na 90 sekúnd**. Pripravené hodnoty skontroluj a ulož celú jednotku.
- V ďalších nastaveniach cviku môžeš zapnúť návrhy zvýšenia váhy a určiť vlastný krok. Po tréningu zaznamenaj rezervu poslednej série (RIR); návrhy nájdeš v náhľade a prijímaš ich samostatne.
- Série sa ukladajú najprv do zariadenia a odosielajú do databázy. Aktívny tréning zobrazuje stav uloženia. Nový tréning a načítanie stránky vyžadujú internet.

## Hybridné tréningy

Hybrid V9 je ručný denník: Garmin riadi tréning, aplikácia zobrazuje aktivity a voliteľné výsledky bez časovačov, automatických prechodov alebo zvukov. Dokončenie uloží aj čiastočné údaje a vráti sa do týždenného programu. Potvrdené zrušenie zahodí draft bez histórie; offline značka zabráni jeho obnoveniu a po pripojení odstráni iba aktívny riadok. Progress zoskupuje vzdialenosti a záťaže podľa rovnakého protokolu. Staršie výsledky aj silové tréningy zostávajú zachované.

`node tests/hybrid-flow.cjs` overí oba hybridy vrátane obnovenia stránky, zahodenia, čiastočného uloženia a kalendára na syntetických dátach. `TEST_WEBKIT=1` prepína na WebKit.

## Overenie

`node --test tests/*.test.cjs`

Pre kontrolu mobilného rozloženia a toku nainštaluj Playwright a spusti `node tests/mobile-layout.cjs`. PLAYWRIGHT_CHROME_PATH môže určiť existujúci prehliadač. Používajú sa syntetické dáta bez zápisu do produkcie.

Obmedzenia a ďalšie smerovanie: [mobilný plán](docs/mobile-roadmap.md).

Predpisy po pracovných sériách (`setTargets`) zachovávajú rozdielne váhy a opakovania pri štarte. Neskoršia ručná úprava váhy má prednosť. HYROX denník podporuje aj ťahanie sánok, prenášanie záťaže na ruku a voliteľné skutočné minúty pri časovom rozsahu; rozdielne zaznamenané trvania sa v grafe neporovnávajú. Historické snímky tréningov sa aktualizáciou šablóny nemenia.
