import { hasPendingCommandStageRunnerWork } from "./30-webgl-scene-stage-runner.js";

export function createRenderScheduler(state, renderFrame) {
    return {
        schedule(reason = "invalidated") {
            state.renderRequested = true;
            state.renderReason = reason;
            state.diagnostics.lastScheduledReason = reason;
            state.diagnostics.finalRenderDrained = false;
            if (state.isRenderingFrame || state.animationHandle) {
                return;
            }

            requestNextFrame(state, renderFrame);
        },
        cancel() {
            if (state.animationHandle) {
                cancelAnimationFrame(state.animationHandle);
                state.animationHandle = 0;
            }

            state.diagnostics.isRenderLoopActive = false;
            state.diagnostics.finalRenderDrained = true;
        }
    };
}

export function resolveRenderReason(state) {
    const mode = state.options.renderMode || "auto";
    state.diagnostics.renderSchedulerMode = mode;
    if (state.bindings?.stats().advancingClips) return "clip";
    if (mode === "continuous") {
        return "continuous";
    }

    if (state.motions.size > 0 || hasQueuedMotions(state)) {
        return "motion";
    }

    if (hasPendingCommandStageRunnerWork(state)) {
        return "command-stage";
    }

    if (mode === "auto" && state.diagnostics.animatedSymbolCount > 0) {
        return "symbol-effect";
    }

    if (mode === "auto" && state.cameraDampingFrames > 0) {
        return "camera-damping";
    }

    if (state.renderRequested) {
        return state.renderReason || "invalidated";
    }

    return "";
}

function hasQueuedMotions(state) {
    for (const queue of state.motionQueuesByObjectId?.values?.() || []) {
        if (queue.length > 0) {
            return true;
        }
    }

    return false;
}

function requestNextFrame(state, renderFrame) {
    state.diagnostics.isRenderLoopActive = true;
    state.diagnostics.idleSinceTimestamp = 0;
    const loop = timestamp => {
        state.animationHandle = 0;
        if (state.disposed) {
            state.diagnostics.isRenderLoopActive = false;
            return;
        }

        const reason = resolveRenderReason(state);
        if (reason) {
            state.isRenderingFrame = true;
            try {
                renderFrame(timestamp || performance.now(), reason);
            } finally {
                state.isRenderingFrame = false;
            }
        }

        if (resolveRenderReason(state)) {
            state.animationHandle = requestAnimationFrame(loop);
            return;
        }

        state.diagnostics.isRenderLoopActive = false;
        state.diagnostics.finalRenderDrained = true;
        state.diagnostics.idleSinceTimestamp = performance.now();
    };
    state.animationHandle = requestAnimationFrame(loop);
}
