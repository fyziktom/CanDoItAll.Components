import { fail } from "./43-webgl-scene-identity.js";
import { poseKeys } from "./61-webgl-scene-poses.js";
import { clearOverrides, planOverrides } from "./62-webgl-scene-overrides.js";
import { planAttachments, removeAttachments, solveAttachments } from "./63-webgl-scene-attachments.js";
import { advanceClips, planClipChanges, releaseClip, retireClips, switchClips } from "./64-webgl-scene-clips.js";

function mutations(state) {
    return state.bindings.mutations ??= {
        graph: new Map(), overrides: new Map(), clips: new Map(),
        edgeDefaults: new Map(), nodeDefaults: new Map(), createdMixers: 0, releasedMixers: 0
    };
}

export function assertFreeChannels(state, object, channels) {
    const live = mutations(state);
    const { overrides, graph, clips } = live.pending ?? live;
    for (const key of channels) {
        if (overrides.get(object)?.has(key)) {
            fail("Conflict");
        }
        for (const item of clips.values()) {
            if (item.channels.get(object)?.has(key)) {
                fail("Conflict");
            }
        }
        for (const edge of graph.values()) {
            if (edge.root === object && poseKeys.includes(key)) {
                fail("Conflict", edge.id);
            }
        }
    }
}

function checkWriters(next, controls) {
    for (const [id, item] of next.clips) {
        for (const [target, fields] of item.channels) {
            for (const field of fields) {
                if (next.overrides.get(target)?.has(field) || controls?.get(target)?.has(field)) {
                    fail("Conflict", id);
                }
            }
        }
    }
    for (const [object, fields] of next.overrides) {
        if (poseKeys.some(key => fields.has(key) && controls?.get(object)?.has(key))) {
            fail("Conflict", fields.values().next().value.node.objectId);
        }
    }
    for (const [id, { root }] of next.graph) {
        if (poseKeys.some(key => next.overrides.get(root)?.has(key) || controls?.get(root)?.has(key))) {
            fail("Conflict", id);
        }
    }
}

function transaction(state, nodes, edges, commands, defaults) {
    const live = mutations(state);
    const previous = {
        overrides: live.overrides, graph: live.graph, clips: live.clips,
        nodeDefaults: live.nodeDefaults, edgeDefaults: live.edgeDefaults
    };
    const changes = planOverrides(state, live.overrides, nodes, defaults && live.nodeDefaults);
    const attachments = planAttachments(state, live.graph, edges);
    const next = {
        overrides: changes.next, graph: attachments.graph, clips: planClipChanges(state, live.clips, commands),
        nodeDefaults: defaults ? changes.requested : live.nodeDefaults, edgeDefaults: defaults ?? live.edgeDefaults
    };
    checkWriters(next, defaults ? null : state.bindings.input?.channels);
    if (defaults) {
        live.pending = next;
    }
    let started = false;
    let settled = false;
    return {
        commit() {
            if (started || settled) {
                fail("Conflict");
            }
            started = true;
            try {
                switchClips(live, previous.clips, next.clips, () => changes.apply(true));
                attachments.commit();
                Object.assign(live, next);
            } catch (error) {
                this.rollback();
                throw error;
            }
        },
        rollback() {
            if (settled) {
                return;
            }
            settled = true;
            live.pending = null;
            if (started) {
                Object.assign(live, previous);
                attachments.rollback();
                switchClips(live, next.clips, previous.clips, () => changes.apply(false));
                retireClips(live, next.clips, previous.clips);
            }
        },
        dispose() {
            if (!settled && started) {
                retireClips(live, previous.clips, next.clips);
            }
            live.pending = null;
            settled = true;
        }
    };
}

export function stageSceneChanges(state, operations) {
    const nodes = [];
    const edges = [];
    const clips = [];
    for (const [index, op] of operations.entries()) {
        if ([op?.node, op?.attachment, op?.clip].filter(Boolean).length !== 1) {
            fail("InvalidValue");
        }
        if (op.node) {
            nodes.push({ ...op.node, indexInBatch: index });
        } else if (op.attachment) {
            edges.push({ ...op.attachment, indexInBatch: index });
        } else {
            clips.push({ ...op.clip, indexInBatch: index });
        }
    }
    return transaction(state, nodes, edges, clips);
}

export function stageSceneDefaults(state, nodes, attachments) {
    const live = mutations(state);
    const defaults = new Map();
    const edges = [];
    for (const edge of attachments) {
        const id = edge.child?.objectId;
        if (!edge.parent || defaults.has(id)) {
            fail("Conflict", id);
        }
        defaults.set(id, edge);
    }
    for (const [id, edge] of live.edgeDefaults) {
        if (live.graph.has(id) && JSON.stringify(edge) !== JSON.stringify(defaults.get(id))) {
            edges.push({ child: edge.child });
        }
    }
    for (const [id, edge] of defaults) {
        if (JSON.stringify(edge) !== JSON.stringify(live.edgeDefaults.get(id))) {
            edges.push(edge);
        }
    }
    return transaction(state, nodes, edges, [], defaults);
}

export function isAttached(state, objectId) {
    return state.bindings?.mutations?.graph.has(objectId) ?? false;
}

export function advanceSceneChanges(state, delta) {
    const live = state.bindings?.mutations;
    if (!live) {
        return;
    }
    advanceClips(state, live, delta);
    solveAttachments(state, live.graph, true);
}

export function stopSceneClips(state) {
    const live = state.bindings?.mutations;
    if (live) {
        for (const id of live.clips.keys()) {
            releaseClip(live, id);
        }
        solveAttachments(state, live.graph, true);
    }
}

export function removeSceneChanges(state, id) {
    const live = state.bindings?.mutations;
    if (!live) {
        return;
    }
    for (const key of live.clips.keys()) {
        if (id == null || key === id) {
            releaseClip(live, key);
        }
    }
    removeAttachments(state, live.graph, id);
    clearOverrides(state, live, id);
    for (const [key, edge] of live.edgeDefaults) {
        if (id == null || key === id || edge.parent.objectId === id) {
            live.edgeDefaults.delete(key);
        }
    }
}

export function sceneChangeStats(state) {
    const live = state.bindings?.mutations;
    const advancing = Array.from(live?.clips.values() ?? []).filter(item => !item.paused);
    return {
        activeClips: live?.clips.size ?? 0, advancingClips: advancing.length,
        finiteClips: advancing.filter(item => !item.loop).length, attachmentCount: live?.graph.size ?? 0,
        nodeOverrides: live?.overrides.size ?? 0, createdMixers: live?.createdMixers ?? 0, releasedMixers: live?.releasedMixers ?? 0
    };
}
