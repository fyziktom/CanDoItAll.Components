import { THREE } from "./02-webgl-scene-core.js";
import { fail, resolveMaterial, resolveNode } from "./43-webgl-scene-identity.js";
import { changedPose, poseKeys, readPose } from "./61-webgl-scene-poses.js";

const materialKeys = ["color", "emissive", "emissiveIntensity", "opacity"];
const resetNames = new Map([...poseKeys, ...materialKeys].map(key => [key[0].toUpperCase() + key.slice(1), key]));
resetNames.set("Visibility", "visible");

function materialValue(material, key, value) {
    if (!(key in material)) {
        fail("MissingSlot");
    }
    if (key === "color" || key === "emissive") {
        if (!material[key]?.isColor || typeof value !== "string" || !/^#[a-fA-F0-9]{6}$/.test(value)) {
            fail("InvalidValue");
        }
        return new THREE.Color(value);
    }
    if (!Number.isFinite(value) || value < 0 || (key === "opacity" && value > 1)) {
        fail("InvalidValue");
    }
    return key === "opacity" ? { opacity: value, transparent: value < 1 || material.transparent } : value;
}

function changeFields(state, node, change, add) {
    const { object } = node;
    const space = change.space ?? "Local";
    const hasPose = poseKeys.some(key => change[key] != null);
    if ((change.pivot != null && change.rotation == null && change.scale == null) ||
        (!hasPose && change.visible == null && change.material == null)) {
        fail("InvalidValue", node.objectId);
    }
    if (hasPose) {
        const pose = changedPose(node, readPose(object), change);
        for (const key of poseKeys) {
            if (change[key] != null || (key === "position" && change.pivot != null)) {
                const signature = JSON.stringify([space, change[key], change.pivot, change.pivot && change.rotation, change.pivot && change.scale]);
                add(object, key, pose[key], signature);
            }
        }
    }
    if (change.visible != null) {
        if (typeof change.visible !== "boolean") {
            fail("InvalidValue");
        }
        add(object, "visible", change.visible, change.visible);
    }
    if (change.material != null) {
        const options = change.material;
        const { material } = resolveMaterial(state, { ...options, node: change.target });
        if (!materialKeys.some(key => options[key] != null)) {
            fail("InvalidValue");
        }
        for (const key of materialKeys) {
            if (options[key] != null) {
                add(material, key, materialValue(material, key, options[key]), options[key]);
            }
        }
    }
}

function resetFields(state, current, node, change, add) {
    const { reset, material: options } = change;
    const key = resetNames.get(reset);
    const slot = reset === "Material" || materialKeys.includes(key);
    if (poseKeys.some(k => change[k] != null) || change.visible != null || change.pivot != null ||
        (options != null && (!slot || materialKeys.some(k => options[k] != null)))) {
        fail("InvalidValue");
    }
    if (slot) {
        const { material } = resolveMaterial(state, { primitive: 0, slot: 0, ...options, node: change.target });
        for (const field of key ? [key] : materialKeys) {
            add(material, field);
        }
    } else if (key || reset === "Pose") {
        for (const field of key ? [key] : poseKeys) {
            add(node.object, field);
        }
    } else if (reset === "Node" || reset === "Model") {
        for (const [target, fields] of current) {
            for (const [field, record] of fields) {
                if (record.node.object === node.object || (reset === "Model" && record.node.objectId === node.objectId)) {
                    add(target, field);
                }
            }
        }
    } else {
        fail("InvalidValue");
    }
}

export function requestedFields(state, current, changes) {
    const requested = new Map();
    const modelWrites = new Map();
    const nodeWrites = new Map();
    for (const change of changes) {
        try {
            const node = resolveNode(state, change.target);
            const modelReset = change.reset === "Model";
            const nodeReset = change.reset === "Node";
            if (modelWrites.get(node.objectId) || nodeWrites.get(node.object) ||
                (modelReset && modelWrites.has(node.objectId)) || (nodeReset && nodeWrites.has(node.object))) {
                fail("Conflict", node.objectId);
            }
            modelWrites.set(node.objectId, modelReset);
            nodeWrites.set(node.object, nodeReset);
            const add = (target, key, value, signature) => {
                const fields = requested.get(target) ?? new Map();
                if (fields.has(key)) {
                    fail("Conflict", node.objectId);
                }
                fields.set(key, { node, value, signature });
                requested.set(target, fields);
            };
            if (change.space != null && !["Local", "Rest", "World"].includes(change.space)) {
                fail("InvalidValue", node.objectId);
            }
            if (change.reset == null || change.reset === "None") {
                changeFields(state, node, change, add);
            } else {
                resetFields(state, current, node, change, add);
            }
        } catch (error) {
            error.index = change.indexInBatch;
            error.target ??= change.target?.objectId;
            throw error;
        }
    }
    return requested;
}
