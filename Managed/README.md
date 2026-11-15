# C# plugins

Bedrock supports two managed execution environments:

- `dotnet`: desktop .NET 10 in Discord's main process, with WinForms and WinAPI access. See [desktop plugins](Desktop/README.md).
- `dotnet-wasm`: a shared .NET 10 WebAssembly runtime in the renderer, with browser JavaScript interop. See [WebAssembly plugins](Wasm.md).
