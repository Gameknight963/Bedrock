const pluginCollection = require('node:path').resolve(process.env.BEDROCK_PLUGINS_ROOT || require('node:path').join(__dirname, '../../../bedrock-plugins'));
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { app } = require('electron');
process.on('uncaughtExceptionMonitor', error => fs.writeFileSync(path.join(__dirname, 'obj/electron-failure.log'), error.stack));
const { writeJson } = require('../storage.cjs');
const root = globalThis.BedrockMain?.root || process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), 'Bedrock-electron-'));
const directory = path.join(root, 'plugins', 'example');
fs.mkdirSync(directory, { recursive: true });
writeJson(path.join(directory, 'plugin.json'), {
    manifestVersion: 3, id: 'test.example', name: 'Example plugin', version: '1.0.0',
    description: 'Tests styles, patches, settings and immediate enable/disable.',
    entrypoints: { main: { runtime: 'javascript', path: 'main.js', requiresApi: '1.0.0' }, renderer: { runtime: 'javascript', path: 'renderer.js', requiresApi: '1.0.0' } }, readme: 'README.md'
});
writeJson(path.join(directory, 'package.json'), { type: 'module' });
fs.writeFileSync(path.join(directory, 'main.js'), `
    const { definePluginSettings, OptionType } = Bedrock;
    export const settings = definePluginSettings({
        feature: { type: OptionType.BOOLEAN, label: 'Test feature', description: 'Apply immediately.', default: true,
            onChange: value => { globalThis.fixtureMainFeature = value; } },
        title: { type: OptionType.STRING, label: 'Main setting', description: 'Declared by the main entry point.', default: 'Example',
            isValid: value => value.length > 0 || 'Title cannot be empty.' }
    });
    export function start(ctx) { ctx.windows.beforeCreate(options => { options.width = 580; }); ctx.events.on('hello', event => ctx.settings.set('event', event.value)); }
    export function unload() { globalThis.fixtureMainUnloaded = true; }
`);
fs.writeFileSync(path.join(directory, 'helper.js'), `export const color = '#00ff00';`);
fs.writeFileSync(path.join(directory, 'LICENSE'), 'Fixture license © Example\n');
fs.writeFileSync(path.join(directory, 'NOTICE'), '<script>globalThis.badNotice = true</script>\nFixture authors');
fs.writeFileSync(path.join(directory, 'renderer.js'), `
    import { color } from './helper.js';
    const { definePluginSettings, OptionType } = Bedrock;
    export const settings = definePluginSettings({
        feature: { type: OptionType.BOOLEAN, label: 'Test feature', description: 'Apply immediately.', default: true,
            onChange: value => { globalThis.fixtureRendererFeature = value; } },
        message: { type: OptionType.STRING, label: 'Message', description: 'Enter a message.', default: 'Hello', section: 'Content',
            isValid: value => value.trim().length > 0 || 'Message cannot be empty.' },
        count: { type: OptionType.NUMBER, label: 'Count', description: 'Choose a count.', default: 2, min: 0, max: 10, step: 1 },
        mode: { type: OptionType.SELECT, label: 'Mode', description: 'Choose a mode.', default: false,
            options: [{ label: 'Off', value: false }, { label: 'On', value: true }] },
        volume: { type: OptionType.SLIDER, label: 'Volume', description: 'Change after restarting.', default: 50, min: 0, max: 100, step: 5, restartNeeded: true }
    });
    export async function start(ctx) {
        globalThis.fixtureSettings = settings;
        await ctx.webpack.waitFor(value => value?.fixtureLate);
        globalThis.fixtureStarts = (globalThis.fixtureStarts || 0) + 1;
        ctx.styles.add('body { --fixture-color: ' + color + '; }');
        ctx.patches.after(globalThis, 'fixtureMethod', (_args, result) => result + 10);
        await ctx.settings.set('renderer', 42);
        await ctx.events.emit('hello', 'cross-process');
    }
    export function stop() { globalThis.fixtureStops = (globalThis.fixtureStops || 0) + 1; }
    export function unload() { globalThis.fixtureRendererUnloaded = true; }
`);
fs.writeFileSync(path.join(directory, 'README.md'), '# Example documentation\n\n**Bold** and `code`.\n\n- First\n- Second\n\n<script>globalThis.badReadme = true</script>\n\n[Bad link](javascript:alert(1))\n');
const pendingDirectory = path.join(root, 'plugins', 'pending');
fs.mkdirSync(pendingDirectory);
writeJson(path.join(pendingDirectory, 'plugin.json'), { manifestVersion: 3,
    id: 'test.pending', name: 'Pending plugin', version: '1.0.0', entrypoints: { renderer: { runtime: 'javascript', path: 'renderer.js', requiresApi: '1.0.0' } } });
fs.writeFileSync(path.join(pendingDirectory, 'renderer.js'), `export async function start(ctx) {
    ctx.styles.add(':root { --pending-plugin: true; }');
    await ctx.webpack.waitFor(value => value?.neverAvailable);
} export function stop() { globalThis.fixturePendingStopped = true; }`);

const selectableDirectory = path.join(root, 'plugins', 'selectable-settings');
const restartDirectory = path.join(root, 'plugins', 'restart-unload');
fs.mkdirSync(restartDirectory);
writeJson(path.join(restartDirectory, 'plugin.json'), { manifestVersion: 3,
    id: 'test.restart-unload', name: 'Restart unload', version: '1.0.0',
    entrypoints: { renderer: { runtime: 'javascript', path: 'renderer.js', requiresApi: '1.1.0' } } });
fs.writeFileSync(path.join(restartDirectory, 'renderer.js'), `export function start() {} export function unload(ctx) {
    ctx.requireRestart('Fixture callbacks remain registered');
}`);
fs.cpSync(path.join(pluginCollection, 'plugins/selectable-settings'), selectableDirectory, { recursive: true });

fs.cpSync(path.join(__dirname, '../../Examples/example'), path.join(root, 'plugins', 'shipped-example'), { recursive: true });
const customizationPackage = path.join(pluginCollection, '.artifacts/packages/window-customization');
if (!fs.existsSync(path.join(customizationPackage, 'native/win32-x64/window.node')))
    throw new Error('Build the plugin collection first to package window customization.');
fs.cpSync(path.join(pluginCollection, 'plugins/window-customization'), path.join(root, 'plugins', 'window-customization'), { recursive: true });
const fixtureNative = path.join(root, 'plugins/window-customization/native/win32-x64/window.node');
fs.mkdirSync(path.dirname(fixtureNative), { recursive: true });
fs.copyFileSync(path.join(customizationPackage, 'native/win32-x64/window.node'), fixtureNative);
let nativeWindows;

const { archive } = require('./collection-fixture.cjs');
const crypto = require('node:crypto');
const remoteManifest = { manifestVersion: 3, id: 'test.catalog', name: 'Catalog plugin', version: '1.0.0',
    description: 'Remote install fixture.', entrypoints: { renderer: { runtime: 'javascript', path: 'renderer.js', requiresApi: '1.0.0' } }, readme: 'README.md', license: 'MIT' };
const remoteRendererSource = `import { value } from './helper.mjs';
    import { OptionType } from 'bedrock://api/settings.mjs';
    const ready = await Promise.resolve(value);
    export async function start() {
        globalThis.fixtureDownloaded = true;
        globalThis.fixtureCatalogVersion = ready;
        globalThis.fixtureCatalogLazy = (await import('./lazy.mjs')).value;
        globalThis.fixtureCatalogOptionType = OptionType.BOOLEAN;
    }
    export function unload() { globalThis.fixtureCatalogUnloads = (globalThis.fixtureCatalogUnloads || 0) + 1; }`;
const remoteArchive = archive([['catalog/plugin.json', JSON.stringify(remoteManifest)], ['catalog/renderer.js', remoteRendererSource],
    ['catalog/helper.mjs', 'export const value = 1;'], ['catalog/lazy.mjs', 'export const value = 1;'],
    ['catalog/README.md', '# Remote documentation'], ['catalog/LICENSE', 'MIT']]);
const remoteEntry = { manifest: remoteManifest, readme: '# Remote documentation', documents: { license: 'MIT', notices: 'Remote author credits' }, package: {
    url: 'https://github.com/Gameknight963/bedrock-plugins/releases/download/collection-2026-10-10-1/test.catalog-1.0.0.zip',
    size: remoteArchive.length, sha256: crypto.createHash('sha256').update(remoteArchive).digest('hex') } };
const updateManifest = { manifestVersion: 3, id: 'bedrock.example', name: 'Example plugin', version: '1.1.0',
    entrypoints: { main: { runtime: 'javascript', path: 'main.js', requiresApi: '1.0.0' } }, readme: 'README.md', license: 'MIT' };
const updateArchive = archive([['example/plugin.json', JSON.stringify(updateManifest)], ['example/main.js', 'export function start() { globalThis.fixtureUpdatedCode = true; }'], ['example/README.md', '# Updated documentation'], ['example/LICENSE', 'MIT']]);
const updateEntry = { manifest: updateManifest, readme: '# Updated documentation', package: {
    url: 'https://github.com/Gameknight963/bedrock-plugins/releases/download/collection-2026-10-10-1/bedrock.example-1.1.0.zip',
    size: updateArchive.length, sha256: crypto.createHash('sha256').update(updateArchive).digest('hex') } };
const collectionFetch = async url => {
    if (url.endsWith('/latest')) return Response.json({ assets: [{ name: 'catalog.json', browser_download_url: 'https://github.com/Gameknight963/bedrock-plugins/releases/download/collection-2026-10-10-1/catalog.json' }] });
    return url.endsWith('/catalog.json') ? Response.json({ catalogVersion: 1, plugins: [remoteEntry, updateEntry] }) : new Response(url.endsWith('/bedrock.example-1.1.0.zip') ? updateArchive : remoteArchive);
};
const stopFailureDirectory = path.join(root, 'plugins', 'stop-failure');
fs.mkdirSync(stopFailureDirectory, { recursive: true });
writeJson(path.join(stopFailureDirectory, 'plugin.json'), { manifestVersion: 3, id: 'test.renderer-stop-failure', name: 'Renderer cleanup fixture', version: '1.0.0',
    entrypoints: { renderer: { runtime: 'javascript', path: 'renderer.js', requiresApi: '1.0.0' } } });
fs.writeFileSync(path.join(stopFailureDirectory, 'renderer.js'), `
    export function start() { globalThis.fixtureCleanupStarts = (globalThis.fixtureCleanupStarts || 0) + 1; }
    export function stop() {
        globalThis.fixtureCleanupStops = (globalThis.fixtureCleanupStops || 0) + 1;
        if (globalThis.fixtureCleanupStops === 1) throw new Error('original renderer cleanup failure');
    }
    export function unload() { globalThis.fixtureUnsafeUnload = true; }
`);

globalThis.fixtureCollectionFetch = collectionFetch;
const fixtureConfiguration = require('../storage.cjs').readJson(path.join(root, 'settings.json'), { plugins: {} });
for (const id of require('../storage.cjs').discover(root).plugins.keys()) fixtureConfiguration.plugins[id] = { enabled: true };
writeJson(path.join(root, 'settings.json'), fixtureConfiguration);
require(path.join(process.env.BEDROCK_RUNTIME_ROOT || path.resolve(__dirname, '..'), 'bootstrap.cjs')).install({ root, addonDirectory: process.env.BEDROCK_RUNTIME_ROOT ? path.join(process.env.BEDROCK_RUNTIME_ROOT, 'native/win32-x64') : path.join(__dirname, '../../Native/Addons/bin/x64/Debug'), collection: { fetch: collectionFetch }, allowURL: url => url.origin === 'https://bedrock.test', restart: () => { globalThis.fixtureRestartRequested = true; return true; } });
nativeWindows = Bedrock.require(fixtureNative);
const lockedPackage = path.join(root, 'plugins', 'locked-addon');
fs.mkdirSync(lockedPackage, { recursive: true });
writeJson(path.join(lockedPackage, 'plugin.json'), { manifestVersion: 3, id: 'test.locked-addon', name: 'Locked addon', version: '1.0.0',
    entrypoints: { main: { runtime: 'javascript', path: 'main.js', requiresApi: '1.0.0' } } });
fs.copyFileSync(path.join(pluginCollection, '.artifacts/packages/console/native/win32-x64/console.node'), path.join(lockedPackage, 'console.node'));
fs.writeFileSync(path.join(lockedPackage, 'main.js'), "exports.start = () => require('./console.node');");
const managedConsole = path.join(root, 'plugins', 'console');
fs.cpSync(path.join(pluginCollection, '.artifacts/packages/console'), managedConsole, { recursive: true });
fs.copyFileSync(path.join(pluginCollection, 'plugins/console/main.js'), path.join(managedConsole, 'main.js'));
fs.copyFileSync(path.join(pluginCollection, 'plugins/console/plugin.json'), path.join(managedConsole, 'plugin.json'));
globalThis.BedrockMain.settings('gameknight963.console').set('visible', false);
globalThis.BedrockMain.scan();
const themesDirectory = globalThis.BedrockMain.themes.directory;
fs.mkdirSync(path.join(themesDirectory, 'assets'));
fs.writeFileSync(path.join(themesDirectory, 'assets', 'import.css'), ':root { --theme-import: imported; }');
fs.writeFileSync(path.join(themesDirectory, 'live.theme.css'), '/**\n * @name Live theme\n * @website https://example.com/theme\n */\n@import "./assets/import.css"; :root { --live-theme: red; }');
globalThis.BedrockMain.themes.scan();
require('electron').protocol.registerSchemesAsPrivileged([{ scheme: 'fixtureextra', privileges: { standard: true, secure: true } }]);
const { BrowserWindow, session } = require('electron');
let window;
let mirror;
const failures = [];
const html = `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' 'unsafe-eval'; style-src 'self' 'unsafe-inline'"><style>*{user-select:none}</style></head><body style="background:#313338;padding:16px"><p id="outside-settings">Outside settings</p><div class="standardSidebarView_fixture"><p id="legacy-settings-label">Legacy settings</p></div><div role="dialog"><nav class="breadcrumbsNav_fixture">Settings breadcrumb</nav><div class="contentBody_fixture"><p id="settings-label">Settings description</p><div id="root"></div></div></div><div role="dialog"><nav class="breadcrumbsNav_fixture">Unrelated breadcrumb</nav><p id="other-dialog-label">Other dialog</p></div><script src="/react-unused.js"></script><script src="/remember-unused.js"></script><script src="/react.js"></script><script src="/react-dom.js"></script><script src="/fixture.js"></script></body></html>`;
const fixture = `
    globalThis.fixtureMethod = () => 1;
    globalThis.webpackChunkdiscord_app = [];
    const modules = {};
    function require(id) {
        if (modules[id]) return modules[id].exports;
        const module = modules[id] = { id, exports: {} };
        require.m[id](module, module.exports, require);
        return module.exports;
    }
    require.m = {
        unusedReact: function(module) { module.exports = globalThis.UnusedReact; },
        react: function(module) { module.exports = globalThis.React; },
        types: function(module) { module.exports = { SECTION: 1, SIDEBAR_ITEM: 2, PANEL: 3, CATEGORY: 5, CUSTOM: 19 }; },
        12345(module) { module.exports = builder => builder.buildLayout().map(node => node); }
    };
    require.c = { foreign: { exports: { unrelated: true } } };
    const chunks = globalThis.webpackChunkdiscord_app;
    function push(parent, chunk) {
        Object.assign(require.m, chunk[1]);
        if (chunk[2]) chunk[2](require);
        return parent(chunk);
    }
    chunks.push = push.bind(null, chunks.push.bind(chunks));
    require('unusedReact'); require('react'); require('types');
    const builder = { key: '$Root', buildLayout: () => [{ key: 'user_section' }, { key: 'billing_section' }] };
    const layout = require('12345')(builder);
    const section = layout.find(node => node.key === 'bedrock_section');
    if (!section) throw new Error('Bedrock sidebar section missing');
    const Component = section.buildLayout()[0].buildLayout()[0].buildLayout()[0].buildLayout()[0].Component;
    const ThemesComponent = section.buildLayout()[1].buildLayout()[0].buildLayout()[0].buildLayout()[0].Component;
    globalThis.fixtureRoot = ReactDOM.createRoot(document.getElementById('root'));
    fixtureRoot.render(React.createElement(Component));
    globalThis.fixtureShowThemes = () => fixtureRoot.render(React.createElement(ThemesComponent));
    globalThis.fixtureShowPlugins = () => fixtureRoot.render(React.createElement(Component));
    globalThis.fixtureLayout = layout.map(node => node.key);
    chunks.push([['test-late'], { late: function(module) { module.exports = { fixtureLate: true }; } }]);
    require('late');
`;
async function evaluate(script) { return window.webContents.executeJavaScript(script); }
async function waitFor(script) {
    const deadline = Date.now() + 15000;
    while (Date.now() < deadline) {
        if (await evaluate(script)) return;
        await new Promise(resolve => setTimeout(resolve, 100));
    }
    throw new Error(`Timed out: ${script}\n${failures.join('\n')}`);
}
async function systemCommand(window, command, expected) {
    const handle = window.getNativeWindowHandle();
    const address = handle.length === 8 ? handle.readBigUInt64LE() : BigInt(handle.readUInt32LE());
    execFileSync('powershell.exe', ['-NoProfile', '-File', path.join(__dirname, 'post-window-message.ps1'),
        '-WindowHandle', address.toString(), '-Message', '274', '-WParam', String(command)]);
    const deadline = Date.now() + 3000;
    while (!expected() && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 25));
    assert.ok(expected(), `Native system command ${command.toString(16)} did not reach the expected state`);
}
app.whenReady().then(async () => {
    try {
        for (const id of ['test.locked-addon', 'gameknight963.console']) await globalThis.BedrockMain.setEnabled(id, true);
        session.defaultSession.protocol.handle('https', request => {
            const url = new URL(request.url);
            let body; let type;
            if (['/react.js', '/react-unused.js'].includes(url.pathname)) { body = fs.readFileSync(path.join(__dirname, 'obj/node_modules/react/umd/react.development.js')); type = 'text/javascript'; }
            else if (url.pathname === '/remember-unused.js') { body = 'globalThis.UnusedReact = globalThis.React;'; type = 'text/javascript'; }
            else if (url.pathname === '/react-dom.js') { body = fs.readFileSync(path.join(__dirname, 'obj/node_modules/react-dom/umd/react-dom.development.js')); type = 'text/javascript'; }
            else if (url.pathname === '/fixture.js') { body = fixture; type = 'text/javascript'; }
            else if (url.pathname === '/native-fixture') { body = '<!doctype html><html><body>Native window fixture</body></html>'; type = 'text/html'; }
            else { body = html; type = 'text/html'; }
            return new Response(body, { headers: { 'Content-Type': type } });
        });
        const originalPreload = path.join(root, 'original.cjs');
        fs.writeFileSync(originalPreload, `require('electron').contextBridge.exposeInMainWorld('originalPreload', true);`);
        window = new BrowserWindow({ show: false, webPreferences: { preload: originalPreload, sandbox: true, contextIsolation: true } });
        window.webContents.on('console-message', (_, ...args) => { failures.push(args.map(value => typeof value === 'object' ? JSON.stringify(value) : String(value)).join(' ')); });
        window.webContents.on('preload-error', (_, file, error) => failures.push(`${file}: ${error.stack}`));
        assert.equal(window.getSize()[0], 580, 'main plugin must intercept window creation options');
        const opaque = new BrowserWindow({ show: false, backgroundColor: '#123456' });
        assert.equal(opaque.getBackgroundColor().toLowerCase(), '#123456', 'transparency defaults to off');
        opaque.destroy();
        globalThis.BedrockMain.settings('gameknight963.window-customization').set('transparency', true);
        const transparent = new BrowserWindow({ show: false, frame: true, backgroundColor: '#123456' });
        assert.equal(transparent.getBackgroundColor(), '#000000', 'transparent background applied before window creation');
        transparent.destroy();
        globalThis.BedrockMain.settings('gameknight963.window-customization').set('transparency', false);
        const restored = new BrowserWindow({ show: false, backgroundColor: '#123456' });
        assert.equal(restored.getBackgroundColor().toLowerCase(), '#123456', 'disable removes the creation hook');
        restored.destroy();
        const nativeProbe = new BrowserWindow({ show: false, frame: false, resizable: false });
        const handle = nativeProbe.getNativeWindowHandle();
        const originalStyle = nativeWindows.getStyle(handle);
        const caption = 0x00c00000, thickFrame = 0x00040000, systemMenu = 0x00080000;
        assert.throws(() => nativeWindows.customize(123, {}), /Buffer/);
        assert.throws(() => nativeWindows.getStyle(Buffer.alloc(1)), /size/);
        assert.throws(() => nativeWindows.getStyle(Buffer.alloc(handle.length)), /Windows error 1400/);
        const customization = nativeWindows.customize(handle, { nativeTitlebar: true, resizableFrame: true });
        assert.equal(nativeWindows.getStyle(handle) & (caption | thickFrame | systemMenu), caption | thickFrame | systemMenu);
        customization.update({ nativeTitlebar: false, resizableFrame: false });
        assert.equal(nativeWindows.getStyle(handle), originalStyle);
        customization.dispose();
        customization.dispose();
        assert.throws(() => customization.update({ nativeTitlebar: true, resizableFrame: true }), /Windows error 1400/);
        await nativeProbe.loadURL('https://discord.com/native-fixture');
        assert.equal(nativeWindows.getStyle(handle) & thickFrame, thickFrame, 'main plugin restores resizing on a real Discord-origin window');
        globalThis.BedrockMain.settings('gameknight963.window-customization').set('nativeTitlebar', true);
        assert.equal(nativeWindows.getStyle(handle) & caption, caption, 'native titlebar setting applies without a restart');
        globalThis.BedrockMain.settings('gameknight963.window-customization').set('nativeTitlebar', false);
        assert.equal(nativeWindows.getStyle(handle) & caption, originalStyle & caption);
        await globalThis.BedrockMain.setEnabled('gameknight963.window-customization', false);
        assert.equal(nativeWindows.getStyle(handle), originalStyle, 'disabling restores native styles');
        await globalThis.BedrockMain.setEnabled('gameknight963.window-customization', true);
        assert.equal(nativeWindows.getStyle(handle) & thickFrame, thickFrame);
        nativeProbe.destroy();
        const maximizeProbe = new BrowserWindow({ show: false, frame: false, transparent: true });
        await maximizeProbe.loadURL('https://discord.com/native-fixture');
        globalThis.BedrockMain.settings('gameknight963.window-customization').set('nativeTitlebar', true);
        maximizeProbe.showInactive();
        const restoreBounds = maximizeProbe.getBounds();
        maximizeProbe.maximize();
        assert.ok(nativeWindows.getStyle(maximizeProbe.getNativeWindowHandle()) & 0x01000000, 'JavaScript maximize must use the same native state as the caption button');
        maximizeProbe.unmaximize();
        assert.deepEqual(maximizeProbe.getBounds(), restoreBounds);
        await systemCommand(maximizeProbe, 0xf030, () => maximizeProbe.isMaximized());
        assert.ok(nativeWindows.getStyle(maximizeProbe.getNativeWindowHandle()) & 0x01000000, 'maximize uses actual WS_MAXIMIZE');
        await systemCommand(maximizeProbe, 0xf120, () => !maximizeProbe.isMaximized());
        assert.deepEqual(maximizeProbe.getBounds(), restoreBounds, 'native restore preserves the original bounds');
        await systemCommand(maximizeProbe, 0xf020, () => maximizeProbe.isMinimized());
        await systemCommand(maximizeProbe, 0xf120, () => !maximizeProbe.isMinimized());
        assert.deepEqual(maximizeProbe.getBounds(), restoreBounds, 'restoring from minimized preserves the original bounds');
        const fullscreenEvents = [];
        maximizeProbe.on('enter-full-screen', () => fullscreenEvents.push('enter'));
        maximizeProbe.on('leave-full-screen', () => fullscreenEvents.push('leave'));
        maximizeProbe.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'F11' });
        await new Promise(resolve => setTimeout(resolve, 100));
        assert.equal(maximizeProbe.isFullScreen(), true, 'F11 enters fullscreen');
        maximizeProbe.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'F11' });
        maximizeProbe.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'F11' });
        await new Promise(resolve => setTimeout(resolve, 100));
        assert.equal(maximizeProbe.isFullScreen(), false, 'F11 leaves fullscreen');
        maximizeProbe.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'F11' });
        fullscreenEvents.length = 0;
        maximizeProbe.setFullScreen(true);
        assert.equal(maximizeProbe.isFullScreen(), true);
        assert.equal(maximizeProbe.isMaximized(), false, 'fullscreen is distinct from native maximization');
        assert.equal(nativeWindows.getStyle(maximizeProbe.getNativeWindowHandle()) & (caption | thickFrame), 0, 'fullscreen removes the native frame');
        assert.deepEqual(maximizeProbe.getBounds(), require('electron').screen.getDisplayMatching(restoreBounds).bounds, 'fullscreen fills the monitor');
        maximizeProbe.setFullScreen(false);
        assert.equal(maximizeProbe.isFullScreen(), false);
        assert.deepEqual(maximizeProbe.getBounds(), restoreBounds, 'fullscreen restores normal bounds');
        await systemCommand(maximizeProbe, 0xf030, () => maximizeProbe.isMaximized());
        assert.deepEqual(maximizeProbe.getNormalBounds(), restoreBounds, 'normal bounds remain valid after native maximize');
        maximizeProbe.setFullScreen(true);
        maximizeProbe.setFullScreen(false);
        assert.equal(maximizeProbe.isMaximized(), true, 'fullscreen restores the previous native maximized state');
        maximizeProbe.unmaximize();
        assert.deepEqual(maximizeProbe.getBounds(), restoreBounds, 'JavaScript can restore after native maximize and fullscreen');
        assert.deepEqual(fullscreenEvents, ['enter', 'leave', 'enter', 'leave']);
        maximizeProbe.setFullScreen(true);
        await globalThis.BedrockMain.setEnabled('gameknight963.window-customization', false);
        assert.equal(maximizeProbe.isFullScreen(), false, 'disable restores fullscreen API');
        assert.deepEqual(maximizeProbe.getBounds(), restoreBounds, 'disable leaves fullscreen and restores bounds');
        await globalThis.BedrockMain.setEnabled('gameknight963.window-customization', true);
        maximizeProbe.destroy();
        globalThis.BedrockMain.settings('gameknight963.window-customization').set('nativeTitlebar', false);
        await window.loadURL('https://bedrock.test/');
        await waitFor(`globalThis.Bedrock?.plugins.list().find(plugin => plugin.manifest.id === 'test.example')?.rendererStatus === 'running' && document.querySelector('[role=switch][aria-label="Enable Example plugin"]')`);
        await waitFor(`document.querySelector('.bedrock-restart-banner button')?.textContent === 'Restart Discord'`);
        assert.match(await evaluate(`Bedrock.plugins.list().find(plugin => plugin.manifest.id === 'gameknight963.window-customization').restartReason`), /restore window creation options/);
        assert.equal(await evaluate('globalThis.originalPreload'), true, 'existing Discord preload must be preserved');
        await waitFor(`Bedrock.plugins.list().find(plugin => plugin.manifest.id === 'bedrock.example')?.rendererStatus === 'running'`);
        assert.deepEqual(await evaluate(`Object.keys(Bedrock.plugins.list().find(plugin => plugin.manifest.id === 'bedrock.example').settingsDefinitions)`), ['accent', 'color']);
        await waitFor(`globalThis.Bedrock.plugins.list().find(plugin => plugin.manifest.id === 'gameknight963.selectable-settings')?.rendererStatus === 'running'`);
        assert.equal(await evaluate(`getComputedStyle(document.querySelector('#settings-label')).userSelect`), 'text');
        assert.equal(await evaluate(`getComputedStyle(document.querySelector('#outside-settings')).userSelect`), 'none');
        assert.equal(await evaluate(`getComputedStyle(document.querySelector('#legacy-settings-label')).userSelect`), 'text');
        assert.equal(await evaluate(`getComputedStyle(document.querySelector('#other-dialog-label')).userSelect`), 'none');
        await evaluate(`globalThis.Bedrock.plugins.setEnabled('gameknight963.selectable-settings', false)`);
        assert.equal(await evaluate(`getComputedStyle(document.querySelector('#settings-label')).userSelect`), 'none');
        assert.equal(await evaluate(`getComputedStyle(document.querySelector('#legacy-settings-label')).userSelect`), 'none');
        await evaluate(`globalThis.Bedrock.plugins.setEnabled('gameknight963.selectable-settings', true)`);
        assert.equal(await evaluate(`getComputedStyle(document.querySelector('#settings-label')).userSelect`), 'text');

        assert.deepEqual(await evaluate('globalThis.fixtureLayout'), ['user_section', 'bedrock_section', 'billing_section']);
        assert.equal(await evaluate('globalThis.fixtureMethod()'), 11);
        assert.equal(await evaluate(`globalThis.Bedrock.plugins.list().find(plugin => plugin.manifest.id === 'test.example').restartReason`), null, 'startup window options should already be applied');
        await new Promise(resolve => setTimeout(resolve, 150));
        fs.writeFileSync(path.join(__dirname, 'obj/settings.png'), (await window.webContents.capturePage()).toPNG());
        assert.equal(await evaluate(`globalThis.Bedrock.webpack.find(value => value?.fixtureLate)?.fixtureLate`), true);
        assert.equal(globalThis.BedrockMain.settings('test.example').get('event'), 'cross-process');
        await evaluate(`globalThis.Bedrock.plugins.setEnabled('test.pending', false)`);
        assert.equal(await evaluate(`globalThis.Bedrock.plugins.list().find(plugin => plugin.manifest.id === 'test.pending').rendererStatus`), 'stopped');
        assert.equal(await evaluate(`globalThis.fixturePendingStopped === true && document.querySelector('[data-bedrock-plugin="test.pending"]') === null`), true);
        await evaluate(`document.querySelector('[role=switch][aria-label="Enable Example plugin"]').click()`);
        await waitFor(`globalThis.Bedrock.plugins.list().find(plugin => plugin.manifest.id === 'test.example').rendererStatus === 'stopped'`);
        assert.equal(await evaluate('globalThis.fixtureMethod()'), 1);
        assert.equal(await evaluate(`document.querySelector('[data-bedrock-plugin="test.example"]') === null`), true);
        assert.equal(await evaluate('globalThis.fixtureStops'), 1);
        await evaluate(`document.querySelector('[role=switch][aria-label="Enable Example plugin"]').click()`);
        await waitFor(`globalThis.Bedrock.plugins.list().find(plugin => plugin.manifest.id === 'test.example').rendererStatus === 'running'`);
        assert.equal(await evaluate('globalThis.fixtureStarts'), 2);
        assert.equal(await evaluate('globalThis.fixtureMethod()'), 11);
        await evaluate(`(() => {
            const input = document.querySelector('input[type=search]');
            Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'Example plugin');
            input.dispatchEvent(new Event('input', { bubbles: true }));
        })()`);
        await waitFor(`document.querySelectorAll('.bedrock-card').length === 1`);
        await evaluate(`(() => {
            const container = document.querySelector('.bedrock-page').parentElement;
            container.style.height = '160px'; container.style.overflowY = 'auto';
            container.scrollTop = 60;
            globalThis.savedPluginScroll = container.scrollTop;
        })()`);
        assert.equal(await evaluate('globalThis.savedPluginScroll > 0'), true);
        await evaluate(`[...document.querySelectorAll('button')].find(button => button.textContent === 'Details').click()`);
        await waitFor(`document.querySelector('.bedrock-readme strong')`);
        assert.equal(await evaluate(`document.querySelector('.bedrock-readme h1').textContent`), 'Example documentation');
        assert.equal(await evaluate(`getComputedStyle(document.querySelector('.bedrock-readme strong')).userSelect`), 'text');
        assert.equal(await evaluate(`globalThis.badReadme === undefined && document.querySelector('.bedrock-readme a[href^="javascript:"]') === null`), true);
        assert.equal(await evaluate(`document.querySelector('.bedrock-grid') === null && document.querySelector('[role=tab][aria-selected=true]').textContent === 'Details'`), true);
        await evaluate(`document.querySelector('#bedrock-license-tab').click()`);
        await waitFor(`document.querySelector('#bedrock-license-panel pre')`);
        assert.equal(await evaluate(`document.querySelector('#bedrock-license-panel pre').textContent`), 'Fixture license © Example\n');
        assert.equal(await evaluate(`getComputedStyle(document.querySelector('#bedrock-license-panel pre')).userSelect`), 'text');
        await evaluate(`document.querySelector('#bedrock-notices-tab').click()`);
        await waitFor(`document.querySelector('#bedrock-notices-panel pre')`);
        assert.equal(await evaluate(`document.querySelector('#bedrock-notices-panel pre').textContent.includes('<script>') && globalThis.badNotice === undefined`), true);
        await evaluate(`document.querySelector('#bedrock-notices-tab').dispatchEvent(new KeyboardEvent('keydown', {key:'ArrowLeft',bubbles:true}))`);
        await waitFor(`document.querySelector('#bedrock-license-tab').getAttribute('aria-selected') === 'true'`);
        await evaluate(`document.querySelector('#bedrock-settings-tab').click()`);
        await waitFor(`document.querySelectorAll('.bedrock-setting').length === 6`);
        assert.equal(await evaluate(`getComputedStyle(document.querySelector('#bedrock-settings-panel')).paddingLeft`), '0px');
        assert.equal(await evaluate(`getComputedStyle(document.querySelector('#bedrock-details-tab')).paddingLeft`), '0px');
        assert.equal(await evaluate(`getComputedStyle(document.querySelector('[aria-label="Reset Test feature"]')).cursor`), 'default');
        assert.equal(await evaluate(`document.querySelector('#bedrock-setting-title').value`), 'Example', 'main definitions render in the same settings page');
        assert.equal(await evaluate(`document.querySelector('#bedrock-setting-count').value`), '2');
        assert.equal(await evaluate(`document.querySelector('#bedrock-setting-volume').type`), 'range');
        await evaluate(`document.querySelector('#bedrock-setting-feature').click()`);
        await waitFor(`globalThis.fixtureRendererFeature === false && document.querySelector('#bedrock-setting-feature').getAttribute('aria-checked') === 'false'`);
        assert.equal(globalThis.fixtureMainFeature, false, 'one owner notifies main and renderer callbacks');
        assert.equal(globalThis.BedrockMain.settings('test.example').get('feature'), false);
        await evaluate(`(() => {
            const element = document.createElement('div'); element.id = 'settings-hook-test'; document.body.append(element);
            const Component = () => React.createElement('span', { id: 'settings-hook-value' }, String(fixtureSettings.use(['feature']).feature));
            globalThis.settingsHookRoot = ReactDOM.createRoot(element);
            settingsHookRoot.render(React.createElement(Component));
        })()`);
        await waitFor(`document.querySelector('#settings-hook-value')?.textContent === 'false'`);
        mirror = new BrowserWindow({ show: false });
        await mirror.loadURL('https://bedrock.test/');
        globalThis.BedrockMain.records.get('test.example').module.settings.store.feature = true;
        await globalThis.BedrockMain.records.get('test.example').module.settings.flush();
        await waitFor(`globalThis.fixtureRendererFeature === true && document.querySelector('#settings-hook-value').textContent === 'true'`);
        const mirrorDeadline = Date.now() + 10000;
        while (!await mirror.webContents.executeJavaScript(`globalThis.fixtureSettings?.store.feature === true`)) {
            if (Date.now() > mirrorDeadline) throw new Error('Second window did not synchronize settings');
            await new Promise(resolve => setTimeout(resolve, 50));
        }
        await mirror.webContents.executeJavaScript(`globalThis.fixtureSettings.set('feature', false)`);
        await waitFor(`globalThis.fixtureRendererFeature === false && document.querySelector('#settings-hook-value').textContent === 'false'`);
        assert.equal(globalThis.fixtureMainFeature, false);
        await evaluate(`settingsHookRoot.unmount(); document.querySelector('#settings-hook-test').remove()`);
        mirror.destroy(); mirror = null;
        await evaluate(`(() => {
            const input = document.querySelector('#bedrock-setting-message');
            input.focus(); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '');
            input.dispatchEvent(new Event('input', { bubbles: true }));
        })()`);
        await evaluate(`document.querySelector('#bedrock-setting-message').dispatchEvent(new FocusEvent('focusout', { bubbles: true }))`);
        await waitFor(`document.querySelector('#bedrock-setting-message-error')?.textContent === 'Message cannot be empty.'`);
        assert.equal(globalThis.BedrockMain.settings('test.example').get('message', 'Hello'), 'Hello');
        await evaluate(`(() => {
            const input = document.querySelector('#bedrock-setting-message');
            input.focus(); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'Updated');
            input.dispatchEvent(new Event('input', { bubbles: true }));
        })()`);
        await evaluate(`document.querySelector('#bedrock-setting-message').dispatchEvent(new FocusEvent('focusout', { bubbles: true }))`);
        await waitFor(`globalThis.fixtureSettings.store.message === 'Updated'`);
        await evaluate(`(() => {
            const input = document.querySelector('#bedrock-setting-mode');
            input.value = '1'; input.dispatchEvent(new Event('change', { bubbles: true }));
        })()`);
        await waitFor(`globalThis.fixtureSettings.store.mode === true`);
        await evaluate(`(() => {
            const input = document.querySelector('#bedrock-setting-count');
            Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '4');
            input.dispatchEvent(new Event('input', { bubbles: true }));
            input.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
        })()`);
        await waitFor(`globalThis.fixtureSettings.store.count === 4`);
        await evaluate(`(() => {
            const input = document.querySelector('#bedrock-setting-volume');
            Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '65');
            input.dispatchEvent(new Event('input', { bubbles: true }));
            input.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
        })()`);
        await waitFor(`globalThis.fixtureSettings.store.volume === 65`);
        await evaluate(`globalThis.fixtureSettings.store.volume = 75; globalThis.fixtureSettings.flush()`);
        await waitFor(`document.querySelector('.bedrock-restart-banner button')`);
        assert.equal(globalThis.BedrockMain.settings('test.example').get('volume'), 75);
        await evaluate(`document.querySelector('.bedrock-restart-banner button').click()`);
        assert.equal(globalThis.fixtureRestartRequested, true);
        await evaluate(`globalThis.fixtureSettings.reset('volume')`);
        await waitFor(`globalThis.Bedrock.plugins.list().find(plugin => plugin.manifest.id === 'test.example').restartSettings.length === 0`);
        await assert.rejects(evaluate(`globalThis.BedrockNative.request('settingsSet', 'test.example', 'count', 20)`));
        await assert.rejects(evaluate(`globalThis.BedrockNative.request('settingsSet', 'test.example', 'title', '')`));
        assert.equal(globalThis.BedrockMain.settings('test.example').get('count', 2), 4);
        assert.equal(JSON.parse(fs.readFileSync(path.join(root, 'data/test.example/settings.json'), 'utf8')).message, 'Updated');
        await evaluate(`document.querySelector('#bedrock-details-tab').click()`);
        await waitFor(`document.querySelector('.bedrock-readme h1')`);
        await evaluate(`document.querySelector('[role=switch][aria-label="Enable Example plugin"]').click()`);
        await waitFor(`globalThis.Bedrock.plugins.list().find(plugin => plugin.manifest.id === 'test.example').rendererStatus === 'stopped'`);
        assert.equal(await evaluate(`document.querySelector('.bedrock-readme h1').textContent`), 'Example documentation');
        await evaluate(`document.querySelector('[role=switch][aria-label="Enable Example plugin"]').click()`);
        await waitFor(`globalThis.Bedrock.plugins.list().find(plugin => plugin.manifest.id === 'test.example').rendererStatus === 'running'`);
        await new Promise(resolve => setTimeout(resolve, 150));
        fs.writeFileSync(path.join(__dirname, 'obj/plugin-details.png'), (await window.webContents.capturePage()).toPNG());
        await evaluate(`[...document.querySelectorAll('button')].find(button => button.textContent === '\\u2190 Back to plugins').click()`);
        await waitFor(`document.querySelector('input[type=search]')`);
        assert.equal(await evaluate(`document.querySelector('input[type=search]').value`), 'Example plugin');
        assert.equal(await evaluate(`document.querySelectorAll('.bedrock-card').length`), 1);
        assert.equal(await evaluate(`document.querySelector('.bedrock-page').parentElement.scrollTop`), await evaluate('globalThis.savedPluginScroll'));
        window.setSize(900, 700);
        await waitFor(`getComputedStyle(document.querySelector('.bedrock-grid')).gridTemplateColumns.split(' ').length === 2`);
        assert.equal(await evaluate(`(() => {
            const grid = document.querySelector('.bedrock-grid');
            const card = grid.querySelector('.bedrock-card');
            return Math.abs(card.getBoundingClientRect().width * 2 + Number.parseFloat(getComputedStyle(grid).columnGap) - grid.getBoundingClientRect().width) < 1;
        })()`), true, 'a single card keeps the width of one column');
        window.setSize(580, 600);
        await waitFor(`getComputedStyle(document.querySelector('.bedrock-grid')).gridTemplateColumns.split(' ').length === 1`);

        assert.equal(await evaluate(`(async () => (await fetch('bedrock://plugins/test.example/../outside')).status)()`), 404);
        fs.rmSync(directory, { recursive: true });
        await evaluate(`Bedrock.plugins.rescan()`);
        await waitFor(`!Bedrock.plugins.list().some(plugin => plugin.manifest.id === 'test.example') && fixtureMethod() === 1 && document.querySelector('[data-bedrock-plugin="test.example"]') === null`);
        assert.equal(globalThis.BedrockMain.records.has('test.example'), false);
        assert.equal(globalThis.fixtureMainUnloaded, true);
        assert.equal(await evaluate('globalThis.fixtureRendererUnloaded'), true);
        await evaluate(`(() => {
            const input = document.querySelector('input[type=search]');
            Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '');
            input.dispatchEvent(new Event('input', { bubbles: true }));
            [...document.querySelectorAll('[role=tab]')].find(button => button.textContent === 'Browse').click();
        })()`);
        await waitFor(`document.querySelector('.bedrock-card h3')?.textContent === 'Catalog plugin'`);
        assert.equal(await evaluate(`document.querySelector('.bedrock-card').querySelector('.bedrock-badge') === null`), true);
        assert.equal(await evaluate(`document.querySelector('.bedrock-badge-update')?.textContent`), 'Update available');
        await evaluate(`document.querySelector('.bedrock-card-actions button').click()`);
        await waitFor(`document.querySelector('.bedrock-readme h1')?.textContent === 'Remote documentation'`);
        assert.equal(await evaluate(`document.querySelector('#bedrock-settings-tab') === null`), true);
        await evaluate(`document.querySelector('#bedrock-license-tab').click()`);
        await waitFor(`document.querySelector('#bedrock-license-panel pre')?.textContent === 'MIT'`);
        await evaluate(`document.querySelector('#bedrock-notices-tab').click()`);
        await waitFor(`document.querySelector('#bedrock-notices-panel pre')?.textContent === 'Remote author credits'`);
        await evaluate(`[...document.querySelectorAll('button')].find(button => button.textContent === 'Install').click()`);
        await waitFor(`globalThis.fixtureDownloaded === true`);
        assert.equal(await evaluate('globalThis.fixtureCatalogVersion'), 1);
        await waitFor('globalThis.fixtureCatalogLazy === 1');
        await evaluate('globalThis.fixturePageMarker = {};');
        for (let version = 2; version <= 3; version++) {
            if (version === 3) await globalThis.BedrockMain.remove(remoteManifest.id);
            const staged = path.join(root, 'staged-renderer');
            fs.mkdirSync(staged);
            writeJson(path.join(staged, 'plugin.json'), { ...remoteManifest, version: `${version}.0.0` });
            fs.writeFileSync(path.join(staged, 'renderer.js'), remoteRendererSource);
            fs.writeFileSync(path.join(staged, 'helper.mjs'), `export const value = ${version};`);
            fs.writeFileSync(path.join(staged, 'lazy.mjs'), `export const value = ${version};`);
            fs.writeFileSync(path.join(staged, 'README.md'), '# Remote documentation');
            await globalThis.BedrockMain.installPackage(staged, remoteManifest.id);
            await waitFor(`globalThis.fixtureCatalogVersion === ${version} && globalThis.fixtureCatalogLazy === ${version}`);
            assert.equal(await evaluate('typeof globalThis.fixturePageMarker'), 'object', 'renderer document survives updating and reinstalling');
            assert.equal(globalThis.BedrockMain.list().find(plugin => plugin.manifest.id === remoteManifest.id).restartReason, null);
        }
        assert.equal(await evaluate('globalThis.fixtureCatalogUnloads'), 2);
        await evaluate(`[...document.querySelectorAll('button')].find(button => button.textContent.includes('Back to plugins')).click()`);
        await waitFor(`document.querySelector('.bedrock-badge')?.textContent === 'Installed'`);
        assert.equal(await evaluate(`[...document.querySelectorAll('.bedrock-card-actions button')].find(button => button.textContent === 'Installed').disabled`), true);
        await evaluate(`[...document.querySelectorAll('.bedrock-card-actions button')].find(button => button.textContent === 'Update').click()`);
        await waitFor(`globalThis.Bedrock.plugins.list().find(plugin => plugin.manifest.id === 'bedrock.example')?.manifest.version === '1.1.0'`);
        assert.equal(globalThis.fixtureUpdatedCode, true, 'new main code runs without restarting');
        assert.equal(globalThis.BedrockMain.list().find(plugin => plugin.manifest.id === 'bedrock.example').enabled, true);
        await waitFor(`document.querySelectorAll('.bedrock-badge-update').length === 0`);
        window.setSize(900, 650);
        await evaluate(`(() => { const container = document.querySelector('.bedrock-page').parentElement; container.style.height = 'auto'; container.scrollTop = 0; })()`);
        await new Promise(resolve => setTimeout(resolve, 150));
        fs.writeFileSync(path.join(__dirname, 'obj/collection.png'), (await window.webContents.capturePage()).toPNG());
        await globalThis.BedrockMain.setEnabled('gameknight963.console', false);
        assert.throws(() => fs.unlinkSync(path.join(managedConsole, 'native/win32-x64/console.node')), { code: 'EPERM' });
        await globalThis.BedrockMain.remove('gameknight963.console');
        assert.equal(fs.existsSync(managedConsole), false, 'managed Console removal unloads its addon and deletes the package');
        assert.equal(globalThis.BedrockMain.pendingChanges().some(change => change.id === 'gameknight963.console'), false);
        await globalThis.BedrockMain.remove('test.locked-addon');
        await globalThis.BedrockMain.remove('test.restart-unload');
        assert.equal(fs.existsSync(restartDirectory), true, 'renderer restart requests leave the package intact');
        assert.equal(globalThis.BedrockMain.list().some(plugin => plugin.manifest.id === 'test.restart-unload'), false);
        assert.equal(globalThis.BedrockMain.pendingChanges().some(change => change.id === 'test.restart-unload'
            && change.reason === 'Fixture callbacks remain registered'), true);
        assert.equal(globalThis.BedrockMain.records.has('test.locked-addon'), false);
        const pendingActions = JSON.parse(fs.readFileSync(path.join(root, 'cache/plugin-actions.json'), 'utf8'));
        assert.equal(pendingActions.some(action => action.id === 'test.locked-addon' && ['cleanup', 'remove'].includes(action.action)), true, 'loaded addon files are deleted at next launch');
        await globalThis.BedrockMain.refresh();
        assert.equal(globalThis.BedrockMain.records.has('test.locked-addon'), false, 'refresh must not reload a plugin pending removal');
        await evaluate(`fixtureShowThemes()`);
        await waitFor(`document.querySelector('[aria-label="Search themes"]') && document.querySelector('[aria-label="Enable Live theme"]')`);
        assert.equal(await evaluate(`document.querySelector('.bedrock-theme-website').href`), 'https://example.com/theme');
        assert.equal(await evaluate(`getComputedStyle(document.documentElement).getPropertyValue('--live-theme').trim()`), '');
        await evaluate(`document.querySelector('[aria-label="Enable Live theme"]').click()`);
        await waitFor(`getComputedStyle(document.documentElement).getPropertyValue('--live-theme').trim() === 'red'`);
        await waitFor(`getComputedStyle(document.documentElement).getPropertyValue('--theme-import').trim() === 'imported'`);
        fs.writeFileSync(path.join(themesDirectory, 'assets', 'import.css'), ':root { --theme-import: updated; }');
        await waitFor(`getComputedStyle(document.documentElement).getPropertyValue('--theme-import').trim() === 'updated'`);
        fs.writeFileSync(path.join(themesDirectory, 'live.theme.css'), '/**\n * @name Live theme\n */\n:root { --live-theme: green; }');
        await waitFor(`getComputedStyle(document.documentElement).getPropertyValue('--live-theme').trim() === 'green'`);
        fs.writeFileSync(path.join(themesDirectory, 'new.css'), ':root { --new-theme: yes; }');
        await waitFor(`document.querySelector('[aria-label="Enable new"]')`);
        await evaluate(`document.querySelector('[aria-label="Enable Live theme"]').click()`);
        await waitFor(`getComputedStyle(document.documentElement).getPropertyValue('--live-theme').trim() === ''`);
        await evaluate(`document.querySelector('[aria-label="Enable Live theme"]').click()`);
        await waitFor(`getComputedStyle(document.documentElement).getPropertyValue('--live-theme').trim() === 'green'`);
        fs.unlinkSync(path.join(themesDirectory, 'live.theme.css'));
        await waitFor(`document.querySelector('[aria-label="Enable Live theme"]') === null && document.querySelector('[data-bedrock-theme="live.theme.css"]') === null`);
        assert.equal(await evaluate(`(async () => (await fetch('bedrock://themes/%2e%2e/settings.json')).status)()`), 404);
        await waitFor('globalThis.fixtureCleanupStarts >= 1');
        await globalThis.BedrockMain.setEnabled('test.renderer-stop-failure', false);
        await waitFor('globalThis.fixtureCleanupStops === 1');
        const previousStarts = await evaluate('globalThis.fixtureCleanupStarts');
        await globalThis.BedrockMain.setEnabled('test.renderer-stop-failure', true);
        await waitFor(`globalThis.fixtureCleanupStarts === ${previousStarts + 1}`);
        await globalThis.BedrockMain.remove('test.renderer-stop-failure');
        assert.equal(await evaluate('globalThis.fixtureUnsafeUnload === true'), false);
        assert.equal(fs.existsSync(stopFailureDirectory), true);
        assert.match(globalThis.BedrockMain.pendingChanges().find(change => change.id === 'test.renderer-stop-failure').reason,
            /original renderer cleanup failure/);
        await window.loadURL('https://unrelated.test/');
        assert.equal(await evaluate(`globalThis.Bedrock === undefined && globalThis.BedrockNative === undefined`), true, 'bridge must not appear on unrelated origins');
        console.log('PASS: Real Electron native maximize/restore, F11 fullscreen transitions and cleanup, preload, settings, restart requests, persistence, subscriptions, synchronization, Markdown, collection browsing/install/update and origin checks.');
        await globalThis.BedrockMain.stopAll();
        globalThis.BedrockMain.themes.close();
        window.destroy();
        app.exit(0);
    } catch (error) {
        fs.writeFileSync(path.join(__dirname, 'obj/electron-failure.log'), `${error.stack}\n${failures.join('\n')}`);
        console.error(error.stack, failures.join('\n'));
        await globalThis.BedrockMain.stopAll();
        globalThis.BedrockMain.themes.close();
        for (const remaining of BrowserWindow.getAllWindows()) remaining.destroy();
        app.exit(1);
    }
});
