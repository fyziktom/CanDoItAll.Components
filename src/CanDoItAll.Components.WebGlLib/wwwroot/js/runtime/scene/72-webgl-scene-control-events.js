import { fail } from "./43-webgl-scene-identity.js";
import { paintControl } from "./74-webgl-scene-control-geometry.js";

const maxCallbacks = 64;
const maxPending = 16;

export function canBeginControl(input, entry) {
    if (input.queue.length <= maxCallbacks - 4 && input.pending.size < maxPending) {
        input.saturated = false;
        return true;
    }
    if (!input.saturated) {
        input.saturated = true;
        input.bindings.emit("Failed", entry.node.objectId, entry.control.id, "CapacityExceeded");
    }
    return false;
}

function enqueue(input, name, data, optional = false) {
    if (input.state.disposed || (optional && input.queue.length >= maxCallbacks - 4)) {
        return;
    }
    input.queue.push({ name, data });
    input.queuePeak = Math.max(input.queuePeak, input.queue.length);
    if (!input.sending) {
        void send(input);
    }
}

async function send(input) {
    input.sending = true;
    while (input.queue.length && !input.state.disposed) {
        const { name, data } = input.queue.shift();
        try {
            await input.bindings.notify(name, data);
        } catch {
            if (!input.state.disposed && input.state.bindings === input.bindings) {
                input.bindings.emit("Failed", data.capturedTarget?.objectId ?? null, data.bindingId ?? null, "SourceFailed");
            }
        }
    }
    input.sending = false;
}

function eventIdentity(input, gesture, phase, objectId) {
    const identity = input.bindings.identity(objectId);
    return phase === "Cancel" ? { ...gesture.start, sequence: identity.sequence } : identity;
}

export function sendPointer(input, phase, sample, gesture = null, cancellationReason = null) {
    const { event, xCss, yCss, hit } = sample;
    const target = gesture?.entry.control.target;
    const identity = eventIdentity(input, gesture, phase, target?.objectId ?? hit.objectId);
    enqueue(input, "PointerChanged", {
        identity, phase, gestureId: gesture?.id ?? 0, pointerId: event.pointerId,
        pointerType: event.pointerType, isPrimary: event.isPrimary, button: event.button, buttons: event.buttons,
        altKey: event.altKey, ctrlKey: event.ctrlKey, shiftKey: event.shiftKey, metaKey: event.metaKey,
        xCss, yCss, movementX: event.movementX, movementY: event.movementY, pressure: event.pressure ?? null,
        capturedTarget: target ?? null, hit, cancellationReason
    }, phase === "Move" || !gesture);
}

export function sendControl(input, gesture, phase) {
    const { entry, previous, proposed, stepDelta } = gesture;
    const identity = eventIdentity(input, gesture, phase, entry.node.objectId);
    const data = {
        identity, phase, previous, proposed, stepDelta,
        bindingId: entry.control.id, gestureId: gesture.id, kind: entry.control.kind,
        input: gesture.key ? "Keyboard" : "Pointer"
    };
    if (phase === "End") {
        if (entry.control.localOnly) {
            entry.accepted = entry.display;
        } else {
            const decision = { identity, entry, gestureId: gesture.id, stepDelta, value: entry.display };
            entry.decisions.push(decision);
            input.pending.set(gesture.id, decision);
            decision.timer = setTimeout(() => settle(input, decision, "Timeout"), entry.control.acknowledgementTimeoutMs);
        }
    }
    enqueue(input, "ControlChanged", data, phase === "Change");
}

export function reconcileControl(input, ack) {
    const decision = input.pending.get(ack?.gestureId);
    const expected = decision?.identity;
    const actual = ack?.identity;
    if (!decision || !actual || decision.entry.control.id !== ack.bindingId || typeof ack.accepted !== "boolean" ||
        actual.epoch !== expected.epoch || actual.revision !== expected.revision || actual.generation !== expected.generation ||
        actual.sequence !== expected.sequence || decision.outcome || input.bindings.revision !== actual.revision) {
        fail("StaleGeneration", ack?.bindingId);
    }
    settle(input, decision, ack.accepted ? "Accepted" : "Rejected");
}

function settle(input, decision, outcome) {
    const { entry } = decision;
    decision.outcome = outcome;
    clearTimeout(decision.timer);

    const relative = entry.control.kind === "RotaryEncoder";
    while (entry.decisions[0]?.outcome) {
        const next = entry.decisions.shift();
        input.pending.delete(next.gestureId);
        if (next.outcome === "Accepted") {
            entry.accepted = relative ? { scalar: entry.accepted.scalar + next.stepDelta } : next.value;
        } else {
            input.bindings.emit("Failed", entry.node.objectId, entry.control.id, next.outcome);
        }
    }

    let display = entry.accepted;
    if (relative) {
        const total = entry.decisions.reduce((sum, current) => sum + current.stepDelta, 0);
        display = { scalar: display.scalar + total };
        if (input.active?.entry === entry) {
            input.active.previous = display;
            display = { scalar: display.scalar + input.active.stepDelta };
            input.active.proposed = display;
        }
    }
    if (display.scalar !== entry.display.scalar || display.active !== entry.display.active || display.point !== entry.display.point) {
        entry.display = display;
        paintControl(entry, display);
        input.state.scheduleRender("control-reconcile");
    }
}

export function forgetProposals(input, entry) {
    for (const decision of entry.decisions) {
        clearTimeout(decision.timer);
        input.pending.delete(decision.gestureId);
    }
    entry.decisions.length = 0;
    entry.display = entry.accepted;
}
