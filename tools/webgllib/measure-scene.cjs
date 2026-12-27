const {chromium} = require("playwright");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "../../src/CanDoItAll.Components.WebGlLib/wwwroot");
const scene = "/js/runtime/scene/";
async function main() {
    const browser = await chromium.launch({args: ["--enable-unsafe-swiftshader"]});
    try {
        const page = await browser.newPage({viewport: {width: 900, height: 700}});
        page.on("pageerror", console.error);
        await page.route("**/*", async route => {
            const resource = new URL(route.request().url()).pathname;
            if (resource === "/") {
                return route.fulfill({contentType: "text/html", body: '<div style="width:600px;height:400px"></div>'});
            }
            const file = path.join(root, resource);
            if (!file.startsWith(root + path.sep)) return route.abort();
            return route.fulfill({path: file, contentType: "text/javascript"});
        });
        await page.goto("http://localhost/");
        await page.evaluate(async name => import(name), scene + "01-webgl-scene.js");
        console.log(JSON.stringify({version: browser.version(), platform: process.platform, viewport: page.viewportSize()}));
        for (const count of [1, 100, 1000]) {
            const data = await page.evaluate(async ({count, enabled}) => {
                const api = window.CanDoItAll.webglScene;
                const host = document.querySelector("div");
                const objects = Array.from({length: count}, (_, i) => ({
                    id: "o" + i, position: {x: i % 32, y: 0, z: Math.floor(i / 32)}
                }));
                let calls = 0;
                if (!api.create(host, {invokeMethodAsync: async () => calls++}, {objects}, {showLabels:false})) throw Error("create");
                if (enabled && !api.setBindings(host, {revision:1,picks:[{objectId:"o0",policy:"Mesh"}]})?.success) throw Error("bindings");
                const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
                await wait(2000);
                const gl = host.querySelector("canvas").getContext("webgl2");
                const gpu = gl.getParameter(gl.getExtension("WEBGL_debug_renderer_info").UNMASKED_RENDERER_WEBGL);
                const runs = [];
                for (let i = 0; i < 3; i++) {
                    const old = api.getDiagnostics(host).renderCount;
                    await wait(500);
                    const idleFrames = api.getDiagnostics(host).renderCount - old;
                    const samples = [];
                    const start = performance.now();
                    while (performance.now() - start < 10000) {
                        api.focusObject(host, objects[samples.length % count].id);
                        await new Promise(requestAnimationFrame);
                        samples.push(api.getDiagnostics(host).frameTimeMs);
                    }
                    samples.sort((a,b) => a-b);
                    runs.push({idleFrames, frames:samples.length, median:samples[Math.floor(samples.length/2)], p95:samples[Math.floor(samples.length*.95)]});
                }
                api.dispose(host);
                return {count,enabled,gpu,calls,runs,dpr:devicePixelRatio};
            }, {count,enabled: process.argv.includes("--enabled")});
            console.log(JSON.stringify(data));
        }
    } finally {
        await browser.close();
    }
}
main().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
