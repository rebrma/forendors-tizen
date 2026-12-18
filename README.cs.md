# Forendors TV pro Samsung

**Čeština** · [English](README.md)

Neoficiální aplikace pro televizory Samsung s Tizenem 6.5 a novějším. Epizody můžeš ovládat ovladačem a po návratu pokračovat od uložené pozice.

[![Dát projektu hvězdičku](docs/github-star.svg)](https://github.com/rebrma/forendors-tizen#top)

Zpříjemnila ti aplikace sledování? Potěší mě hvězdička přes tlačítko **Star** nahoře v repozitáři.

<details>
<summary>Ukázka aplikace na TV</summary>

![Forendors TV](docs/screen.cs.png)

</details>

## Instalace na TV

**Před instalací:** S běžným ovladačem Samsung se k účtu přihlásíš v Samsung Internetu. Přímo v aplikaci se výběr šipkami může zastavit na oficiální liště cookies. Přihlášením na webu se předplatná do knihovny televizní aplikace nepřenesou. Pro poslech předplaceného podcastu přidej osobní RSS odkaz od tvůrce.

[Stáhni nejnovější vydání](https://github.com/rebrma/forendors-tizen/releases/latest). Vyber variantu pro počítač, ze kterého budeš aplikaci instalovat. Všech pět instalátorů obsahuje stejný podepsaný televizní balíček.

| Počítač | Soubor | Návod |
| --- | --- | --- |
| Windows 10 nebo 11, x64 | `ForendorsTV-1.0.2-Setup.exe` | Obrázkový průvodce nabízí češtinu i angličtinu |
| Linux, x64 nebo ARM64 | `ForendorsTV-1.0.2-linux-*.tar.gz` | [Česky](docs/LINUX.cs.md) · [English](docs/LINUX.md) |
| macOS, Intel nebo Apple silicon | `ForendorsTV-1.0.2-osx-*.tar.gz` | [Česky](docs/MACOS.cs.md) · [English](docs/MACOS.md) |

1. Připoj počítač i TV ke stejné síti. Na TV otevři **Apps → Nastavení aplikací**, zadej **12345** a zapni **Developer mode**. U některých televizí můžeš kód zadat přímo na obrazovce Apps.
2. Do **Host PC IP** napiš **IPv4 adresu počítače**, potvrď ji a restartuj TV.
3. Na TV otevři **Nastavení → Síť → Stav sítě → Nastavení IP**. Do instalátoru na počítači zadej **IPv4 adresu televizoru**. Aplikaci nainstaluj a spusť.
4. Přímo v aplikaci si vyber jazyk. Jazyk instalátoru se vybírá samostatně.

## Účet a přehrávání

- **Přihlášení dálkovým ovladačem.** Zvol **Účet → Samsung Internet · ovladač**. Šipkami přesuň kurzor na požadovanou volbu cookies a potvrď středním tlačítkem. Pokud šipky přeskakují mezi odkazy, hledej v nabídce prohlížeče režim ukazatele. K přehrávači se vrátíš přes **Apps → Forendors TV**.
- **Přihlášení s klávesnicí nebo myší.** Zvol **Účet → Přihlášení v aplikaci · myš nebo klávesnice**. Na liště cookies přesuň výběr pomocí **Tab / Shift+Tab** a potvrď klávesou **Enter**. Profily, předplatné i webové příspěvky se budou otevírat naposledy zvoleným způsobem i po restartu. Každý způsob má vlastní webové přihlášení.
- **Vyhledání příspěvku.** V nabídce **Hledat** můžeš vyhledávat tvůrce, příspěvky i epizody své RSS knihovny. Otevři výsledek pro popis. Podporovaná veřejná videa a ukázky spustíš přímo v přehrávači. Předplacená videa určená pro web otevři na oficiální stránce Forendors pod svým účtem.
- **Poslech předplatného.** Na stránce tvůrce na Forendors si zkopíruj svůj osobní podcastový RSS odkaz. Na TV otevři **Moje podcasty → Přidat RSS** a zadej ho. Tento krok je pro nativní poslech samostatný i po přihlášení na webu.
- **Ovládání.** Při návratu k epizodě můžeš pokračovat od uloženého času nebo začít znovu. K posunu slouží časová osa. U HLS na Samsung TV řídí rozlišení automaticky přehrávač televize, aby zůstal zachovaný i samostatný zvuk. **Kvalita** je dostupná u RSS s více samostatně přehratelnými verzemi nebo při přehrávání přes záložní přehrávač s více rozlišeními.

Osobní odkaz RSS zpřístupňuje epizody, které do něj tvůrce zahrnul. Zadávej ho pouze na důvěryhodné televizi. Ve snímcích obrazovky a hlášeních chyb soukromé odkazy vynech. Přihlášení k účtu a změny předplatného probíhají na [oficiálním webu Forendors](https://www.forendors.cz/). [Nápověda platformy](https://www.forendors.cz/faq)

## Sestavení a kontrola

Ke stažení je také samostatný podepsaný WGT a seznam kontrolních součtů SHA-256. Ve Windows spočítáš otisk příkazem `Get-FileHash .\ForendorsTV-1.0.2-Setup.exe -Algorithm SHA256`. Windows instalátor nemá podpis Authenticode. Příkazy pro Linux a macOS jsou v návodech výše.

Zdroj televizní aplikace je ve složce [app](app). Příkaz `.\setup-kit\Package-Widget.ps1 -OutputFile .\dist\app-unsigned.wgt` spuštěný z kořene repozitáře vytvoří nepodepsaný widget. Podepisovací nástroj a zdroj průvodce pro Windows najdeš v [instalačním kitu](setup-kit). Soukromé podpisové klíče patří mimo repozitář. Pro sestavení průvodce k tomuto vydání stáhni veřejný podepsaný widget a spusť:

```powershell
.\setup-kit\Build.ps1 -Profile .\setup-kit\profiles\forendors\profile.json -WidgetPath .\ForendorsTV-1.0.2-public.wgt -OutputDirectory .\dist
```

[Sestavení pro Linux a macOS](portable/README.md) · [Licence instalátoru](setup-kit/src/THIRD-PARTY.txt) · [Autoři ilustrací](setup-kit/src/docs/GUIDE-SOURCES.cs.md) · [Licence přehrávače hls.js](app/vendor/hls-LICENSE.txt)
