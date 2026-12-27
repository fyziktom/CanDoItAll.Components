import { resolvePointer } from "./24-webgl-scene-notifications.js";
import { resolveNode } from "./43-webgl-scene-identity.js";
import { accumulateControl } from "./71-webgl-scene-control-values.js";
import { sendPointer } from "./72-webgl-scene-control-events.js";
import { controlDistance, projectTouch } from "./74-webgl-scene-control-geometry.js";
import { beginControl, terminateControl } from "./76-webgl-scene-control-gestures.js";

function pointerSample(input, event) {
    const { x, y, rect } = resolvePointer(input.state, event);
    const inside = x >= 0 && y >= 0 && x < rect.width && y < rect.height;
    const hit = inside ? input.bindings.hit(x, y) : null;
    const root = hit && input.state.objectGroups.get(hit.objectId);
    const target = root?.bindingSource && !root.bindingError ? resolveNode(input.state, hit.target).object : null;
    return { event, xCss: x, yCss: y, hit, target };
}

function consume(event) {
    event.preventDefault();
    event.stopImmediatePropagation();
}

function down(input, event) {
    if (input.active) {
        consume(event);
        return;
    }
    input.suppression = null;
    if (event.isPrimary === false || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
        input.state.dragState || !input.targets.size) {
        return;
    }
    const sample = pointerSample(input, event);
    const entry = input.targets.get(sample.target)?.get(event.button);
    if (!entry || (entry.control.kind === "TouchSurface" && !sample.hit.uv)) {
        return;
    }
    consume(event);
    beginControl(input, entry, sample);
}

function update(input, event, end) {
    const gesture = input.active;
    if (!gesture) {
        if (!end && input.hoverEnabled) {
            updateHover(input, pointerSample(input, event));
        }
        return;
    }
    consume(event);
    if (gesture.pointerId !== event.pointerId) {
        return;
    }
    const events = end ? [] : event.getCoalescedEvents?.() ?? [];
    for (const item of events.length ? events : [event]) {
        const sample = !events.length || item === events.at(-1) || gesture.entry.control.kind === "TouchSurface"
            ? pointerSample(input, item) : null;
        const inside = sample?.target === gesture.entry.node.object;
        const distance = controlDistance(input.state, gesture.frame, item);
        if (sample) {
            gesture.sample = sample;
        }
        const valueHit = inside ? sample.hit : projectTouch(input.state, gesture.frame, item);
        if (!accumulateControl(gesture, distance, valueHit)) {
            terminateControl(input, inside ? "InvalidValue" : "Outside");
            return;
        }
        if (gesture.dirty && !end) {
            input.coalescedMoves++;
        }
        gesture.dirty = true;
    }
    if (end) {
        terminateControl(input, null, gesture.sample.target === gesture.entry.node.object);
    } else {
        input.state.scheduleRender("control-preview");
    }
}

function updateHover(input, sample) {
    if (sample?.target === input.hover?.target) {
        return;
    }
    if (input.hover) {
        sendPointer(input, "Leave", input.hover);
    }
    input.hover = sample?.target ? sample : null;
    if (input.hover) {
        sendPointer(input, "Enter", sample);
    }
}

function suppress(input, event) {
    const last = input.suppression;
    if (!last || performance.now() > last.expires || event.button !== last.button ||
        (event.pointerId != null && event.pointerId !== last.pointerId) ||
        Math.hypot(event.clientX - last.x, event.clientY - last.y) > 2) {
        return;
    }
    if (event.type === "click") {
        if (last.click) {
            return;
        }
        last.click = true;
    } else {
        input.suppression = null;
    }
    consume(event);
}

export function attachControlPointers(input, signal) {
    const canvas = input.state.renderer.domElement;
    const capture = { capture: true, signal };
    canvas.addEventListener("pointerdown", event => down(input, event), capture);
    canvas.addEventListener("pointermove", event => update(input, event, false), capture);
    canvas.addEventListener("pointerup", event => update(input, event, true), capture);
    canvas.addEventListener("pointerleave", () => updateHover(input, null), capture);
    for (const type of ["pointercancel", "lostpointercapture"]) {
        canvas.addEventListener(type, event => {
            if (input.active?.pointerId === event.pointerId) {
                consume(event);
                terminateControl(input, type === "pointercancel" ? "PointerCancel" : "CaptureLost");
            }
        }, capture);
    }
    for (const type of ["click", "dblclick"]) {
        canvas.addEventListener(type, event => suppress(input, event), capture);
    }
    window.addEventListener("keydown", event => {
        if (event.key === "Escape" && input.active) {
            consume(event);
            terminateControl(input, "Escape");
        }
    }, capture);
    window.addEventListener("blur", () => terminateControl(input, "Blur"), { signal });
    document.addEventListener("visibilitychange", () => {
        if (document.hidden) {
            terminateControl(input, "Hidden");
        }
    }, { signal });
}
