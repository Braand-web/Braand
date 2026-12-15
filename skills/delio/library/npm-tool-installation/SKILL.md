---
name: npm-tool-installation
description: Install npm CLI tools globally on the person's Windows machine and verify them.
---
# npm Tool Installation
Install npm packages and CLI tools (global installs, video tooling like Remotion and HyperFrames) on the person's Windows machine, and verify each one actually works before reporting done. Does not install anything without a named request, and does not treat a timed-out install as a failure without checking the result.

## When to Use
- Requests to install a tool or package ("installe remotion", "installe <outil>").
- Requests to set up HyperFrames or similar bundled CLI tooling.
- Requests to check whether a tool is already installed before using it.

## Procedure
1. Check prerequisites and current state first: `node --version; npm --version`, the tool's own version command (`npx <tool> --version`), and the relevant install guide for anything with its own setup (read the tool's skill folder or docs before running commands).
2. Expect a slow registry. Test with `npm ping; npm config get registry` when an install fails or hangs. On a slow network, launch the install as a background process (`tools.process.start`) and poll its output instead of a blocking call, because a blocking call times out mid-download.
3. After any timeout, verify the install state before reinstalling: `npm list -g --depth=0` plus the tool's version command. A slow download often completes just after the timeout.
4. A half-install shows as files present but no `remotion`-style bin command in the global npm folder (`/c/Users/<name>/AppData/Roaming/npm/`). Rerun the install to completion in the background, then verify the version command responds.
5. If npm blocks a package's postinstall script (esbuild's binary installer), run it manually: `cd` into the package's `node_modules/esbuild` directory, run `node install.js`, then verify the binary with `bin/esbuild --version` and a quick `require('./lib/index.js').transform(...)` call.
6. HyperFrames CLI: `node "C:/Users/Braand/AppData/Local/Programs/opendeliobot/resources/skills/hyperframes/hyperframes/scripts/plugin-cli.mjs" --cli-version latest --version`. It downloads via npm on first call, so the same slow-network background rules apply.
7. Run the tool's health check from the task workspace before declaring done (for HyperFrames: its diagnostic call verifying ffmpeg, ffprobe, and the cached headless browser; Docker is optional and its absence is not a failure).
8. Remotion is per-project: the global install provides only the CLI. When a video is actually requested, create a project that installs its own packages rather than reusing the global install.

## Pitfalls
- Do not conclude an install failed because the command timed out, because the download may have finished after the timeout; check `npm list -g --depth=0` and the tool's version command first.
- Run long npm installs in the background on this machine's network, because a blocking call times out mid-download and leaves a half-install with missing files and no bin command.
- If a postinstall script is blocked by npm policy, run the package's own `install.js` manually instead of declaring the package broken, because the binary is simply not placed yet.
- Do not rerun a full install when a health check shows only an optional dependency missing (Docker), because the optional component can be added later if a render ever needs it.

## Verification
The tool's version command responds with the expected version, the health check reports its required components present (ffmpeg, browser for HyperFrames), and the summary tells the person exactly what is ready to use now versus what happens on first real use.
