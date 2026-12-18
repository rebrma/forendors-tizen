function Read-WidgetManifest {
    [CmdletBinding()]
    param([Parameter(Mandatory)][string]$WidgetPath)
    Add-Type -AssemblyName System.IO.Compression
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $path = (Resolve-Path -LiteralPath $WidgetPath -ErrorAction Stop).Path
    $file = [IO.File]::OpenRead($path)
    $hash = [Security.Cryptography.SHA256]::Create()
    $zip = $null
    try {
        $digest = [BitConverter]::ToString($hash.ComputeHash($file)).Replace('-','')
        $file.Position = 0
        $zip = [IO.Compression.ZipArchive]::new($file,[IO.Compression.ZipArchiveMode]::Read,$true)
        function Read-EntryXml([string]$name) {
            $entries = @($zip.Entries | Where-Object FullName -ceq $name)
            if ($entries.Count -ne 1 -or $entries[0].Length -gt 16MB) { throw "Invalid or missing widget entry: $name" }
            $stream = $entries[0].Open()
            $reader = $null
            try {
                $settings = [Xml.XmlReaderSettings]::new()
                $settings.DtdProcessing = [Xml.DtdProcessing]::Prohibit
                $settings.XmlResolver = $null
                $reader = [Xml.XmlReader]::Create($stream,$settings)
                $doc = [Xml.XmlDocument]::new()
                $doc.XmlResolver = $null
                $doc.Load($reader)
                return ,$doc
            } finally { if ($reader) {$reader.Dispose()}; $stream.Dispose() }
        }
        $manifest = Read-EntryXml 'config.xml'
        $ns = [Xml.XmlNamespaceManager]::new($manifest.NameTable)
        $ns.AddNamespace('w','http://www.w3.org/ns/widgets')
        $ns.AddNamespace('t','http://tizen.org/ns/widgets')
        $widget = $manifest.SelectSingleNode('/w:widget',$ns)
        $apps = $manifest.SelectNodes('/w:widget/t:application',$ns)
        if (!$widget -or $apps.Count -ne 1) { throw 'Expected a Tizen web widget with a single application identity.' }
        $app = $apps[0]
        foreach ($field in 'id','package','required_version') {
            if (!$app.GetAttribute($field)) { throw "Missing widget manifest attribute $field." }
        }
        if (!$widget.GetAttribute('version')) { throw 'Missing widget version.' }
        $name = $widget.SelectSingleNode('w:name[not(@xml:lang)]',$ns)
        if (!$name) { $name = $widget.SelectSingleNode('w:name',$ns) }
        $icon = $widget.SelectSingleNode('w:icon',$ns)
        $author = $null
        foreach ($filename in 'author-signature.xml','signature1.xml') {
            $signature = Read-EntryXml $filename
            $dns = [Xml.XmlNamespaceManager]::new($signature.NameTable)
            $dns.AddNamespace('ds','http://www.w3.org/2000/09/xmldsig#')
            $cert = $signature.SelectSingleNode('/ds:Signature/ds:KeyInfo/ds:X509Data/ds:X509Certificate',$dns)
            $value = $signature.SelectSingleNode('/ds:Signature/ds:SignatureValue',$dns)
            if (!$cert -or !$value -or !($value.InnerText.Trim()) -or
                !$signature.SelectSingleNode('/ds:Signature/ds:SignedInfo/ds:Reference',$dns)) { throw "Invalid WGT signature structure: $filename" }
            $rawCert = [Convert]::FromBase64String($cert.InnerText)
            $certificate = [Security.Cryptography.X509Certificates.X509Certificate2]::new($rawCert)
            try {
                if ($filename -eq 'author-signature.xml') {
                    $author = [BitConverter]::ToString($hash.ComputeHash($certificate.RawData)).Replace('-','')
                }
            } finally { $certificate.Dispose() }
        }
        [pscustomobject]@{
            appId=$app.GetAttribute('id'); packageId=$app.GetAttribute('package')
            version=$widget.GetAttribute('version'); minTizen=$app.GetAttribute('required_version')
            displayName=if ($name) {$name.InnerText} else {''}
            icon=if ($icon) {$icon.GetAttribute('src')} else {''}
            authorCertificateSha256=$author; widgetSha256=$digest
        }
    } finally { if ($zip) {$zip.Dispose()}; $hash.Dispose(); $file.Dispose() }
}

