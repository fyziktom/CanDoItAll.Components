const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const skinnedFixture = require("./skinned-fixture.cjs");

async function exercise() {
    const api = window.CanDoItAll.webglScene;
    const sample = document.querySelector(".binding-stage [data-testid='webgl-scene-host']");
    const scene = api.exportScene(sample);
    const asset = scene.assetCatalog.assets.find(a => a.id === "assembly");
    const object = assetId => ({ ...scene.objects[0], assetId, position: { x: 0, y: 0, z: 0 } });
    scene.objects = [object("old")];
    for (const id of ["old", "middle", "latest", "removed", "missing", "broken", "recovered", "abandoned", "skin"]) {
        scene.assetCatalog.assets.push({ ...asset, id, uri: asset.uri + "?probe=" + id });
    }
    const host = document.createElement("div");
    host.style.cssText = "position:fixed;top:0;left:0;width:320px;height:240px";
    document.body.append(host);
    const events = [];
    const model = () => api.getModelInfo(host, "A");
    const stats = () => api.getBindingDiagnostics(host);
    const snapshot = () => api.getProofSnapshot(host);
    const diagnostics = () => api.getDiagnostics(host);
    const check = (value, message) => {
        if (!value) throw new Error(message);
    };
    const until = async (ok, message) => {
        const limit = performance.now() + 5000;
        while (!ok()) {
            if (performance.now() > limit) throw new Error(message + " " + JSON.stringify(events.slice(-5)));
            await new Promise(resolve => setTimeout(resolve, 10));
        }
    };
    const create = (assetId, objects = [object(assetId)]) => {
        const sink = {
            async invokeMethodAsync(name, data) {
                if (name === "OnBindingChanged") events.push(data);
            }
        };
        const options = { assetQualityProfile: "model-high", autoFitOnCreate: false, showLabels: false, showDiagnosticsPanel: false };
        check(api.create(host, sink, { ...scene, objects }, options), "Create failed");
        const configured = api.setBindings(host, { revision: 1, picks: [{ objectId: "A", policy: "Mesh" }] });
        check(configured.code === "Accepted", JSON.stringify(configured));
    };
    const dispose = () => {
        api.dispose(host);
        check(!host.childElementCount && !stats() && !snapshot() && !model(), "Disposed host still active");
    };
    const patch = change => {
        const result = api.applyPatchDetailed(host, { sceneId: scene.sceneId, ...change });
        check(result.success, JSON.stringify(result));
    };
    const swap = assetId => patch({ objectPatches: [{ objectId: "A", assetId }] });
    const ready = async () => {
        await until(() => model().status === "Ready", "Load stalled");
        const result = await api.waitForRuntimeIdle(host, { timeoutMs: 3000, policyMode: "visualStrict" });
        check(result.success, JSON.stringify(result.blockers));
        const proof = snapshot();
        check(model().nodes.length === 13 && proof.modelInstanceCount === 1 && !proof.fallbackObjectCount, "Current model");
    };
    const callbacks = kind => events.filter(e => e.kind === kind);
    const noHit = () => check(!api.hitTest(host, 160, 120), "Detailed hit invented for fallback");
    const report = {};
    try {
        create("skin", [-2, 2].map((x, i) => ({ ...object("skin"), id: i ? "B" : "A", position: { x, y: 0, z: 0 } })));
        await window.completeLoad("skin");
        await until(() => model().status === "Ready" && api.getModelInfo(host, "B").status === "Ready", "Skinned clones");
        const slots = model().nodes.find(n => n.index === 3).materialSlotCounts;
        check(slots.length === 2 && slots.every(size => size === 1) && snapshot().assetCacheHitCount === 1, "Shared skin");
        const run = (...operations) => {
            const { epoch, generation } = model().identity;
            const result = api.applyBindingBatch(host, {
                requestId: crypto.randomUUID(), epoch, revision: 1, generations: { A: generation }, operations
            });
            check(result.success, JSON.stringify(result));
        };
        const clip = (action, extra) => ({ clip: { objectId: "A", action, ...extra } });
        const material = { primitive: 1, color: "#000000", emissive: "#ff0000" };
        run({ node: { target: { objectId: "A", index: 3 }, material } }, clip("Play", { index: 0 }));
        run(clip("Pause"));
        run(clip("Seek", { seconds: 0.5 }));
        const skinIdle = await api.waitForRuntimeIdle(host, { timeoutMs: 3000, policyMode: "visualStrict" });
        const bone = id => api.getModelInfo(host, id).nodes.find(n => n.index === 13).current.position.x;
        check(skinIdle.success && bone("A") === 0.5 && bone("B") === 0, "Skinned instance isolation");
        report.skin = { slots, bones: [bone("A"), bone("B")] };
        dispose();
        events.length = 0;
        create("old");
        const initial = model().identity;
        noHit();
        swap("middle");
        swap("latest");
        swap("middle");
        swap("latest");
        await window.completeLoad("latest");
        await ready();
        const active = model().identity;
        check(active.generation >= initial.generation + 4 && active.epoch === initial.epoch, "Generation did not change");
        check(stats().staleCompletions === 1 && snapshot().assetCacheHitCount === 2, "Shared pending A/B/A loads");
        const applied = events.length;
        await window.completeLoad("old");
        await window.completeLoad("middle");
        await until(() => stats().staleCompletions === 4, "Stale completion count");
        await ready();
        check(events.length === applied && callbacks("Ready").length === 1, "Stale callbacks");
        check(model().identity.generation === active.generation && !diagnostics().failedAssetUris.length, "Stale asset active");
        check(snapshot().assetCacheEntryCount === 2 && snapshot().loadedAssetCount === 1, "Cache damage");
        const hits = snapshot().assetCacheHitCount;
        swap("latest");
        await ready();
        check(snapshot().assetCacheHitCount > hits, "Live template missing");
        report.race = { stale: stats().staleCompletions, cache: snapshot().assetCacheEntryCount, hits: snapshot().assetCacheHitCount };
        swap("removed");
        await window.waitForLoad("removed");
        patch({ removeObjectIds: ["A"] });
        const before = events.length;
        await window.completeLoad("removed");
        await until(() => stats().staleCompletions === 5, "Removal completion");
        check(events.length === before && model().status === "UnknownObject", "Late result after removal");
        check(!snapshot().modelInstanceCount && !snapshot().fallbackObjectCount, "Removal leaked instance");
        const removed = await api.waitForRuntimeIdle(host, { timeoutMs: 800, policyMode: "visualStrict" });
        check(removed.success, "Removal blocked idle " + JSON.stringify(removed.blockers));
        noHit();
        const failures = callbacks("Failed").length;
        patch({ addObjects: [object("missing")] });
        for (const [index, id] of ["missing", "broken"].entries()) {
            if (index) swap(id);
            await window.completeLoad(id);
            await until(() => model().status === "SourceFailed", id);
            const errors = callbacks("Failed").slice(failures);
            check(errors.length === index + 1 && errors.at(-1).code === "SourceFailed", JSON.stringify(errors));
            check(snapshot().fallbackObjectCount === 1 && !model().nodes.length, "Failed fallback");
            noHit();
        }
        swap("recovered");
        await window.completeLoad("recovered");
        await ready();
        check(callbacks("Ready").at(-1).identity.generation === model().identity.generation, "Stale recovery");
        report.failureRecovery = { failed: callbacks("Failed").slice(failures).map(e => e.code), nodes: model().nodes.length };
        swap("abandoned");
        await window.waitForLoad("abandoned");
        dispose();
        const closed = events.length;
        await window.completeLoad("abandoned");
        const epochs = new Set();
        let cycles = 0;
        for (; cycles < 20; cycles++) {
            create("assembly");
            await ready();
            const { epoch, generation } = model().identity;
            epochs.add(epoch);
            const surface = {
                id: "pixels", source: "Pixels", width: 2, height: 2,
                destinations: [{ channel: "Map", target: { node: { objectId: "A", index: 4 } } }]
            };
            check(api.setBindings(host, { revision: 2, surfaces: [surface] }).success, "Cycle surface");
            const { identity } = stats().surfaces.surfaces[0];
            const frame = { id: surface.id, width: 2, height: 2, identity: { ...identity, sequence: identity.sequence + 1 } };
            check(api.writeSurface(host, frame, new Uint8Array(16).fill(255)).success, "Cycle pixels");
            await ready();
            const result = api.applyBindingBatch(host, {
                requestId: crypto.randomUUID(), epoch, revision: 2, generations: { A: generation },
                operations: [{ clip: { objectId: "A", action: "Play", index: 0, loop: true } }]
            });
            check(result.success && stats().activeClips === 1 && stats().surfaces.activeBytes > 0, JSON.stringify({ result, stats: stats() }));
            api.stopRuntimeActivity(host, "test");
            check(api.setBindings(host, { revision: 3 }).success, "Cycle clear");
            await ready();
            const end = stats();
            const leases = end.surfaces;
            check(end.createdMixers === 1 && end.releasedMixers === 1 && !end.activeClips && !end.activeCaptures &&
                !end.pendingAcknowledgements && !leases.pendingUploads && !leases.activeBytes &&
                leases.texturesCreated === leases.texturesReleased, "Cycle leaks " + JSON.stringify(end));
            dispose();
        }
        check(epochs.size === cycles && events.slice(closed).every(event => epochs.has(event.identity.epoch)), "Post-disposal callback");
        report.lifecycle = { cycles, epochs: epochs.size, liveMixers: 0, activeBytes: 0 };
        return report;
    } finally {
        api.dispose(host);
        host.remove();
    }
}

async function main() {
    const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] });
    try {
        const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
        const errors = [];
        const warnings = [];
        const requests = new Map();
        const bytes = fs.readFileSync(path.resolve(__dirname, "../../samples/CanDoItAll.Components.WebGlSandbox/wwwroot/geometry/assembly.glb"));
        await page.route(url => url.searchParams.has("probe"), route => {
            requests.set(new URL(route.request().url()).searchParams.get("probe"), route);
        });
        const waitForLoad = async id => {
            const limit = Date.now() + 5000;
            while (!requests.has(id)) {
                if (Date.now() > limit) throw new Error("Missing request " + id);
                await new Promise(resolve => setTimeout(resolve, 10));
            }
        };
        await page.exposeFunction("waitForLoad", waitForLoad);
        await page.exposeFunction("completeLoad", async id => {
            await waitForLoad(id);
            const route = requests.get(id);
            requests.delete(id);
            await route.fulfill({
                status: id === "missing" ? 404 : 200,
                contentType: "model/gltf-binary",
                body: ["middle", "broken"].includes(id) ? Buffer.from("invalid") : id === "skin" ? skinnedFixture(bytes) : bytes
            });
        });
        page.on("pageerror", error => errors.push(error.message));
        page.on("console", msg => {
            if (msg.type() === "error" && !msg.location().url.endsWith("?probe=missing")) errors.push(msg.text());
            if (msg.type() === "warning" && /Too many active WebGL contexts/i.test(msg.text())) warnings.push(msg.text());
        });
        await page.goto(new URL("/bindings", process.argv[2]).href);
        await page.locator('#binding-status[data-ready="true"]').waitFor({ timeout: 30000 });
        const result = await page.evaluate(exercise);
        assert.deepEqual(errors, []);
        assert.equal(requests.size, 0);
        if (warnings.length) throw new Error(warnings[0]);
        console.log(JSON.stringify({ browser: browser.version(), ...result, contextWarnings: warnings.length }, null, 2));
    } finally {
        await browser.close();
    }
}

main().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
