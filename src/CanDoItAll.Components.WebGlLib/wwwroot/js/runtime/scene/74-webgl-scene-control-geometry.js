import { THREE, toThreeVector } from "./02-webgl-scene-core.js";
import { resolvePointer } from "./24-webgl-scene-notifications.js";
import { fail, resolveNode } from "./43-webgl-scene-identity.js";
import { assertFreeChannels } from "./60-webgl-scene-transactions.js";
import { decomposePose } from "./61-webgl-scene-poses.js";

export function createControlFrame(state, entry, event, hit) {
    const { control, node } = entry;
    if (control.kind === "TouchSurface") {
        return control.cancelOutside ? null : touchFrame(state, hit);
    }
    if (["MomentaryButton", "ToggleSwitch"].includes(control.kind)) {
        return null;
    }
    node.object.updateWorldMatrix(true, false);
    const inverse = node.object.matrixWorld.clone().invert();
    const axis = toThreeVector(control.axis).normalize();
    const pivot = toThreeVector(control.pivot);
    const linear = control.kind === "LinearSlider";
    const frame = { inverse, axis, pivot, linear, caster: new THREE.Raycaster() };
    const ray = localRay(state, frame, event);
    const normal = linear ? ray.direction.clone().projectOnPlane(axis).normalize() : axis;
    const origin = toThreeVector(hit.point).applyMatrix4(inverse);
    if (!linear) {
        pivot.addScaledVector(axis, origin.clone().sub(pivot).dot(axis));
    }
    frame.plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, origin);
    frame.previous = sample(frame, ray);
    return frame;
}

function touchFrame(state, hit) {
    if (!hit.leaf || hit.triangle == null) {
        return null;
    }
    const mesh = resolveNode(state, hit.leaf).meshes[hit.primitive];
    const { index, attributes } = mesh.geometry;
    const matrix = mesh.matrixWorld.clone();
    if (hit.instanceId != null) {
        const local = new THREE.Matrix4();
        mesh.getMatrixAt(hit.instanceId, local);
        matrix.multiply(local);
    }
    const indices = [0, 1, 2].map(i => hit.triangle * 3 + i).map(i => index ? index.getX(i) : i);
    const triangle = new THREE.Triangle(...indices.map(i => mesh.getVertexPosition(i, new THREE.Vector3())));
    const uvs = indices.map(i => new THREE.Vector2().fromBufferAttribute(attributes.uv, i));
    return {
        triangle, uvs, plane: triangle.getPlane(new THREE.Plane()),
        caster: new THREE.Raycaster(), inverse: matrix.invert()
    };
}

export function projectTouch(state, frame, event) {
    if (!frame?.triangle) {
        return null;
    }
    const point = localRay(state, frame, event).intersectPlane(frame.plane, new THREE.Vector3());
    return point ? { uv: frame.triangle.getInterpolation(point, ...frame.uvs, new THREE.Vector2()) } : null;
}

function localRay(state, frame, event) {
    frame.caster.setFromCamera(resolvePointer(state, event).ndc, state.camera);
    return frame.caster.ray.applyMatrix4(frame.inverse);
}

function sample(frame, ray) {
    if (Math.abs(frame.plane.normal.dot(ray.direction)) < 1e-8) {
        return null;
    }
    const point = ray.intersectPlane(frame.plane, new THREE.Vector3());
    if (!point || frame.linear) {
        return point;
    }
    const radial = point.sub(frame.pivot);
    return radial.lengthSq() > 1e-12 ? radial.normalize() : null;
}

export function controlDistance(state, frame, event) {
    if (!frame || frame.triangle) {
        return 0;
    }

    const previous = frame.previous;
    const next = sample(frame, localRay(state, frame, event));
    frame.previous = next;
    if (!next || !previous) {
        return 0;
    }

    if (frame.linear) {
        return next.clone().sub(previous).dot(frame.axis);
    }
    return Math.atan2(frame.axis.dot(previous.clone().cross(next)), previous.dot(next));
}

export function preparePreview(state, control, channels) {
    const preview = control.preview;
    if (!preview) {
        return null;
    }

    const { object, rest } = resolveNode(state, preview.target);
    if (channels.has(object)) {
        fail("Conflict", control.id);
    }

    const rotate = preview.kind === "Rotate";
    const fields = rotate ? ["rotation"] : ["position"];
    if (preview.pivot) {
        fields.push("position");
    }
    assertFreeChannels(state, object, fields);
    channels.set(object, new Set(fields));

    const { position, rotation, scale } = decomposePose(rest);
    const axis = toThreeVector(preview.axis).normalize();
    const second = preview.secondAxis ? toThreeVector(preview.secondAxis).normalize() : null;
    const pivot = toThreeVector(preview.pivot).multiply(scale);
    return { object, position, rotation, scale, rotate, pivot, axis, second, fields };
}

export function paintControl(entry, value, overrides = null) {
    if (!entry.preview) {
        return;
    }
    const { object, position, rotation, scale, rotate, pivot, axis, second, fields } = entry.preview;
    const factor = entry.control.preview.scale;
    if (fields.includes("position") && !overrides?.has("position")) {
        object.position.copy(position);
    }
    if (rotate && !overrides?.has("rotation")) {
        object.quaternion.copy(rotation);
    }
    if (value) {
        const amount = (value.scalar ?? value.point?.x ?? Number(value.active)) * factor;
        if (rotate) {
            object.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(axis, amount)).normalize();
            if (fields.includes("position")) {
                object.position.add(pivot.clone().applyQuaternion(rotation))
                    .sub(pivot.clone().applyQuaternion(object.quaternion));
            }
        } else {
            const offset = axis.clone().multiplyScalar(amount);
            if (second) {
                offset.addScaledVector(second, value.point.y * factor);
            }
            object.position.add(offset.multiply(scale).applyQuaternion(rotation));
        }
    }
    object.updateMatrix();
    object.updateWorldMatrix(true, false);
}
