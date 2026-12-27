import "./scene-esm.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { setTimeout as pause } from "node:timers/promises";
import { test } from "node:test";

const scene = "../../src/CanDoItAll.Components.WebGlLib/wwwroot/js/runtime/scene/";
const { THREE } = await import(scene + "02-webgl-scene-core.js");
const { bindingIdentity, resolveNode } = await import(scene + "43-webgl-scene-identity.js");
const { configure, releaseBindings } = await import(scene + "45-webgl-scene-bindings.js");
const { applyBatch } = await import(scene + "46-webgl-scene-binding-commands.js");
const { prepareControls, removeControls, acknowledgeControl, flushControls, stopControls } =
    await import(scene + "70-webgl-scene-controls.js");
const { accumulateControl } = await import(scene + "71-webgl-scene-control-values.js");
const gestures = new URL("../../tests/CanDoItAll.Components.WebGlLib.Tests/fixtures/gestures.json", import.meta.url);
const traces = JSON.parse(readFileSync(gestures));
const target = { objectId: "A", index: 1 };
const output = { objectId: "A", index: 2 };
const axis = { x: 0, y: 0, z: 1 };
const alongX = { x: 1, y: 0, z: 0 };
const zero = { x: 0, y: 0, z: 0 };
const rad = degrees => degrees * Math.PI / 180;
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} vs ${b}`);

function setup(kind, options = {}, orbit = true) {
    globalThis.window = new EventTarget();
    globalThis.document = new EventTarget();
    const keyboardElement = Object.assign(new EventTarget(), { tagName: "BUTTON", isConnected: true, ownerDocument: document });
    const config = {
        id: "test", target, kind, keyboardElement, button: "Primary", axis, pivot: zero,
        minimum: 0, maximum: 1, gain: 1, neutral: 0, localOnly: true, changesPerSecond: 0,
        disabled: false, wrap: false, reverse: false, spring: false, cancelOutside: false,
        acknowledgementTimeoutMs: 1000, preview: { target: output, kind: "Translate", axis: alongX, scale: 1 },
        ...options
    };
    const canvas = Object.assign(new EventTarget(), {
        getBoundingClientRect: () => ({ left: 20, top: 30, width: 200, height: 200 }),
        setPointerCapture(id) {
            this.captured = id;
        },
        hasPointerCapture(id) {
            return id === this.captured;
        },
        releasePointerCapture() {
            this.captured = null;
        }
    });

    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
    camera.position.z = 5;
    camera.updateMatrixWorld();
    const model = new THREE.Group();
    model.add(new THREE.Group(), new THREE.Group());
    const template = {
        template: model, authored: new Map(model.children.map((node, i) => [node, { index: i + 1 }]))
    };
    const root = new THREE.Group();
    root.add(model);
    root.userData.generation = 1;
    root.bindingSource = { model, template };
    const events = [];
    const failures = [];
    const state = {
        host: { focus() {} }, controls: { enabled: orbit }, renderer: { domElement: canvas }, camera,
        objectGroups: new Map([["A", root]]), renders: 0,
        scheduleRender() {
            state.renders++;
        },
        bindings: {
            revision: 1,
            identity: id => bindingIdentity(state, id),
            hit: (x, y) => ({ target, objectId: "A", point: { x: x / 100 - 1, y: 1 - y / 100, z: 0 },
                uv: { x: x / 200, y: y / 200 } }),
            emit: (...args) => failures.push(args),
            notify: (name, data) => events.push({ name, ...data })
        }
    };
    prepareControls(state, [config])();
    const pointer = (type, x = 0.5, y = 0, extra = {}) => dispatch(canvas, type, {
        pointerId: 1, isPrimary: true, button: 0, buttons: 1, pointerType: "mouse",
        clientX: 120 + x * 100, clientY: 130 - y * 100, ...extra
    });
    const key = (type, key, repeat = false) => dispatch(keyboardElement, type, { key, repeat });
    const control = () => events.filter(x => x.name === "ControlChanged");
    const position = () => resolveNode(state, output).object.position.x;
    const ack = (event, accepted = true) => acknowledgeControl(state, { ...event, accepted });
    return { state, pointer, key, failures, ack, canvas, config, control, events, position, input: state.bindings.input };
}

function dispatch(target, type, data = {}) {
    return target.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), data));
}

for (const enabled of [true, false]) {
    for (const trace of traces) {
        test(`I01 ${trace.id} with initial orbit ${enabled}`, async () => {
            const { state, pointer, config, canvas, input, control, events, position, ack } = setup("MomentaryButton", {}, enabled);
            const actions = {
                down() {
                    assert.equal(pointer("pointerdown"), false);
                    assert.equal(state.controls.enabled, false);
                    assert.equal(position(), 1);
                },
                up: () => pointer("pointerup", 2),
                move: () => pointer("pointermove"),
                outside: () => pointer("pointermove", 2),
                lostCapture: () => pointer("lostpointercapture"),
                pointerCancel: () => pointer("pointercancel"),
                secondDown: () => pointer("pointerdown", 0, 0, { pointerId: 2 }),
                secondUp: () => pointer("pointerup", 0, 0, { pointerId: 2 }),
                escape: () => dispatch(window, "keydown", { key: "Escape" }),
                hidden() {
                    document.hidden = true;
                    dispatch(document, "visibilitychange");
                },
                blur: () => dispatch(window, "blur"),
                replace: () => removeControls(state),
                remove: () => removeControls(state, "A"),
                disable: () => prepareControls(state, [{ ...config, disabled: true }])(),
                stop: () => stopControls(state),
                contextLost: () => stopControls(state, "ContextLost"),
                dispose() {
                    removeControls(state);
                    state.disposed = true;
                },
                ackOld: () => assert.throws(() => ack({ gestureId: 0 }), /StaleGeneration/)
            };
            for (const action of trace.events) {
                actions[action]();
            }
            await pause(0);
            assert.equal(!!input.active, trace.active);
            assert.equal(canvas.hasPointerCapture(1), trace.captured);
            assert.equal(state.controls.enabled, enabled);
            assert.equal(position(), 0);
            if (state.disposed) {
                assert.equal(events.length, 1);
            } else {
                const terminals = events.filter(e => e.name === "PointerChanged" && (e.phase === "Up" || e.phase === "Cancel"));
                assert.equal(terminals.length, trace.terminalCount);
                assert.equal(terminals[0].phase, trace.terminal);
                assert.equal(control().length, 2);
                assert.equal(control().at(-1).proposed.active, false);
            }
        });
    }
}

test("I03 capture failure and modifier pass-through", async () => {
    const { pointer, canvas, state, control, position } = setup("MomentaryButton");
    assert.equal(pointer("pointerdown", 0, 0, { ctrlKey: true }), true);
    assert.equal(pointer("pointerdown", 0, 0, { button: 2 }), true);
    canvas.setPointerCapture = () => { throw new Error("unavailable"); };
    pointer("pointerdown");
    await pause(0);
    assert.deepEqual(control().map(e => e.phase), ["Begin", "Cancel"]);
    assert.equal(position(), 0);
    assert.equal(state.controls.enabled, true);
});

test("G01 once per keyboard activation, release inside and synthetic click suppression", async () => {
    for (const kind of ["MomentaryButton", "ToggleSwitch"]) {
        const { key, pointer, control, position } = setup(kind);
        pointer("pointerdown");
        pointer("pointerup", 2);
        assert.equal(position(), 0);
        pointer("pointerdown");
        pointer("pointerup");
        assert.equal(pointer("click"), false);
        assert.equal(pointer("click"), true);
        key("keydown", " ");
        key("keydown", " ", true);
        assert.equal(position(), 1);
        key("keyup", " ");
        assert.equal(position(), 0);
        await pause(0);
        assert.equal(control().filter(e => e.phase === "End").length, 3);
    }
});

test("G02 signed wrap crossing, reverse, zero-radius recovery and four turns", async () => {
    const { pointer, control } = setup("RotaryKnob", { minimum: -1, reverse: true });
    pointer("pointerdown", Math.cos(rad(179)), Math.sin(rad(179)));
    pointer("pointermove", Math.cos(rad(-179)), Math.sin(rad(-179)));
    pointer("pointermove", 0, 0);
    pointer("pointerup", 0.8, 0);
    await pause(0);
    near(control().at(-1).proposed.scalar, -rad(2));

    const encoder = setup("RotaryEncoder", { step: rad(10) });
    encoder.pointer("pointerdown");
    const coalesced = Array.from({ length: 16 }, (_, i) => ({
        clientX: 120 + Math.cos((i + 1) * Math.PI / 2) * 50, clientY: 130 - Math.sin((i + 1) * Math.PI / 2) * 50
    }));
    encoder.pointer("pointermove", 0.5, 0, { getCoalescedEvents: () => coalesced });
    encoder.pointer("pointerup");
    await pause(0);
    assert.equal(encoder.control().at(-1).stepDelta, 144);
});

test("G02 detent remainder and signed reversal", () => {
    const gesture = { entry: { control: { kind: "RotaryEncoder", step: rad(10), gain: 1 } },
        previous: { scalar: 0 }, stepDelta: 0, remainder: 0 };
    const expected = [6, 2, 0, -5, -4, -5];
    const deltas = [0, 1, 2, 0, -1, -2];
    [6, 6, 18, -5, -9, -21].forEach((degrees, i) => {
        const before = gesture.stepDelta;
        assert.ok(accumulateControl(gesture, rad(degrees)));
        assert.equal(gesture.stepDelta - before, deltas[i]);
        near(gesture.remainder, rad(expected[i]));
    });
});

test("G03 selector wrap and clamps plus slider grab offset and ties", () => {
    const selector = setup("SteppedSelector", { count: 5, step: 0.1, wrap: true });
    selector.key("keydown", "ArrowLeft");
    selector.key("keyup", "ArrowLeft");
    assert.equal(selector.position(), 4);
    selector.key("keydown", "Home");
    selector.key("keyup", "Home");
    assert.equal(selector.position(), 0);
    const slider = setup("LinearSlider", { axis: alongX, step: 0.25 });
    slider.pointer("pointerdown", -0.25);
    slider.pointer("pointerup", -0.125);
    near(slider.position(), 0.25);
    slider.pointer("pointerdown", -0.2);
    slider.pointer("pointerup", 2);
    near(slider.position(), 1);
    slider.key("keydown", "Home");
    slider.key("keyup", "Home");
    near(slider.position(), 0);
});

test("G04 spring lever returns to rest, touch origin and cancel", async () => {
    const lever = setup("Lever", { minimum: -1, spring: true });
    lever.pointer("pointerdown");
    lever.pointer("pointermove", 0, 0.5);
    flushControls(lever.state);
    near(lever.position(), 1);
    lever.pointer("pointerup", 0, 0.5);
    near(lever.position(), 0);
    const touch = setup("TouchSurface", { preview: null, cancelOutside: true });
    touch.pointer("pointerdown", -1, 1);
    touch.pointer("pointermove", 2);
    await pause(0);
    assert.deepEqual(touch.control()[0].proposed.point, { x: 0, y: 0 });
    assert.equal(touch.control().at(-1).phase, "Cancel");
});

test("G05 provisional pose precedes delayed decision, timeout and stale replay", async () => {
    const { input, pointer, ack, state, failures, position, control } = setup("ToggleSwitch", {
        localOnly: false, acknowledgementTimeoutMs: 300
    });
    pointer("pointerdown");
    pointer("pointerup");
    assert.equal(position(), 1);
    await pause(200);
    const first = control().at(-1);
    assert.equal(first.phase, "End");
    assert.throws(() => ack({ ...first, identity: { ...first.identity, epoch: "other" } }), /StaleGeneration/);
    ack(first, false);
    assert.equal(position(), 0);
    assert.throws(() => ack(first), /StaleGeneration/);
    pointer("pointerdown");
    pointer("pointerup");
    await pause(350);
    assert.equal(input.pending.size, 0);
    assert.equal(position(), 0);
    assert.deepEqual(failures.map(e => e.at(-1)), ["Rejected", "Timeout"]);
    removeControls(state);
});

test("G05 two quick encoder gestures settle once in order", async () => {
    const { input, key, ack, position, control } = setup("RotaryEncoder", { localOnly: false, step: rad(15) });
    for (let i = 0; i < 2; i++) {
        key("keydown", "ArrowRight");
        key("keyup", "ArrowRight");
    }
    assert.equal(position(), 2);
    await pause(0);
    const ends = control().filter(e => e.phase === "End");
    assert.deepEqual(ends.map(e => e.stepDelta), [1, 1]);
    ack(ends[1]);
    assert.equal(input.pending.size, 2);
    assert.throws(() => ack(ends[1]), /StaleGeneration/);
    ack(ends[0]);
    assert.equal(input.pending.size, 0);
    assert.equal(input.entries.get("test").accepted.scalar, 2);
    assert.equal(position(), 2);
});

test("G05 rejected relative total rebases later speculative movement", async () => {
    const { key, ack, position, control } = setup("RotaryEncoder", { localOnly: false, step: rad(15) });
    key("keydown", "ArrowRight");
    key("keyup", "ArrowRight");
    key("keydown", "ArrowRight");
    await pause(0);
    ack(control()[1], false);
    assert.equal(position(), 1);
    key("keyup", "ArrowRight");
    await pause(0);
    ack(control().at(-1));
    assert.equal(position(), 1);
});

test("I03 slow recipient bounds work and retains complete event pairs", async () => {
    const { input, state, pointer, position, control, events, failures } = setup("MomentaryButton");
    const { promise, resolve } = Promise.withResolvers();
    state.bindings.notify = (name, data) => {
        events.push({ name, ...data });
        return promise;
    };
    for (let i = 0; i < 100; i++) {
        pointer("pointerdown");
        pointer("pointerup");
    }
    assert.ok(input.queuePeak <= 64);
    assert.equal(input.active, null);
    assert.equal(position(), 0);
    assert.ok(failures.some(e => e.at(-1) === "CapacityExceeded"));
    resolve();
    await pause(0);
    assert.equal(input.queue.length, 0);
    assert.equal(control().filter(e => e.phase === "End").length, control().filter(e => e.phase === "Begin").length);
});

test("P01 five seconds at 240 Hz, one preview per draw and bounded notifications", async t => {
    let now = 0;
    t.mock.method(performance, "now", () => now);
    const { pointer, state, control, input, position } = setup("LinearSlider", {
        axis: alongX, changesPerSecond: 20
    });
    pointer("pointerdown", -0.5);
    let draws = 0;
    for (let i = 1; i <= 1200; i++) {
        now = i * 1000 / 240;
        pointer("pointermove", -0.5 + i / 1200);
        if (i % 4 === 0) {
            flushControls(state);
            draws++;
            near(position(), i / 1200);
            await Promise.resolve();
        }
    }
    pointer("pointerup", 0.5);
    await pause(0);
    const changes = control().filter(e => e.phase === "Change").length;
    assert.ok(changes > 0 && changes <= 101);
    assert.equal(control().at(-1).phase, "End");
    near(control().at(-1).proposed.scalar, 1);
    assert.equal(input.coalescedMoves, 900);
    console.log(JSON.stringify({ moves: 1200, draws, changes, coalesced: input.coalescedMoves, queuePeak: input.queuePeak }));
});

test("I01 unchanged retained capture, unrelated revision and alias conflict", async () => {
    const { pointer, input, config, state, position, control } = setup("MomentaryButton");
    pointer("pointerdown");
    const extra = { ...config, id: "next", target: output, preview: null, keyboardElement: null };
    state.bindings.revision++;
    prepareControls(state, [config, extra])();
    assert.equal(input.active.entry.control.id, config.id);
    assert.equal(position(), 1);
    assert.throws(() => prepareControls(state, [config, { ...extra, target: { objectId: "A", path: "/1" } }]), /Conflict/);
    assert.equal(position(), 1);
    pointer("pointerup");
    await pause(0);
    assert.equal(control().at(-1).phase, "End");
    assert.equal(position(), 0);
});

for (const outcome of ["Ready", "Failed"]) {
    test(`I01 pending unrelated model ${outcome} preserves live overrides and a held control`, async t => {
        const { pointer, config, canvas, state, position } = setup("MomentaryButton", { keyboardElement: null });
        const hit = state.bindings.hit;
        removeControls(state);
        state.bindings = null;
        state.controls.update = () => {};
        state.sceneModel = { camera: {} };
        const events = [];
        state.dotNetRef = { async invokeMethodAsync(name, data) {
            events.push({ name, ...data });
        } };
        t.after(() => releaseBindings(state));
        const original = { revision: 1, controls: [config] };
        assert.equal(configure(state, original, false), "Applied");
        state.bindings.hit = hit;
        const write = applyBatch(state, {
            requestId: "scale", epoch: state.bindings.epoch, revision: 1, generations: { A: 1 },
            operations: [{ node: { target, scale: { x: 2, y: 1, z: 1 } } }]
        });
        assert.equal(write.success, true, write.code);
        pointer("pointerdown");
        const retained = () => {
            assert.equal(canvas.hasPointerCapture(1), true);
            assert.equal(state.controls.enabled, false);
            assert.equal(position(), 1);
            assert.equal(resolveNode(state, target).object.scale.x, 2);
        };
        retained();
        const other = new THREE.Group();
        other.userData.generation = 2;
        state.objectGroups.set("B", other);
        const next = { ...original, revision: 2, nodes: [{ target: { objectId: "B", root: true }, visible: false }] };
        assert.equal(configure(state, next, false), "Accepted");
        retained();
        if (outcome === "Ready") {
            other.bindingSource = { model: new THREE.Group() };
        } else {
            other.bindingError = true;
        }
        state.bindings.changed("B");
        await pause(0);
        retained();
        if (outcome === "Ready") {
            assert.equal(other.bindingSource.model.visible, false);
        } else {
            assert.ok(events.some(e => e.kind === "Failed" && e.code === "SourceFailed"));
        }
        pointer("pointerup");
        await pause(0);
        assert.equal(canvas.hasPointerCapture(1), false);
        assert.equal(state.controls.enabled, true);
        assert.equal(position(), 0);
        assert.deepEqual(events.filter(e => e.name === "OnControlChanged").map(e => e.phase), ["Begin", "End"]);
    });
}

test("H04 node transitions and broad fallback when unavailable", async () => {
    const { state, events, pointer } = setup("MomentaryButton");
    prepareControls(state, [], true)();
    pointer("pointermove");
    pointer("pointermove");
    state.bindings.hit = () => ({ objectId: "A", target: output });
    pointer("pointermove");
    state.objectGroups.get("A").bindingSource = null;
    pointer("pointermove");
    await pause(0);
    assert.deepEqual(events.map(e => e.phase), ["Enter", "Leave", "Enter", "Leave"]);
});

test("G04 point and rotation previews preserve independent pose channels", () => {
    const touch = setup("TouchSurface", {
        preview: { target: output, kind: "Point", axis: alongX, scale: 1, secondAxis: { x: 0, y: 1, z: 0 } }
    });
    touch.key("keydown", "ArrowUp");
    touch.key("keyup", "ArrowUp");
    const node = resolveNode(touch.state, output).object;
    near(node.position.x, 0.5);
    near(node.position.y, 0.45);
    const lever = setup("Lever", {
        preview: { target: output, kind: "Rotate", axis, scale: Math.PI / 2, pivot: alongX }
    });
    lever.key("keydown", "End");
    lever.key("keyup", "End");
    const rotated = resolveNode(lever.state, output).object;
    near(rotated.position.x, 1);
    near(rotated.position.y, -1);
    near(rotated.rotation.z, Math.PI / 2);
});

test("G04 outside point extrapolates on the captured triangle and clamps", async () => {
    const { state, pointer, control } = setup("TouchSurface", { preview: null });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial());
    resolveNode(state, target).meshes.push(mesh);
    const hit = state.bindings.hit;
    state.bindings.hit = (x, y) => ({ ...hit(x, y), leaf: target, triangle: 0, primitive: 0 });
    pointer("pointerdown", 0, 0);
    pointer("pointerup", 2, 2);
    await pause(0);
    assert.deepEqual(control().at(-1).proposed.point, { x: 1, y: 1 });
    mesh.geometry.dispose();
    mesh.material.dispose();
});

test("G01 terminal callback identity survives removal during a newer revision", async () => {
    const { state, pointer, control, input } = setup("MomentaryButton");
    pointer("pointerdown");
    state.bindings.revision = 2;
    state.objectGroups.delete("A");
    removeControls(state);
    await pause(0);
    assert.equal(input.active, null);
    const terminal = control().at(-1);
    assert.equal(terminal.phase, "Cancel");
    assert.equal(terminal.identity.revision, 1);
    assert.equal(terminal.identity.generation, 1);
});

test("G01 declarative replacement takes ownership of a pressed preview", async () => {
    const { state, pointer, position, input } = setup("MomentaryButton");
    pointer("pointerdown");
    const node = resolveNode(state, output);
    const replace = prepareControls(state, []);
    node.object.position.x = 0.25;
    state.bindings.mutations.overrides.set(node.object, new Map([["position", {}]]));
    replace();
    assert.equal(input.active, null);
    assert.equal(position(), 0.25);
});
