using System.Globalization;

namespace TizenSetupKit;

internal static class CliLanguage
{
    internal static string Code { get; private set; } =
        CultureInfo.CurrentUICulture.TwoLetterISOLanguageName == "cs" ? "cs" : "en";

    internal static string Text(string cs, string en) => UiLanguage.Text(cs, en);

    private static void Apply(string code)
    {
        Code = code;
        UiLanguage.Set(code);
        Environment.SetEnvironmentVariable("TIZEN_SETUP_LANG", code);
    }

    internal static bool Select(ref string[] args)
    {
        int position = Array.IndexOf(args, "--lang");
        if (position == -1)
        {
            var inherited = args.FirstOrDefault() == "--worker" ? Environment.GetEnvironmentVariable("TIZEN_SETUP_LANG") : null;
            Apply(inherited is "cs" or "en" ? inherited : Code);
            return true;
        }
        if (position + 1 >= args.Length || args[position + 1] is not ("cs" or "en") ||
            Array.LastIndexOf(args, "--lang") != position) return false;
        Apply(args[position + 1]);
        args = [.. args.Take(position), .. args.Skip(position + 2)];
        return true;
    }

    internal static async Task ChooseAsync(CancellationToken stop)
    {
        Console.Write($"Language / Jazyk · 1 English · 2 čeština (Enter = {(Code == "cs" ? "čeština" : "English")}): ");
        while (true)
        {
            var choice = (await Console.In.ReadLineAsync(stop))?.Trim().ToLowerInvariant();
            if (string.IsNullOrEmpty(choice)) return;
            if (choice is "1" or "en") { Apply("en"); return; }
            if (choice is "2" or "cs") { Apply("cs"); return; }
            Console.Write("Enter 1 or 2 / Zadejte 1 nebo 2: ");
        }
    }

    internal static string Usage => Text(
        """
        Forendors TV · instalátor pro Samsung TV s Tizenem 6.5 a novějším

          ./forendors-tv                         Průvodce instalací
          ./forendors-tv --tv ADRESA             Nainstalovat na zadanou IPv4 adresu TV
          ./forendors-tv --tv ADRESA --launch    Po instalaci aplikaci také spustit
          ./forendors-tv --tv ADRESA --no-launch Po instalaci skončit
          ./forendors-tv --self-test             Ověřit balíček a simulovat průběh bez TV
          ./forendors-tv --licenses              Vypsat licence a oznámení
          ./forendors-tv --help                  Zobrazit nápovědu
          --lang cs|en                          Zvolit češtinu nebo angličtinu pro libovolný příkaz
        """,
        """
        Forendors TV · installer for Samsung TVs running Tizen 6.5 or later

          ./forendors-tv                         Start the installation guide
          ./forendors-tv --tv ADDRESS            Install on the TV at this IPv4 address
          ./forendors-tv --tv ADDRESS --launch   Also launch the app after installation
          ./forendors-tv --tv ADDRESS --no-launch Finish after installation
          ./forendors-tv --self-test             Verify the package and simulate installation offline
          ./forendors-tv --licenses              Print licenses and third-party notices
          ./forendors-tv --help                  Show command help
          --lang cs|en                          Choose Czech or English for any command
        """);

    internal static string Guide => Text(
        """
        Forendors TV · instalace na Samsung TV
        1. Připojte počítač a TV ke stejné domácí síti.
        2. Na TV otevřete Aplikace / Apps, případně Nastavení aplikací. Na ovladači zadejte 1 2 3 4 5.
        3. Zapněte Developer mode. Do Host PC IP na TV opište adresu počítače v domácí síti.
        """,
        """
        Forendors TV · install on your Samsung TV
        1. Connect the computer and TV to the same home network.
        2. On the TV, open Apps or App Settings. Enter 1 2 3 4 5 using the remote.
        3. Enable Developer mode. For Host PC IP, enter this computer's address on your home network.
        """);

    internal static string RestartGuide => Text(
        """
        4. Potvrďte nastavení a restartujte TV. Znovu otevřete Apps a ověřte označení Develop Mode.
        5. Na TV otevřete Síť → Stav sítě → Nastavení IP. Adresu televize zadejte níže.
        """,
        """
        4. Confirm and restart the TV. Reopen Apps and look for the Develop Mode indicator.
        5. On the TV, go to Network → Network Status → IP Settings. Enter the TV's address below.
        """);
}
