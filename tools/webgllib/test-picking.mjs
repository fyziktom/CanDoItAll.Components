import assert from "node:assert/strict";
import { test } from "node:test";
import "./scene-esm.mjs";

const runtime = new URL("../../src/CanDoItAll.Components.WebGlLib/wwwroot/js/runtime/scene/", import.meta.url);
const { THREE } = await import(new URL("02-webgl-scene-core.js", runtime));
const { compilePicks, hitTest } = await import(new URL("44-webgl-scene-picking.js", runtime));
const { getOrLoadTemplate, deleteCachedTemplate } = await import(new URL("21-webgl-scene-asset-cache.js", runtime));

function scene() {
    const camera = new THREE.PerspectiveCamera(60, 1, .1, 100);
    camera.position.z = 3;
    const state = {
        camera, raycaster: new THREE.Raycaster(), objectGroups: new Map(),
        renderer: { domElement: { getBoundingClientRect: () => ({ width: 100, height: 100 }) } },
        bindings: { revision: 1, precise: new Set() }
    };
    for (const id of ["B", "A"]) {
        const root = new THREE.Group();
        root.userData.generation = state.objectGroups.size + 1;
        const model = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial());
        model.geometry.deleteAttribute("uv");
        root.bindingSource = { model };
        root.add(model);
        state.objectGroups.set(id, root);
    }
    return state;
}

test("equal depth uses priority then ordinal ID, absent UV is null and hidden material is skipped", () => {
    const state = scene();
    const picks = ["B", "A"].map(objectId => ({ objectId, policy: "Mesh" }));
    state.bindings.picks = compilePicks(state, picks);
    const hit = hitTest(state, 50, 50);
    assert.equal(hit.objectId, "A");
    assert.equal(hit.uv, null);
    assert.equal(hit.distance, 3);
    picks[0].priority = 5;
    state.bindings.picks = compilePicks(state, picks);
    assert.equal(hitTest(state, 50, 50).objectId, "B");
    state.objectGroups.get("B").bindingSource.model.material.visible = false;
    assert.equal(hitTest(state, 50, 50).objectId, "A");
    state.objectGroups.get("A").visible = false;
    assert.equal(hitTest(state, 50, 50), null);
    assert.equal(hitTest(state, -1, 50), null);
    assert.throws(() => hitTest(state, Infinity, 0), { code: "InvalidValue" });
});

test("box collider with rotation and nonuniform scaling preserves world distance", () => {
    const state = scene();
    const model = state.objectGroups.get("B").bindingSource.model;
    model.scale.set(1.5, 2, .25);
    model.rotation.y = Math.PI / 6;
    const target = { objectId: "B", root: true };
    const collider = { target, shape: "Box", size: { x: 2, y: 2, z: 2 } };
    state.bindings.picks = compilePicks(state, [
        { objectId: "A", policy: "None" },
        { objectId: "B", policy: "CustomColliders", colliders: [collider] }
    ]);
    const hit = hitTest(state, 50, 50);
    assert.ok(Math.abs(hit.distance - (3 - .25 / Math.cos(Math.PI / 6))) < 1e-8);
    assert.ok(Math.abs(hit.normal.x - .5) < 1e-8);
    assert.equal(hit.uv, null);
    assert.equal(hit.leaf, null);
});

test("a rejected obsolete promise cannot evict a newer template under the same key", async () => {
    const state = { diagnostics: {} };
    const obsolete = Promise.withResolvers();
    const first = getOrLoadTemplate(state, "shared", () => obsolete.promise);
    deleteCachedTemplate(state, "shared");
    const current = getOrLoadTemplate(state, "shared", async () => ({}));
    obsolete.reject(new Error("old"));
    await assert.rejects(first, /old/);
    assert.equal(getOrLoadTemplate(state, "shared", () => assert.fail("unexpected reload")), current);
    assert.equal(state.diagnostics.assetCacheEntryCount, 1);
});
