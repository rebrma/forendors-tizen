using System.Globalization;

namespace TizenSetupKit;

public static class UiLanguage
{
    private static string code = Environment.GetEnvironmentVariable("TIZEN_SETUP_LANG") switch
    {
        "en" => "en",
        "cs" => "cs",
        _ => CultureInfo.CurrentUICulture.TwoLetterISOLanguageName == "cs" ? "cs" : "en"
    };

    public static string Code => code;
    public static void Set(string value)
    {
        if (value is not ("en" or "cs")) throw new ArgumentOutOfRangeException(nameof(value));
        code = value;
    }
    public static string Text(string cs, string en) => code == "cs" ? cs : en;
}
