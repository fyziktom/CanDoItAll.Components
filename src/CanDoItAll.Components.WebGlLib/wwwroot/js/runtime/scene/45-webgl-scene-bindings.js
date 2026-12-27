import { bindingIdentity, fail, instance } from "./43-webgl-scene-identity.js";
import { normalizeBindings, planBindings, requiredModels, bindingKey } from "./50-webgl-scene-binding-options.js";
import { compilePicks, hitTest } from "./44-webgl-scene-picking.js";
import { setInspection, validateInspection } from "./48-webgl-scene-inspection.js";
import { syncLinksForObject } from "./27-webgl-scene-links.js";
import { syncSymbolPositionsForObject } from "./04-webgl-scene-symbols.js";
import {
    advanceSceneChanges, isAttached, removeSceneChanges, sceneChangeStats, stageSceneDefaults, stopSceneClips
} from "./60-webgl-scene-transactions.js";
import { flushControls, prepareControls, removeControls, stopControls } from "./70-webgl-scene-controls.js";
import { disposeSurfaces, flushSurfaces, prepareSurfaces, restoreSurfaces, stopSurfaces } from "./80-webgl-scene-surfaces.js";

function clearInstall(b) {
    clearTimeout(b.timer);
    b.timer = null;
    b.pending = false;
}

function apply(state, desired, initial) {
    const b = state.bindings;
    const { ids, precise, selection, waiting } = planBindings(state, desired);
    const picks = compilePicks(state, selection);
    if (waiting) {
        if (b.requested !== desired) {
            clearInstall(b);
            b.initial = initial;
        }
        if (!b.desired) {
            b.revision = desired.revision;
            b.picks = picks;
        }
        for (const pick of b.desired?.picks ?? []) {
            if (pick.policy !== "BoundingBox") precise.add(pick.objectId);
        }
        b.precise = precise;
        b.requested = desired;
        b.pending = true;
        b.timer ??= setTimeout(() => {
            b.pending = false;
            b.timer = null;
            b.stoppedInstall = true;
            b.emit("Failed", "", null, "Timeout", desired.revision);
        }, 30000);
        return "Accepted";
    }
    for (const id of ids) instance(state, id);
    const staged = stageSceneDefaults(state, desired.nodes, desired.attachments);
    try {
        const controls = prepareControls(state, desired.controls, desired.notifyNodeHover);
        const surfaces = prepareSurfaces(state, desired.surfaces);
        staged.commit();
        const previous = b.desired?.inspection;
        b.requested = desired;
        b.desired = desired;
        b.revision = desired.revision;
        b.picks = picks;
        b.precise = precise;
        controls();
        surfaces();
        if (!ids.size && !desired.picks.length && !desired.inspection) removeSceneChanges(state);
        if (JSON.stringify(previous ?? null) !== JSON.stringify(desired.inspection ?? null)) {
            setInspection(state, desired.inspection, initial || b.initial);
        }
        b.initial = false;
        staged.dispose();
    } catch (error) {
        staged.rollback();
        throw error;
    }
    clearInstall(b);
    b.present = true;
    b.emit("Applied");
    state.scheduleRender("bindings");
    return "Applied";
}

function runtime(state) {
    const lifetime = new AbortController();
    const b = {
        epoch: bindingIdentity(state).epoch, revision: -1, desired: null, picks: new Map(), precise: new Set(),
        staleCompletions: 0, requests: new Map(), ready: new Set(), lifetime,
        identity: objectId => bindingIdentity(state, objectId),
        hit: (x, y) => hitTest(state, x, y),
        attached: id => isAttached(state, id),
        stats: () => sceneChangeStats(state),
        sync(id) {
            state.objectPositions.set(id, state.objectGroups.get(id).position.clone());
            syncLinksForObject(state, id);
            syncSymbolPositionsForObject(state, id);
        },
        notify(name, data) {
            if (state.disposed || (state.bindings !== b && data.phase !== "Cancel")) return Promise.resolve();
            if (!state.dotNetRef) return Promise.resolve();
            switch (name) {
                case "ControlChanged": return state.dotNetRef.invokeMethodAsync("OnControlChanged", data);
                case "PointerChanged": return state.dotNetRef.invokeMethodAsync("OnPointerChanged", data);
                case "BindingChanged": return state.dotNetRef.invokeMethodAsync("OnBindingChanged", data);
                default: fail("InvalidValue");
            }
        },
        emit(kind, objectId = "", id = null, code = null, revision = b.revision) {
            if (kind === "Failed") b.lastError = code;
            const identity = { ...b.identity(objectId), revision };
            b.notify("BindingChanged", { identity, kind, objectId: objectId ?? "", id, code })
                .catch(() => { b.lastError = "Disconnected"; });
        },
        remove(id) {
            if (b.pending && (id == null || requiredModels(b.requested).has(id))) {
                clearInstall(b);
            }
            removeControls(state, id);
            disposeSurfaces(state, id);
            removeSceneChanges(state, id);
            if (id == null) {
                b.ready.clear();
                b.picks.clear();
            } else {
                b.picks.delete(id);
                b.ready.delete(id);
            }
            if (b.requested) b.emit("Invalidated", id);
        },
        changed(id) {
            if (b.enqueued || b.stoppedInstall || !b.requested) return;
            if (!requiredModels(b.requested).has(id)) {
                notifyReady(state);
                return;
            }
            b.enqueued = true;
            queueMicrotask(() => {
                b.enqueued = false;
                if (state.bindings !== b || state.disposed || b.stoppedInstall || !b.requested) return;
                try {
                    const failed = b.failedInstall;
                    if (failed && state.objectGroups.get(failed.id)?.userData.generation === failed.generation) return;
                    b.failedInstall = null;
                    apply(state, b.requested, false);
                } catch (error) {
                    clearInstall(b);
                    const objectId = error.target ?? id;
                    b.failedInstall = { id: objectId, generation: state.objectGroups.get(objectId)?.userData.generation };
                    b.emit("Failed", objectId, null, error.code ?? "SourceFailed", b.requested.revision);
                }
                notifyReady(state);
            });
        },
        stop(reason) {
            b.stoppedInstall = b.pending || b.enqueued;
            clearInstall(b);
            stopControls(state, reason);
            stopSceneClips(state);
            stopSurfaces(state);
        },
        frame(delta) {
            flushControls(state);
            advanceSceneChanges(state, state.options.deterministicMode ? 1 / 60 : delta);
            flushSurfaces(state);
        }
    };
    const canvas = state.renderer.domElement;
    canvas.addEventListener("webglcontextlost", () => b.stop("ContextLost"), { signal: lifetime.signal });
    canvas.addEventListener("webglcontextrestored", () => {
        restoreSurfaces(state);
        state.scheduleRender("context-restored");
    }, { signal: lifetime.signal });
    return b;
}

function notifyReady(state) {
    const b = state.bindings;
    for (const [id, root] of state.objectGroups) {
        if (root.bindingSource && !b.ready.has(id) && (root.bindingSource.template || b.precise.has(id))) {
            b.ready.add(id);
            b.emit("Ready", id);
        }
    }
}

export function releaseBindings(state) {
    const b = state.bindings;
    if (!b) return;
    b.stoppedInstall = true;
    b.lifetime.abort();
    clearTimeout(b.timer);
    b.remove();
    state.bindings = null;
    state.viewEpoch = null;
}

export function configure(state, snapshot, initial) {
    if (snapshot == null) {
        if (state.bindings?.desired?.inspection) setInspection(state, null);
        releaseBindings(state);
        state.scheduleRender("bindings-off");
        return "Applied";
    }
    const desired = normalizeBindings(snapshot);
    validateInspection(state.sceneModel.camera, desired.inspection);
    const key = bindingKey(state, desired);
    const previous = state.bindings;
    const b = state.bindings ??= runtime(state);
    const latest = b.requested?.revision ?? b.revision;
    if (desired.revision < latest) fail("StaleRevision");
    if (desired.revision === latest) return key === b.key ? "Unchanged" : fail("Conflict");
    try {
        const result = apply(state, desired, initial);
        b.failedInstall = null;
        b.key = key;
        b.stoppedInstall = false;
        notifyReady(state);
        return result;
    } catch (error) {
        if (!previous) releaseBindings(state);
        throw error;
    }
}
