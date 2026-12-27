import { dispose, resolveState, exportScene, exportImageData } from "./10-webgl-scene-lifecycle.js";
import { create, changeSession } from "./47-webgl-scene-session.js";
import { modelInfo } from "./43-webgl-scene-identity.js";
import { hitTest } from "./44-webgl-scene-picking.js";
import { setBindings, applyBatch, bindingDiagnostics, acknowledge, writeFrame } from "./46-webgl-scene-binding-commands.js";
import { selectObjects } from "./05-webgl-scene-interaction.js";
import { focusObject, fitView, resetCamera } from "./06-webgl-scene-camera.js";
import { getProofSnapshot } from "./08-webgl-scene-proof.js";
import { applyPatch, applyPatchDetailed, moveObject, setObjectTransform } from "./13-webgl-scene-patching.js";
import { applyCommandBatch, applyCommandBatchAndWait } from "./26-webgl-scene-command-batch.js";
import { requestCommandStageManualStep, signalCommandStageEvent } from "./30-webgl-scene-stage-runner.js";
import { clearMotions, clearMotionsDetailed, enqueueMotion, enqueueMotionDetailed } from "./14-webgl-scene-motion.js";
import { cancelMotion, cancelMotionDetailed } from "./31-webgl-scene-motion-cancellation.js";
import { setLinkVisibility as setLinkVisibilityCore } from "./11-webgl-scene-graph.js";
import { buildDiagnosticsSnapshot } from "./02-webgl-scene-core.js";
import { cancelCommandStages as cancelRuntimeCommandStages, stopRuntimeActivity as stopRuntimeActivityCore } from "./39-webgl-scene-runtime-stop.js";
import { waitForRuntimeIdle as waitForRuntimeIdleCore } from "./40-webgl-scene-runtime-idle.js";
const root = window.CanDoItAll = window.CanDoItAll || {};
root.webglScene = {
    create(host, dotNetRef, scene, options) {
        return create(host, dotNetRef, scene, options);
    },
    update(host, scene, options) {
        return changeSession(host, scene, options, false) ?? false;
    },
    importScene(host, scene, options) {
        return changeSession(host, scene, options, true)?.success ?? false;
    },
    importSceneDetailed(host, scene, options) {
        return changeSession(host, scene, options, true);
    },
    setBindings(host, snapshot, initial) {
        return setBindings(resolveState(host), snapshot, initial);
    },
    getModelInfo(host, objectId) {
        return modelInfo(resolveState(host), objectId);
    },
    hitTest(host, xCss, yCss) {
        return hitTest(resolveState(host), xCss, yCss);
    },
    getBindingDiagnostics(host) {
        return bindingDiagnostics(resolveState(host));
    },
    applyBindingBatch(host, batch) {
        return applyBatch(resolveState(host), batch);
    },
    acknowledgeControl(host, acknowledgement) {
        return acknowledge(resolveState(host), acknowledgement);
    },
    writeSurface(host, frame, rgba) {
        return writeFrame(resolveState(host), frame, rgba);
    },
    dispose(host) {
        dispose(resolveState(host));
    },
    fitView(host) {
        const state = resolveState(host);
        if (state) {
            fitView(state);
            state.scheduleRender("fit-view");
        }
    },
    focusObject(host, objectId) {
        const state = resolveState(host);
        if (state) {
            focusObject(state, objectId);
            state.scheduleRender("focus-object");
        }
    },
    resetCamera(host) {
        const state = resolveState(host);
        if (state) {
            resetCamera(state);
            state.scheduleRender("reset-camera");
        }
    },
    setLinkVisibility(host, isVisible) {
        const state = resolveState(host);
        return state ? setLinkVisibilityCore(state, isVisible) : false;
    },
    getState(host) {
        const state = resolveState(host);
        return state ? JSON.stringify(state.sceneModel.uiState || {}) : "{}";
    },
    getDiagnostics(host) {
        const state = resolveState(host);
        return state ? buildDiagnosticsSnapshot(state) : null;
    },
    getProofSnapshot(host) {
        const state = resolveState(host);
        return state ? getProofSnapshot(state) : null;
    },
    exportScene(host) {
        const state = resolveState(host);
        return state ? exportScene(state) : null;
    },
    exportImageData(host) {
        const state = resolveState(host);
        return state ? exportImageData(state) : null;
    },
    applyPatch(host, patch) {
        const state = resolveState(host);
        return state ? applyPatch(state, patch) : false;
    },
    applyPatchDetailed(host, patch) { const state = resolveState(host); return state ? applyPatchDetailed(state, patch) : null; },
    applyCommandBatch(host, batch) { const state = resolveState(host); return state ? applyCommandBatch(state, batch) : null; },
    applyCommandBatchAndWait(host, batch, options) { const state = resolveState(host); return state ? applyCommandBatchAndWait(state, batch, options) : null; },
    signalCommandStageEvent(host, eventId) {
        const state = resolveState(host);
        return state ? signalCommandStageEvent(state, eventId) : false;
    },
    requestCommandStageManualStep(host) { const state = resolveState(host); return state ? requestCommandStageManualStep(state) : false; },
    cancelCommandStages(host, reason) { const state = resolveState(host); return state ? cancelRuntimeCommandStages(state, reason) : null; },
    stopRuntimeActivity(host, reason) { const state = resolveState(host); return state ? stopRuntimeActivityCore(state, reason) : null; },
    waitForRuntimeIdle(host, options) { const state = resolveState(host); return state ? waitForRuntimeIdleCore(state, options) : null; },
    setObjectTransform(host, objectId, transform) {
        const state = resolveState(host);
        return state ? setObjectTransform(state, objectId, transform) : false;
    },
    moveObject(host, objectId, position) {
        const state = resolveState(host);
        return state ? moveObject(state, objectId, position) : false;
    },
    enqueueMotion(host, command) {
        const state = resolveState(host);
        return state ? enqueueMotion(state, command) : false;
    },
    enqueueMotionDetailed(host, command) {
        const state = resolveState(host);
        return state ? enqueueMotionDetailed(state, command) : null;
    },
    clearMotions(host, objectId) {
        const state = resolveState(host);
        return state ? clearMotions(state, objectId) : false;
    },
    clearMotionsDetailed(host, objectId) {
        const state = resolveState(host);
        return state ? clearMotionsDetailed(state, objectId) : null;
    },
    cancelMotion(host, motionId) {
        const state = resolveState(host);
        return state ? cancelMotion(state, motionId) : false;
    },
    cancelMotionDetailed(host, motionId) {
        const state = resolveState(host);
        return state ? cancelMotionDetailed(state, motionId) : null;
    },
    triggerSelectObject(host, objectId) {
        const state = resolveState(host);
        if (!state) {
            return false;
        }
        selectObjects(state, objectId ? [objectId] : []);
        return true;
    }
};
