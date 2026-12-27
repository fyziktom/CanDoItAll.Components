import "./scene-esm.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";

const { THREE } = await import("../../src/CanDoItAll.Components.WebGlLib/wwwroot/js/runtime/scene/02-webgl-scene-core.js");
const {
    prepareSurfaces, surfaceDiagnostics, writeSurface, flushSurfaces, disposeSurfaces, restoreSurfaces, stopSurfaces
} = await import("../../src/CanDoItAll.Components.WebGlLib/wwwroot/js/runtime/scene/80-webgl-scene-surfaces.js");

function fixture() {
    const renderer = {
        capabilities: { maxTextureSize: 4096 },
        getContext: () => ({ isContextLost: () => false })
    };
    const state = {
        renderer,
        scene: new THREE.Scene(),
        objectGroups: new Map(),
        requests: 0,
        events: [],
        bindings: { epoch: "view", revision: 1, emit: (...args) => state.events.push(args) },
        scheduleRender: () => state.requests++
    };
    for (const id of ["A", "B", "C"]) {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
        mesh.userData.generation = 1;
        mesh.bindingSource = { model: mesh };
        state.objectGroups.set(id, mesh);
        state.scene.add(mesh);
    }
    return state;
}

const destination = objectId => ({ target: { node: { root: true, objectId } }, channel: "Map" });
const descriptor = {
    id: "tile", source: "Pixels", width: 2, height: 2,
    destinations: [destination("A")]
};

function next(state) {
    const { id, identity, width, height } = surfaceDiagnostics(state).surfaces[0];
    identity.sequence++;
    return { id, identity, width, height };
}

test("S05 rejects oversized, truncated, stale and mismatched frames before upload", () => {
    const state = fixture();
    for (const width of [0, -1, 513, NaN, Infinity, 1.5]) {
        assert.throws(() => prepareSurfaces(state, [{ ...descriptor, width }]), { code: "CapacityExceeded" });
    }
    assert.throws(() => prepareSurfaces(state, [{ ...descriptor, byteLimit: 15 }]), { code: "CapacityExceeded" });
    prepareSurfaces(state, [descriptor])();
    const frame = next(state);
    const pixels = new Uint8Array(16).fill(40);
    assert.throws(() => writeSurface(state, frame, pixels.slice(1)), { code: "InvalidValue" });
    assert.throws(() => writeSurface(state, { ...frame, width: 4 }, pixels), { code: "InvalidValue" });
    assert.equal(state.requests, 0);
    writeSurface(state, frame, pixels);
    assert.throws(() => writeSurface(state, frame, pixels), { code: "StaleGeneration" });
    for (let i = 1; i <= 240; i++) {
        writeSurface(state, next(state), pixels.fill(i));
    }
    pixels.fill(0);
    assert.equal(state.requests, 1);
    flushSurfaces(state);
    const material = state.objectGroups.get("A").material;
    assert.equal(material.map.image.data[0], 240);
    const stats = surfaceDiagnostics(state);
    assert.equal(stats.acceptedBytes, 16 * 241);
    assert.equal(stats.droppedFrames, 240);
    assert.equal(stats.staleFrames, 1);
    assert.equal(stats.peakPendingUploads, 1);
    assert.equal(stats.pendingUploads, 0);
    assert.equal(stats.surfaces[0].presentedSequence, 241);
    const stale = next(state);
    prepareSurfaces(state, [{ ...descriptor, width: 1 }])();
    assert.throws(() => writeSurface(state, stale, pixels), { code: "StaleGeneration" });
    assert.equal(surfaceDiagnostics(state).texturesReleased, 1);
});

test("S06 releases the last destination once, preserving original maps, transforms and material program", () => {
    const state = fixture();
    const a = state.objectGroups.get("A").material;
    const b = state.objectGroups.get("B").material;
    const borrowed = new THREE.Texture();
    let freed = 0;
    borrowed.addEventListener("dispose", () => freed++);
    borrowed.offset.set(0.1, 0.2);
    borrowed.channel = 1;
    a.map = borrowed;
    a.normalMap = borrowed;
    b.emissiveMap = borrowed;
    const both = [destination("A"), { ...destination("B"), channel: "EmissiveMap" }];
    prepareSurfaces(state, [{ ...descriptor, destinations: both }])();
    writeSurface(state, next(state), new Uint8Array(16));
    flushSurfaces(state);
    const owned = a.map;
    let disposed = 0;
    owned.addEventListener("dispose", () => disposed++);
    assert.equal(owned, b.emissiveMap);
    assert.equal(owned.channel, 1);
    assert.equal(owned.matrix.elements[6], 0.1);
    const program = a.version;
    prepareSurfaces(state, [descriptor])();
    assert.equal(b.emissiveMap, borrowed);
    assert.equal(disposed, 0);
    writeSurface(state, next(state), new Uint8Array(16).fill(11));
    flushSurfaces(state);
    assert.equal(a.version, program);
    assert.equal(owned.image.data[0], 11);
    disposeSurfaces(state);
    disposeSurfaces(state);
    assert.equal(disposed, 1);
    assert.equal(freed, 0);
    assert.equal(a.map, borrowed);
    assert.equal(a.normalMap, borrowed);
    assert.equal(surfaceDiagnostics(state).activeBytes, 0);
});

test("L02 discards each lost GL geometry once within the affected view and preserves CPU data", () => {
    const state = fixture();
    const other = fixture();
    const geometry = state.objectGroups.get("A").geometry;
    const vertices = geometry.attributes.position.array;
    state.objectGroups.get("B").geometry = geometry;
    let released = 0;
    let foreign = 0;
    geometry.addEventListener("dispose", () => released++);
    other.objectGroups.get("A").geometry.addEventListener("dispose", () => foreign++);
    stopSurfaces(state);
    assert.equal(released, 0);
    let lost = true;
    state.renderer.getContext = () => ({ isContextLost: () => lost });
    stopSurfaces(state);
    stopSurfaces(state);
    assert.equal(released, 1);
    lost = false;
    restoreSurfaces(state);
    assert.equal(geometry.attributes.position.array, vertices);
    assert.equal(foreign, 0);
});

test("S04 rejects feedback and restores renderer, layers and attachments even on render failure", () => {
    const state = fixture();
    const offscreen = { ...descriptor, source: "RenderTarget", includedObjectIds: ["C"] };
    assert.throws(() => prepareSurfaces(state, [{ ...offscreen, includedObjectIds: ["A"] }]), { code: "Cycle" });
    const other = { ...descriptor, id: "other", destinations: [destination("C")] };
    assert.throws(() => prepareSurfaces(state, [offscreen, other]), { code: "Cycle" });
    const viewport = new THREE.Vector4(1, 2, 3, 4);
    const scissor = new THREE.Vector4(5, 6, 7, 8);
    let renders = 0;
    const renderer = Object.assign(state.renderer, {
        getRenderTarget: () => null, getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0,
        getViewport: v => v.copy(viewport), getScissor: v => v.copy(scissor), getScissorTest: () => true,
        setRenderTarget(target) { this.target = target; },
        setViewport(v) { this.viewport = v; },
        setScissor(v) { this.scissor = v; },
        setScissorTest(enabled) { this.test = enabled; },
        render() {
            renders++;
            if (!state.objectGroups.get("A").visible && state.objectGroups.get("C").visible) {
                this.excluded = true;
            }
            throw new Error("draw failed");
        }
    });
    prepareSurfaces(state, [offscreen])();
    flushSurfaces(state);
    assert.equal(renderer.target, null);
    assert.deepEqual(renderer.viewport, viewport);
    assert.deepEqual(renderer.scissor, scissor);
    assert.equal(renderer.test, true);
    assert.equal(renders, 1);
    assert.equal(renderer.excluded, true);
    assert.equal(state.objectGroups.get("A").visible, true);
    assert.equal(state.objectGroups.get("A").material.map, null);
    const stats = surfaceDiagnostics(state);
    assert.equal(stats.surfaces[0].code, "SourceFailed");
    assert.equal(stats.targetsCreated, 1);
    assert.equal(stats.targetsReleased, 1);
});

test("S06 transfers one destination between two retained sources without restoring its old map over the new one", () => {
    const state = fixture();
    const first = { ...descriptor, destinations: [destination("A")] };
    const second = { ...descriptor, id: "next", destinations: [destination("B"), destination("C")] };
    prepareSurfaces(state, [first, second])();
    for (const { id, identity } of surfaceDiagnostics(state).surfaces) {
        writeSurface(state, { id, identity: { ...identity, sequence: 1 }, width: 2, height: 2 }, new Uint8Array(16));
    }
    flushSurfaces(state);
    const map = id => state.objectGroups.get(id).material.map;
    assert.equal(map("B"), map("C"));
    prepareSurfaces(state, [
        { ...first, destinations: [destination("A"), destination("B")] },
        { ...second, destinations: [destination("C")] }
    ])();
    assert.equal(map("B"), map("A"));
    assert.notEqual(map("B"), map("C"));
    assert.equal(surfaceDiagnostics(state).texturesCreated, 2);
    disposeSurfaces(state);
    assert.equal(map("B"), null);
});

test("S05 stop invalidates queued bytes, restoration uses last uploaded data and removal revokes identity", () => {
    const state = fixture();
    prepareSurfaces(state, [descriptor])();
    writeSurface(state, next(state), new Uint8Array(16).fill(65));
    flushSurfaces(state);
    writeSurface(state, next(state), new Uint8Array(16).fill(128));
    stopSurfaces(state);
    restoreSurfaces(state);
    flushSurfaces(state);
    assert.equal(state.objectGroups.get("A").material.map.image.data[0], 65);
    assert.equal(surfaceDiagnostics(state).surfaces[0].presentedSequence, 1);
    assert.equal(surfaceDiagnostics(state).surfaces[0].code, "ReplayRequired");
    const frame = next(state);
    disposeSurfaces(state, "A");
    assert.throws(() => writeSurface(state, frame, new Uint8Array(16)), { code: "NotReady" });
    assert.equal(surfaceDiagnostics(state).activeBytes, 0);
});
