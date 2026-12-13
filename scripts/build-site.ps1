param(
  [Parameter(Mandatory = $true)]
  [string] $BaseUrl
)

$ErrorActionPreference = 'Stop'
$uri = $null
if (-not [Uri]::TryCreate($BaseUrl, [UriKind]::Absolute, [ref] $uri) -or
    $uri.Scheme -ne 'https' -or
    $uri.Host -in @('example.org', 'localhost', '127.0.0.1') -or
    $uri.Host -match '\.(example|test|invalid)$') {
  throw 'Supply the final HTTPS site URL, including its trailing slash, as -BaseUrl.'
}
if (-not $BaseUrl.EndsWith('/')) {
  throw 'BaseUrl must end with a slash so Hugo generates correct canonical URLs.'
}
if ($uri.AbsolutePath -ne '/') {
  throw 'This report uses root-relative content links and must be published at the root of its host.'
}

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
Push-Location $repoRoot
try {
  & node scripts/verify-content.mjs
  if ($LASTEXITCODE -ne 0) { throw 'Source content verification failed.' }

  if (Get-Command hugo -ErrorAction SilentlyContinue) {
    & hugo --baseURL $BaseUrl --destination dist --cleanDestinationDir
  } else {
    if ($repoRoot -notmatch '^([A-Za-z]):\\(.*)$') { throw 'The WSL build requires a repository on a Windows drive.' }
    $wslRoot = '/mnt/' + $Matches[1].ToLowerInvariant() + '/' + $Matches[2].Replace('\', '/')
    & wsl -d Debian --cd $wslRoot hugo --baseURL $BaseUrl --destination dist --cleanDestinationDir
  }
  if ($LASTEXITCODE -ne 0) { throw 'Hugo build failed.' }

  & node scripts/verify-site.mjs dist
  if ($LASTEXITCODE -ne 0) { throw 'Site verification failed.' }
} finally {
  Pop-Location
}
