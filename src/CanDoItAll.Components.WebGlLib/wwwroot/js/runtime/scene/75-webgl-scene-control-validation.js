import { fail } from "./43-webgl-scene-identity.js";

const kinds = ["MomentaryButton", "ToggleSwitch", "RotaryKnob", "RotaryEncoder", "SteppedSelector", "LinearSlider", "Lever", "TouchSurface"];
const buttons = ["Primary", "Auxiliary", "Secondary"];

function valid(condition) {
    if (!condition) {
        fail("InvalidValue");
    }
}

function finiteVector(vector, direction = false) {
    valid([vector?.x, vector?.y, vector?.z].every(Number.isFinite));
    if (direction) {
        const length = vector.x ** 2 + vector.y ** 2 + vector.z ** 2;
        valid(Number.isFinite(length) && length > 1e-18);
    }
}

function validatePreview(preview, kind) {
    valid(preview.target);
    valid(["Rotate", "Translate", "Point"].includes(preview.kind));
    valid(Number.isFinite(preview.scale));
    valid((preview.kind === "Point") === (kind === "TouchSurface"));
    finiteVector(preview.axis, true);
    if (preview.pivot != null) {
        valid(preview.kind === "Rotate");
        finiteVector(preview.pivot);
    }
    valid((preview.kind === "Point") === (preview.secondAxis != null));
    if (preview.secondAxis != null) {
        finiteVector(preview.secondAxis, true);
    }
}

export function validateControl(control, keys) {
    const { id, kind, value, count, step, minimum, maximum, gain, neutral } = control || {};
    valid(typeof id === "string" && id.trim() && id.length <= 256);
    valid(kinds.includes(kind) && buttons.includes(control.button));
    valid(control.target);
    finiteVector(control.axis, true);
    finiteVector(control.pivot);
    valid([minimum, maximum, gain, neutral].every(Number.isFinite) && minimum < maximum && gain > 0);
    const { changesPerSecond, acknowledgementTimeoutMs } = control;
    valid(Number.isInteger(changesPerSecond) && changesPerSecond >= 0 && changesPerSecond <= 60);
    valid(Number.isInteger(acknowledgementTimeoutMs) && acknowledgementTimeoutMs >= 50 && acknowledgementTimeoutMs <= 60000);
    valid([control.wrap, control.reverse, control.spring, control.cancelOutside, control.disabled, control.localOnly]
        .every(flag => typeof flag === "boolean"));
    valid(!control.wrap || kind === "SteppedSelector");
    valid(!control.spring || kind === "Lever");
    valid(!control.cancelOutside || kind === "TouchSurface");
    valid(kind === "SteppedSelector" ? Number.isInteger(count) && count >= 2 && count <= 65536 : count == null);
    valid(step != null || (kind !== "RotaryEncoder" && kind !== "SteppedSelector"));
    if (step != null) {
        valid(Number.isFinite(step) && step > 0 && kind !== "MomentaryButton" && kind !== "ToggleSwitch");
    }

    const element = control.keyboardElement;
    if (element != null && !control.disabled) {
        valid(element.tagName === "BUTTON" && element.isConnected && element.ownerDocument === document && !keys.has(element));
        keys.add(element);
    }
    if (control.preview != null) {
        validatePreview(control.preview, kind);
    }

    if (kind === "MomentaryButton" || kind === "ToggleSwitch") {
        valid(value == null || (typeof value.active === "boolean" && value.scalar == null && value.point == null));
        valid(kind !== "MomentaryButton" || !value?.active);
    } else if (kind === "TouchSurface") {
        if (value != null) {
            valid(value.active == null && value.scalar == null);
            valid([value.point?.x, value.point?.y].every(x => Number.isFinite(x) && x >= 0 && x <= 1));
        }
    } else {
        valid(value == null || (value.active == null && value.point == null && Number.isFinite(value.scalar)));
        const scalar = value?.scalar ?? (control.spring ? neutral : 0);
        if (kind === "SteppedSelector") {
            valid(Number.isInteger(scalar) && scalar >= 0 && scalar < count);
        } else if (kind === "RotaryEncoder") {
            valid(Number.isSafeInteger(scalar));
        } else {
            valid(scalar >= minimum && scalar <= maximum);
            valid(kind !== "Lever" || (neutral >= minimum && neutral <= maximum));
            valid(!control.spring || scalar === neutral);
        }
    }
    return buttons.indexOf(control.button);
}
