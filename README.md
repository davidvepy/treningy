# Tréningy

Osobný mobilný tréningový denník s dátami v Supabase.

## Nové používanie

- Kliknutie na jednotku otvorí náhľad. Tréning vytvorí až tlačidlo **Začať tento tréning**.
- V náhľade môžeš vytvoriť kópiu alebo otvoriť editor.
- Editor obsahuje vyhľadávanie cvikov, hromadné vyplnenie parametrov a príkazy ako **Nastav pauzu na 90 sekúnd**. Pripravené hodnoty skontroluj a ulož celú jednotku.
- V ďalších nastaveniach cviku môžeš zapnúť návrhy zvýšenia váhy a určiť vlastný krok. Po tréningu zaznamenaj rezervu poslednej série (RIR); návrhy nájdeš v náhľade a prijímaš ich samostatne.
- Série sa ukladajú najprv do zariadenia a odosielajú do databázy. Aktívny tréning zobrazuje stav uloženia. Nový tréning a načítanie stránky vyžadujú internet.

## Hybridné tréningy

Hybrid V8 oddeľuje jednoduchý prehľad, aktuálny živý krok a uložený výsledok. Ukončenie ponúka pokračovanie, dokončenie s uložením alebo potvrdené zrušenie bez histórie. Zrušenie zahodí draft výsledkov; offline značka zabráni obnoveniu zrušenej relácie a odstráni jej aktívny databázový riadok po pripojení. Pauza zastaví interval aj celkový čas. Dokončenie nevyžaduje výkonové polia a používa stále ten istý session riadok. História starších hybridov zostáva čitateľná. Kondícia zobrazuje odpracované aeróbne intervaly podľa plánu, nie aktuálny tep ani meranú zónu.

`node tests/hybrid-flow.cjs` overí oba hybridy vrátane obnovenia stránky, časovačov a kalendára na syntetických dátach. `TEST_WEBKIT=1` prepína na WebKit.

## Overenie

`node --test tests/*.test.cjs`

Pre kontrolu mobilného rozloženia a toku nainštaluj Playwright a spusti `node tests/mobile-layout.cjs`. PLAYWRIGHT_CHROME_PATH môže určiť existujúci prehliadač. Používajú sa syntetické dáta bez zápisu do produkcie.

Obmedzenia a ďalšie smerovanie: [mobilný plán](docs/mobile-roadmap.md).
