using System.Net;
using System.Text;
using System.Text.Json;

namespace TizenSetupKit;

internal static class Program
{
    internal static readonly string[] Profiles =
        ["real", "demo", "demo-install-error", "demo-timeout", "demo-cancel-install"];

    [STAThread]
    private static int Main(string[] args)
    {
        if (args.Length >= 2 && args[0] == "--lang")
        {
            if (args[1] is not ("en" or "cs")) return 2;
            UiLanguage.Set(args[1]);
            args = args[2..];
        }
        if (args is ["--worker", var profile, var operation, var address] &&
            Profiles.Contains(profile) && Installer.ParseAddress(address) is { } ip)
        {
            using var output = new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false)) { AutoFlush = true };
            if (output.BaseStream == Stream.Null)
                return 2;
            var send = (Report report) => output.WriteLine(JsonSerializer.Serialize(report));
            Console.SetOut(TextWriter.Null);
            Console.SetError(TextWriter.Null);
            try { Installer.WorkAsync(profile, operation, ip, send).GetAwaiter().GetResult(); }
            catch (Exception error)
            {
                send(new Report("error", UiLanguage.Text("Operaci se nepodařilo dokončit. Zkontrolujte spojení a podrobnosti.", "The operation could not finish. Check the connection and the details."), Installer.Limit(error.Message)));
            }
            return 0;
        }

        if (args is ["--self-test", var reportPath])
        {
            if (!Path.IsPathFullyQualified(reportPath)) return 2;
            WindowsFormsSynchronizationContext.AutoInstall = false;
            return SelfTestAsync(reportPath).GetAwaiter().GetResult();
        }

        string mode = args.Length == 0 ? "real" : args[0].TrimStart('-');
        if (args.Length > 1 || !Profiles.Contains(mode) || (args.Length == 1 && mode == "real"))
            return 2;
        ApplicationConfiguration.Initialize();
        Application.Run(new SetupForm(mode));
        return 0;
    }

    private static async Task<int> SelfTestAsync(string reportPath)
    {
        var cases = new List<string>();
        async Task<Result> Demo(string mode, string operation, TimeSpan? timeout = null,
            Action<Report>? progress = null, CancellationToken cancellation = default) =>
            await Installer.RunAsync(operation, IPAddress.Parse("192.0.2.20"), mode, timeout ?? TimeSpan.FromSeconds(10),
                progress ?? (_ => { }), cancellation);
        void Verify(bool condition, string description)
        {
            if (!condition) throw new InvalidOperationException(description);
            cases.Add(UiLanguage.Text("V POŘÁDKU ", "PASS ") + description);
        }

        try
        {
            Verify(SetupForm.TestLanguagePicker(), UiLanguage.Text("Volba jazyka na první obrazovce", "Interactive language selector changes the guide"));
            var surface = Color.FromArgb(42, 37, 51);
            foreach (string accent in new[] { AppPreset.Current.Accent, "#183040", "#777777", "#FFFFFF" })
            {
                var colors = BrandColors.For(ColorTranslator.FromHtml(accent), surface);
                Verify(BrandColors.Contrast(colors.FillText, colors.Fill) >= 4.5 &&
                    BrandColors.Contrast(colors.FillText, colors.Hover) >= 4.5 &&
                    BrandColors.Contrast(colors.AccentText, surface) >= 4.5,
                    UiLanguage.Text("Čitelný text a stavy tlačítek pro ", "Readable accent text and button states for ") + accent);
            }
            var profile = AppPreset.Current;
            Verify(UiLanguage.Code == "cs" ? profile.LocalizedCompletion == profile.CompletionText :
                profile.CompletionTextEn is { } instruction ? profile.LocalizedCompletion == instruction :
                profile.LocalizedCompletion.Contains(profile.DisplayName, StringComparison.Ordinal),
                UiLanguage.Text("Pokyn po instalaci vychází z profilu", "Profile-specific completion instructions"));
            foreach (var (name, visual) in new[] { ("install", GuideSteps.Install), ("completion", GuideSteps.Completion) })
            {
                var localized = name + ".en.png";
                var standard = name + ".png";
                var expected = UiLanguage.Code == "en" && Package.HasResource(localized) ? localized :
                    Package.HasResource(standard) ? standard : null;
                Verify(visual?.Resource == expected, UiLanguage.Text("Výběr obrázku profilu ", "Profile image choice: ") + name);
            }
            using var package = Package.ReadVerified();
            Verify(package.Length > 0 && package.Position == 0, UiLanguage.Text("Původní vložený WGT, manifest, autor a otisk", "Original embedded WGT, manifest, author and digest"));
            var visuals = GuideSteps.All.SelectMany(step => step.Visuals).Append(GuideSteps.Install).Append(GuideSteps.Completion).OfType<GuideVisual>().ToArray();
            foreach (var visual in visuals)
            {
                using var illustration = GuideSteps.LoadIllustration(visual);
                Verify(illustration.Width > 0 && illustration.Height > 0, UiLanguage.Text("Obrázek průvodce offline ", "Offline guide image ") + visual.Resource);
            }
            using (var sources = new StreamReader(Package.Resource(UiLanguage.Text("guide.sources.cs.md", "guide.sources.md"))))
                Verify(sources.ReadToEnd().Contains("https://creativecommons.org/licenses/by/3.0/", StringComparison.Ordinal),
                    UiLanguage.Text("Zdroj a licence obrázků průvodce", "Offline guide attribution and license"));
            var modified = package.ToArray();
            modified[0] ^= 1;
            bool rejected = false;
            try { Package.Verify(new MemoryStream(modified)); }
            catch (InvalidDataException) { rejected = true; }
            Verify(rejected, UiLanguage.Text("Poškozený WGT odmítnut", "Corrupted WGT rejected"));
            Verify(Installer.ParseAddress("192.0.2.20") != null && Installer.ParseAddress("192.0.2.20 /foo") == null &&
                Installer.ParseAddress("224.0.0.2") == null && Installer.ParseAddress("192.0.2.021") == null,
                UiLanguage.Text("Kanonický zápis IPv4 a oddělení argumentů", "Canonical IPv4 input and argument isolation"));
            Verify(Installer.InstallReply("install completed\ncmd_ret:0").Kind == "ok" &&
                Installer.InstallReply($"app_id[{Package.AppId}] install completed").Kind == "ok" &&
                Installer.InstallReply($"app_id[{Package.PackageId}] install completed").Kind == "ok" &&
                Installer.InstallReply($"app_id[{Package.AppId}_other] installing[100]\ninstall completed").Kind == "error" &&
                Installer.InstallReply("cmd_ret:0").Kind == "error" &&
                Installer.InstallReply($"app_id[{Package.AppId}] installing[100]").Kind == "error" &&
                Installer.InstallReply("No install completed").Kind == "error" &&
                Installer.InstallReply($"app_id[{Package.AppId}_other] install completed").Kind == "error" &&
                Installer.InstallReply("install completed\ninstall failed[118, -12]").Kind == "error",
                UiLanguage.Text("Potvrzení instalace musí patřit této aplikaci a chyba má přednost", "Install result requires explicit completion for this application, failure takes priority"));
            Verify(Installer.LaunchReply($"app_id[{Package.AppId}] launched").Kind == "ok" &&
                Installer.LaunchReply($"app_id[{Package.PackageId}] launched").Kind == "ok" &&
                Installer.LaunchReply($"app_id[{Package.AppId.Replace('.', '_')}] launched").Kind == "error" &&
                Installer.LaunchReply($"app_id[{Package.AppId}_other] launched").Kind == "error" &&
                Installer.LaunchReply($"app_id[{Package.AppId}] launch start").Kind == "error",
                UiLanguage.Text("Spuštění odpovídá ověřené aplikaci a odmítá nepotvrzený stav", "Launch verdict is app-specific and rejects a pending reply"));
            Verify((await Demo("demo", "connect")).Final.Kind == "ok", UiLanguage.Text("Připojení k simulované TV", "Connect with synthetic TV"));
            var transfer = new List<int>();
            var installed = await Demo("demo", "install", progress: report =>
            { if (report.Kind == "transfer") transfer.Add(report.Percent); });
            Verify(installed.Final.Kind == "ok" && installed.RequestedInstall &&
                installed.Final.Message == Installer.InstallReply(installed.Final.Detail).Message &&
                transfer.SequenceEqual(Enumerable.Range(0, 11).Select(i => i * 10)), UiLanguage.Text("Průběh a potvrzení instalace", "Install progress and completion report"));
            Verify((await Demo("demo-install-error", "install")).Final.Kind == "error", UiLanguage.Text("Chyba instalace na TV při cmd_ret:0", "TV install error with cmd_ret:0"));
            Verify((await Demo("demo", "launch")).Final.Kind == "ok", UiLanguage.Text("Výslovné spuštění na simulované TV", "Explicit launch with synthetic TV"));
            Verify((await Demo("demo-timeout", "connect", TimeSpan.FromMilliseconds(1200))).Final.Kind == "timeout", UiLanguage.Text("Časový limit při nečinnosti", "Bounded stalled worker"));
            using var cancellation = new CancellationTokenSource();
            var interrupted = await Demo("demo-cancel-install", "install", progress: report =>
            { if (report.Kind == "installing") cancellation.Cancel(); }, cancellation: cancellation.Token);
            Verify(interrupted.Final.Kind == "cancelled" && interrupted.RequestedInstall, UiLanguage.Text("Přerušení po požadavku na instalaci", "Cancellation after install request"));
        }
        catch (Exception error)
        {
            cases.Add(UiLanguage.Text("CHYBA ", "FAIL ") + error);
            File.WriteAllLines(reportPath, cases);
            return 1;
        }
        File.WriteAllLines(reportPath, cases);
        return 0;
    }
}
