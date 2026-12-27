export function fail(code, target = null) {
    throw Object.assign(new Error(code), { code, target });
}

export function describeTemplate(gltf, template) {
    const source = gltf.parser.json;
    const authored = new Map();
    template.traverse(object => {
        const index = gltf.parser.associations.get(object)?.nodes;
        if (index == null) return;
        const node = source.nodes[index];
        authored.set(object, { index, name: node.name ?? null, matrix: node.matrix });
    });
    const clips = gltf.animations ?? [];
    const clipInfo = clips.map((clip, index) => {
        const original = source.animations[index];
        const channels = original.channels.filter(c => c.target.node != null).map(({ target }) => ({
            index: target.node, property: target.path
        }));
        return { index, name: original.name ?? null, duration: clip.duration, channels };
    });
    return { authored, clips, clipInfo };
}

export function instance(state, objectId) {
    const root = state.objectGroups.get(objectId);
    if (!root) fail("UnknownObject", objectId);
    if (root.bindingError) fail("SourceFailed", objectId);
    if (!root.bindingSource) fail("NotReady", objectId);
    return root.bindingIndex ??= buildIndex(root, objectId);
}

function buildIndex(root, objectId) {
    const { model, template } = root.bindingSource;
    const generation = root.userData.generation;
    const nodes = new Map();
    const paths = new Map();
    const names = new Map();
    const trackTargets = new Map();
    const meshes = [];
    const rootNode = makeNode(model, null, null, null, null);
    function makeNode(object, index, path, name, parent) {
        if (object.matrixAutoUpdate) object.updateMatrix();
        return { object, index, path, name, parent, objectId, generation, meshes: [], rest: object.matrix.clone(), pose: pose(object) };
    }
    function visit(object, original, parent) {
        if (original && (object.children.length !== original.children.length || original.type !== object.type)) {
            fail("UnsupportedTransform", objectId);
        }
        const source = template?.authored.get(original);
        if (original) trackTargets.set(original.name || original.uuid, object);
        let node = parent;
        if (source) {
            const { index, name, matrix } = source;
            if (matrix && !object.isBone) {
                object.matrix.fromArray(matrix);
                object.matrixAutoUpdate = false;
            }
            node = makeNode(object, index, (parent.path ?? "") + "/" + index, name, parent.index);
            if (nodes.has(index)) fail("AmbiguousNode", objectId);
            nodes.set(index, node);
            paths.set(node.path, node);
            if (name != null) {
                const matches = names.get(name) ?? [];
                matches.push(node);
                names.set(name, matches);
            }
        }
        if (object.isMesh) {
            const primitive = node.meshes.push(object) - 1;
            meshes.push({ mesh: object, node, primitive });
        }
        object.children.forEach((child, i) => visit(child, original?.children[i], node));
    }
    visit(model, template?.template, rootNode);
    return { root, model, nodes, paths, names, meshes, generation, rootNode, trackTargets,
        clips: template?.clips ?? [], clipInfo: template?.clipInfo ?? [] };
}

export function resolveNode(state, ref) {
    if (!ref || typeof ref.objectId !== "string" || !ref.objectId.trim() || ref.objectId.length > 256 ||
        (ref.root != null && typeof ref.root !== "boolean") ||
        [ref.root === true, ref.index != null, ref.path != null, ref.name != null].filter(Boolean).length !== 1) {
        fail("InvalidValue", ref?.objectId);
    }
    const item = instance(state, ref.objectId);
    if (ref.root) return item.rootNode;
    let node;
    if (ref.index != null) {
        if (!Number.isSafeInteger(ref.index) || ref.index < 0) fail("InvalidValue", ref.objectId);
        node = item.nodes.get(ref.index);
    } else if (ref.path != null) {
        if (typeof ref.path !== "string" || ref.path.length > 2048 || !/^(?:\/(?:0|[1-9]\d*))+$/.test(ref.path)) {
            fail("InvalidValue", ref.objectId);
        }
        node = item.paths.get(ref.path);
    } else {
        if (typeof ref.name !== "string" || !ref.name.trim() || ref.name.length > 256) fail("InvalidValue", ref.objectId);
        const matches = item.names.get(ref.name);
        if (matches?.length > 1) fail("AmbiguousNode", ref.objectId);
        node = matches?.[0];
    }
    return node ?? fail("MissingNode", ref.objectId);
}

export function resolveMaterial(state, ref) {
    const node = resolveNode(state, ref?.node);
    const { primitive = 0, slot = 0 } = ref;
    if (![primitive, slot].every(i => Number.isSafeInteger(i) && i >= 0)) fail("InvalidValue", node.objectId);
    const mesh = node.meshes[primitive];
    const material = Array.isArray(mesh?.material) ? mesh.material[slot] : slot === 0 && mesh?.material;
    if (!material) fail("MissingSlot", node.objectId);
    return { node, mesh, material, slot };
}

function pose(object) {
    const { x, y, z, w } = object.quaternion;
    return { position: object.position.clone(), rotation: { x, y, z, w }, scale: object.scale.clone() };
}

export function modelInfo(state, objectId) {
    if (!state) return null;
    const identity = bindingIdentity(state, objectId);
    try {
        const item = instance(state, objectId);
        const nodes = Array.from(item.nodes.values(), node => ({
            index: node.index, path: node.path, name: node.name, parent: node.parent, rest: node.pose,
            current: pose(node.object),
            materialSlotCounts: node.meshes.map(mesh => Array.isArray(mesh.material) ? mesh.material.length : 1)
        }));
        return { objectId, identity, status: "Ready", nodes, clips: item.clipInfo };
    } catch (error) {
        if (!error.code) throw error;
        return { objectId, identity, status: error.code, nodes: [], clips: [] };
    }
}

export function bindingIdentity(state, objectId) {
    state.viewEpoch ??= Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-");
    state.bindingSequence = (state.bindingSequence ?? 0) + 1;
    return { epoch: state.viewEpoch, revision: state.bindings?.revision ?? 0,
        generation: state.objectGroups.get(objectId)?.userData.generation ?? 0, sequence: state.bindingSequence };
}
