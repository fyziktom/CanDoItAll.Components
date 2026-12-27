const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

async function exercise() {
    const host = document.querySelector(".binding-stage [data-testid='webgl-scene-host']");
    const api = window.CanDoItAll.webglScene;
    const snap = () => api.getProofSnapshot(host);
    const model = id => api.getModelInfo(host, id);
    const stats = () => api.getBindingDiagnostics(host);
    const idle = (policyMode = "visualStrict", timeoutMs = 5000) => api.waitForRuntimeIdle(host, { timeoutMs, policyMode });
    const check = (value, message) => {
        if (!value) {
            throw new Error(message);
        }
    };
    const near = (value, expected, tolerance = 0.0001) =>
        check(Math.abs(value - expected) < tolerance, "Expected " + expected + ", observed " + value);
    const ready = async () => {
        const result = await idle();
        if (!result.success) {
            check(snap(), "Scene disposed while waiting for idle");
            const { renderCount, metadata, activeMotionIds, objectPositions } = snap();
            throw new Error("Idle blocked by " + result.blockers + " " + JSON.stringify({ renderCount, metadata, activeMotionIds, objectPositions }));
        }
    };
    const xyz = (x, y = 0, z = 0) => ({ x, y, z });
    const current = (index, id = "A") => model(id).nodes.find(n => n.index === index).current;
    const ref = (index, objectId = "A") => index == null ? { root: true, objectId } : { objectId, index };
    const update = (index, change) => ({ node: { target: ref(index), ...change } });
    const attach = (child, parent, options) => ({ attachment: { child, parent, ...options } });
    const clip = (action, options) => ({ clip: { objectId: "A", action, ...options } });
    const id = () => crypto.randomUUID();
    const report = {};
    const images = [];
    const capture = async name => {
        await ready();
        const data = api.exportImageData(host);
        const image = new Image();
        image.src = "data:image/png;base64," + data;
        await image.decode();
        const canvas = document.createElement("canvas");
        canvas.width = image.width;
        canvas.height = image.height;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        ctx.drawImage(image, 0, 0);
        images.push([name, data]);
        return (x, y) => {
            const [u, v] = project(x, y);
            const pixel = ctx.getImageData(Math.round(u), Math.round(v), 1, 1);
            return Array.from(pixel.data);
        };
    };
    const project = (x, y, z = 0) => {
        const camera = api.exportScene(host).camera;
        const { width, height } = host.querySelector("canvas").getBoundingClientRect();
        near(camera.azimuth, 0);
        const cos = Math.cos(camera.polar);
        const sin = Math.sin(camera.polar);
        const depth = camera.distance - y * cos - z * sin;
        const scale = height / (2 * depth * Math.tan(camera.fieldOfView * Math.PI / 360));
        return [width / 2 + scale * x, height / 2 - scale * (y * sin - z * cos)];
    };
    const pick = (...point) => api.hitTest(host, ...project(...point));
    await ready();
    const start = snap();
    check(start.modelInstanceCount === 3 && start.fallbackObjectCount === 0 && start.missingAssetCount === 0, "All models required");
    check(start.assetCacheEntryCount === 2 && start.assetCacheHitCount >= 1, "Shared template expected");
    const ids = ["A", "B", "C"];
    const picks = ids.map(objectId => ({ objectId, policy: "Mesh" }));
    const inspection = { near: 0.01, far: 4000, minDistance: 0.1, maxDistance: 160, minPolarAngle: 0, maxPolarAngle: Math.PI, minZoom: 0.01, maxZoom: 1000 };
    const { epoch, revision: initial } = stats().identity;
    const revision = initial + 1;
    const desired = { revision, picks, inspection };
    check(api.setBindings(host, desired).success, "Restore free channels");
    check(api.setBindings(host, desired).code === "Unchanged", "Identical revision");
    check(api.setBindings(host, { ...desired, picks: [] }).code === "Conflict", "Conflicting revision");
    check(api.setBindings(host, { ...desired, revision: initial }).code === "StaleRevision", "Older revision");
    const generations = Object.fromEntries(ids.map(key => [key, model(key).identity.generation]));
    const request = (...operations) => ({ requestId: id(), epoch, revision, generations, operations });
    const batch = payload => api.applyBindingBatch(host, payload);
    const ok = (...operations) => {
        const result = batch(request(...operations));
        check(result.success, JSON.stringify(result));
        return result;
    };
    const reject = (code, ...operations) => {
        const result = batch(request(...operations));
        check(!result.success && result.code === code, JSON.stringify(result));
        return result;
    };
    const a = model("A");
    check(a.nodes.length === 13 && model("B").nodes.length === 13 && a.clips[0].duration === 1, "Metadata");
    check(a.nodes.filter(n => n.name === "Marker").length === 2 && a.nodes.find(n => n.index === 11).name == null, "Authored names");
    check(a.nodes.find(n => n.index === 2).path === "/0/1/2", "Authored hierarchy");
    reject("AmbiguousNode", { node: { target: { objectId: "A", name: "Marker" }, visible: false } });
    const old = request(update(5, { visible: false }));
    old.generations = { ...generations, A: generations.A + 1 };
    check(batch(old).code === "StaleGeneration", "Stale write");
    const before = await capture("initial");
    check(pick(-2.6, 0)?.leaf?.index === 2 && pick(-3.5, 0.87)?.leaf?.index === 5, "Rest picks");
    const turn = update(1, { space: "Rest", rotation: { ...xyz(0, 0, 1), w: 1 } });
    const tint = update(4, { material: { color: "#000000", emissive: "#ff0000", emissiveIntensity: 1 } });
    const hide = update(5, { visible: false });
    const rejected = reject("MissingNode", turn, hide, update(999, { visible: false }));
    check(rejected.operations[2].code === "MissingNode" && rejected.operations[0].code === "RolledBack", "Rejection index");
    check(pick(-2.6, 0)?.leaf?.index === 2 && pick(-3.5, 0.87)?.leaf?.index === 5, "Rejected mutation");
    const valid = request(turn, hide, tint);
    const frames = snap().renderCount;
    const accepted = batch(valid);
    check(accepted.success && batch(valid).identity.sequence === accepted.identity.sequence, "Exact retry");
    check(batch({ ...valid, operations: [hide] }).code === "Conflict", "Request conflict");
    const after = await capture("rotated");
    check(snap().renderCount === frames + 1, "Atomic draw count");
    check(pick(-3, 0.4)?.leaf?.index === 2 && !pick(-3.5, 0.87), "Moved arm and hidden marker");
    check(pick(0.5, 0.87)?.leaf?.index === 5, "Sibling still visible");
    const tile = (image, x) => image(x, 0.32);
    const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
    check(!same(tile(before, -1), tile(after, -1)) && same(tile(before, 3), tile(after, 3)), "Independent material pixels");
    report.node = { rejected: rejected.operations, left: [tile(before, -1), tile(after, -1)], right: tile(after, 3), renders: 1 };
    ok(turn);
    near(current(1).rotation.z, Math.SQRT1_2);
    ok(update(null, { reset: "Model" }));
    const reset = await capture("reset");
    check(same(tile(before, -1), tile(reset, -1)) && pick(-2.6, 0)?.leaf?.index === 2, "Complete reset");
    near(current(1).rotation.z, 0);
    near(current(1).rotation.w, 1);

    const c = ref(1, "C");
    const b = ref(null, "B");
    const mount = () => snap().objectPositions.C;
    ok(attach(c, ref(7)), attach(b, ref(null, "C")));
    const snapped = mount();
    near(snapped.x, -0.5);
    near(snapped.y, -0.35);
    near(snapped.z, 0.15);
    check(same(snapped, snap().objectPositions.B), "Three-object chain");
    reject("Cycle", attach(ref(null), b));
    reject("Conflict", attach(c, ref(9)));
    ok(attach(b, null, { restorePrior: true }));
    near(snap().objectPositions.B.x, 2);
    check(api.enqueueMotion(host, { objectId: "A", targetPosition: xyz(-1.5), durationSeconds: 0.2 }), "Parent motion");
    await ready();
    near(mount().x, 0);
    ok(attach(c));
    check(api.moveObject(host, "A", xyz(-2)), "Restore parent");
    await ready();
    near(mount().x, 0);
    ok(attach(c, ref(7), { keepWorld: true }));
    near(mount().x, 0);
    const offset = { position: xyz(0, 0.9, 0.2), scale: xyz(3, 3, 3) };
    ok(attach(c), attach(c, ref(9), { offset }), clip("Play", { name: "Slide", hold: true }));
    ok(clip("Pause"));
    ok(clip("Seek", { seconds: 0 }));
    const first = await capture("seek-0");
    ok(clip("Seek", { seconds: 0.5 }));
    const midpoint = await capture("seek-05");
    near(current(9).position.x, 0.5);
    near(current(9, "B").position.x, 0);
    near(mount().x, -1.5);
    near(mount().y, 1.345);
    check(!same(first(-2, 1), midpoint(-2, 1)), "Seek pixels");
    const insert = [first(-1.5, 1.38), midpoint(-1.5, 1.38)];
    check(!same(...insert), "Attached insert pixels");
    check(pick(-1.5, 1.38)?.objectId === "C", "Animated insert pick");
    report.attachment = { snapped, atMidpoint: mount(), pixels: [first(-2, 1), midpoint(-2, 1)], insert };
    reject("Conflict", update(9, { position: xyz(1) }));
    ok(clip("Speed", { speed: 2 }));
    ok(clip("Resume"));
    check(stats().finiteClips === 1, "Finite work");
    await ready();
    check(stats().advancingClips === 0 && stats().activeClips === 1, "Hold idle");
    near(mount().x, -2);
    ok(clip("Stop"));
    ok(clip("Play", { index: 0, loop: true }));
    const semantic = await idle("semanticOnly");
    const visual = await idle("visualStrict", 150);
    const drain = await idle("allowFinalRenderDrain", 150);
    check(semantic.idle && visual.timedOut && drain.timedOut && visual.blockers.includes("bindings:playback:1"), "Loop idle policy");
    api.stopRuntimeActivity(host, "test");
    await ready();
    check(stats().activeClips === 0 && stats().createdMixers === stats().releasedMixers, "Mixer cleanup");
    report.idle = { semanticIdle: semantic.idle, visual: visual.blockers, drain: drain.blockers, stopped: stats().releasedMixers };
    ok(clip("Play", { index: 0, loop: true }));
    ok(clip("Pause"));
    ok(clip("Seek", { seconds: 0.5 }));
    const last = mount();
    const remaining = { ...desired, revision: revision + 1, picks: picks.slice(1) };
    check(api.setBindings(host, remaining).success, "Release parent pick before removal");
    check(api.applyPatch(host, { sceneId: "bindings", removeObjectIds: ["A"] }), "Remove parent");
    await ready();
    check(same(last, mount()) && model("C").status === "Ready" && stats().activeClips === 0 && !stats().attachmentCount, "Survivor");
    check(api.setBindings(host, { revision: revision + 2 }).success, "Clear bindings");
    await ready();
    const finalFrames = snap().renderCount;
    await new Promise(resolve => setTimeout(resolve, 200));
    check(finalFrames === snap().renderCount, "Static idle");
    check(api.setBindings(host, { revision: revision + 3, attachments: [{ child: c, parent: ref(7, "B") }] }).success, "Declarative attach");
    check(!api.enqueueMotion(host, { objectId: "C", targetPosition: xyz(1) }), "Attached motion conflict");
    check(!api.moveObject(host, "C", xyz(1)), "Attached patch conflict");
    await ready();
    check(stats()?.attachmentCount === 1, "Rejected root command must preserve live view");
    check(api.setBindings(host, { revision: revision + 4 }).success, "Release attachment");
    await ready();
    check(!stats().attachmentCount && !stats().nodeOverrides && !stats().activeClips, "Final cleanup");
    check(stats().lastError == null || stats().lastError === "Conflict", "Unexpected binding failure " + stats().lastError);
    report.final = { frames: snap().renderCount, diagnostics: stats() };
    return { report, images };
}

async function main() {
    const target = new URL(process.argv[2]);
    if (!target.pathname.endsWith("/bindings")) {
        target.pathname = target.pathname.replace(/\/$/, "") + "/bindings";
    }
    const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] });
    try {
        const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
        const errors = [];
        page.on("pageerror", error => {
            errors.push(error.message);
            console.error(error.stack);
        });
        page.on("response", response => {
            if (response.status() >= 400) {
                errors.push(response.status() + " " + new URL(response.url()).pathname);
            }
        });
        const status = page.locator('#binding-status[data-ready="true"]');
        const click = text => page.getByRole("button", { name: text, exact: true }).click();
        const attached = count => page.waitForFunction(expected => {
            const host = document.querySelector(".binding-stage [data-testid='webgl-scene-host']");
            return window.CanDoItAll.webglScene.getBindingDiagnostics(host)?.attachmentCount === expected;
        }, count, { timeout: 5000 });
        await page.goto(target.href);
        await status.waitFor({ timeout: 30000 });
        await click("Attach");
        await attached(1);
        const snapped = await page.evaluate(() => {
            const host = document.querySelector(".binding-stage [data-testid='webgl-scene-host']");
            return window.CanDoItAll.webglScene.getProofSnapshot(host).objectPositions.C;
        });
        assert.deepEqual(snapped, { x: -2, y: 1.345, z: 0.046 });
        await click("Play clip");
        await page.locator('[data-event="ClipFinished"]').waitFor({ timeout: 15000 });
        await click("Detach");
        await attached(0);
        await click("Invalid node");
        await status.filter({ hasText: "MissingNode" }).waitFor({ timeout: 5000 });
        await click("Rotate and tint");
        await status.filter({ hasText: "Applied" }).waitFor({ timeout: 5000 });
        await page.reload();
        await status.waitFor({ timeout: 30000 });
        const { report, images } = await page.evaluate(exercise);
        const completed = page.locator('[data-event="ClipFinished"]');
        await completed.first().waitFor({ timeout: 5000 });
        assert.equal(await completed.count(), 1);
        await page.waitForFunction(() => document.querySelectorAll('[data-event="RuntimeError"]').length === 2, null, { timeout: 5000 });
        assert.equal(await page.locator('#binding-status').getAttribute('data-ready'), 'true');
        assert.deepEqual(errors, []);
        if (process.argv[3]) {
            const output = path.resolve(process.argv[3]);
            fs.mkdirSync(output, { recursive: true });
            for (const [key, data] of images) {
                fs.writeFileSync(path.join(output, key + ".png"), Buffer.from(data, "base64"));
            }
        }
        console.log(JSON.stringify({ browser: browser.version(), route: target.pathname, demoAttach: snapped, completed: 1, ...report }, null, 2));
    } finally {
        await browser.close();
    }
}

main().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
