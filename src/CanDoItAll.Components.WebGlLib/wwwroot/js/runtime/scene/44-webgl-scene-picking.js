import { THREE } from "./02-webgl-scene-core.js";
import { instance, fail, bindingIdentity, resolveNode } from "./43-webgl-scene-identity.js";

function visible(object) {
    for (let item = object; item; item = item.parent) {
        if (!item.visible) return false;
    }
    return true;
}

function within(node, targets, model) {
    for (let current = node; current; current = model.nodes.get(current.parent)) {
        if (targets.has(current)) return current;
    }
    return targets.has(model.rootNode) ? model.rootNode : null;
}

export function compilePicks(state, picks) {
    const plans = new Map();
    for (const pick of picks) {
        const { objectId, policy, targets, colliders } = pick;
        if (!objectId || plans.has(objectId) || !Number.isSafeInteger(pick.priority ?? 0) ||
            !["None", "BoundingBox", "Mesh", "NamedNodes", "CustomColliders"].includes(policy) ||
            (policy === "NamedNodes") !== !!targets?.length || (policy === "CustomColliders") !== !!colliders?.length ||
            (targets && (!Array.isArray(targets) || targets.length > 256)) ||
            (colliders && (!Array.isArray(colliders) || colliders.length > 256))) fail("InvalidValue", objectId);
        const plan = { ...pick, entries: [] };
        plans.set(objectId, plan);
        if (policy === "None" || policy === "BoundingBox") continue;
        const model = instance(state, objectId);
        function resolve(ref) {
            if (ref?.objectId !== objectId) fail("InvalidValue", objectId);
            return resolveNode(state, ref);
        }
        if (policy === "CustomColliders") {
            for (const collider of colliders) {
                const target = resolve(collider.target);
                if (!Number.isSafeInteger(collider.priority ?? 0) ||
                    (collider.shape === "Box") !== (collider.size != null) ||
                    (collider.shape === "Sphere") !== (collider.radius != null) ||
                    (collider.shape === "Mesh") !== (collider.proxy != null)) fail("InvalidValue", objectId);
                if (collider.shape === "Mesh") {
                    const proxy = new Set([resolve(collider.proxy)]);
                    const matches = model.meshes.filter(item => within(item.node, proxy, model));
                    if (!matches.length) fail("MissingNode", objectId);
                    for (const match of matches) plan.entries.push({ ...match, target, proxy: true, priority: collider.priority });
                } else {
                    const center = vector(collider.center ?? { x: 0, y: 0, z: 0 });
                    let shape;
                    if (collider.shape === "Box") {
                        const size = vector(collider.size);
                        if (Math.min(...size.toArray()) <= 0) fail("InvalidValue", objectId);
                        shape = new THREE.Box3().setFromCenterAndSize(center, size);
                    } else if (collider.shape === "Sphere" && Number.isFinite(collider.radius) && collider.radius > 0) {
                        shape = new THREE.Sphere(center, collider.radius);
                    } else fail("InvalidValue", objectId);
                    plan.entries.push({ shape, target, priority: collider.priority });
                }
            }
        } else {
            const allowed = new Set((targets ?? []).map(resolve));
            if (allowed.size !== (targets?.length ?? 0)) fail("Conflict", objectId);
            for (const item of model.meshes) {
                const target = policy === "Mesh" ? item.node : within(item.node, allowed, model);
                if (target || pick.blockOccluded) plan.entries.push({ ...item, target, blocked: !target });
            }
        }
    }
    return plans;
}

function vector(value) {
    if (![value?.x, value?.y, value?.z].every(Number.isFinite)) fail("InvalidValue");
    return new THREE.Vector3(value.x, value.y, value.z);
}

function colliderHit(ray, entry) {
    const matrix = entry.target.object.matrixWorld;
    if (!matrix.determinant()) return null;
    const local = ray.clone().applyMatrix4(matrix.clone().invert());
    const shape = entry.shape;
    const point = shape.isSphere ? local.intersectSphere(shape, new THREE.Vector3()) : local.intersectBox(shape, new THREE.Vector3());
    if (!point) return null;
    const localNormal = point.clone().sub(shape.isSphere ? shape.center : shape.getCenter(new THREE.Vector3()));
    if (shape.isBox3) {
        const p = localNormal.clone().divide(shape.getSize(new THREE.Vector3())).toArray();
        const axis = p.map(Math.abs).indexOf(Math.max(...p.map(Math.abs)));
        localNormal.set(0, 0, 0).setComponent(axis, Math.sign(p[axis]));
    }
    const normal = localNormal.applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(matrix));
    point.applyMatrix4(matrix);
    return { point, distance: point.distanceTo(ray.origin), worldNormal: normal };
}

function compare(a, b) {
    return a.distance - b.distance || b.priority - a.priority ||
        (a.objectId < b.objectId ? -1 : a.objectId > b.objectId ? 1 : 0) ||
        (a.node?.index ?? -1) - (b.node?.index ?? -1) || (a.faceIndex ?? -1) - (b.faceIndex ?? -1);
}

function reference(objectId, node) {
    return node?.index != null ? { objectId, index: node.index } : { objectId, root: true };
}

export function hitTest(state, xCss, yCss) {
    if (!state) return null;
    if (![xCss, yCss].every(Number.isFinite)) fail("InvalidValue");
    const { width, height } = state.renderer.domElement.getBoundingClientRect();
    if (width <= 0 || height <= 0 || xCss < 0 || yCss < 0 || xCss > width || yCss > height) return null;
    state.camera.updateWorldMatrix(true, false);
    const caster = state.raycaster;
    caster.layers.mask = state.camera.layers.mask;
    caster.setFromCamera(new THREE.Vector2(2 * xCss / width - 1, 1 - 2 * yCss / height), state.camera);
    let nearest = null;
    for (const [objectId, root] of state.objectGroups) {
        const plan = state.bindings?.picks.get(objectId);
        if (plan?.policy === "None" || !root.visible) continue;
        const broad = !plan || plan.policy === "BoundingBox";
        const entries = broad ? [{ mesh: root.userData.hitMesh }] : plan.entries;
        if (broad && state.bindings?.precise.has(objectId)) continue;
        for (const entry of entries) {
            const mesh = entry.mesh;
            const object = mesh ?? entry.target.object;
            if (!entry.proxy && !entry.shape && !visible(object)) continue;
            object.updateWorldMatrix(true, false);
            if (mesh?.isSkinnedMesh) mesh.computeBoundingSphere();
            const hit = mesh ? caster.intersectObject(mesh, false).find(h => {
                const material = Array.isArray(mesh.material) ? mesh.material[h.face?.materialIndex ?? 0] : mesh.material;
                return entry.proxy || broad || material?.visible;
            }) : colliderHit(caster.ray, entry);
            if (!hit) continue;
            const candidate = { ...hit, ...entry, objectId, root, priority: entry.priority ?? plan?.priority ?? 0 };
            if (!nearest || compare(candidate, nearest) < 0) nearest = candidate;
        }
    }
    if (!nearest || nearest.blocked) return null;
    const { point, distance, objectId, node, target, mesh, primitive, face, uv, faceIndex, instanceId } = nearest;
    const local = target?.object ?? nearest.root;
    local.updateWorldMatrix(true, false);
    if (!local.matrixWorld.determinant()) return null;
    const inverse = local.matrixWorld.clone().invert();
    let normal = nearest.worldNormal ?? null;
    if (node && face && !mesh.isSkinnedMesh && !mesh.morphTargetInfluences) {
        const matrix = mesh.matrixWorld.clone();
        if (instanceId != null) {
            const part = new THREE.Matrix4();
            mesh.getMatrixAt(instanceId, part);
            matrix.multiply(part);
        }
        normal = face.normal.clone().applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(matrix));
    }
    return {
        objectId, identity: bindingIdentity(state, objectId), target: reference(objectId, target),
        leaf: node ? reference(objectId, node) : null, path: node?.path ?? null, name: node?.name ?? null,
        primitive: primitive ?? null, slot: node ? face?.materialIndex ?? 0 : null,
        point, localPoint: point.clone().applyMatrix4(inverse), distance, normal,
        localNormal: normal?.clone().applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(inverse)) ?? null,
        uv: node ? uv ?? null : null, xCss, yCss, triangle: node ? faceIndex ?? null : null, instanceId: instanceId ?? null
    };
}
