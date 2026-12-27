const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const path = require("node:path");

const route = process.argv[2];
const output = process.argv[3];
const host = "[data-testid='webgl-scene-host']";

async function waitForFrame(page, source, sequence) {
    await page.waitForFunction(({ host, source, sequence }) => {
        const node = document.querySelector(host);
        const api = window.CanDoItAll?.webglScene;
        const status = node && api?.getBindingDiagnostics(node)?.surfaces.surfaces[0];
        const accepted = document.querySelectorAll("li[data-event]");
        return status?.source === source && status.presentedSequence === sequence &&
            status.code === "Applied" && [...accepted].some(el => el.dataset.event === source + ":Accepted");
    }, { host, source, sequence }, { timeout: 10000 });
}

async function sample(page) {
    return page.locator(host).evaluate(async element => {
        const api = window.CanDoItAll.webglScene;
        const state = api.getBindingDiagnostics(element).surfaces;
        const status = state.surfaces[0];
        const original = element.querySelector("canvas");
        const rect = original.getBoundingClientRect();
        const scale = rect.height / (2 * Math.tan(Math.PI * 21 / 180) * 6.95);
        const image = new Image();
        image.src = "data:image/png;base64," + api.exportImageData(element);
        await image.decode();
        const canvas = document.createElement("canvas");
        canvas.width = image.width;
        canvas.height = image.height;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        ctx.drawImage(image, 0, 0);
        const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        function pixel(id, u, v, verify) {
            const x = rect.width / 2 + ((id === "A" ? -1 : 3) + (u - .5) * 1.2) * scale;
            const y = rect.height / 2 - (.32 + (.5 - v) * .8) * scale;
            if (verify) {
                const hit = api.hitTest(element, x, y);
                if (hit?.objectId !== id || hit?.target.index !== 4 ||
                    Math.abs(hit.uv.x - u) > .005 || Math.abs(hit.uv.y - v) > .005) {
                    throw new Error("Projection mismatch " + JSON.stringify(hit));
                }
            }
            const col = Math.floor(x * canvas.width / rect.width);
            const row = Math.floor(y * canvas.height / rect.height);
            const index = 4 * (row * canvas.width + col);
            return Array.from(pixels.slice(index, index + 3));
        }
        const quadrants = [[.25, .25], [.75, .25], [.25, .75], [.75, .75]];
        const rgb = quadrants.map(([u, v]) => pixel("A", u, v, true));
        const sampleB = status.source === "RenderTarget" ? null : pixel("B", .25, .25, true);
        let intensity = 0;
        for (let j = 0; j < 16; j++) {
            for (let i = 0; i < 16; i++) {
                intensity += pixel("A", (i + .5) / 16, (j + .5) / 16).reduce((a, b) => a + b);
            }
        }
        return { status, rgb, sampleB, intensity, textures: state.texturesCreated, listeners: state.videoListeners };
    });
}

function channels(rgb) {
    return rgb.map(values => values.map(value => Number(value > 100)).join("")).join();
}

async function idle(page, policyMode) {
    return page.locator(host).evaluate(async (element, policyMode) => {
        const result = await window.CanDoItAll.webglScene.waitForRuntimeIdle(element, { policyMode, timeoutMs: 500 });
        return { idle: result.idle, visual: result.visualIdle, semantic: result.semanticIdle, blockers: result.blockers };
    }, policyMode);
}

async function validateSlots(page) {
    const evidence = await page.locator(host).evaluate(async element => {
        const api = window.CanDoItAll.webglScene;
        const stats = () => api.getBindingDiagnostics(element);
        const revision = stats().identity.revision + 1;
        const destinations = ["A", "B"].map(objectId => ({
            channel: "Map", target: { node: { objectId, index: 4 } }
        }));
        const definition = { id: "shared", source: "Pixels", width: 2, height: 2, destinations };
        function configure(delta, descriptor) {
            return api.setBindings(element, { revision: revision + delta, surfaces: descriptor ? [descriptor] : [] });
        }
        function frame() {
            const { id, identity, width, height } = stats().surfaces.surfaces[0];
            return { id, identity: { ...identity, sequence: identity.sequence + 1 }, width, height };
        }
        async function draw(bytes) {
            const result = api.writeSurface(element, frame(), bytes);
            const idle = await api.waitForRuntimeIdle(element, { policyMode: "visualStrict" });
            if (!idle.idle || result.code !== "Accepted") throw new Error(result.code);
            return stats().surfaces;
        }
        const codes = [
            configure(0, { ...definition, source: "RenderTarget", includedObjectIds: ["B"] }).code,
            configure(0, { ...definition, width: 513 }).code,
            configure(0, definition).code
        ];
        const pixels = new Uint8Array(16).fill(255);
        const stale = frame();
        const two = await draw(pixels);
        codes.push(api.writeSurface(element, stale, pixels).code);
        codes.push(api.writeSurface(element, frame(), new Uint8Array(15)).code);
        codes.push(configure(1, { ...definition, destinations: destinations.slice(0, 1) }).code);
        const one = await draw(pixels.fill(32));
        codes.push(configure(2, { ...definition, width: 1 }).code);
        const resized = await draw(new Uint8Array(8).fill(255));
        configure(3);
        const cleared = stats().surfaces;
        return { codes, two, one, resized, cleared };
    });
    const { codes, two, one, resized, cleared } = evidence;
    assert.deepEqual(codes, ["Cycle", "CapacityExceeded", "Applied", "StaleGeneration", "InvalidValue", "Applied", "Applied"]);
    assert.equal(two.surfaces[0].destinations, 2);
    assert.equal(one.surfaces[0].destinations, 1);
    assert.equal(two.surfaces[0].identity.generation, one.surfaces[0].identity.generation);
    assert.equal(two.texturesCreated, one.texturesCreated);
    assert.notEqual(one.surfaces[0].identity.generation, resized.surfaces[0].identity.generation);
    assert.equal(one.texturesReleased + 1, resized.texturesReleased);
    assert.equal(cleared.activeBytes, 0);
    assert.equal(cleared.texturesReleased, cleared.texturesCreated);
    return evidence;
}

async function proof(page) {
    await page.goto(route);
    await waitForFrame(page, "Pixels", 1);
    const records = [];
    let original;
    const forward = "100,010,001,111";
    const backward = "111,001,010,100";
    for (const source of ["Pixels", "Canvas2D", "Svg", "Video", "RenderTarget"]) {
        const button = page.getByRole("button", { name: source, exact: true });
        if (source !== "Pixels") {
            await button.click();
            await waitForFrame(page, source, 1);
        }
        const first = await sample(page);
        if (output) {
            await page.locator(host).screenshot({ path: path.join(output, "surface-" + source + ".png") });
        }
        if (source === "RenderTarget") {
            const moved = await page.locator(host).evaluate(element =>
                window.CanDoItAll.webglScene.moveObject(element, "B", { x: 18, y: 0, z: 0 }));
            assert.equal(moved, true);
        }
        await button.click();
        await waitForFrame(page, source, 2);
        let second = await sample(page);
        if (source === "Video") {
            for (let i = 0; i < 20 && channels(second.rgb) !== backward; i++) {
                await page.waitForTimeout(100);
                second = await sample(page);
            }
            assert.ok(second.listeners > 0);
            assert.equal((await idle(page, "semanticOnly")).idle, true);
            assert.equal((await idle(page, "visualStrict")).idle, false);
            await page.locator("video").evaluate(video => video.pause());
            assert.equal((await idle(page, "visualStrict")).idle, true);
        } else {
            assert.equal((await idle(page, "visualStrict")).idle, true);
            assert.equal(second.listeners, 0);
        }
        assert.equal(first.status.identity.generation, second.status.identity.generation);
        assert.equal(first.textures, second.textures);
        if (source === "RenderTarget") {
            assert.notEqual(first.intensity, second.intensity);
        } else {
            original ??= first.sampleB;
            assert.deepEqual(first.sampleB, original);
            assert.deepEqual(second.sampleB, original);
            assert.equal(channels(first.rgb), source === "Svg" ? "101,101,101,101" : forward, JSON.stringify(first));
            assert.equal(channels(second.rgb), source === "Svg" ? "011,011,011,011" : backward, JSON.stringify(second));
        }
        records.push({ first, second });
    }
    await page.getByRole("button", { name: "Clear bindings" }).click();
    await page.waitForFunction(selector => {
        const element = document.querySelector(selector);
        return window.CanDoItAll.webglScene.getBindingDiagnostics(element)?.surfaces.surfaces.length === 0;
    }, host);
    const stats = await page.locator(host).evaluate(el => window.CanDoItAll.webglScene.getBindingDiagnostics(el).surfaces);
    assert.equal(stats.pendingUploads + stats.activeBytes + stats.videoListeners, 0);
    assert.equal(stats.texturesCreated, stats.texturesReleased);
    assert.equal(stats.targetsCreated, stats.targetsReleased);
    assert.equal(stats.decodesStarted, stats.decodesReleased);
    return { records, stats, slots: await validateSlots(page) };
}

async function main() {
    const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] });
    try {
        const page = await browser.newPage({ viewport: { width: 1512, height: 960 } });
        const errors = [];
        page.on("response", r => {
            if (r.status() >= 400) errors.push([r.status(), new URL(r.url()).pathname]);
        });
        page.on("pageerror", error => errors.push(error.message));
        page.on("console", msg => {
            if (msg.type() === "error") errors.push(msg.text());
        });
        const result = await proof(page);
        console.log(JSON.stringify({ version: browser.version(), ...result, errors }));
        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
    }
}

main().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
