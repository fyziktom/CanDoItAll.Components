import "./scene-esm.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import skinnedFixture from "./skinned-fixture.cjs";

const wwwroot = "../../src/CanDoItAll.Components.WebGlLib/wwwroot/";
const scene = wwwroot + "js/runtime/scene/";
const { GLTFLoader } = await import(wwwroot + "vendor/GLTFLoader.js");
const { THREE, applyObjectTransform } = await import(scene + "02-webgl-scene-core.js");
const { buildModelInstance } = await import(scene + "16-webgl-scene-models.js");
const { describeTemplate, resolveNode, instance } = await import(scene + "43-webgl-scene-identity.js");
const {
    stageSceneDefaults, stageSceneChanges, advanceSceneChanges, removeSceneChanges,
    assertFreeChannels, sceneChangeStats, stopSceneClips, isAttached
} = await import(scene + "60-webgl-scene-transactions.js");

async function load(name) {
    const asset = new URL("../../samples/CanDoItAll.Components.WebGlSandbox/wwwroot/geometry/" + name + ".glb", import.meta.url);
    const bytes = readFileSync(asset);
    const gltf = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), "");
    return { template: gltf.scene, ...describeTemplate(gltf, gltf.scene) };
}

const assembly = await load("assembly");
const insert = await load("insert");
const ref = (index, objectId = "A") => index == null ? { objectId, root: true } : { objectId, index };
const node = (index, values, id) => ({ node: { target: ref(index, id), ...values } });
const clip = (action, values) => ({ clip: { objectId: "A", action, ...values } });
const attach = (child, parent, values) => ({ attachment: { child, parent, ...values } });
const q = angle => ({ x: 0, y: 0, z: Math.sin(angle / 2), w: Math.cos(angle / 2) });
const xyz = (x, y = 0, z = 0) => ({ x, y, z });
const world = target => target.getWorldPosition(new THREE.Vector3());

function near(actual, ...expected) {
    const values = typeof actual === "number" ? [actual] : actual.toArray();
    for (let i = 0; i < expected.length; i++) {
        assert.ok(Math.abs(values[i] - expected[i]) < 1e-6, values + " expected " + expected);
    }
}

function setup(source = assembly, options = {}) {
    const history = [];
    const state = {
        scene: new THREE.Scene(), objectLookup: new Map(), objectGroups: new Map(), motions: new Map(),
        bindings: { emit: (...args) => history.push(args), sync: id => positions.set(id, state.objectGroups.get(id).position.clone()) }
    };
    const positions = new Map();
    for (const [id, template] of [["A", source], ["B", source], ["C", insert]]) {
        const root = new THREE.Group();
        const importOptions = { fitMode: "original-scale", centerMode: "preserve-origin", disableTint: true, ...options[id] };
        const wrapper = buildModelInstance(template, { id }, { importOptions, supportsTint: false });
        const model = wrapper.children[0];
        root.userData.generation = 1;
        root.bindingSource = { model, template };
        state.objectLookup.set(id, { id });
        state.objectGroups.set(id, root);
        state.scene.add(root);
        root.add(wrapper);
    }
    function commit(plan) {
        plan.commit();
        plan.dispose();
    }
    return {
        state, history, positions,
        apply: (...ops) => commit(stageSceneChanges(state, ops)),
        configure: (nodes, edges = []) => commit(stageSceneDefaults(state, nodes, edges)),
        at: (index, id) => resolveNode(state, ref(index, id)).object,
        root: id => state.objectGroups.get(id)
    };
}

test("T01/T02 repeatable rotation, absolute pivot, world conversion, singular and unrepresentable transforms", () => {
    const { state, at, apply, root } = setup();
    const turn = node(1, { space: "Rest", rotation: q(Math.PI / 2) });
    for (const angle of [0, Math.PI / 2, Math.PI]) {
        apply(node(1, { space: "Rest", rotation: q(angle) }));
        near(world(at(2)), -1 + 0.4 * Math.cos(angle), 0.4 * Math.sin(angle), 0);
    }
    for (let i = 0; i < 20; i++) {
        apply(turn);
        near(world(at(2)), -1, 0.4, 0);
    }
    apply(node(1, { reset: "Pose" }));
    near(world(at(2)), -0.6, 0, 0);
    apply(node(1, { rotation: q(Math.PI / 2), pivot: xyz(0.4) }));
    near(world(at(2)), -0.6, 0, 0);
    apply(node(1, { reset: "Node" }));
    root("A").position.x = 2;
    apply(node(1, { space: "World", position: xyz(5) }));
    near(world(at(1)), 5, 0, 0);
    root("A").scale.set(2, 1, 1);
    assert.throws(() => apply(node(1, { space: "World", rotation: q(0.75) })), { code: "UnsupportedTransform" });
    assert.throws(() => apply(node(1, { rotation: { x: 0, y: 0, z: 0, w: 0 } })), { code: "InvalidValue" });
    assert.throws(() => apply(node(1, { scale: xyz(1) })), { code: "UnsupportedTransform" });
    removeSceneChanges(state);
    assert.equal(sceneChangeStats(state).nodeOverrides, 0);
});

test("T02/T03 three valid fields, conflict and invalid final item, independent colors, opacity, map and reset", () => {
    const { at, apply, state } = setup();
    const a = at(3).material;
    const color = a.color.clone();
    const shared = at(3, "B").material;
    const map = a.map = new THREE.Texture();
    const turn = node(1, { space: "Rest", rotation: q(Math.PI / 2) });
    const hide = node(5, { visible: false });
    const tint = node(3, { material: { color: "#ff00ff", emissive: "#ff0000", emissiveIntensity: 2, opacity: 0.2 } });
    assert.throws(() => apply(turn, hide, node(100, { visible: true })), { code: "MissingNode" });
    assert.throws(() => apply(tint, node(3, { material: { slot: 1, opacity: 0 } })), { code: "MissingSlot" });
    assert.throws(() => apply(tint, tint), { code: "Conflict" });
    near(world(at(2)), -0.6, 0, 0);
    assert.ok(at(5).visible && a.color.equals(color));
    apply(turn, hide, tint);
    near(world(at(2)), -1, 0.4, 0);
    assert.equal(at(5).visible, false);
    assert.equal(a.emissive.getHex(), 0xff0000);
    assert.equal(a.opacity, 0.2);
    assert.equal(a.transparent, true);
    assert.ok(shared.color.equals(color) && at(6).material.color.equals(color));
    apply(node(3, { reset: "Opacity" }));
    assert.equal(a.opacity, 1);
    assert.equal(a.transparent, false);
    assert.equal(a.emissiveIntensity, 2);
    apply(node(null, { reset: "Model" }));
    assert.ok(at(5).visible && a.color.equals(color));
    assert.equal(a.map, map);
    assert.equal(a.emissiveIntensity, 1);
    assert.equal(sceneChangeStats(state).nodeOverrides, 0);
});

test("T01 matrix-authored reset and B05 defaults preserve unrelated live values", () => {
    const { state, at, apply, configure } = setup();
    const original = at(1).matrix.clone();
    at(1).matrixAutoUpdate = false;
    const initial = node(1, { position: xyz(4) }).node;
    configure([initial]);
    apply(node(1, { position: xyz(3) }));
    configure([initial, node(3, { visible: false }).node]);
    near(at(1).position, 3, 0, 0);
    assert.equal(at(3).visible, false);
    const staged = stageSceneDefaults(state, [], []);
    staged.commit();
    staged.rollback();
    near(at(1).position, 3, 0, 0);
    assert.equal(at(3).visible, false);
    configure([]);
    assert.ok(at(1).matrix.equals(original));
    assert.equal(at(1).matrixAutoUpdate, false);
    assert.equal(at(3).visible, true);
});

test("A01 snap vectors, chained mounts, keep-world and restore-prior versus persistent detach", () => {
    const { root, at, state, apply, positions } = setup();
    const mount = ref(1, "C");
    apply(attach(mount, ref(7)), attach(ref(null, "B"), ref(null, "C")));
    near(root("C").position, 1.5, -0.35, 0.15);
    near(positions.get("B"), 1.5, -0.35, 0.15);
    root("A").position.set(3, 4, 0);
    root("A").rotation.z = Math.PI / 2;
    root("A").scale.setScalar(2);
    apply(attach(mount), attach(mount, ref(7), { offset: { position: xyz(0.25) } }));
    near(root("C").position, 3.7, 7.5, 0.3);
    near(positions.get("B"), 3.7, 7.5, 0.3);
    apply(attach(mount));
    assert.ok(!isAttached(state, "C"));
    applyObjectTransform(root("C"), state.objectLookup.get("C"));
    near(root("C").position, 3.7, 7.5, 0.3);
    apply(attach(mount, ref(1), { keepWorld: true }));
    near(root("C").position, 3.7, 7.5, 0.3);
    root("A").position.x++;
    advanceSceneChanges(state, 0);
    near(root("C").position, 4.7, 7.5, 0.3);
    apply(attach(mount, null, { restorePrior: true }));
    near(root("C").position, 3.7, 7.5, 0.3);
    near(world(at(1, "C")), 4.1, 7.5, 0.3);
});

test("A02 cycles, duplicate parent, incompatible scale, pending motion and commit rollback", () => {
    const { state, apply, root, at } = setup();
    const a = ref(1), b = ref(3, "B"), c = ref(null, "C");
    assert.throws(() => apply(attach(a, a)), { code: "Cycle" });
    assert.throws(() => apply(attach(c, a), attach(b, c), attach(a, b)), { code: "Cycle" });
    assert.throws(() => apply(attach(c, a), attach(c, b)), { code: "Conflict" });
    state.motions.set("m", { objectId: "C" });
    assert.throws(() => apply(attach(c, a)), { code: "Conflict" });
    state.motions.clear();
    root("A").scale.set(2, 1, 1);
    assert.throws(() => apply(node(1, { rotation: q(0.5) }), attach(c, a), clip("Play", { index: 0 })), { code: "UnsupportedTransform" });
    near(at(1).rotation.z, 0);
    near(root("C").position, 0, 0, 0);
    const stats = sceneChangeStats(state);
    assert.equal(stats.attachmentCount + stats.activeClips + stats.nodeOverrides, 0);
    assert.equal(stats.createdMixers, stats.releasedMixers);
});

test("K01/A03 Slide exact seeks follow Cursor, pause, speed, hold once, independent clone, removal", () => {
    const { state, apply, root, at, history } = setup();
    apply(clip("Play", { name: "Slide", hold: true }), attach(ref(1, "C"), ref(9)));
    for (const seconds of [0, 0.25, 0.5, 0.75, 1]) {
        apply(clip("Seek", { seconds }));
        const x = Math.min(seconds, 1 - seconds);
        near(at(9).position.x, x);
        near(root("C").position, x, 1 + 0.23 * 0.2, 0);
        near(world(at(1, "C")), x, 1, 0);
        near(at(9, "B").position.x, 0);
    }
    apply(clip("Seek", { seconds: 0.5 }));
    apply(clip("Pause"));
    advanceSceneChanges(state, 0.2);
    near(root("C").position.x, 0.5);
    assert.equal(sceneChangeStats(state).advancingClips, 0);
    apply(clip("Resume"));
    apply(clip("Speed", { speed: 2 }));
    advanceSceneChanges(state, 0.125);
    near(root("C").position.x, 0.25);
    advanceSceneChanges(state, 0.125);
    advanceSceneChanges(state, 0.125);
    assert.deepEqual(history, [["ClipFinished", "A", "0"]]);
    assert.equal(sceneChangeStats(state).finiteClips, 0);
    apply(clip("Stop"));
    apply(clip("Play", { index: 0, loop: true }));
    advanceSceneChanges(state, 2.4);
    near(root("C").position.x, 0.4);
    removeSceneChanges(state, "A");
    assert.equal(sceneChangeStats(state).attachmentCount, 0);
    assert.equal(sceneChangeStats(state).activeClips, 0);
    assert.equal(sceneChangeStats(state).releasedMixers, 2);
    near(root("C").position.x, 0.4);
    near(at(9).position.x, 0);
});

test("K02 transform channels and animation/control ownership, stale track and duplicate clip names", () => {
    const { state, apply, at } = setup();
    const start = clip("Play", { index: 0 });
    const move = node(9, { position: xyz(0.2) });
    const rotate = node(9, { rotation: q(0.5) });
    assert.throws(() => apply(start, move), { code: "Conflict" });
    state.bindings.input = { channels: new Map([[at(9), new Set(["position"])]]) };
    assert.throws(() => apply(start), { code: "Conflict" });
    assert.throws(() => apply(move), { code: "Conflict" });
    state.bindings.input.channels.clear();
    apply(start, rotate);
    assert.throws(() => assertFreeChannels(state, at(9), ["position"]), { code: "Conflict" });
    advanceSceneChanges(state, 0.2);
    near(at(9).position.x, 0.2);
    near(at(9).rotation.z, 0.5);
    stopSceneClips(state);
    near(at(9).rotation.z, 0.5);
    near(at(9).position.x, 0);
    apply(move);
    assert.throws(() => apply(start), { code: "Conflict" });
    apply(node(9, { reset: "Position" }));
    const model = instance(state, "A");
    model.clipInfo = [...model.clipInfo, { name: "Slide", index: 1 }];
    assert.throws(() => apply(clip("Play", { name: "Slide" })), { code: "AmbiguousClip" });
    model.trackTargets.clear();
    assert.throws(() => apply(start), { code: "UnsupportedTrack" });
});

async function skinned() {
    const uri = new URL("../../samples/CanDoItAll.Components.WebGlSandbox/wwwroot/geometry/assembly.glb", import.meta.url);
    const glb = skinnedFixture(readFileSync(uri));
    const gltf = await new GLTFLoader().parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length), "");
    return { template: gltf.scene, hasSkinnedMesh: true, ...describeTemplate(gltf, gltf.scene) };
}

test("N04/T03 isolated skin, UUID animation target, shared geometry, multi-primitive slots and import normalization", async () => {
    const template = await skinned();
    const { state, at, apply } = setup(template, { A: { forceDoubleSidedMaterial: true } });
    const meshes = resolveNode(state, ref(3)).meshes;
    const other = resolveNode(state, ref(3, "B")).meshes;
    assert.equal(meshes.length, 2);
    assert.equal(meshes[0].geometry, other[0].geometry);
    assert.equal(meshes[0].material.side, THREE.DoubleSide);
    assert.equal(other[0].material.side, THREE.FrontSide);
    assert.equal(meshes[1].skeleton.bones[0], at(13));
    assert.notEqual(at(13), at(13, "B"));
    const track = template.clips[0].tracks[0].name;
    apply(node(3, { material: { primitive: 1, opacity: 0.4 } }), clip("Play", { index: 0 }));
    advanceSceneChanges(state, 0.5);
    assert.equal(meshes[0].material.opacity, 1);
    assert.equal(meshes[1].material.opacity, 0.4);
    assert.equal(other[1].material.opacity, 1);
    near(at(13).position.x, 0.5);
    near(at(13, "B").position.x, 0);
    assert.equal(template.clips[0].tracks[0].name, track);
});

test("A01 nonidentity import fit and child offset, root endpoints exclude import wrappers", () => {
    const { apply, state, at, root } = setup(assembly, {
        A: { unitScale: 2, rotationOffset: xyz(0, 0, Math.PI / 2), positionOffset: xyz(3, 4, 0) },
        C: { unitScale: 1.5, positionOffset: xyz(1, -1, 0) }
    });
    apply(attach(ref(1, "C"), ref(7)));
    near(world(at(1, "C")), 4.1, 7, 0.3);
    apply(attach(ref(null, "C")), attach(ref(null, "C"), ref(null, "A")));
    advanceSceneChanges(state, 0);
    near(root("C").position, 0, 0, 0);
});

test("T01/T02 mirrored axes, conflicting resets and transition from override to animation", () => {
    const { apply, state, at } = setup();
    const mirror = node(1, { scale: xyz(1, -1, 1) });
    assert.throws(() => apply(mirror, node(1, { reset: "Node" })), { code: "Conflict", index: 1 });
    assert.throws(() => apply(node(null, { reset: "Model" }), mirror), { code: "Conflict", index: 1 });
    apply(mirror);
    near(at(1).scale, 1, -1, 1);
    near(world(at(2)), -0.6, 0, 0);
    apply(node(9, { position: xyz(0.5) }));
    apply(node(9, { reset: "Position" }), clip("Play", { index: 0, seconds: 0.25 }));
    near(at(9).position.x, 0.25);
    advanceSceneChanges(state, 1);
    near(at(9).position.x, 0);
    assert.equal(sceneChangeStats(state).activeClips, 0);
});

test("A03 unsupported pose during advancement preserves last valid child and reports once", () => {
    const { apply, state, root, history } = setup();
    apply(attach(ref(1, "C"), ref(7)));
    root("A").scale.x = 0;
    advanceSceneChanges(state, 0);
    advanceSceneChanges(state, 0);
    near(root("C").position, 1.5, -0.35, 0.15);
    assert.equal(isAttached(state, "C"), false);
    assert.deepEqual(history, [["Failed", "C", null, "UnsupportedTransform"]]);
});
