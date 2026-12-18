# Forendors TV for Samsung

**English** · [Česky](README.cs.md)

An unofficial app for Samsung TVs with Tizen 6.5 or later. Play episodes with the remote and keep your place between sessions.

[![Star this project](docs/github-star.svg)](https://github.com/rebrma/forendors-tizen#top)

Enjoy using it? Give the project a **Star** at the top of the repository.

<details>
<summary>TV app preview</summary>

![Forendors TV](docs/screen.en.png)

</details>

## Install on your TV

**Before installing:** If you use a standard Samsung remote, account sign-in takes place in Samsung Internet. In the app window, the direction pad can get stuck on the official cookie dialog. Signing in on the website does not import your subscriptions into the TV app. For subscriber podcasts, add the creator’s personal RSS link.

[Download the latest release](https://github.com/rebrma/forendors-tizen/releases/latest). Choose the installer for the computer that will connect to your TV. All five installers contain the same signed widget.

| Computer | Download | Guide |
| --- | --- | --- |
| Windows 10 or 11, x64 | `ForendorsTV-1.0.2-Setup.exe` | Choose English or Czech in the illustrated wizard |
| Linux, x64 or ARM64 | `ForendorsTV-1.0.2-linux-*.tar.gz` | [English](docs/LINUX.md) · [Česky](docs/LINUX.cs.md) |
| macOS, Intel or Apple silicon | `ForendorsTV-1.0.2-osx-*.tar.gz` | [English](docs/MACOS.md) · [Česky](docs/MACOS.cs.md) |

1. Connect the computer and TV to the same network. On the TV, open **Apps → App Settings**, enter **12345** and enable **Developer mode**. Some models accept the code directly on the Apps screen.
2. Enter **the computer’s IPv4 address** in **Host PC IP**, confirm and restart the TV.
3. On the TV, find **Settings → Network → Network Status → IP Settings**. Enter **the TV’s IPv4 address** in the installer on the computer. Choose **Install**, then launch the app.
4. Choose your language in the TV app. The TV language can be selected independently of the installer.

## Account and playback

- **Sign in with the remote.** Choose **Account → Samsung Internet · remote**. In the browser, move the pointer with the arrows and press the centre button on your preferred cookie option. If the arrows move between links, look for pointer browsing in the browser menu. To return to the player, open **Apps → Forendors TV**.
- **Use a keyboard or mouse inside the app.** Choose **Account → In-app sign-in · mouse or keyboard**. On the cookie banner, use **Tab / Shift+Tab** to focus your preference, then press **Enter**. Profiles, subscription pages and web-only posts reopen in your most recently chosen sign-in mode, including after a restart. Each mode has its own website session.
- **Find a post.** Use **Search** for creators, posts or episodes in your RSS library. Open a result to see its description. Supported public videos and previews play in the TV player. For subscription-only web videos, use the official Forendors page with your membership.
- **Listen to a subscription.** Copy the personal podcast RSS link from the creator’s Forendors page. On the TV, open **My podcasts → Add RSS** and enter the link. Import the RSS separately even if you have already signed in on the website.
- **Use the remote.** Resume from the saved position or start over. The player's timeline allows seeking. On Samsung TVs, HLS playback uses the TV player with automatic quality so the video and its separate audio track stay together. **Quality** appears for feeds that publish separate playable versions, or when the fallback player exposes multiple resolutions.

A personal RSS link grants access to the episodes included by its creator. Enter it only on a trusted television. Screenshots, bug reports and issues should omit private links. Account sign-in and subscription changes take place on the [official Forendors website](https://www.forendors.cz/). [Platform help](https://www.forendors.cz/faq)

## Build and verification

The release includes a signed WGT and SHA-256 checksums. On Windows, use `Get-FileHash .\ForendorsTV-1.0.2-Setup.exe -Algorithm SHA256` to check the EXE. The Windows installer has no Authenticode signature. Linux and macOS verification commands are in the platform guides.

The television source lives in [app](app). Run `.\setup-kit\Package-Widget.ps1 -OutputFile .\dist\app-unsigned.wgt` from the repository root to assemble an unsigned WGT. The [setup kit](setup-kit) contains the signing helper and Windows installer source. Keep signing keys outside the repository. To rebuild the installer for this public release, download its signed widget, then run:

```powershell
.\setup-kit\Build.ps1 -Profile .\setup-kit\profiles\forendors\profile.json -WidgetPath .\ForendorsTV-1.0.2-public.wgt -OutputDirectory .\dist
```

[Linux and macOS build instructions](portable/README.md) · [Installer notices](setup-kit/src/THIRD-PARTY.txt) · [Setup illustration credits](setup-kit/src/docs/GUIDE-SOURCES.md) · [hls.js library notices](app/vendor/hls-LICENSE.txt)
