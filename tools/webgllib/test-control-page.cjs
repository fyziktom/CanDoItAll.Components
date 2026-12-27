const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const path = require("node:path");

const route = process.argv[2];
const output = process.argv[3];
const host = "[data-testid='webgl-scene-host']";
const keys = {
    MomentaryButton: "Space",
    ToggleSwitch: "Enter",
    RotaryKnob: "End",
    RotaryEncoder: "ArrowRight",
    SteppedSelector: "End",
    LinearSlider: "PageUp",
    Lever: "ArrowUp",
    TouchSurface: "ArrowRight"
};

async function snapshot(page) {
    return page.locator(host).evaluate(element => {
        const api = window.CanDoItAll.webglScene;
        const stats = api.getBindingDiagnostics(element);
        const diagnostics = api.getDiagnostics(element);
        const poses = ["A", "B"].map(id => api.getModelInfo(element, id).nodes.map(n => n.current));
        return {
            camera: api.exportScene(element).camera,
            poses, frame: diagnostics.renderCount,
            active: stats.activeCaptures, pending: stats.pendingAcknowledgements, error: stats.lastError,
            events: Array.from(document.querySelectorAll("li[data-event]"), li => ({
                name: li.dataset.event, id: li.dataset.gesture
            }))
        };
    });
}

async function settled(page) {
    await page.waitForFunction(selector => {
        const api = window.CanDoItAll.webglScene;
        const stats = api.getBindingDiagnostics(document.querySelector(selector));
        return stats && !stats.activeCaptures && !stats.pendingAcknowledgements;
    }, host);
}

function control(page, kind) {
    return page.locator(`button[data-control="${kind}"]`);
}

async function waitGesture(page, kind, before, phase = "End") {
    const existing = before.events.map(e => e.id);
    const marker = `${kind}:${phase}`;
    await page.waitForFunction(({ marker, existing }) => Array.from(document.querySelectorAll("li[data-event]"))
        .some(li => li.dataset.event === marker && !existing.includes(li.dataset.gesture)), { marker, existing });
    await settled(page);
    const after = await snapshot(page);
    const fresh = after.events.filter(e => e.name === marker && !existing.includes(e.id));
    assert.equal(fresh.length, 1, marker);
    const pair = after.events.filter(e => e.id === fresh[0].id).map(e => e.name);
    assert.equal(pair.filter(e => e === `${kind}:Begin`).length, 1);
    return { after, id: fresh[0].id, pair };
}

async function keyboard(page) {
    const results = [];
    await page.keyboard.press("Tab");
    for (const [kind, key] of Object.entries(keys)) {
        const button = control(page, kind);
        await button.focus();
        assert.ok(await button.isEnabled(), kind);
        assert.ok(await button.evaluate(el => {
            const style = getComputedStyle(el);
            return document.activeElement === el && el.matches(":focus-visible") &&
                (style.outlineStyle !== "none" || style.boxShadow !== "none") &&
                !!(el.getAttribute("aria-label") || el.textContent.trim());
        }), `Focus or accessible name missing for ${kind}`);
        const value = await button.getAttribute("aria-valuetext");
        assert.ok(value, kind);
        const before = await snapshot(page);
        await page.keyboard.down(key);
        await page.keyboard.down(key);
        await page.keyboard.up(key);
        const { after, id, pair } = await waitGesture(page, kind, before);
        const next = await button.getAttribute("aria-valuetext");
        if (kind !== "Lever" && kind !== "MomentaryButton") {
            assert.notEqual(next, value, kind);
        }
        assert.deepEqual(after.camera, before.camera);
        results.push({ kind, key, value, next, id, pair });
    }
    return results;
}

async function project(page, index, x, y, z) {
    const result = await page.locator(host).evaluate((element, point) => {
        const api = window.CanDoItAll.webglScene;
        const rect = element.querySelector("canvas").getBoundingClientRect();
        const scale = rect.height / (2 * Math.tan(Math.PI * 21 / 180) * (7 - point.z));
        const localX = rect.width / 2 + (point.x - 2) * scale;
        const localY = rect.height / 2 - point.y * scale;
        const hit = api.hitTest(element, localX, localY);
        return { hit, x: rect.left + localX, y: rect.top + localY, left: rect.left, top: rect.top };
    }, { x, y, z });
    assert.equal(result.hit?.objectId, "A", JSON.stringify(result));
    assert.equal(result.hit?.target.index, index, JSON.stringify(result));
    return result;
}

async function captured(page) {
    const canvas = page.locator(host + " canvas");
    await canvas.scrollIntoViewIfNeeded();
    const pad = await project(page, 3, 0, -0.68, 0.07);
    await canvas.evaluate(el => {
        for (const type of ["gotpointercapture", "lostpointercapture"]) {
            el.addEventListener(type, () => { el.dataset[type] = "true"; }, { once: true });
        }
    });
    await page.mouse.move(pad.x, pad.y);
    const before = await snapshot(page);
    await page.mouse.down();
    await page.mouse.move(pad.x + 1, pad.y);
    await page.waitForFunction(({ host, frame }) => {
        const element = document.querySelector(host);
        const api = window.CanDoItAll.webglScene;
        return api.getBindingDiagnostics(element).activeCaptures === 1 && api.getDiagnostics(element).renderCount > frame;
    }, { host, frame: before.frame });
    const held = await snapshot(page);
    assert.equal(await canvas.getAttribute("data-gotpointercapture"), "true");
    assert.notDeepEqual(held.poses[0], before.poses[0]);
    assert.deepEqual(held.poses[1], before.poses[1]);
    await page.mouse.move(pad.left - 4, pad.y, { steps: 5 });
    await page.mouse.up();
    const { after, pair, id } = await waitGesture(page, "MomentaryButton", before);
    assert.equal(await canvas.getAttribute("data-lostpointercapture"), "true");
    assert.equal(pair.filter(e => e === "Pointer:Down").length, 1);
    assert.equal(pair.filter(e => e === "Pointer:Up").length, 1);
    assert.ok(!pair.includes("Pointer:Cancel"));
    assert.deepEqual(before.camera, held.camera);
    assert.deepEqual(before.camera, after.camera);
    assert.deepEqual(before.poses, after.poses);
    await page.mouse.move(pad.x, pad.y);
    await page.mouse.down();
    await page.keyboard.press("Escape");
    await page.mouse.up();
    const cancellation = await waitGesture(page, "MomentaryButton", after, "Cancel");
    assert.equal(cancellation.pair.filter(e => e === "Pointer:Cancel").length, 1);
    assert.ok(!cancellation.pair.includes("Pointer:Up"));
    return { id, pair, cancellation: cancellation.pair, camera: held.camera, heldFrame: held.frame };
}

async function reject(page) {
    await page.locator("#delay").check();
    await page.locator("#reject").check();
    const button = control(page, "ToggleSwitch");
    const value = await button.getAttribute("aria-valuetext");
    const before = await snapshot(page);
    await button.press("Enter");
    const preview = await page.evaluate(({ selector, frame }) => new Promise((resolve, reject) => {
        const element = document.querySelector(selector);
        const api = window.CanDoItAll.webglScene;
        const deadline = performance.now() + 3000;
        function check() {
            if (performance.now() > deadline) {
                reject(new Error("No local preview appeared"));
                return;
            }
            const current = api.getDiagnostics(element).renderCount;
            const stats = api.getBindingDiagnostics(element);
            if (!stats.pendingAcknowledgements || current > frame) {
                resolve({
                    frame: current,
                    pending: stats.pendingAcknowledgements,
                    poses: ["A", "B"].map(id => api.getModelInfo(element, id).nodes.map(n => n.current))
                });
            } else {
                requestAnimationFrame(check);
            }
        }
        check();
    }), { selector: host, frame: before.frame });
    assert.equal(preview.pending, 1);
    assert.notDeepEqual(preview.poses, before.poses);
    const { after, id } = await waitGesture(page, "ToggleSwitch", before);
    assert.equal(after.error, "Rejected");
    assert.deepEqual(after.poses, before.poses);
    assert.equal(await button.getAttribute("aria-valuetext"), value);
    await page.locator("#delay").uncheck();
    await page.locator("#reject").uncheck();
    return { id, before: before.frame, preview: preview.frame, pending: preview.pending, status: after.error };
}

async function orbit(page) {
    const canvas = page.locator(host + " canvas");
    await canvas.scrollIntoViewIfNeeded();
    const box = await canvas.boundingBox();
    const before = await snapshot(page);
    await page.mouse.move(box.x + 8, box.y + 8);
    await page.mouse.down();
    await page.mouse.move(box.x + 70, box.y + 16, { steps: 6 });
    await page.mouse.up();
    const after = await snapshot(page);
    assert.notEqual(before.camera.azimuth, after.camera.azimuth);
    return { before: before.camera.azimuth, after: after.camera.azimuth };
}

async function pointerSeries(page) {
    const canvas = page.locator(host + " canvas");
    await canvas.scrollIntoViewIfNeeded();
    const cases = [
        ["ToggleSwitch", 5, -1.5, 0.87, 0.09, 0, 0],
        ["RotaryKnob", 6, -1.06, 0.87, 0.09, -0.06, 0.06],
        ["RotaryEncoder", 11, -1.44, -0.65, 0.1, -0.088, 0.068],
        ["SteppedSelector", 2, -0.45, 0, 0.08, -0.15, 0.06],
        ["LinearSlider", 12, -0.4, 1, -0.115, 0.5, 0],
        ["Lever", 9, 0.07, 1, 0.115, -0.07, 0.07],
        ["TouchSurface", 4, 0.7, 0.52, 0.05, 0.6, -0.4]
    ];
    const results = [];
    for (const [kind, index, x, y, z, dx, dy] of cases) {
        const start = await project(page, index, x, y, z);
        const scale = (await canvas.boundingBox()).height / (2 * Math.tan(Math.PI * 21 / 180) * (7 - z));
        const button = control(page, kind);
        const value = await button.getAttribute("aria-valuetext");
        await page.mouse.move(start.x, start.y);
        const before = await snapshot(page);
        await page.mouse.down();
        await page.mouse.move(start.x + dx * scale, start.y - dy * scale, { steps: 5 });
        const held = await snapshot(page);
        assert.equal(held.active, 1, kind);
        await page.mouse.up();
        const { after, id, pair } = await waitGesture(page, kind, before);
        assert.equal(pair.filter(e => e === "Pointer:Down").length, 1, kind);
        assert.equal(pair.filter(e => e === "Pointer:Up").length, 1, kind);
        assert.deepEqual(after.camera, before.camera, kind);
        assert.deepEqual(after.poses[1], before.poses[1], kind);
        if (kind === "Lever") {
            assert.notDeepEqual(held.poses[0], before.poses[0], kind);
            assert.deepEqual(after.poses[0], before.poses[0], kind);
        } else {
            await page.waitForFunction(({ kind, value }) =>
                document.querySelector(`[data-control="${kind}"]`).getAttribute("aria-valuetext") !== value, { kind, value });
            if (kind !== "TouchSurface") {
                assert.notDeepEqual(after.poses[0], before.poses[0], kind);
            }
        }
        const next = await button.getAttribute("aria-valuetext");
        if (kind === "RotaryEncoder") {
            assert.equal(next, "3", "105 degrees on the front face should cross three 30-degree detents");
        }
        results.push({ kind, index, id, value, next, pair });
    }
    return results;
}

async function relativePair(page) {
    await page.locator("#delay").check();
    const button = control(page, "RotaryEncoder");
    const before = Number(await button.getAttribute("aria-valuetext"));
    await button.focus();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    const proposed = await snapshot(page);
    assert.equal(proposed.pending, 2);
    await settled(page);
    await page.waitForFunction(expected => Number(document.querySelector("[data-control='RotaryEncoder']")
        .getAttribute("aria-valuetext")) === expected, before + 2);
    await page.locator("#delay").uncheck();
    return { before, pending: proposed.pending, after: Number(await button.getAttribute("aria-valuetext")) };
}

async function fallback(missingAsset = false) {
    const browser = await chromium.launch({ args: [missingAsset ? "--enable-unsafe-swiftshader" : "--disable-webgl"] });
    try {
        const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
        page.setDefaultTimeout(10000);
        const errors = [];
        page.on("pageerror", error => errors.push(error.message));
        if (missingAsset) {
            await page.route("**/geometry/assembly.glb", request => request.fulfill({ status: 404 }));
        }
        await page.goto(route, { waitUntil: "domcontentloaded" });
        await page.waitForFunction(expected => document.querySelector("#binding-status")?.textContent.includes(expected),
            missingAsset ? "SourceFailed" : "unavailable");
        assert.equal(await page.evaluate(() => !!document.createElement("canvas").getContext("webgl2")), missingAsset);
        const activated = [];
        for (const kind of Object.keys(keys)) {
            const button = control(page, kind);
            assert.ok(await button.isEnabled(), kind);
            await button.press("Enter");
            await page.waitForSelector(`li[data-event="${kind}:End"]`, { state: "attached" });
            activated.push(kind);
        }
        assert.deepEqual(errors, []);
        return { status: await page.locator("#binding-status").innerText(), activated };
    } finally {
        await browser.close();
    }
}

async function run() {
    assert.ok(route, "Pass the complete URL of the bindings page");
    const browser = await chromium.launch({ args: ["--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"] });
    try {
        const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
        page.setDefaultTimeout(15000);
        const errors = [];
        page.on("pageerror", error => errors.push(error.message));
        page.on("console", message => {
            if (message.type() === "error") {
                errors.push(message.text());
            }
        });
        page.on("response", response => {
            if (response.status() >= 400) {
                errors.push([response.status(), new URL(response.url()).pathname]);
            }
        });
        await page.goto(route, { waitUntil: "domcontentloaded" });
        await page.waitForSelector("#binding-status[data-ready='true']");
        await page.waitForFunction(selector => {
            const api = window.CanDoItAll?.webglScene;
            const element = document.querySelector(selector);
            return api?.getModelInfo(element, "A")?.status === "Ready" &&
                api.getModelInfo(element, "B")?.status === "Ready" && !!api.getBindingDiagnostics(element);
        }, host);
        const result = { version: browser.version() };
        result.capture = await captured(page);
        result.keyboard = await keyboard(page);
        result.relativePair = await relativePair(page);
        result.delayed = await reject(page);
        result.orbit = await orbit(page);
        await page.reload({ waitUntil: "domcontentloaded" });
        await page.waitForSelector("#binding-status[data-ready='true']");
        result.pointers = await pointerSeries(page);
        if (output) {
            await page.screenshot({ path: path.join(output, "controls.png"), fullPage: true });
        }
        result.noWebGl = await fallback();
        result.missingAsset = await fallback(true);
        assert.deepEqual(errors, []);
        console.log(JSON.stringify(result, null, 2));
    } finally {
        await browser.close();
    }
}

run().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
