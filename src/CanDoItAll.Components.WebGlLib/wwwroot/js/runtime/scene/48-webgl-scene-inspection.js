import { THREE, clamp, resolveObjectPosition, resolveObjectSize } from "./02-webgl-scene-core.js";
import { fail, instance } from "./43-webgl-scene-identity.js";

export function validateInspection(camera, limits) {
    if (!limits) return;
    const { near, far, minDistance, maxDistance, minPolarAngle, maxPolarAngle, minZoom, maxZoom } = limits;
    if (![near, far, minDistance, maxDistance, minPolarAngle, maxPolarAngle, minZoom, maxZoom].every(Number.isFinite) ||
        (camera?.projectionMode !== "orthographic" && near <= 0) || far <= near || minDistance <= 0 || maxDistance < minDistance ||
        minPolarAngle < 0 || maxPolarAngle > Math.PI || minPolarAngle > maxPolarAngle || minZoom <= 0 || maxZoom < minZoom) {
        fail("InvalidValue");
    }
}

export function setInspection(state, limits, initial) {
    const { camera, controls } = state;
    const orthographic = camera.isOrthographicCamera;
    camera.near = limits?.near ?? (orthographic ? -1000 : 0.1);
    camera.far = limits?.far ?? 4000;
    controls.minDistance = limits?.minDistance ?? 4;
    controls.maxDistance = limits?.maxDistance ?? 160;
    controls.minPolarAngle = limits?.minPolarAngle ?? 0.22;
    controls.maxPolarAngle = limits?.maxPolarAngle ?? Math.PI / 2.12;
    controls.minZoom = limits?.minZoom ?? 0;
    controls.maxZoom = limits?.maxZoom ?? Infinity;
    if (orthographic) camera.zoom = limits ? clamp(camera.zoom, limits.minZoom, limits.maxZoom) : 1;
    if (initial && (!state.options.autoFitOnCreate || state.sceneModel.interaction?.fitViewOnCreate === false)) state.applyInspectionCamera(state.initialCamera);
    camera.updateProjectionMatrix();
    controls.update();
}

export function visualBounds(state, id) {
    if (!state.bindings || !state.objectGroups.get(id)?.bindingSource) return null;
    const item = instance(state, id);
    item.root.updateWorldMatrix(true, true);
    const bounds = new THREE.Box3();
    item.model.traverseVisible(object => {
        if (!object.isMesh) return;
        const local = new THREE.Box3();
        if (object.isSkinnedMesh || object.isInstancedMesh) {
            object.computeBoundingBox();
            local.copy(object.boundingBox);
        } else {
            if (!object.geometry.boundingBox) object.geometry.computeBoundingBox();
            local.copy(object.geometry.boundingBox);
        }
        bounds.union(local.applyMatrix4(object.matrixWorld));
    });
    return bounds.isEmpty() ? null : bounds;
}

export function buildObjectBounds(state) {
    if (!state.sceneModel.objects?.length) {
        return null;
    }

    const bounds = new THREE.Box3();
    for (const sceneObject of state.sceneModel.objects) {
        const visual = visualBounds(state, sceneObject.id);
        if (visual) {
            bounds.union(visual);
            continue;
        }
        const position = resolveObjectPosition(sceneObject);
        const size = resolveObjectSize(sceneObject);
        bounds.expandByPoint(new THREE.Vector3(position.x - size.x / 2, position.y, position.z - size.z / 2));
        bounds.expandByPoint(new THREE.Vector3(position.x + size.x / 2, position.y + size.y, position.z + size.z / 2));
    }

    return bounds;
}
