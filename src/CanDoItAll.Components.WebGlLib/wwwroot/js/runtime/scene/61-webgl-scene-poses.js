import { THREE } from "./02-webgl-scene-core.js";
import { fail } from "./43-webgl-scene-identity.js";

export const poseKeys = ["position", "rotation", "scale"];

function vector(value, defaultValue = 0) {
    if (value == null) {
        return new THREE.Vector3().setScalar(defaultValue);
    }
    if (![value.x, value.y, value.z].every(Number.isFinite)) {
        fail("InvalidValue");
    }
    return new THREE.Vector3(value.x, value.y, value.z);
}

function quaternion(value) {
    if (value == null) {
        return new THREE.Quaternion();
    }
    const { x, y, z, w } = value;
    const magnitude = Math.hypot(x, y, z, w);
    if (![x, y, z, w, magnitude].every(Number.isFinite) || !magnitude) {
        fail("InvalidValue");
    }
    return new THREE.Quaternion(x / magnitude, y / magnitude, z / magnitude, w / magnitude);
}

export function inverseMatrix(matrix) {
    const determinant = matrix.determinant();
    if (!Number.isFinite(determinant) || determinant === 0) {
        fail("UnsupportedTransform");
    }
    return matrix.clone().invert();
}

export function decomposePose(matrix) {
    const position = new THREE.Vector3();
    const rotation = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    matrix.decompose(position, rotation, scale);
    rotation.normalize();
    const rebuilt = new THREE.Matrix4().compose(position, rotation, scale);
    if (!scale.x || !scale.y || !scale.z || matrix.elements.some((v, i) =>
        !Number.isFinite(v) || !Number.isFinite(rebuilt.elements[i]) ||
        Math.abs(rebuilt.elements[i] - v) > 1e-7 * Math.max(1, Math.abs(v)))) {
        fail("UnsupportedTransform");
    }
    return { position, rotation, scale, matrix };
}

export function readPose(object) {
    const { position, quaternion, scale, matrixAutoUpdate } = object;
    const matrix = matrixAutoUpdate ? new THREE.Matrix4().compose(position, quaternion, scale) : object.matrix.clone();
    return { position: position.clone(), rotation: quaternion.clone(), scale: scale.clone(), matrix, matrixAutoUpdate };
}

export function setPose(object, pose) {
    object.position.copy(pose.position);
    object.quaternion.copy(pose.rotation);
    object.scale.copy(pose.scale);
    object.matrix.copy(pose.matrix);
    object.matrixAutoUpdate = pose.matrixAutoUpdate ?? object.matrixAutoUpdate;
    object.matrixWorldNeedsUpdate = true;
}

export function offsetMatrix(offset) {
    const scale = vector(offset?.scale, 1);
    if (!scale.x || !scale.y || !scale.z) {
        fail("InvalidValue");
    }
    return new THREE.Matrix4().compose(vector(offset?.position), quaternion(offset?.rotation), scale);
}

function applyFields(matrix, change, baseline = decomposePose(matrix)) {
    const position = change.position == null ? baseline.position : vector(change.position);
    const rotation = change.rotation == null ? baseline.rotation : quaternion(change.rotation);
    const scale = change.scale == null ? baseline.scale : vector(change.scale, 1);
    const target = new THREE.Matrix4().compose(position, rotation, scale);
    if (change.pivot != null) {
        const pivot = vector(change.pivot);
        const current = pivot.clone().applyMatrix4(matrix).sub(baseline.position);
        const next = pivot.applyMatrix4(target).sub(position);
        target.setPosition(position.clone().add(current).sub(next));
    }
    return target;
}

export function changedPose(node, previous, change) {
    const space = change.space ?? "Local";
    let local;
    if (space === "World") {
        const parent = node.object.parent;
        parent?.updateWorldMatrix(true, false);
        const frame = parent?.matrixWorld ?? new THREE.Matrix4();
        const target = applyFields(frame.clone().multiply(previous.matrix), change);
        local = inverseMatrix(frame).multiply(target);
    } else if (space === "Rest") {
        const delta = applyFields(new THREE.Matrix4(), change);
        local = node.rest.clone().multiply(delta);
    } else if (space === "Local") {
        local = applyFields(previous.matrix, change, previous);
    } else {
        fail("InvalidValue", node.objectId);
    }
    const next = decomposePose(local);
    if (space === "Local") {
        if (change.scale != null) {
            next.scale = vector(change.scale);
        }
        if (change.rotation != null) {
            next.rotation = quaternion(change.rotation);
        }
    } else if (space === "Rest" && change.scale != null && change.rotation == null) {
        next.scale = vector(change.scale).multiply(node.pose.scale);
    }
    for (const key of poseKeys) {
        if (change[key] == null && !(change.pivot && key === "position")) {
            next[key] = previous[key];
        }
    }
    const composed = new THREE.Matrix4().compose(next.position, next.rotation, next.scale);
    if (space === "World" && composed.elements.some((v, i) =>
        Math.abs(local.elements[i] - v) > 1e-7 * Math.max(1, Math.abs(v)))) {
        fail("UnsupportedTransform", node.objectId);
    }
    return next;
}
