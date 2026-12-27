const assert = require("node:assert/strict");
const { chromium } = require("playwright");

const route = process.argv[2];
const selector = "#legacy-scene";

async function mount(page) {
    const created = await page.evaluate(() => {
        const el = document.createElement("div");
        el.id = "legacy-scene";
        el.className = "wgl-scene-host";
        el.tabIndex = 0;
        Object.assign(el.style, {
            position: "fixed", zIndex: "10", width: "840px", height: "560px", top: "140px", left: "320px"
        });
        document.body.appendChild(el);
        const events = [];
        const recipient = {
            async invokeMethodAsync(name, payload) {
                if (events.length < 100) {
                    events.push({ name, payload: typeof payload === "string" ? JSON.parse(payload) : payload });
                    el.dataset.events = JSON.stringify(events);
                }
            }
        };
        const scene = {
            sceneId: "original",
            objects: [
                { id: "A", assetId: "box", isDraggable: true, position: { x: -1, y: 0, z: 0 } },
                { id: "B", assetId: "box", position: { x: 1, y: 0, z: 0 } }
            ],
            assetCatalog: { assets: [{ id: "box", format: "primitive", primitiveKind: "box" }] },
            camera: { target: { x: 0, y: 0.5, z: 0 }, azimuth: 0, polar: 1, distance: 7, fieldOfView: 42 },
            interaction: { allowMultiSelect: true, allowDragOnGroundPlane: true, fitViewOnCreate: false }
        };
        return window.CanDoItAll.webglScene.create(el, recipient, scene,
            { autoFitOnCreate: false, showDiagnosticsPanel: false, showLabels: false });
    });
    assert.ok(created);
    return page.locator(selector);
}

async function ready(host) {
    const idle = await host.evaluate(el => window.CanDoItAll.webglScene.waitForRuntimeIdle(
        el, { policyMode: "visualStrict", timeoutMs: 3000 }));
    assert.ok(idle.success, JSON.stringify(idle.blockers));
}

async function snapshot(host) {
    return host.evaluate(el => {
        const api = window.CanDoItAll.webglScene;
        const scene = api.exportScene(el);
        const events = JSON.parse(el.dataset.events);
        return {
            focused: document.activeElement === el,
            selected: scene.uiState.selection.selectedObjectIds,
            hover: scene.uiState.hoveredObjectId,
            camera: scene.camera,
            position: scene.objects[0].position,
            moves: events.filter(e => e.name === "OnObjectsMoved").map(e => e.payload.positions),
            counts: events.reduce((counts, e) => {
                counts[e.name] = (counts[e.name] ?? 0) + 1;
                return counts;
            }, {}),
            frame: api.getDiagnostics(el).renderCount,
            bindings: api.getBindingDiagnostics(el)
        };
    });
}

async function legacy(page, host) {
    await ready(host);
    const box = await host.locator("canvas").boundingBox();
    const shift = box.height / (14 * Math.tan(21 * Math.PI / 180));
    const left = box.x + box.width / 2 - shift;
    const right = box.x + box.width / 2 + shift;
    const y = box.y + box.height / 2;

    await page.mouse.move(right, y);
    await page.mouse.move(right + 1, y);
    const hovered = await snapshot(host);
    assert.equal(hovered.hover, "B");
    assert.equal(hovered.counts.OnSceneHoverChanged, 1);
    await page.mouse.click(right, y);
    const clicked = await snapshot(host);
    assert.ok(clicked.focused);
    assert.deepEqual(clicked.selected, ["B"]);
    await page.keyboard.down("Control");
    await page.mouse.click(left, y);
    await page.keyboard.up("Control");
    const modified = await snapshot(host);
    assert.deepEqual(modified.selected, ["B", "A"]);
    await page.mouse.dblclick(right, y);
    const focused = await snapshot(host);
    assert.equal(focused.camera.target.x, 1);
    await host.evaluate(el => window.CanDoItAll.webglScene.resetCamera(el));
    await ready(host);

    await page.mouse.move(left, y);
    await page.mouse.down();
    await page.mouse.move(left + 4, y);
    assert.deepEqual((await snapshot(host)).position, hovered.position);
    await page.mouse.move(left + 40, y);
    await page.mouse.up();
    const dragged = await snapshot(host);
    assert.notDeepEqual(dragged.position, hovered.position);
    assert.deepEqual(dragged.moves, [[{ objectId: "A", position: dragged.position }]]);

    const motion = await host.evaluate(async el => {
        const api = window.CanDoItAll.webglScene;
        const accepted = api.enqueueMotion(el, {
            objectId: "A", motionId: "finite", targetPosition: { x: -2, y: 0, z: 0 }, durationSeconds: 0.2
        });
        const drained = await api.waitForRuntimeIdle(el, { policyMode: "visualStrict", timeoutMs: 3000 });
        const target = api.exportScene(el).objects[0].position;
        const pending = api.enqueueMotion(el, {
            objectId: "A", motionId: "long", targetPosition: { x: -3, y: 0, z: 0 }, durationSeconds: 60
        });
        const stop = api.stopRuntimeActivity(el, "stop");
        return { accepted, drained: drained.success, target, pending, cleared: stop.metadata.clearedMotionCount };
    });
    assert.deepEqual(motion, {
        accepted: true, drained: true, target: { x: -2, y: 0, z: 0 }, pending: true, cleared: "1"
    });
    await ready(host);
    const stopped = await snapshot(host);
    assert.equal(stopped.bindings, null);
    assert.equal(stopped.counts.OnMotionCompleted, 1);
    for (const name of ["OnControlChanged", "OnPointerChanged", "OnBindingChanged", "OnRuntimeError"]) {
        assert.ok(!stopped.counts[name], name);
    }
    await page.waitForTimeout(300);
    assert.equal((await snapshot(host)).frame, stopped.frame);
    return { hover: hovered.hover, modified: modified.selected, focused: focused.camera.target, moved: dragged.position,
        motion, counts: stopped.counts, idleFrames: 0 };
}

async function sizes(host) {
    const reports = [];
    for (const kind of ["objects", "links"]) {
        for (const count of [99, 100, 101]) {
            const data = await host.evaluate(async (el, { kind, count }) => {
                const api = window.CanDoItAll.webglScene;
                const sceneId = `imported-${kind}-${count}`;
                const objects = [
                    { id: "A", assetId: "box", position: { x: 0, y: 0, z: 0 } },
                    { id: "B", assetId: "box", position: { x: 3, y: 0, z: 0 } }
                ];
                const links = [];
                if (kind === "objects") {
                    while (objects.length < count) {
                        const i = objects.length;
                        objects.push({ id: "node" + i, assetId: "box", position: { x: 5 + i, y: 0, z: 0 } });
                    }
                } else {
                    for (let i = 0; i < count; i++) {
                        links.push({ id: "link" + i, sourceObjectId: "A", targetObjectId: "B" });
                    }
                }
                const scene = {
                    sceneId, objects, links,
                    assetCatalog: { assets: [{ id: "box", format: "primitive", primitiveKind: "box" }] },
                    camera: { target: { x: 0, y: 0.5, z: 0 }, azimuth: 0, polar: 1, distance: 7, fieldOfView: 42 }
                };
                const imported = api.importScene(el, scene);
                const idle = async () => (await api.waitForRuntimeIdle(el, { policyMode: "visualStrict", timeoutMs: 3000 })).success;
                if (!imported || !await idle()) {
                    throw new Error("Import did not settle");
                }
                const canvas = el.querySelector("canvas");
                const rect = canvas.getBoundingClientRect();
                const pick = () => api.hitTest(el, rect.width / 2, rect.height / 2)?.objectId ?? null;
                const generation = () => api.getModelInfo(el, "A").identity.generation;
                const rebuilds = () => api.getDiagnostics(el).fullSceneRebuildCount;
                const snapshot = () => JSON.stringify(api.exportScene(el));
                const before = snapshot();
                const initial = { rebuilds: rebuilds(), generation: generation(), hit: pick() };
                const hidden = { revision: 1, picks: [{ objectId: "A", policy: "None" }] };
                const statuses = [api.setBindings(el, hidden).code, api.setBindings(el, hidden).code];
                const excluded = pick();
                statuses.push(api.setBindings(el, { revision: 1 }).code);
                statuses.push(api.setBindings(el, { revision: 2, picks: [{ objectId: "A", policy: "Mesh" }] }).code);
                statuses.push(api.setBindings(el, hidden).code);
                const restored = pick();
                statuses.push(api.setBindings(el, { revision: 3 }).code);
                statuses.push(api.setBindings(el, null).code);
                const settled = await idle();
                const final = api.exportScene(el);
                return {
                    kind, count, sceneId: final.sceneId, size: final[kind].length, statuses, excluded, restored,
                    originalHit: initial.hit, unchanged: snapshot() === before && generation() === initial.generation &&
                        canvas === el.querySelector("canvas"), rebuildDelta: rebuilds() - initial.rebuilds, settled
                };
            }, { kind, count });
            assert.equal(data.sceneId, `imported-${kind}-${count}`);
            assert.equal(data.size, count);
            assert.equal(data.originalHit, "A");
            assert.equal(data.excluded, null);
            assert.equal(data.restored, "A");
            assert.equal(data.rebuildDelta, 0);
            assert.ok(data.unchanged && data.settled);
            assert.deepEqual(data.statuses, ["Applied", "Unchanged", "Conflict", "Applied", "StaleRevision", "Applied", "Applied"]);
            reports.push(data);
        }
    }
    return reports;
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
        const host = await mount(page);
        try {
            const report = { version: browser.version(), legacy: await legacy(page, host), thresholds: await sizes(host) };
            assert.deepEqual(errors, []);
            console.log(JSON.stringify(report, null, 2));
        } finally {
            await host.evaluate(el => {
                window.CanDoItAll.webglScene.dispose(el);
                el.remove();
            });
        }
    } finally {
        await browser.close();
    }
}

run().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
