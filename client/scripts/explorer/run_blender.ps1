# Run headless Blender at below-normal priority with few CPU threads (3ds Max renders on this machine have priority).
# usage: powershell -File run_blender.ps1 -Script x.py -Log out.log [-Threads 4] [-ScriptArgs "--a 1 --b 2"]
param([Parameter(Mandatory)][string]$Script, [Parameter(Mandatory)][string]$Log, [int]$Threads = 4, [string]$ScriptArgs = "")
$exe = "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe"
$al = @("-b", "--factory-startup", "--threads", "$Threads", "--python", "`"$Script`"")
if ($ScriptArgs -ne "") { $al += @("--") + $ScriptArgs.Split(" ") }
$p = Start-Process -FilePath $exe -ArgumentList $al -PassThru -NoNewWindow -RedirectStandardOutput $Log -RedirectStandardError "$Log.err"
try { $p.PriorityClass = "BelowNormal" } catch {}
$p.WaitForExit()
exit $p.ExitCode
