const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const url = process.argv[2] ?? "http://127.0.0.1:5219/bindings";

async function verify(browser, deviceScaleFactor) {
    const page = await browser.newPage({ deviceScaleFactor, viewport: { width: 1600, height: 960 } });
    const failures = [];
    page.on("pageerror", e => failures.push(e.message));
    page.on("response", response => {
        if (response.status() >= 400) failures.push(response.url());
    });
    page.on("console", event => {
        if (event.type() === "error") failures.push(event.text());
    });
    try {
        await page.goto(url);
        await page.waitForSelector("#binding-status[data-ready=true]");
        const proof = await page.evaluate(async () => {
            const api = window.CanDoItAll.webglScene;
            const host = document.querySelector("[data-testid=webgl-scene-host]");
            const canvas = host.querySelector("canvas");
            const expect = (ok, name) => {
                if (!ok) throw Error("Failed " + name);
            };
            const near = (x, y) => Math.abs(x - y) < 1e-5;
            const info = id => api.getModelInfo(host, id);
            const a = info("A");
            const b = info("B");
            expect(a.nodes.length === 13 && b.nodes.length === 13 && a.identity.generation !== b.identity.generation, "instances");
            expect(a.nodes.find(n => n.index === 11).name === null, "unnamed");
            expect(a.nodes.filter(n => n.name === "Marker").length === 2, "original names");
            expect(a.nodes.find(n => n.index === 2).path === "/0/1/2", "child path");
            expect(a.clips[0].duration === 1 && a.clips[0].channels[0].index === 9, "clips");
            const diag = api.getDiagnostics(host);
            expect(diag.assetCacheEntryCount === 2 && diag.assetCacheHitCount === 1 &&
                !diag.fallbackObjectCount && !diag.failedAssetUris.length, "shared cache");
            const target = index => ({ objectId: "A", index });
            const cast = (x, y, z = 0) => {
                const rect = canvas.getBoundingClientRect();
                const ratio = rect.height / (2 * (7 - z) * Math.tan(21 * Math.PI / 180));
                return api.hitTest(host, rect.width / 2 + (x - 2) * ratio, rect.height / 2 - y * ratio);
            };
            const tile = cast(.7, .52, .05);
            expect(tile.leaf.index === 4 && near(tile.point.x, -1.3) && near(tile.point.y, .52) &&
                near(tile.point.z, .05) && near(tile.uv.x, .25) && near(tile.uv.y, .25) &&
                near(tile.localPoint.x, -.25) && near(tile.localPoint.y, .25) && near(tile.normal.z, 1) &&
                near(tile.distance, Math.hypot(1.3, .52, 6.95)), "front face");
            expect(near(cast(1.3, .12, .05).uv.x, .75) && !cast(0, 0), "gap");
            expect(cast(5, .32, .05).objectId === "B", "clone");
            const same = api.exportScene(host);
            const second = document.createElement("div");
            second.className = "wgl-scene-host";
            second.style.cssText = "position:absolute;left:42px;top:1250px;width:670px;height:440px";
            document.body.appendChild(second);
            const hover = [];
            const recipient = {
                async invokeMethodAsync(name, data) {
                    if (name === "OnPointerChanged") hover.push([data.phase, data.hit.leaf.index]);
                }
            };
            const draw = () => new Promise(resolve => requestAnimationFrame(resolve));
            try {
                expect(api.create(second, recipient, structuredClone(same), { autoFitOnCreate: false, assetQualityProfile: "model-high" }), "second view");
                const active = api.setBindings(second, { revision: 1, notifyNodeHover: true,
                    picks: [{ objectId: "A", policy: "Mesh" }], inspection: {
                        near: .01, far: 4000, minDistance: .1, maxDistance: 160, minPolarAngle: 0,
                        maxPolarAngle: Math.PI, minZoom: .01, maxZoom: 1000
                    } }, true);
                expect(active.success && active.identity.epoch !== a.identity.epoch, "second epoch");
                const ready = await api.waitForRuntimeIdle(second, { policyMode: "visualStrict", timeoutMs: 5000 });
                expect(ready.success, "second loaded");
                second.scrollIntoView();
                second.style.width = "715.25px";
                await draw();
                await draw();
                const other = second.querySelector("canvas");
                const rect = other.getBoundingClientRect();
                expect(rect.left > 0 && scrollY > 0 && rect.width > 700, "offset");
                for (const [x, y, z, index] of [[1, .32, .05, 4], [-.6, 0, .08, 2]]) {
                    const ratio = rect.height / (2 * (7 - z) * Math.tan(21 * Math.PI / 180));
                    const pos = [rect.width / 2 + (x - 2) * ratio, rect.height / 2 - y * ratio];
                    expect(api.hitTest(second, ...pos)?.leaf.index === index, "resized " + JSON.stringify([index, api.hitTest(second, ...pos), rect, api.exportScene(second).camera, api.getModelInfo(second,"A").status]));
                    other.dispatchEvent(new PointerEvent("pointermove", {
                        clientX: rect.left + pos[0], clientY: rect.top + pos[1], pointerId: 1, bubbles: true
                    }));
                    await draw();
                }
                expect(JSON.stringify(hover) === '[["Enter",4],["Leave",4],["Enter",2]]', "hover " + JSON.stringify(hover));
                expect(api.getBindingDiagnostics(host).identity.epoch === a.identity.epoch, "isolated");
                second.style.display = "none";
                expect(api.hitTest(second, 0, 0) === null && cast(.7, .52, .05).leaf.index === 4, "zero size");
            } finally {
                api.dispose(second);
                second.remove();
                window.scrollTo(0, 0);
            }
            const rebuilds = diag.fullSceneRebuildCount;
            const mesh = { objectId: "A", policy: "Mesh" };
            const config = (revision, pick, extra) => api.setBindings(host, {
                revision, inspection: { near: .01, far: 4000, minDistance: .1, maxDistance: 160,
                    minPolarAngle: 0, maxPolarAngle: Math.PI, minZoom: .01, maxZoom: 1000 }, picks: [pick, { objectId: "B", policy: "None" }, { objectId: "C", policy: pick.policy === "CustomColliders" ? "None" : "BoundingBox" }], ...extra
            });
            const hidden = { nodes: [{ target: target(4), visible: false }] };
            expect(config(2, mesh, hidden).success && cast(.7, .52, -.17).leaf.index === 10, "behind");
            expect(config(2, mesh, hidden).code === "Unchanged" && config(2, mesh).code === "Conflict" &&
                config(1, mesh).code === "StaleRevision" && cast(.7, .52, -.17).leaf.index === 10, "revisions");
            const named = { objectId: "A", policy: "NamedNodes", targets: [{ objectId: "A", name: "Pivot" }] };
            expect(config(3, named).success && !cast(5, .32, .05), "disabled");
            const arm = cast(-.6, 0, .08);
            expect(arm.target.index === 1 && arm.leaf.index === 2 && near(arm.localPoint.x, .4), "ancestor");
            expect(config(4, { ...named, targets: [{ objectId: "A", name: "Marker" }] }).code === "AmbiguousNode", "duplicates");
            expect(config(4, { ...named, targets: [target(20)] }).code === "MissingNode", "missing");
            expect(config(4, { ...named, targets: [target(10)], blockOccluded: true }).success && !cast(1, .32), "occlusion");
            const collider = definition => ({ objectId: "A", policy: "CustomColliders",
                colliders: [{ target: target(7), ...definition }] });
            expect(cast(2, -1).objectId === "C", "broad");
            expect(config(5, collider({ shape: "Sphere", radius: .3 })).success && cast(1.5, -.55, .15).target.index === 7, "sphere");
            expect(config(6, collider({ shape: "Box", size: { x: .4, y: .4, z: .4 } })).success &&
                near(cast(1.5, -.55, .35).normal.z, 1), "box");
            expect(config(7, collider({ shape: "Mesh", proxy: target(4) }), hidden).success && cast(1, .32).target.index === 7, "invisible proxy");
            const moved = { nodes: [{ target: target(3), position: { x: 1, y: -1.3, z: 0 } }] };
            expect(config(8, mesh, moved).success && cast(1, -1.3, .07).target.index === 3, "outside helper");
            const angle = .35;
            const transform = { target: target(4), rotation: { x: 0, y: Math.sin(angle/2), z: 0, w: Math.cos(angle/2) },
                scale: { x: -1, y: .5, z: .2 } };
            expect(config(9, mesh, { nodes: [transform] }).success, "mirror");
            const normal = cast(1 + .1 * Math.sin(angle), .32, .1 * Math.cos(angle)).normal;
            expect(near(normal.x, Math.sin(angle)) && near(normal.z, Math.cos(angle)), "outward normal");
            expect(api.getDiagnostics(host).fullSceneRebuildCount === rebuilds, "rebuild count");
            const inspection = { near: .02, far: 20, minDistance: .05, maxDistance: 2, minPolarAngle: 0,
                maxPolarAngle: Math.PI, minZoom: 20, maxZoom: 120 };
            expect(config(10, mesh, { inspection: { ...inspection, near: -1 } }).code === "InvalidValue", "invalid near");
            expect(config(10, mesh, { inspection }).success, "close range");
            for (const command of [() => api.focusObject(host, "A"), () => api.fitView(host), () => api.resetCamera(host)]) {
                command();
                expect(api.exportScene(host).camera.distance <= 2.00001, "camera distance");
            }
            same.camera.projectionMode = "orthographic";
            expect(api.importScene(host, same), "projection switch");
            await new Promise(resolve => requestAnimationFrame(resolve));
            expect(config(11, mesh, { inspection: { ...inspection, near: -2 } }).success, "ortho near");
            api.fitView(host);
            const camera = api.exportScene(host).camera;
            expect(camera.projectionMode === "orthographic" && camera.zoom <= 120 && camera.zoom >= 20 && near(camera.azimuth, 0), "ortho zoom");
            expect(api.setBindings(host, null).success && !api.getBindingDiagnostics(host), "null");
            return { dpr: devicePixelRatio, hover, tile, normal, camera, cacheHits: diag.assetCacheHitCount };
        });
        assert.deepEqual(failures, []);
        console.log(JSON.stringify(proof));
    } finally {
        await page.close();
    }
}

async function main() {
    const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] });
    try {
        for (const dpr of [1, 2]) await verify(browser, dpr);
    } finally {
        await browser.close();
    }
}
main().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
