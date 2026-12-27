import { fail, resolveNode } from "./43-webgl-scene-identity.js";
import { initialControlValue } from "./71-webgl-scene-control-values.js";
import { forgetProposals, reconcileControl } from "./72-webgl-scene-control-events.js";
import { attachControlPointers } from "./73-webgl-scene-control-pointers.js";
import { paintControl, preparePreview } from "./74-webgl-scene-control-geometry.js";
import { validateControl } from "./75-webgl-scene-control-validation.js";
import { attachControlKeys, flushControlPreview, terminateControl } from "./76-webgl-scene-control-gestures.js";

function createInput(state) {
    return {
        state, bindings: state.bindings, entries: new Map(), targets: new Map(), channels: new Map(),
        active: null, pending: new Map(), queue: [], queuePeak: 0, coalescedMoves: 0
    };
}

export function prepareControls(state, controls, notifyNodeHover = false) {
    if (!Array.isArray(controls) || controls.length > 256 || typeof notifyNodeHover !== "boolean") {
        fail("InvalidValue");
    }
    const input = state.bindings.input ?? createInput(state);
    const entries = new Map();
    const targets = new Map();
    const channels = new Map();
    const ids = new Set();
    const keys = new Set();

    for (const control of controls) {
        const button = validateControl(control, keys);
        if (ids.has(control.id)) {
            fail("Conflict", control.id);
        }
        ids.add(control.id);
        if (control.disabled) {
            continue;
        }

        const node = resolveNode(state, control.target);
        const buttons = targets.get(node.object) ?? new Map();
        if (buttons.has(button)) {
            fail("Conflict", control.id);
        }
        const preview = preparePreview(state, control, channels);
        const previous = input.entries.get(control.id);
        const { keyboardElement, ...settings } = control;
        const signature = JSON.stringify(settings);
        const unchanged = previous?.node === node && previous.preview?.object === preview?.object &&
            previous.signature === signature && previous.control.keyboardElement === keyboardElement;
        const accepted = initialControlValue(control);
        const entry = unchanged ? previous : {
            control, signature, node, button, preview, accepted, display: accepted, decisions: []
        };
        entries.set(control.id, entry);
        buttons.set(button, entry);
        targets.set(node.object, buttons);
    }
    return () => {
        for (const [id, entry] of input.entries) {
            if (entries.get(id) !== entry) {
                retire(input, entry);
            } else if (entry.decisions.length && entry.decisions[0].identity.revision !== input.bindings.revision) {
                forgetProposals(input, entry);
                if (input.active?.entry === entry) {
                    input.active.previous = entry.accepted;
                }
            }
        }
        input.entries = entries;
        input.targets = targets;
        input.channels = channels;
        input.hoverEnabled = notifyNodeHover;
        state.bindings.input = input;
        for (const entry of entries.values()) {
            paintControl(entry, entry.display);
        }
        listen(input);
    };
}

function listen(input) {
    input.listeners?.abort();
    input.hover = null;
    if (!input.entries.size && !input.hoverEnabled) {
        return;
    }
    input.listeners = new AbortController();
    const { signal } = input.listeners;
    attachControlPointers(input, signal);
    for (const entry of input.entries.values()) {
        attachControlKeys(input, entry, signal);
    }
}

function retire(input, entry) {
    if (input.active?.entry === entry) {
        terminateControl(input, "Invalidated", false, true);
    }
    forgetProposals(input, entry);
    paintControl(entry, null, input.bindings.mutations?.overrides.get(entry.preview?.object));
    if (entry.preview) {
        input.channels.delete(entry.preview.object);
    }
    const buttons = input.targets.get(entry.node.object);
    buttons.delete(entry.button);
    if (!buttons.size) {
        input.targets.delete(entry.node.object);
    }
}

export function removeControls(state, objectId = null) {
    const input = state.bindings?.input;
    if (!input) {
        return;
    }
    for (const [id, entry] of input.entries) {
        if (objectId === null || entry.node.objectId === objectId || entry.control.preview?.target.objectId === objectId) {
            retire(input, entry);
            input.entries.delete(id);
        }
    }
    if (objectId === null) {
        input.listeners?.abort();
        input.hover = null;
        state.bindings.input = null;
    } else {
        listen(input);
    }
}

export function stopControls(state, reason = "Stop") {
    const input = state.bindings?.input;
    if (!input) {
        return;
    }
    terminateControl(input, reason === "ContextLost" ? reason : "Stop");
    for (const entry of input.entries.values()) {
        if (entry.decisions.length) {
            forgetProposals(input, entry);
            paintControl(entry, entry.display);
        }
    }
}

export function flushControls(state) {
    flushControlPreview(state.bindings?.input);
}

export function acknowledgeControl(state, ack) {
    const input = state.bindings?.input;
    if (!input) {
        fail("StaleGeneration", ack?.bindingId);
    }
    reconcileControl(input, ack);
}
