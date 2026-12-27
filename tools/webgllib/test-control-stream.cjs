const assert = require("node:assert/strict");
const { chromium } = require("playwright");

const route = process.argv[2];
const host = "[data-testid='webgl-scene-host']";

async function begin(page, index, x, y, z) {
    const point = await page.locator(host).evaluate((element, coords) => {
        const api = window.CanDoItAll.webglScene;
        const canvas = element.querySelector("canvas");
        const box = canvas.getBoundingClientRect();
        const scale = box.height / (2 * Math.tan(Math.PI * 21 / 180) * (7 - coords.z));
        const localX = box.width / 2 + (coords.x - 2) * scale;
        const localY = box.height / 2 - coords.y * scale;
        const hit = api.hitTest(element, localX, localY);
        window.addEventListener("pointerdown", e => {
            canvas.dataset.probePointer = String(e.pointerId);
        }, { once: true, capture: true });
        return { node: hit?.target.index, x: box.left + localX, y: box.top + localY, scale };
    }, { x, y, z });
    assert.equal(point.node, index);
    await page.mouse.move(point.x, point.y);
    await page.mouse.down();
    return point;
}

async function stream(page) {
    const point = await begin(page, 12, -0.4, 1, -0.115);
    const metrics = await page.locator(host).evaluate(async (element, point) => {
        const api = window.CanDoItAll.webglScene;
        const canvas = element.querySelector("canvas");
        const pointerId = Number(canvas.dataset.probePointer);
        if (!canvas.hasPointerCapture(pointerId)) {
            throw new Error("Slider failed to capture native pointer");
        }
        const before = api.getBindingDiagnostics(element);
        const frame = before.surfaces.surfaces[0];
        const pixels = new Uint8Array(frame.width * frame.height * 4).fill(255);
        const beginFrame = api.getDiagnostics(element).renderCount;
        const start = performance.now();
        let lastFrame = beginFrame;
        let lastTime = start;
        let sent = 0;
        const gaps = [];
        const cost = [];
        const outcomes = {};
        const count = 1200;
        const duration = 5000;
        while (sent < count) {
            await new Promise(resolve => setTimeout(resolve, 4));
            const now = performance.now();
            if (now - start > duration * 2) {
                throw new Error("Pointer stream exceeded its deadline");
            }
            const current = api.getDiagnostics(element).renderCount;
            if (lastFrame !== current) {
                gaps.push(now - lastTime);
                lastTime = now;
                lastFrame = current;
            }
            const due = Math.min(count, Math.floor((now - start) * count / duration));
            while (sent < due) {
                sent++;
                const beforeEvent = performance.now();
                canvas.dispatchEvent(new PointerEvent("pointermove", {
                    bubbles: true, cancelable: true, pointerId, pointerType: "mouse", buttons: 1, isPrimary: true,
                    clientX: point.x + point.scale * (1 - Math.cos(sent * 9 * Math.PI / count)) * 0.25, clientY: point.y
                }));
                cost.push(performance.now() - beforeEvent);
                frame.identity.sequence++;
                pixels[0] = sent % 256;
                const result = api.writeSurface(element, frame, pixels);
                outcomes[result.code] = (outcomes[result.code] ?? 0) + 1;
            }
        }
        const after = api.getBindingDiagnostics(element);
        function summary(values) {
            values.sort((a, b) => a - b);
            return {
                samples: values.length,
                median: values[Math.floor(values.length / 2)],
                p95: values[Math.floor(values.length * 0.95)]
            };
        }
        return {
            actualMs: performance.now() - start, sent, outcomes, pointerDispatchMs: summary(cost),
            observedRenderIntervalMs: summary(gaps), frames: api.getDiagnostics(element).renderCount - beginFrame,
            coalesced: after.coalescedMoves - before.coalescedMoves, queuePeak: after.queuePeak,
            acceptedBytes: after.surfaces.acceptedBytes - before.surfaces.acceptedBytes,
            droppedFrames: after.surfaces.droppedFrames - before.surfaces.droppedFrames,
            peakPendingUploads: after.surfaces.peakPendingUploads, finalSequence: frame.identity.sequence
        };
    }, point);
    await page.mouse.move(point.x + point.scale * 0.5, point.y);
    await page.mouse.up();
    await page.waitForSelector("li[data-event='LinearSlider:End']", { state: "attached" });
    await page.waitForFunction(selector => {
        const element = document.querySelector(selector);
        const api = window.CanDoItAll.webglScene;
        const stats = api.getBindingDiagnostics(element);
        return !stats.pendingAcknowledgements && !stats.activeCaptures && !stats.surfaces.pendingUploads;
    }, host);
    const result = await page.locator(host).evaluate(async element => {
        const api = window.CanDoItAll.webglScene;
        const status = document.querySelector("#binding-status");
        const idle = await api.waitForRuntimeIdle(element, { policyMode: "visualStrict", timeoutMs: 3000 });
        const frames = api.getDiagnostics(element).renderCount;
        await new Promise(resolve => setTimeout(resolve, 300));
        const stats = api.getBindingDiagnostics(element);
        return {
            commands: Number(status.dataset.controlChanges),
            moves: Number(status.dataset.pointerMoves),
            presentedSequence: stats.surfaces.surfaces[0].presentedSequence,
            idle: idle.success, idleFrames: api.getDiagnostics(element).renderCount - frames,
            slider: document.querySelector("[data-control='LinearSlider']").getAttribute("aria-valuetext")
        };
    });
    assert.equal(metrics.sent, 1200);
    assert.equal(metrics.outcomes.Accepted, 1200);
    assert.equal(metrics.acceptedBytes, 1200 * 16 * 16 * 4);
    assert.equal(metrics.peakPendingUploads, 1);
    assert.ok(metrics.queuePeak <= 64 && metrics.coalesced > 0 && metrics.droppedFrames > 0);
    assert.equal(result.presentedSequence, metrics.finalSequence);
    assert.ok(result.idle && !result.idleFrames);
    assert.equal(Number(result.slider.replace(",", ".")), 0.4);
    assert.ok(result.commands > 0 && result.commands <= 101);
    assert.equal(result.moves, result.commands);
    return { ...metrics, ...result };
}

async function context(page) {
    await page.getByRole("button", { name: "Play clip" }).click();
    await page.waitForFunction(selector =>
        window.CanDoItAll.webglScene.getBindingDiagnostics(document.querySelector(selector)).advancingClips === 1, host);
    await begin(page, 3, 0, -0.68, 0.07);
    const report = await page.locator(host).evaluate(async element => {
        const api = window.CanDoItAll.webglScene;
        const canvas = element.querySelector("canvas");
        const gl = canvas.getContext("webgl2");
        const extension = gl.getExtension("WEBGL_lose_context");
        if (!extension) {
            throw new Error("WEBGL_lose_context unavailable");
        }
        function transition(type) {
            return new Promise((resolve, reject) => {
                const timeout = setTimeout(() => reject(new Error(type + " timeout")), 3000);
                canvas.addEventListener(type, () => {
                    clearTimeout(timeout);
                    resolve();
                }, { once: true });
            });
        }
        function status() {
            const stats = api.getBindingDiagnostics(element);
            return {
                active: stats.activeCaptures, clips: stats.advancingClips, pending: stats.pendingAcknowledgements,
                textures: stats.surfaces.texturesCreated - stats.surfaces.texturesReleased,
                mixers: stats.createdMixers - stats.releasedMixers, contextLost: gl.isContextLost(),
                held: canvas.hasPointerCapture(Number(canvas.dataset.probePointer))
            };
        }
        const before = status();
        const lost = transition("webglcontextlost");
        extension.loseContext();
        await lost;
        const during = status();
        await new Promise(resolve => setTimeout(resolve, 100));
        const restored = transition("webglcontextrestored");
        extension.restoreContext();
        await restored;
        const idle = await api.waitForRuntimeIdle(element, { policyMode: "visualStrict", timeoutMs: 3000 });
        return { before, during, after: status(), idle: idle.success };
    });
    await page.mouse.up();
    await page.waitForSelector("li[data-event='MomentaryButton:Cancel']", { state: "attached" });
    assert.equal(await page.locator("li[data-event='Pointer:Cancel']").count(), 1);
    assert.equal(await page.locator("li[data-event='MomentaryButton:Cancel']").count(), 1);
    assert.equal(report.before.active, 1);
    assert.equal(report.before.clips, 1);
    assert.ok(report.before.held && report.during.contextLost && !report.after.contextLost);
    for (const check of [report.during, report.after]) {
        assert.equal(check.active + check.clips + check.pending + check.mixers, 0);
        assert.equal(check.held, false);
    }
    assert.equal(report.after.textures, 1);
    assert.ok(report.idle);
    return report;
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
        await page.goto(route, { waitUntil: "domcontentloaded" });
        await page.waitForSelector("#binding-status[data-ready='true']");
        await page.waitForSelector("li[data-event='Pixels:Accepted']", { state: "attached" });
        const environment = await page.locator(host).evaluate(element => {
            const gl = element.querySelector("canvas").getContext("webgl2");
            const info = gl.getExtension("WEBGL_debug_renderer_info");
            const renderer = gl.getParameter(info?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER);
            return { renderer, dpr: devicePixelRatio, viewport: [innerWidth, innerHeight], platform: navigator.platform };
        });
        const data = { version: browser.version(), environment, stream: await stream(page), loss: await context(page), errors };
        console.log(JSON.stringify(data, null, 2));
        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
    }
}

run().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
