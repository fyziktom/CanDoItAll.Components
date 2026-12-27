import { bindingIdentity, instance, fail } from "./43-webgl-scene-identity.js";
import { configure } from "./45-webgl-scene-bindings.js";
import { stageSceneChanges, sceneChangeStats } from "./60-webgl-scene-transactions.js";
import { acknowledgeControl } from "./70-webgl-scene-controls.js";
import { writeSurface, surfaceDiagnostics } from "./80-webgl-scene-surfaces.js";

export function bindingDiagnostics(state) {
    const b = state?.bindings;
    if (!b) return null;
    const input = b.input;
    return {
        identity: b.identity(), ...sceneChangeStats(state), surfaces: surfaceDiagnostics(state),
        activeCaptures: input?.active ? 1 : 0, pendingAcknowledgements: input?.pending.size ?? 0,
        coalescedMoves: input?.coalescedMoves ?? 0, queuePeak: input?.queuePeak ?? 0,
        staleCompletions: b.staleCompletions, lastError: b.lastError ?? null
    };
}

function run(state, action, target = null) {
    if (!state) return null;
    try {
        const code = action() ?? "Applied";
        return { success: true, code, target, identity: bindingIdentity(state, target), operations: [] };
    } catch (error) {
        const code = typeof error.code === "string" ? error.code : "SourceFailed";
        if (state.bindings) state.bindings.lastError = code;
        return { success: false, code, target: error.target ?? target, identity: bindingIdentity(state, error.target ?? target),
            operations: [], failedIndex: error.index };
    }
}

export function setBindings(state, snapshot, initial) {
    const result = run(state, () => configure(state, snapshot, initial));
    if (result?.success && snapshot) result.identity.revision = snapshot.revision;
    return result;
}

export function acknowledge(state, ack) {
    const result = run(state, () => acknowledgeControl(state, ack), ack?.bindingId);
    if (result?.success) result.identity = ack.identity;
    return result;
}

export function writeFrame(state, frame, rgba) {
    const result = run(state, () => {
        writeSurface(state, frame, rgba);
        return "Accepted";
    }, frame?.id);
    if (result?.success) result.identity = frame.identity;
    return result;
}

function target(op) {
    return op?.node?.target?.objectId ?? op?.attachment?.child?.objectId ?? op?.clip?.objectId;
}

function verify(state, batch) {
    const b = state.bindings;
    if (!b || b.pending || b.stoppedInstall || !b.desired) fail("NotReady");
    if (batch.epoch !== b.epoch || batch.revision !== b.revision) fail("StaleRevision");
    const generations = Object.entries(batch.generations ?? {});
    if (!generations.length || generations.length > 512) fail("InvalidValue");
    for (const [id, generation] of generations) {
        if (instance(state, id).generation !== generation) fail("StaleGeneration", id);
    }
    for (const op of batch.operations) {
        const parent = op?.attachment?.parent;
        if (!Object.hasOwn(batch.generations, target(op)) || (parent && !Object.hasOwn(batch.generations, parent.objectId))) {
            fail("StaleGeneration", target(op));
        }
    }
}

export function applyBatch(state, batch) {
    if (!state) return null;
    const requests = state.bindings?.requests;
    const { requestId, operations } = batch ?? {};
    if (typeof requestId !== "string" || !requestId.trim() || requestId.length > 256 ||
        !Array.isArray(operations) || operations.length < 1 || operations.length > 256) {
        return run(state, () => fail("InvalidValue"));
    }
    const key = JSON.stringify(batch);
    const prior = requests?.get(requestId);
    if (prior?.key === key) return prior.result;
    const result = run(state, () => {
        if (prior) fail("Conflict");
        verify(state, batch);
        const plan = stageSceneChanges(state, operations);
        try {
            plan.commit();
            state.scheduleRender("binding-batch");
            plan.dispose();
        } catch (error) {
            plan.rollback();
            throw error;
        }
    });
    result.requestId = requestId;
    const failed = result.failedIndex ?? Math.max(0, operations.findIndex(op => target(op) === result.target));
    result.operations = operations.map((op, index) => ({
        index, target: target(op), code: result.success || index === failed ? result.code : "RolledBack"
    }));
    if (requests && !prior) {
        if (requests.size >= 64) requests.delete(requests.keys().next().value);
        requests.set(requestId, { key, result });
    }
    return result;
}
