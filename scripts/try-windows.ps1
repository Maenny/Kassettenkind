# Starts the finished program on Windows and checks what tests cannot see:
# the window opens, comes back to its place, and a missing WebView2 is explained.
param([Parameter(Mandatory)][string]$Program)
$ErrorActionPreference = 'Stop'

Add-Type @'
using System; using System.Runtime.InteropServices;
public static class Win {
  [StructLayout(LayoutKind.Sequential)] public struct Rect { public int Left, Top, Right, Bottom; }
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr window, out Rect rect);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr window, IntPtr after, int x, int y, int w, int h, uint flags);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
}
'@
[void][Win]::SetProcessDPIAware()

$folder = Join-Path ([IO.Path]::GetTempPath()) "kassettenkind-$PID"
$data = Join-Path $folder 'Kassettenkind-Data'
New-Item -ItemType Directory $data | Out-Null
$exe = Join-Path $folder 'Kassettenkind.exe'
Copy-Item $Program $exe
$memory = Join-Path $data 'window-main.txt'

function Start-Player([string]$Title) {
  $p = Start-Process $exe -PassThru
  foreach ($i in 1..60) {
    Start-Sleep -Milliseconds 500
    $p.Refresh()
    if ($p.HasExited) { throw "The program ended with $($p.ExitCode)" }
    if ($p.MainWindowTitle -eq $Title) { return $p }
  }
  throw "No window '$Title', only '$($p.MainWindowTitle)'"
}
function Get-Place($p) { $r = New-Object Win+Rect; [void][Win]::GetWindowRect($p.MainWindowHandle, [ref]$r); "$($r.Left) $($r.Top) $($r.Right - $r.Left) $($r.Bottom - $r.Top)" }
function Stop-Player($p) { Stop-Process -Id $p.Id -Force; $p.WaitForExit(); Start-Sleep 2 }
function Assert-Equal($found, $expected, $what) { if ($found -ne $expected) { throw "${what}: expected '$expected', found '$found'" }; "ok   ${what}: $found" }

# A new program, moved by the user, comes back to the same place.
$p = Start-Player 'Kassettenkind'
Start-Sleep 12
$size = (Get-Place $p).Split(' ')[2..3] -join ' '
[void][Win]::SetWindowPos($p.MainWindowHandle, [IntPtr]::Zero, 130, 90, 0, 0, 0x15) # keep size and order
Start-Sleep 2
Assert-Equal (Get-Content $memory) "130 90 $size" 'place is written down'
Stop-Player $p
$p = Start-Player 'Kassettenkind'
Start-Sleep 12
Assert-Equal (Get-Place $p) "130 90 $size" 'window is back in its place'
Stop-Player $p

# A place on a screen that is gone is not used.
Set-Content $memory "9000 9000 $size"
$p = Start-Player 'Kassettenkind'
Start-Sleep 3
if ([int](Get-Place $p).Split(' ')[0] -ge 5000) { throw 'The window is lost' }
"ok   lost place is ignored: $(Get-Place $p)"
Stop-Player $p

# As if WebView2 was missing.
$env:WEBVIEW2_BROWSER_EXECUTABLE_FOLDER = Join-Path $folder 'nothing-here'
$p = Start-Player 'Kassettenkind needs WebView2'
"ok   missing WebView2 is explained"
Stop-Player $p
Remove-Item Env:WEBVIEW2_BROWSER_EXECUTABLE_FOLDER
