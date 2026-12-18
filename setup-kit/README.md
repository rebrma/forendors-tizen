# Forendors TV installer sources

**English** · [Čeština](README.cs.md)

The Windows installer is a self-contained win-x64 executable. It includes the signed TV widget, English and Czech setup instructions, and offline illustrations for enabling Developer Mode. Building it requires Windows, PowerShell 5.1 or later and the exact .NET SDK listed in src/global.json.

## Build the released installer

Download ForendorsTV-1.0.0-public.wgt from this project’s release. From this directory run:

```powershell
.\Build.ps1 -Profile profiles/forendors/profile.json -WidgetPath C:\Downloads\ForendorsTV-1.0.0-public.wgt -OutputDirectory C:\Builds
```

The public profile pins the version, app ID, widget digest and author certificate. The build runs the installed executable’s offline self-test in English and Czech.

## Build a widget from source

Package-Widget.ps1 reads ../app and the explicit app-files.txt list. Sign-Widget.ps1 uses the official Apps2Samsung release to create a Tizen Public signature with your own author identity. Keep its SigningDirectory private and reuse it for updates.

```powershell
.\Package-Widget.ps1 -OutputFile C:\Builds\application-unsigned.wgt
.\Sign-Widget.ps1 -WidgetPath C:\Builds\application-unsigned.wgt -SigningDirectory C:\PrivateSigning\ForendorsTV -OutputFile C:\Builds\application-signed.wgt
```

For a new author or a modified widget, create a matching local profile:

```powershell
.\New-Profile.ps1 -WidgetPath C:\Builds\application-signed.wgt -Slug ForendorsTV -ProfileDirectory C:\Builds\my-profile
.\Build.ps1 -WidgetPath C:\Builds\application-signed.wgt -Profile C:\Builds\my-profile\profile.json -OutputDirectory C:\Builds
```

Use the original release profile and release widget when rebuilding the published installer. A TV can require the same author for updates or a Samsung distributor certificate covering that TV.

