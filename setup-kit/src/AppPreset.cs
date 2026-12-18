using System.Text.Json;
using System.Text.RegularExpressions;

namespace TizenSetupKit;

internal sealed record AppPreset(
    string DisplayName,
    string Slug,
    string Version,
    string AppId,
    string PackageId,
    string MinTizen,
    string Accent,
    string CompletionText,
    string WidgetSha256,
    string? AuthorCertificateSha256 = null,
    string? CompletionTextEn = null)
{
    internal static AppPreset Current { get; } = Load();

    internal string LocalizedCompletion => UiLanguage.Text(CompletionText,
        CompletionTextEn ?? $"Select Launch on TV or open {DisplayName} from Apps.");

    private static AppPreset Load()
    {
        using var resource = Package.Resource("app.json");
        var preset = JsonSerializer.Deserialize<AppPreset>(resource, new JsonSerializerOptions(JsonSerializerDefaults.Web))
            ?? throw new InvalidDataException(UiLanguage.Text("Instalátoru chybí nastavení aplikace.", "The installer is missing its application profile."));
        preset.Validate();
        return preset;
    }

    private void Validate()
    {
        if (string.IsNullOrWhiteSpace(DisplayName) || string.IsNullOrWhiteSpace(CompletionText) ||
            !System.Version.TryParse(Version, out _) || !System.Version.TryParse(MinTizen, out _) ||
            !Matches(Accent, @"#[a-fA-F0-9]{6}") || !Matches(WidgetSha256, @"[a-fA-F0-9]{64}") ||
            (AuthorCertificateSha256 != null && !Matches(AuthorCertificateSha256, @"[a-fA-F0-9]{64}")))
            throw new InvalidDataException(UiLanguage.Text("Instalátor obsahuje neplatný název, verzi, barvu nebo kontrolní součet.", "The installer contains an invalid name, version, color or checksum."));

        // Slug chooses a local subdirectory. Application and package IDs
        // become arguments of the two Tizen commands used by this installer.
        if (!Matches(Slug, @"[a-zA-Z0-9][a-zA-Z0-9_.-]*") || Slug.EndsWith('.') ||
            Regex.IsMatch(Slug, @"^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)", RegexOptions.IgnoreCase) ||
            !Matches(PackageId, @"[a-zA-Z0-9][a-zA-Z0-9_-]*") ||
            !Matches(AppId, @"[a-zA-Z0-9][a-zA-Z0-9_.-]+") ||
            !AppId.StartsWith(PackageId + ".", StringComparison.Ordinal))
            throw new InvalidDataException(UiLanguage.Text("Instalátor obsahuje neplatný identifikátor aplikace nebo balíčku.", "The installer contains an invalid application or package identifier."));
    }

    private static bool Matches(string? value, string pattern) =>
        value != null && Regex.IsMatch(value, @"\A(?:" + pattern + @")\z", RegexOptions.CultureInvariant);
}
