import { focusHost } from "./02-webgl-scene-core.js";
import {
    acceptsControlKey, applyControlKey, endControlValue, startControlValue
} from "./71-webgl-scene-control-values.js";
import {
    canBeginControl, forgetProposals, sendControl, sendPointer
} from "./72-webgl-scene-control-events.js";
import { createControlFrame, paintControl } from "./74-webgl-scene-control-geometry.js";

function visibleTarget(entry) {
    for (let node = entry.node.object; node; node = node.parent) {
        if (!node.visible) {
            return false;
        }
    }
    return true;
}

export function beginControl(input, entry, sample, key = null) {
    if (input.active || !canBeginControl(input, entry)) {
        return;
    }
    const { state, bindings } = input;
    const { control } = entry;
    if (control.kind !== "RotaryEncoder") {
        forgetProposals(input, entry);
    }

    const previous = entry.display;
    const proposed = startControlValue(control, previous, sample?.hit);
    const start = bindings.identity(entry.node.objectId);
    const gesture = {
        id: start.sequence, start, entry, key, previous, proposed, sample,
        frame: key ? null : createControlFrame(state, entry, sample.event, sample.hit),
        pointerId: sample?.event.pointerId, element: state.renderer.domElement,
        stepDelta: 0, total: 0, remainder: 0, dirty: false,
        visible: visibleTarget(entry), orbit: state.controls.enabled, lastChange: performance.now()
    };

    input.active = gesture;
    state.controls.enabled = false;
    if (!key) {
        sendPointer(input, "Down", sample, gesture);
    }
    sendControl(input, gesture, "Begin");
    if (key) {
        if (!applyControlKey(gesture, key)) {
            terminateControl(input, "InvalidValue");
            return;
        }
    } else {
        try {
            gesture.element.setPointerCapture(gesture.pointerId);
            gesture.captured = gesture.element.hasPointerCapture(gesture.pointerId);
        } catch {
            gesture.captured = false;
        }
        if (!gesture.captured) {
            terminateControl(input, "CaptureFailed");
            return;
        }
        focusHost(state);
    }

    entry.display = gesture.proposed;
    paintControl(entry, entry.display);
    state.scheduleRender("control-begin");
}

export function flushControlPreview(input) {
    const gesture = input?.active;
    if (gesture?.visible && !visibleTarget(gesture.entry)) {
        terminateControl(input, "Hidden");
        return;
    }
    if (!gesture?.dirty) {
        return;
    }
    gesture.dirty = false;
    gesture.entry.display = gesture.proposed;
    paintControl(gesture.entry, gesture.proposed);
    const cap = gesture.entry.control.changesPerSecond;
    const now = performance.now();
    if (cap && now - gesture.lastChange >= 1000 / cap) {
        gesture.lastChange = now;
        sendPointer(input, "Move", gesture.sample, gesture);
        sendControl(input, gesture, "Change");
    }
}

export function terminateControl(input, reason = null, inside = false, retiring = false) {
    const gesture = input?.active;
    if (!gesture) {
        return;
    }

    input.active = null;
    const { entry, element, pointerId, sample } = gesture;
    input.state.controls.enabled = gesture.orbit;
    if (!gesture.key) {
        input.suppression = {
            pointerId, button: sample.event.button, x: sample.event.clientX, y: sample.event.clientY,
            expires: performance.now() + 350
        };
        try {
            if (gesture.captured && element.hasPointerCapture(pointerId)) {
                element.releasePointerCapture(pointerId);
            }
        } catch {
            input.bindings.emit("Failed", entry.node.objectId, entry.control.id, "SourceFailed");
        }
    }

    gesture.proposed = endControlValue(gesture, !!reason, inside);
    if (reason) {
        gesture.stepDelta = 0;
    }
    entry.display = entry.control.spring ? { scalar: entry.control.neutral } : gesture.proposed;
    if (!retiring) {
        paintControl(entry, entry.display);
    }
    if (!input.state.disposed) {
        input.state.scheduleRender("control-release");
    }
    if (!gesture.key) {
        sendPointer(input, reason ? "Cancel" : "Up", sample, gesture, reason);
    }
    sendControl(input, gesture, reason ? "Cancel" : "End");
}

export function attachControlKeys(input, entry, signal) {
    const element = entry.control.keyboardElement;
    if (!element) {
        return;
    }

    element.addEventListener("keydown", event => {
        if (element.disabled || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
            !acceptsControlKey(entry.control.kind, event.key)) {
            return;
        }
        event.preventDefault();
        event.stopImmediatePropagation();
        if (!event.repeat && !input.active) {
            beginControl(input, entry, null, event.key);
        }
    }, { signal });
    element.addEventListener("keyup", event => {
        if (input.active?.entry === entry && input.active.key === event.key) {
            event.preventDefault();
            event.stopImmediatePropagation();
            terminateControl(input, null, true);
        }
    }, { signal });
    element.addEventListener("blur", () => {
        if (input.active?.entry === entry && input.active.key) {
            terminateControl(input, "Blur");
        }
    }, { signal });
}
