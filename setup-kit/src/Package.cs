using System.IO.Compression;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
using System.Xml.Linq;

namespace TizenSetupKit;

internal static class Package
{
    internal static string Version => AppPreset.Current.Version;
    internal static string AppId => AppPreset.Current.AppId;
    internal static string PackageId => AppPreset.Current.PackageId;
    internal static string FileName => PackageId + ".wgt";
    internal static bool HasResource(string name) =>
        typeof(Package).Assembly.GetManifestResourceInfo(name) != null;

    internal static Stream Resource(string name) =>
        typeof(Package).Assembly.GetManifestResourceStream(name) ??
        throw new InvalidDataException(UiLanguage.Text("Součást instalátoru chybí. Stáhněte instalační soubor znovu.", "An installer component is missing. Download the installer again."));

    internal static MemoryStream ReadVerified()
    {
        using var resource = Resource("package.wgt");
        var package = new MemoryStream();
        try
        {
            resource.CopyTo(package);
            package.Position = 0;
            Verify(package);
            return package;
        }
        catch
        {
            package.Dispose();
            throw;
        }
    }

    internal static void Verify(Stream package)
    {
        if (!Convert.ToHexString(SHA256.HashData(package)).Equals(AppPreset.Current.WidgetSha256, StringComparison.OrdinalIgnoreCase))
            throw new InvalidDataException(UiLanguage.Text("Kontrolní součet instalačního balíčku nesouhlasí. Stáhněte EXE znovu.", "The package checksum does not match. Download the installer again."));
        package.Position = 0;

        XNamespace tizen = "http://tizen.org/ns/widgets";
        XNamespace signature = "http://www.w3.org/2000/09/xmldsig#";
        using var zip = new ZipArchive(package, ZipArchiveMode.Read, leaveOpen: true);
        var manifest = ReadXml(zip, "config.xml");
        var app = manifest.Root?.Element(tizen + "application");
        if ((string?)manifest.Root?.Attribute("version") != Version ||
            (string?)app?.Attribute("id") != AppId || (string?)app?.Attribute("package") != PackageId)
            throw new InvalidDataException(UiLanguage.Text("Balíček má neočekávanou identitu nebo verzi.", "Unexpected widget identity or version."));
        if (zip.GetEntry("signature1.xml") is null)
            throw new InvalidDataException(UiLanguage.Text("Balíčku chybí podpis distributora.", "The widget has no distributor signature."));

        var author = ReadXml(zip, "author-signature.xml").Descendants(signature + "X509Certificate").First();
        using var certificate = X509CertificateLoader.LoadCertificate(Convert.FromBase64String(author.Value));
        if (AppPreset.Current.AuthorCertificateSha256 is { } fingerprint &&
            !fingerprint.Equals(certificate.GetCertHashString(HashAlgorithmName.SHA256), StringComparison.OrdinalIgnoreCase))
            throw new InvalidDataException(UiLanguage.Text("Balíček má neočekávaný certifikát autora.", "Unexpected widget author certificate."));
        package.Position = 0;
    }

    private static XDocument ReadXml(ZipArchive zip, string name)
    {
        using var entry = zip.GetEntry(name)?.Open() ?? throw new InvalidDataException(UiLanguage.Text("Balíček je neúplný.", "The widget is incomplete."));
        return XDocument.Load(entry);
    }
}
