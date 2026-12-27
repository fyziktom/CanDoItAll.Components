import { clamp } from "./02-webgl-scene-core.js";

const directionKeys = new Map([["ArrowRight", 1], ["ArrowUp", 1], ["ArrowLeft", -1], ["ArrowDown", -1]]);
const endpoints = ["Home", "End"];

export function initialControlValue(control) {
    if (control.value) {
        return control.value;
    }
    switch (control.kind) {
        case "MomentaryButton":
        case "ToggleSwitch":
            return { active: false };
        case "TouchSurface":
            return { point: { x: 0.5, y: 0.5 } };
        default:
            return { scalar: control.spring ? control.neutral : 0 };
    }
}

export function startControlValue(control, baseline, hit) {
    if (control.kind === "MomentaryButton") {
        return { active: true };
    }
    if (control.kind === "TouchSurface" && hit?.uv) {
        return pointValue(hit.uv);
    }
    return baseline;
}

export function endControlValue(gesture, cancelled, inside) {
    const { previous, proposed, entry: { control } } = gesture;
    if (control.kind === "MomentaryButton") {
        return { active: false };
    }
    if (cancelled) {
        return previous;
    }
    if (control.kind === "ToggleSwitch") {
        return { active: inside ? !previous.active : previous.active };
    }
    return proposed;
}

function pointValue({ x, y }) {
    return { point: { x: clamp(x, 0, 1), y: clamp(y, 0, 1) } };
}

function bounded(control, scalar) {
    const { minimum, maximum, step } = control;
    if (!step || scalar >= maximum || scalar <= minimum) {
        return { scalar: clamp(scalar, minimum, maximum) };
    }
    const increments = (scalar - minimum) / step;
    const snapped = minimum + Math.round(increments + Number.EPSILON * Math.abs(increments)) * step;
    return { scalar: clamp(snapped, minimum, maximum) };
}

function applySteps(gesture, delta) {
    const { previous, entry: { control } } = gesture;
    const total = gesture.stepDelta + delta;
    const index = previous.scalar + total;
    if (!Number.isSafeInteger(total) || !Number.isSafeInteger(index)) {
        return false;
    }
    const count = control.count;
    let scalar = index;
    if (control.kind === "SteppedSelector") {
        scalar = control.wrap ? ((index % count) + count) % count : clamp(index, 0, count - 1);
    }
    gesture.stepDelta = total;
    gesture.proposed = { scalar };
    return true;
}

export function accumulateControl(gesture, distance, hit) {
    const { entry: { control }, previous } = gesture;
    if (control.kind === "TouchSurface") {
        if (hit?.uv) {
            gesture.proposed = pointValue(hit.uv);
        }
        return !!hit?.uv || !control.cancelOutside;
    }

    const delta = distance * control.gain * (control.reverse ? -1 : 1);
    if (!Number.isFinite(delta)) {
        return false;
    }

    if (control.kind === "RotaryEncoder" || control.kind === "SteppedSelector") {
        const raw = gesture.remainder + delta;
        const units = raw / control.step;
        const steps = Math.trunc(units + Math.sign(units) * 1e-10);
        gesture.remainder = raw - steps * control.step;
        return applySteps(gesture, steps);
    }
    if (previous.scalar != null) {
        gesture.total += delta;
        gesture.proposed = bounded(control, previous.scalar + gesture.total);
    }
    return true;
}

export function acceptsControlKey(kind, key) {
    const activation = key === " " || key === "Enter";
    if (kind === "MomentaryButton" || kind === "ToggleSwitch") {
        return activation;
    }
    if (kind === "TouchSurface") {
        return activation || directionKeys.has(key);
    }
    if (kind === "LinearSlider" && (key === "PageUp" || key === "PageDown")) {
        return true;
    }
    return directionKeys.has(key) || (kind !== "RotaryEncoder" && endpoints.includes(key));
}

export function applyControlKey(gesture, key) {
    const { entry: { control }, previous } = gesture;
    const sign = control.reverse ? -1 : 1;
    const delta = (directionKeys.get(key) ?? 0) * sign;
    switch (control.kind) {
        case "MomentaryButton":
        case "ToggleSwitch":
            return true;
        case "TouchSurface": {
            const { x, y } = previous.point;
            const step = (control.step ?? 0.05) * delta;
            const horizontal = key === "ArrowRight" || key === "ArrowLeft";
            gesture.proposed = pointValue(horizontal ? { x: x + step, y } : { x, y: y - step });
            return true;
        }
        case "RotaryEncoder":
            return applySteps(gesture, delta);
        case "SteppedSelector":
            return applySteps(gesture, key === "Home" ? -previous.scalar :
                key === "End" ? control.count - 1 - previous.scalar : delta);
        default: {
            const step = control.step ?? (control.maximum - control.minimum) / 100;
            const units = key === "PageUp" ? 10 * sign : key === "PageDown" ? -10 * sign : delta;
            gesture.proposed = bounded(control, key === "Home" ? control.minimum :
                key === "End" ? control.maximum : previous.scalar + units * step);
            return true;
        }
    }
}
