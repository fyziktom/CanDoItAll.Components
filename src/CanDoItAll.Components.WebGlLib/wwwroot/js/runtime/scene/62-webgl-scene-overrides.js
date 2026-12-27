import { poseKeys, readPose } from "./61-webgl-scene-poses.js";
import { requestedFields } from "./65-webgl-scene-node-fields.js";

function capture(target, key) {
    if (key === "opacity") {
        return { opacity: target.opacity, transparent: target.transparent };
    }
    const value = key === "rotation" ? target.quaternion : target[key];
    return value?.clone?.() ?? value;
}

function assign(target, key, value) {
    if (key === "opacity") {
        if (target.transparent !== value.transparent) {
            target.needsUpdate = true;
        }
        target.transparent = value.transparent;
        target.opacity = value.opacity;
    } else if (key === "rotation") {
        target.quaternion.copy(value);
    } else if (target[key]?.copy) {
        target[key].copy(value);
    } else {
        target[key] = value;
    }
}

export function planOverrides(state, current, changes, previousDefaults) {
    const requested = requestedFields(state, current, changes);
    const next = new Map(current);
    const edits = [];
    const poses = new Map();
    const targets = new Set([...requested.keys(), ...(previousDefaults?.keys() ?? [])]);
    for (const target of targets) {
        const previous = previousDefaults?.get(target);
        const fields = requested.get(target);
        const retained = new Map(current.get(target));
        const keys = new Set([...(fields?.keys() ?? []), ...(previous?.keys() ?? [])]);
        for (const key of keys) {
            const field = fields?.get(key);
            if (field && previous?.has(key) && previous.get(key).signature === field.signature) {
                continue;
            }
            const prior = retained.get(key);
            if (!prior && field?.value == null) {
                continue;
            }
            const before = capture(target, key);
            const original = prior?.original ?? (poseKeys.includes(key) ? field.node.pose[key] : before);
            if (field?.value == null) {
                retained.delete(key);
            } else {
                retained.set(key, { node: field.node, original });
            }
            const after = field?.value ?? original;
            if (key === "opacity" && after.opacity === 1) {
                after.transparent = original.transparent;
            }
            edits.push({ target, key, before, after });
            if (poseKeys.includes(key)) {
                poses.set(target, { node: field?.node ?? prior.node, matrix: readPose(target).matrix });
            }
        }
        if (retained.size) {
            next.set(target, retained);
        } else {
            next.delete(target);
        }
    }
    return {
        requested,
        next,
        apply(commit) {
            for (const { target, key, before, after } of edits) {
                assign(target, key, commit ? after : before);
            }
            for (const [object, { node, matrix }] of poses) {
                if (!commit) {
                    object.matrix.copy(matrix);
                } else if (!object.matrixAutoUpdate && !poseKeys.some(key => next.get(object)?.has(key))) {
                    object.matrix.copy(node.rest);
                } else {
                    object.updateMatrix();
                }
                object.matrixWorldNeedsUpdate = true;
            }
        }
    };
}

export function clearOverrides(state, live, objectId) {
    for (const [target, fields] of live.overrides) {
        const { node } = fields.values().next().value;
        if (objectId != null && node.objectId !== objectId) {
            continue;
        }
        for (const [key, record] of fields) {
            assign(target, key, record.original);
        }
        if (poseKeys.some(key => fields.has(key))) {
            if (target.matrixAutoUpdate) {
                target.updateMatrix();
            } else {
                target.matrix.copy(node.rest);
            }
            target.matrixWorldNeedsUpdate = true;
        }
        live.overrides.delete(target);
    }
    for (const [target, fields] of live.nodeDefaults) {
        if (objectId == null || fields.values().next().value.node.objectId === objectId) {
            live.nodeDefaults.delete(target);
        }
    }
}
