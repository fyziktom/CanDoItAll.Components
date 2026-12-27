function Get-RcPackageVersion {
    [CmdletBinding()]
    param(
        [Parameter(Mandatory)][string]$Project,
        [Parameter(Mandatory)][string]$ProofSuffix
    )

    if ($ProofSuffix -cnotmatch '^-[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*$') {
        throw "Invalid candidate suffix."
    }
    $output = @(dotnet msbuild $Project -nologo '-getProperty:PackageVersion,MSBuildToolsPath' `
        '-p:Configuration=Release' "-p:CanDoItAllPackageProofSuffix=$ProofSuffix" '-p:UseSharedCompilation=false')
    if ($LASTEXITCODE -ne 0) {
        throw "Candidate property evaluation failed with exit code $LASTEXITCODE."
    }
    $json = [regex]::Match(($output -join "`n"), '(?ms)^\s*\{\s*"Properties"\s*:.*\}\s*$')
    if (-not $json.Success) {
        throw "No structured MSBuild candidate properties returned."
    }
    $properties = ($json.Value | ConvertFrom-Json -ErrorAction Stop).Properties
    $assembly = if ($PSEdition -eq 'Desktop') {
        'Sdks/Microsoft.NET.Sdk/tools/net472/NuGet.Versioning.dll'
    } else {
        'NuGet.Versioning.dll'
    }
    [void][Reflection.Assembly]::LoadFrom((Join-Path $properties.MSBuildToolsPath $assembly))
    $version = [NuGet.Versioning.NuGetVersion]::Parse($properties.PackageVersion).ToNormalizedString()
    if (-not $version.EndsWith($ProofSuffix, [StringComparison]::Ordinal)) {
        throw "Expected proof suffix '$ProofSuffix' on evaluated version '$version'."
    }
    return $version
}

function Get-RcPackageMetadata {
    [CmdletBinding()]
    param([Parameter(Mandatory)][string]$PackageDirectory)

    Add-Type -AssemblyName System.IO.Compression.FileSystem
    foreach ($file in Get-ChildItem -LiteralPath $PackageDirectory -File -Filter '*.nupkg') {
        $archive = [IO.Compression.ZipFile]::OpenRead($file.FullName)
        try {
            $entries = @($archive.Entries | Where-Object { $_.FullName -match '^[^/\\]+\.nuspec$' })
            if ($entries.Count -ne 1) {
                throw "Expected one root nuspec in '$($file.Name)'."
            }
            $settings = [Xml.XmlReaderSettings]::new()
            $settings.CloseInput = $true
            $settings.MaxCharactersInDocument = 1048576
            $reader = [Xml.XmlReader]::Create($entries[0].Open(), $settings)
            try {
                $document = [Xml.XmlDocument]::new()
                $document.Load($reader)
                $metadata = $document.package.metadata
                if (-not $metadata -or $metadata.id -isnot [string] -or $metadata.version -isnot [string]) {
                    throw "Missing or ambiguous identity in '$($file.Name)'."
                }
                [pscustomobject]@{
                    Id = $metadata.id
                    Version = $metadata.version
                    Dependencies = $metadata.SelectNodes(".//*[local-name()='dependency']")
                }
            } finally {
                $reader.Dispose()
            }
        } finally {
            $archive.Dispose()
        }
    }
}

function Get-RcVerifiedVersion {
    [CmdletBinding()]
    param(
        [Parameter(Mandatory)][AllowEmptyCollection()][object[]]$Packages,
        [Parameter(Mandatory)][string]$Expected
    )

    $byId = @{}
    foreach ($package in $Packages) {
        $id = $package.Id
        if ($id -notlike 'CanDoItAll.Components.*' -or $byId.ContainsKey($id)) {
            throw "Unexpected or duplicate candidate package '$id'."
        }
        $version = [NuGet.Versioning.NuGetVersion]::Parse($package.Version).ToNormalizedString()
        if ($version -cne $Expected) {
            throw "Expected '$Expected' for '$id', found '$version'."
        }
        $byId[$id] = $package
    }
    $library = 'CanDoItAll.Components.WebGlLib'
    $consumer = 'CanDoItAll.Components.WebGlRunLib'
    if (-not $byId.ContainsKey($library) -or -not $byId.ContainsKey($consumer)) {
        throw "Both WebGL candidate archives are required."
    }
    $referencesLibrary = $false
    foreach ($package in $Packages) {
        foreach ($dependency in $package.Dependencies) {
            if ($dependency.id -notlike 'CanDoItAll.Components.*') {
                continue
            }
            $range = [NuGet.Versioning.VersionRange]::Parse($dependency.version)
            if (-not $byId.ContainsKey($dependency.id) -or $range.IsFloating -or -not $range.IsMinInclusive -or
                -not $range.MinVersion -or $range.MinVersion.ToNormalizedString() -cne $Expected -or
                -not $range.Satisfies([NuGet.Versioning.NuGetVersion]::Parse($Expected))) {
                throw "Mismatched dependency '$($dependency.id)' in '$($package.Id)'."
            }
            if ($package.Id -eq $consumer -and $dependency.id -eq $library) {
                $referencesLibrary = $true
            }
        }
    }
    if (-not $referencesLibrary) {
        throw "Missing reference from '$consumer' to '$library'."
    }
    return $Expected
}

function Get-RcBrowserBaseUrl {
    [CmdletBinding()]
    param()

    $listener = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, 5206)
    try {
        $listener.ExclusiveAddressUse = $true
        try {
            $listener.Start()
        } catch [Net.Sockets.SocketException] {
            $listener.Stop()
            $listener = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, 0)
            $listener.Start()
        }
        return "http://127.0.0.1:$($listener.LocalEndpoint.Port)"
    } finally {
        $listener.Stop()
    }
}
