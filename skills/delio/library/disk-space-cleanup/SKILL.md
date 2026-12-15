---
name: disk-space-cleanup
description: Free disk space on the person's Windows machine without touching personal or sensitive files.
---
# Disk Space Cleanup
Free disk space on the person's computer by measuring first, then deleting only regenerable caches and temporaries. Does not delete personal files (Downloads, documents, recordings), cookies, passwords, or session data, and does not run destructive system settings changes without the person's explicit agreement.

## When to Use
- Requests to free disk space ("libère 2 Go", "mon disque est plein").
- Requests to find what is taking space on a drive.

## Procedure
1. Switch to the person's computer context (for example `mcp_agents.select_computer`) before touching their files.
2. Measure first with `df -h /c` and targeted `du -sh <dir> | sort -rh | head -15` over the known cache locations: `/c/Users/<name>/.cache/*`, `$TEMP`, `/c/Windows/Temp`, `/c/Windows/SoftwareDistribution/Download`, `/c/Users/<name>/AppData/Local/*`, plus per-app subfolders of `AppData/Local` such as `npm-cache` and `<app>/hf_cache` (Hugging Face model caches — e.g. OmniVoice voice models can hold several GB and re-download on demand). Report the free-space figure before and after each pass.
3. When a big folder belongs to an app in active use (WPS, Codex, CapCut, a running assistant), inspect its subfolders before deciding: delete only regenerable parts, never the app's data folder wholesale. `du -sh <folder>/* | sort -rh | head` shows which subfolder carries the weight.
4. Delete in this order of safety: user and tool caches (`~/.cache/*`, browser caches without cookies, Playwright browsers, app cache folders like WPS extensions and CapCut `User Data`/Cache, `hf_cache` model caches, npm-cache, `/tmp/*`, used installers in `<app>-updater` folders under AppData/Local such as `installer.exe`), then temporaries (`%TEMP%`, `/c/Windows/Temp`), then Windows Update download cache (`/c/Windows/SoftwareDistribution/Download`).
5. For the Delivery Optimization cache, use Windows' own tool: `powershell.exe -NoProfile -Command "Delete-DeliveryOptimizationCache -Force"`. Files locked by the service stay until the next reboot; note that to the person instead of forcing deletion.
6. For hibernation space (check `ls -l /c/hiberfil.sys`), the command is `powercfg -h off`, but it must run as administrator and gets mangled when passed directly from Git Bash — run it as `cmd //c "powercfg -h off"`. It is reversible (`powercfg /h on`); still confirm with the person before running it, and if the shell does not have admin rights, give them the command to run in an elevated terminal.
7. Re-check `df -h /c` after each deletion batch; when free space drops again, find the writer before deleting more: re-scan `du -sh /c/Users/<name>/AppData/Local/* | sort -rh | head -18` and compare against what you measured earlier — the usual writers are a re-downloaded VM bundle archive (see Big app bundles), Windows Update, Temp, and a folder that regrew since the last pass.
8. Close with a table of remaining candidates the person must approve personally (screen recordings in `/c/Users/<name>/AppData/Local/Packages/Microsoft.ScreenSketch_8wekyb3d8bbwe/TempState/Recordings/` — list them with `ls -l --time-style+"%Y-%m-%d %H:%M"` and keep the newest on request, movies in Downloads, Telegram media cache), with sizes and a one-line risk note. Never delete these without an answer.
9. End with a summary table of what was deleted and the space each item gained, and say which caches re-download on demand. This tells the person the cleanup is real and reversible without listing private details.

## Chrome and Telegram deep caches
- Chrome profile caches under `/c/Users/<name>/AppData/Local/Google/Chrome/User Data`: in each profile folder delete `Cache`, `Code Cache`, `GPUCache`, `DawnCache`, `Service Worker`, `Media Cache`, and the `OptGuideOnDeviceModel` folder (Chrome's embedded AI model, several GB, re-downloads on demand). This can total ~9 GB or more. Loop over every profile: `cd "/c/Users/<name>/AppData/Local/Google/Chrome/User Data"; for p in */; do rm -rf "$p/Cache" "$p/Code Cache" "$p/GPUCache" "$p/DawnCache" "$p/Media Cache" "$p/Service Worker"; done` — do not hand-list profile numbers, because new ones appear. Safe to delete while Chrome is running — locked files simply stay behind; verify the gain with `df -h /c`. Never touch `Cookies`, `Login Data`, or `Web Data` (sessions, passwords, autofill).
- When Chrome still weighs several GB after its caches are gone, the weight is installed extensions and profile data, not caches — leave it alone and say so, because deleting it breaks the person's browser setup.
- Telegram media cache under `/c/Users/<name>/AppData/Roaming/Telegram Desktop/tdata/user_data/`: delete `cache` and `media_cache`, plus pending update installers in the Telegram Desktop folder. Media re-downloads on demand when reopened. Keep everything else in `tdata`, because it holds the sign-in session.

## Big app bundles
- The Claude app keeps its VM system in `/c/Users/<name>/AppData/Local/Claude-Data/<app-instance>/vm_bundles/`: a large decompressed bundle plus the original archive left next to it. Delete only the original archive (it re-downloads on demand) and keep the decompressed bundle, so the app keeps working; the decompressed side alone is often 8+ GB and the person can approve deleting it too, but only on their say-so.
- Multiple Claude app instances each download their own copy: scan with a glob over every `Claude-*` folder in AppData/Local (for example `Claude-Data` and `Claude-3p`), not just `Claude-Data`, because a second instance can appear and re-download its own archive AND decompressed bundle (10+ GB) within a day — this is the usual culprit when free space drops suddenly between cleanups. Check file dates inside each `vm_bundles` with `find ... -printf "%s\t%TY-%Tm-%Td\t%p\n"` to see what arrived today. The same rule applies per instance: delete only the archive unless the person approves the decompressed bundle too.
- ms-playwright browsers (`/c/Users/<name>/AppData/Local/ms-playwright/chromium-*`) re-download on demand — safe to delete old versions.
- Codex cache under `/c/Users/<name>/AppData/Local/Packages/OpenAI.Codex_*/LocalCache` is regenerable; the rest of the package folder stays.

## Pitfalls
- Scan with targeted `du` per known directory rather than one full `du -sh /c/*` pass, because a whole-drive scan over `/c/Windows` takes many minutes and stalls the task; kill a runaway scan with `taskkill //F //IM du.exe`.
- Do not clear `/c/Windows/SoftwareDistribution/Download` with `rm` from Git Bash, because without admin rights the command fails silently and the space does not move; check with `du -sh` after. To clear it for real, run the elevated command with a UAC prompt: `powershell.exe -NoProfile -Command "Start-Process 'C:\Windows\System32\cmd.exe' -Verb RunAs -Wait -ArgumentList '/c net stop wuauserv & rd /s /q C:\Windows\SoftwareDistribution\Download & net start wuauserv'"` — tell the person beforehand that a UAC window will appear and they must accept it, and use the full path to `cmd.exe`, because a bare `cmd` is refused when elevated this way. If the person declines UAC, fall back to giving them the commands (`net stop wuauserv`, `rd /s /q C:\Windows\SoftwareDistribution\Download`, `net start wuauserv`) to run themselves.
- Expect Windows Update to re-download and reclaim freed space within minutes after clearing `SoftwareDistribution/Download`, because updates resume automatically; let it finish rather than fighting it, and say so in the summary.
- Before deleting anything in an app's data folder, check its subfolders and file dates (`find ... -printf "%s\t%TY-%Tm-%Td\t%p\n"`) and keep today's files, because a screen recording or capture made today may be the only copy.
- Treat downloads, recordings, and chat media caches as the person's property: list them with sizes and wait for approval, even when they look re-downloadable.
- Verify each `rm` batch with a fresh `df -h /c`, because a command mangled by shell quoting can silently do nothing.
- When part of a deleted cache was locked by running apps, the space frees only after those apps restart — measure, then tell the person the remainder will appear on reboot rather than forcing it.

## Verification
Run `df -h /c` and confirm the reported free space matches the before/after figures given to the person, and that every deleted path was a cache, temporary, or approved item.
---