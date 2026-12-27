import { fail } from "./43-webgl-scene-identity.js";

export function normalizeBindings(snapshot) {
    const desired = { picks: [], nodes: [], attachments: [], controls: [], surfaces: [], ...snapshot };
    if (!Number.isSafeInteger(desired.revision) || desired.revision < 0) fail("InvalidValue");
    for (const [key, cap] of [["picks", 4096], ["nodes", 1024], ["attachments", 256], ["controls", 256], ["surfaces", 16]]) {
        if (!Array.isArray(desired[key]) || desired[key].length > cap || desired[key].some(x => !x)) fail("InvalidValue");
    }
    const controls = desired.controls.map(({ keyboardElement, ...control }) => control);
    const copy = structuredClone({ ...desired, controls });
    copy.controls.forEach((control, i) => { control.keyboardElement = desired.controls[i].keyboardElement; });
    return copy;
}

export function bindingKey(state, desired) {
    state.bindingElements ??= new WeakMap();
    return JSON.stringify(desired, (key, value) => {
        if (key !== "keyboardElement" || value == null) return value;
        if (!(value instanceof Element)) fail("InvalidValue");
        if (!state.bindingElements.has(value)) {
            state.elementSequence = (state.elementSequence ?? 0) + 1;
            state.bindingElements.set(value, state.elementSequence);
        }
        return state.bindingElements.get(value);
    });
}

export function requiredModels(desired) {
    const ids = new Set(desired.nodes.map(n => n.target?.objectId));
    for (const pick of desired.picks) {
        if (pick.policy !== "BoundingBox" && pick.policy !== "None") ids.add(pick.objectId);
    }
    for (const edge of desired.attachments) {
        ids.add(edge.parent?.objectId);
        ids.add(edge.child?.objectId);
    }
    for (const control of desired.controls) {
        ids.add(control.target?.objectId);
        if (control.preview) ids.add(control.preview.target?.objectId);
    }
    for (const surface of desired.surfaces) {
        for (const dest of surface.destinations ?? []) ids.add(dest.target?.node?.objectId);
        for (const id of surface.includedObjectIds ?? []) ids.add(id);
    }
    return ids;
}

export function planBindings(state, desired) {
    const ids = requiredModels(desired);
    const precise = new Set(desired.picks.filter(p => p.policy !== "BoundingBox").map(p => p.objectId));
    let waiting = false;
    for (const id of ids) {
        const root = state.objectGroups.get(id);
        if (!root) fail("UnknownObject", id);
        if (root.bindingError) fail("SourceFailed", id);
        if (!root.bindingSource) waiting = true;
    }
    const selection = waiting ? desired.picks.filter(p => !state.objectGroups.get(p.objectId)?.bindingError &&
        (p.policy === "None" || p.policy === "BoundingBox" || state.objectGroups.get(p.objectId)?.bindingSource)) : desired.picks;
    return { ids, precise, selection, waiting };
}
