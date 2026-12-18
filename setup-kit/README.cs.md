# Sestavení instalátoru Forendors TV

[English](README.md) · **Čeština**

Instalátor pro 64bitový Windows obsahuje podepsanou aplikaci, český a anglický návod a obrázky k zapnutí režimu vývojáře na TV. K sestavení potřebuješ Windows, PowerShell 5.1 nebo novější a verzi .NET SDK uvedenou v souboru src/global.json.

## Sestavení vydaného instalátoru

Ze stránky vydání projektu stáhni ForendorsTV-1.0.0-public.wgt. V této složce spusť:

```powershell
.\Build.ps1 -Profile profiles/forendors/profile.json -WidgetPath C:\Downloads\ForendorsTV-1.0.0-public.wgt -OutputDirectory C:\Builds
```

Profil vydání uvádí verzi, identifikátor aplikace, SHA-256 balíčku a otisk certifikátu autora. Sestavení automaticky otestuje výsledný program offline v obou jazycích.

## Sestavení vlastní aplikace ze zdrojů

Package-Widget.ps1 sestaví nepodepsaný balíček ze souborů uvedených v app-files.txt ve složce ../app. Sign-Widget.ps1 použije oficiální nástroj Apps2Samsung k podpisu certifikátem Tizen Public s vlastní autorskou identitou. Složku SigningDirectory ulož soukromě a používej pro pozdější aktualizace.

```powershell
.\Package-Widget.ps1 -OutputFile C:\Builds\application-unsigned.wgt
.\Sign-Widget.ps1 -WidgetPath C:\Builds\application-unsigned.wgt -SigningDirectory C:\PrivateSigning\ForendorsTV -OutputFile C:\Builds\application-signed.wgt
```

Při změně balíčku nebo autora vytvoř nový místní profil a sestav z něj instalátor:

```powershell
.\New-Profile.ps1 -WidgetPath C:\Builds\application-signed.wgt -Slug ForendorsTV -ProfileDirectory C:\Builds\my-profile
.\Build.ps1 -WidgetPath C:\Builds\application-signed.wgt -Profile C:\Builds\my-profile\profile.json -OutputDirectory C:\Builds
```

Pro sestavení instalátoru vydané verze použij zveřejněný profil a odpovídající podepsaný widget. Televizor může pro aktualizace vyžadovat stejného autora nebo distribuční certifikát Samsung vystavený pro danou TV.
