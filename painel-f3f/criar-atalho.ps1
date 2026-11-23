$url = "https://claude.ai/artifact/S5xzURsKFLHYepoaH1hvgY"

$candidatos = @(
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
  "$env:LocalAppData\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe"
)
$navegador = $candidatos | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $navegador) { Write-Host "Nao achei Chrome nem Edge neste computador."; exit 1 }

$desktop = [Environment]::GetFolderPath("Desktop")
$lnk = Join-Path $desktop "Painel F3F.lnk"

$sh = New-Object -ComObject WScript.Shell
$a = $sh.CreateShortcut($lnk)
$a.TargetPath = $navegador
$a.Arguments = "--app=$url --window-size=1280,900"
$a.IconLocation = "$navegador,0"
$a.Description = "Painel F3F - MapTec"
$a.Save()

Write-Host ""
Write-Host "Pronto! Atalho 'Painel F3F' criado na Area de Trabalho."
Write-Host "Agora: clique com o botao direito nele e escolha 'Fixar na barra de tarefas'."
Start-Process explorer.exe "/select,`"$lnk`""
