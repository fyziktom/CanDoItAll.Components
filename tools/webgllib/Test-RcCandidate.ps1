[CmdletBinding(SupportsShouldProcess)]
param()

$ErrorActionPreference = 'Stop'
$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
. (Join-Path $PSScriptRoot 'Get-RcCandidate.ps1')

function Assert-RcRejection {
    param([scriptblock]$Probe, [string]$ExpectedError)
    try {
        $null = & $Probe
    } catch {
        if ($_.Exception.Message -notlike "*$ExpectedError*") {
            throw
        }
        Write-Output "Rejected $ExpectedError"
        return
    }
    throw "Expected rejection for '$ExpectedError'."
}

function Assert-RcEarlyFailure {
    param([string]$Suffix, [string]$Expected)

    $relative = "artifacts/webgl-version-test-$([guid]::NewGuid().ToString('N'))"
    $dir = Join-Path $repoRoot $relative
    if (Test-Path -LiteralPath $dir) {
        throw "Test path already exists."
    }
    $cli = (Get-Command dotnet -CommandType Application | Select-Object -First 1).Source
    function dotnet {
        if ($args[0] -ne 'msbuild' -or $args -notcontains '-getProperty:PackageVersion,MSBuildToolsPath') {
            throw 'Only MSBuild property evaluation is permitted in this test.'
        }
        & $cli @args
    }
    function npm {
        throw 'Injected pre-pack failure'
    }
    try {
        Assert-RcRejection {
            & ./scripts/validate-webgl-rc.ps1 -PackageProofSuffix $Suffix -ArtifactsRoot $relative
        } 'Injected pre-pack failure'
        foreach ($report in 'validation-summary.json', 'artifact-manifest.json') {
            $proof = Get-Content -LiteralPath (Join-Path $dir $report) -Raw | ConvertFrom-Json
            if ($proof.attemptedPackageVersion -cne $Expected -or $null -ne $proof.packageVersion -or $proof.failedStepCount -ne 1) {
                throw "Incorrect failure evidence in $report."
            }
        }
        $empty = @(Get-RcPackageMetadata -PackageDirectory (Join-Path $dir 'packages'))
        Assert-RcRejection { Get-RcVerifiedVersion -Packages $empty -Expected $Expected } 'Both WebGL'
    } finally {
        if (Test-Path -LiteralPath $dir) {
            $resolved = (Resolve-Path -LiteralPath $dir).Path
            if ($resolved -ne [IO.Path]::GetFullPath($dir) -or (Split-Path $resolved -Parent) -ne (Join-Path $repoRoot 'artifacts')) {
                throw 'Unexpected test output directory.'
            }
            Remove-Item -LiteralPath $resolved -Recurse -Force
        }
    }
}

if (-not $PSCmdlet.ShouldProcess($repoRoot, 'Evaluate versions and rehearse a forced failure before build or pack')) {
    return
}
$base = $env:CanDoItAllPackageBaseVersion
Push-Location $repoRoot
try {
    $project = 'src/CanDoItAll.Components.WebGlLib/CanDoItAll.Components.WebGlLib.csproj'
    $first = Get-RcPackageVersion -Project $project -ProofSuffix '-proof.a'
    $second = Get-RcPackageVersion -Project $project -ProofSuffix '-proof.b'
    if ($first -eq $second) {
        throw 'Distinct suffixes resolved to the same version.'
    }
    Write-Output "Evaluated $first and $second"
    Assert-RcRejection { Get-RcPackageVersion -Project $project -ProofSuffix 'invalid' } 'Invalid candidate suffix'
    Assert-RcEarlyFailure -Suffix '-proof.a' -Expected $first
    $env:CanDoItAllPackageBaseVersion = '8.93.7'
    $alternate = Get-RcPackageVersion -Project $project -ProofSuffix '-proof.a'
    if ($alternate -cne '8.93.7-proof.a') {
        throw 'Temporary base version was ignored.'
    }
    Write-Output "Temporary base resolved to $alternate"
    $lib = [pscustomobject]@{
        Id = 'CanDoItAll.Components.WebGlLib'
        Version = $first
        Dependencies = @()
    }
    $dependency = [pscustomobject]@{
        Id = $lib.Id
        Version = $first
    }
    $run = [pscustomobject]@{
        Id = 'CanDoItAll.Components.WebGlRunLib'
        Version = $first
        Dependencies = @($dependency)
    }
    $actual = Get-RcVerifiedVersion -Packages @($lib, $run) -Expected $first
    if ($actual -cne $first) {
        throw 'Wrong version accepted.'
    }
    Assert-RcRejection { Get-RcVerifiedVersion -Packages @($lib, $run) -Expected $second } 'Expected'
    Assert-RcRejection { Get-RcVerifiedVersion -Packages @($lib, $lib, $run) -Expected $first } 'duplicate'
    Assert-RcRejection { Get-RcVerifiedVersion -Packages @($run) -Expected $first } 'Both WebGL'
    $dependency.Version = $second
    Assert-RcRejection { Get-RcVerifiedVersion -Packages @($lib, $run) -Expected $first } 'Mismatched dependency'
    $run.Version = $second
    Assert-RcRejection { Get-RcVerifiedVersion -Packages @($lib, $run) -Expected $first } 'Expected'
    $run.Version = 'invalid.version'
    Assert-RcRejection { Get-RcVerifiedVersion -Packages @($lib, $run) -Expected $first } 'invalid.version'
    Write-Output 'Candidate metadata checks passed without packaging.'
} finally {
    $env:CanDoItAllPackageBaseVersion = $base
    Pop-Location
}
