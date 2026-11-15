> todo: logo / slop banner up here

# Bedrock

Runtime-only, in-memory Discord client, taking advantage of native injection to do the impossible.

NOTHING permanant is changed, ever. NO files in Discord's installation are modified, 
NO environment variables are modified, and NO registry settings are changed. 

[Take that, Equicord.](https://github.com/Equicord/Equilotl/issues/21) People can't even uninstall your modifications sometimes.

With Bedrock, your Discord installation remains fully unmodified. You use a separate launcher to launch Bedrock. 

## Install

 - Get the latest release from [Releases](https://github.com/Gameknight963/Bedrock/releases).
 - Extract the ZIP to a writable folder and run `BedrockLauncher.exe`. 
 - Keep the adjacent `Runtime` folder with it. 
 - Bedrock creates `BedrockData` beside the launcher, don't delete that either.

## Bugs

[Report an issue](https://github.com/Gameknight963/Bedrock/issues) asap, thank you!

## Build

Build `Launcher.vcxproj` (C17, Visual Studio v145, .NET 10 SDK, Node.js and npm)

### How it works

The launcher first closes processes using the selected Discord executable in your
Windows session. Existing Bedrock instances receive a graceful quit request over
a local named pipe, with a two-second timeout. If the bootstrap cannot be reached
or Discord stays running, the launcher terminates the matching processes.

`--check` does a read-only version of this, leaving running instances alone.

The launcher then starts Discord suspended. It enables the inspector
fuse in memory, and resumes the initial thread. Read more about fuses [here](https://www.electronjs.org/docs/latest/tutorial/fuses).

Then it discovers the Node inspector through `/json/list`, enables the debugger,
and releases the initial debugger wait. Node then pauses at its JavaScript entry
point for us, before the application script executes.

The launcher evaluates `({value: 1 + 2, pid: process.pid})` on the paused frame.
(1 + 2 is Super Necessary.) It requires the value is `3` and the PID is of its own child. 

Subsequently, it loads the adjacent `Runtime/bootstrap.cjs` through Node's module loader, 
installing Bedrock before Discord's entry point even executes. It then schedules Node's
`inspector.close()` with `setImmediate`, resumes JavaScript, disconnects, and
checks that the local debugger port refuses new connections. The installed bootstrap 
hosts plugins after that port closes.

The project build copies the runtime beside the executable. But there are no plugins by default. Plugins are packaged separately in [bedrock-plugins](https://github.com/Gameknight963/bedrock-plugins).

You can move the launcher folder, but keep `Runtime` and `BedrockData` with the launcher when doing so, 
and make sure they're writeable (so don't use Program Files).

Plugins live in `BedrockData\plugins`. Copy a plugin in there and it should recognize it right away.

Other options:

```powershell
.\Launcher\bin\x64\Debug\BedrockLauncher.exe --check
.\Launcher\bin\x64\Debug\BedrockLauncher.exe --exe 'C:\path\Discord.exe' --port 9230
```

`--skip-plugins` launches Bedrock without automatically starting plugins. Open the plugin manager to disable a suspected plugin or enable plugins individually. Saved enable states are unchanged until you toggle a plugin. Launch normally to restore automatic startup.

As mentioned before, `--check` reads the executable without launching or patching anything. 

## Tests

Bedrock uses Google Test. You can run them from the Test explorer, or, after building, with `Tests\bin\x64\Debug\BedrockTests.exe`.
See [the test README](Tests/README.md) for details.

Run the inspector integration test with an installed Node.js and Visual Studio:

```powershell
.\Launcher\tests\smoke.ps1
```

It emulates what the launcher does, but with a separate Node runtime.

### Licensing

Bedrock is licensed to you under the [MIT license](LICENSE). 

Although Bedrock itself is free software, it's purpose is to modify Discord, which is not free software.

Dependency licenses and attributions are collected in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
