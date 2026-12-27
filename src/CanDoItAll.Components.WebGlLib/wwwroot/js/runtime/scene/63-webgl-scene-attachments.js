import { THREE } from "./02-webgl-scene-core.js";
import { hasObjectMotion } from "./29-webgl-scene-motion-queues.js";
import { fail, instance, resolveNode } from "./43-webgl-scene-identity.js";
import { decomposePose, inverseMatrix, offsetMatrix, readPose, setPose } from "./61-webgl-scene-poses.js";

function orderedGraph(edges) {
    const sorted = new Map();
    const visiting = new Set();
    for (const edge of edges.values()) {
        const pending = [];
        let current = edge;
        while (current && !sorted.has(current.id)) {
            if (visiting.has(current.id)) {
                fail("Cycle", current.id);
            }
            visiting.add(current.id);
            pending.push(current);
            current = edges.get(current.parentId);
        }
        for (const next of pending.reverse()) {
            sorted.set(next.id, next);
        }
    }
    return sorted;
}

function mountMatrix(root, target) {
    const result = new THREE.Matrix4();
    for (let current = target; current !== root; current = current.parent) {
        if (!current) {
            fail("InvalidValue");
        }
        if (current.matrixAutoUpdate) {
            current.updateMatrix();
        }
        result.premultiply(current.matrix);
    }
    return result;
}

function makeEdge(state, command) {
    const child = resolveNode(state, command.child);
    const parent = resolveNode(state, command.parent);
    const id = child.objectId;
    const root = instance(state, id).root;
    const parentRoot = instance(state, parent.objectId).root;
    const mount = command.child.root ? root : child.object;
    const anchor = command.parent.root ? parentRoot : parent.object;
    if (root.parent !== state.scene || parentRoot.parent !== state.scene || command.restorePrior ||
        (command.keepWorld && command.offset)) {
        fail("InvalidValue", id);
    }
    if (hasObjectMotion(state, id) || state.dragState?.objectId === id) {
        fail("Conflict", id);
    }

    const offset = command.keepWorld ? null : offsetMatrix(command.offset);
    return { id, root, child: mount, parent: anchor, parentId: parent.objectId, offset, prior: readPose(root) };
}

function writeBase(state, edge, pose) {
    const object = state.objectLookup.get(edge.id);
    if (!object) {
        return;
    }
    const { x, y, z } = edge.root.rotation;
    object.position = { ...pose.position };
    object.rotation = { x, y, z };
    object.scale = { ...pose.scale };
}

function detach(state, edge, prior) {
    const pose = prior ? edge.prior : readPose(edge.root);
    if (prior) {
        setPose(edge.root, pose);
    }
    writeBase(state, edge, pose);
    state.bindings.sync(edge.id);
}

export function planAttachments(state, current, changes) {
    const next = new Map(current);
    const detaches = new Map();
    const backups = new Map();
    for (const command of changes) {
        const id = command.child?.objectId;
        if ((command.keepWorld != null && typeof command.keepWorld !== "boolean") ||
            (command.restorePrior != null && typeof command.restorePrior !== "boolean")) {
            fail("InvalidValue", id);
        }
        if (!command.parent) {
            resolveNode(state, command.child);
            if (command.offset || command.keepWorld) {
                fail("InvalidValue", id);
            }
            if (!next.has(id) || detaches.has(id) || !current.has(id)) {
                fail("Conflict", id);
            }
            detaches.set(id, command.restorePrior);
            next.delete(id);
        } else {
            if (next.has(id)) {
                fail("Conflict", id);
            }
            next.set(id, makeEdge(state, command));
        }
    }
    const graph = orderedGraph(next);
    for (const [id, edge] of new Map([...current, ...graph])) {
        const { position, rotation, scale } = state.objectLookup.get(id);
        backups.set(id, { root: edge.root, pose: readPose(edge.root), base: { position, rotation, scale } });
    }

    return {
        graph,
        commit() {
            for (const [id, prior] of detaches) {
                detach(state, current.get(id), prior);
            }
            solveAttachments(state, graph);
        },
        rollback() {
            for (const [id, { root, pose, base }] of backups) {
                setPose(root, pose);
                Object.assign(state.objectLookup.get(id), base);
                state.bindings.sync(id);
            }
        }
    };
}

function solveEdge(state, edge) {
    const { parent, child, root, id } = edge;
    parent.updateWorldMatrix(true, false);
    const mount = mountMatrix(root, child);
    if (edge.offset == null) {
        root.updateWorldMatrix(true, false);
        edge.offset = inverseMatrix(parent.matrixWorld).multiply(root.matrixWorld).multiply(mount);
    }
    const local = inverseMatrix(root.parent.matrixWorld).multiply(parent.matrixWorld).multiply(edge.offset).multiply(inverseMatrix(mount));
    if (local.elements.every((v, i) => Math.abs(root.matrix.elements[i] - v) < 1e-12)) {
        return;
    }
    const pose = decomposePose(local);
    if (Math.min(pose.scale.x, pose.scale.y, pose.scale.z) < 0.01) {
        fail("UnsupportedTransform", id);
    }
    setPose(root, pose);
    state.bindings.sync(id);
}

export function solveAttachments(state, graph, advancing = false) {
    for (const edge of graph.values()) {
        try {
            solveEdge(state, edge);
        } catch (error) {
            error.target ??= edge.id;
            if (!advancing || error.code !== "UnsupportedTransform") {
                throw error;
            }
            graph.delete(edge.id);
            detach(state, edge, false);
            state.bindings.emit("Failed", edge.id, null, error.code);
        }
    }
}

export function removeAttachments(state, graph, objectId) {
    for (const [id, edge] of graph) {
        if (objectId === id) {
            graph.delete(id);
        } else if (objectId == null || objectId === edge.parentId) {
            graph.delete(id);
            detach(state, edge, false);
        }
    }
}
