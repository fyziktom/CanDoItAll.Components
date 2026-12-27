import { addLights } from "./49-webgl-scene-lighting.js";
import { releaseBindings } from "./45-webgl-scene-bindings.js";
import { validateInspection } from "./48-webgl-scene-inspection.js";
import {
    THREE,
    buildDiagnosticsSnapshot,
    clonePayload,
    normalizeOptions,
    normalizeScene,
    resolveActiveAssetProfile
} from "./02-webgl-scene-core.js";
import { resolveSceneRevision } from "./34-webgl-scene-revisions.js";
import { buildAssetLookup } from "./03-webgl-scene-assets.js";
import {
    handleClick,
    handleDoubleClick,
    handleKeyDown,
    handlePointerCancel,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp
} from "./05-webgl-scene-interaction.js";
import {
    applyCameraState,
    createCamera,
    createControls,
    fitView,
    focusObject,
    syncViewport,
    updateCameraModel
} from "./06-webgl-scene-camera.js";
import { buildDecorations, clearDynamicScene, rebuildScene } from "./11-webgl-scene-graph.js";
import { attachRenderLoop } from "./15-webgl-scene-render-loop.js";
import { disposeSceneObjectTree } from "./17-webgl-scene-resources.js";
import { buildHostShell } from "./19-webgl-scene-shell.js";
import { completeCommandResult, createCommandResult } from "./20-webgl-scene-command-results.js";
import { createAssetCache, disposeAssetCache } from "./21-webgl-scene-asset-cache.js";
import { createDiagnostics } from "./25-webgl-scene-diagnostics.js";
import { cancelCommandStageRunner } from "./30-webgl-scene-stage-runner.js";

export function createState(host, dotNetRef, scene, options) {
    const sceneModel = normalizeScene(scene);
    const runtimeOptions = normalizeOptions(options);
    sceneModel.uiState.activeAssetProfile = resolveActiveAssetProfile({ sceneModel, options: runtimeOptions });
    const shell = buildHostShell(host);
    const threeScene = new THREE.Scene();
    const environment = sceneModel.environment || {};
    threeScene.background = new THREE.Color(environment.backgroundColor || "#0f172a");
    if (environment.fogEnabled !== false) {
        threeScene.fog = new THREE.Fog(
            environment.fogColor || environment.backgroundColor || "#0f172a",
            environment.fogNear || 80,
            environment.fogFar || 180);
    }

    const renderer = new THREE.WebGLRenderer({
        antialias: runtimeOptions.enableAntialiasing,
        alpha: true,
        preserveDrawingBuffer: runtimeOptions.preserveDrawingBuffer
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, runtimeOptions.maximumDevicePixelRatio));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.touchAction = "none";
    shell.stage.appendChild(renderer.domElement);

    const viewport = {
        width: Math.max(host.clientWidth || 1, 1),
        height: Math.max(host.clientHeight || 1, 1)
    };
    const camera = createCamera(sceneModel, viewport);
    const controls = createControls(camera, renderer.domElement, host, sceneModel);
    threeScene.add(camera);
    addLights(threeScene, environment);

    const state = buildState(host, dotNetRef, sceneModel, runtimeOptions, shell, threeScene, renderer, camera, controls, viewport);
    state.applyInspectionCamera = camera => applyCameraState(state, camera);
    state.scheduleRender = () => {};
    state.notifyRuntimeError = (message, error) => notifyRuntimeError(state, message, error);
    state.focusObject = objectId => {
        focusObject(state, objectId);
        state.scheduleRender("focus-object");
    };

    buildDecorations(state);
    syncViewport(state, true);
    applyCameraState(state);
    rebuildScene(state);
    if (runtimeOptions.autoFitOnCreate && sceneModel.interaction?.fitViewOnCreate !== false) {
        fitView(state);
    }

    attachHandlers(state);
    host.__webglSceneState = state;
    attachRenderLoop(state);
    notifyRuntimeReady(state);
    return state;
}

export function updateState(state, scene, options) {
    validateInspection(scene?.camera, state.bindings?.desired?.inspection);
    cancelCommandStageRunner(state, "scene-update");
    state.sceneModel = normalizeScene(scene);
    state.options = normalizeOptions(options);
    state.sceneModel.uiState.activeAssetProfile = resolveActiveAssetProfile(state);
    state.assetLookup = buildAssetLookup(state.sceneModel.assetCatalog);
    state.selectedObjectIds = new Set(state.sceneModel.uiState?.selection?.selectedObjectIds || []);
    state.hoveredObjectId = state.sceneModel.uiState?.hoveredObjectId || "";
    clearLabelHoverState(state);
    state.diagnostics.updateCount += 1;
    rebuildScene(state);
    applyCameraState(state);
    state.scheduleRender("scene-update");
}

export function importScene(state, scene, options) {
    return importSceneDetailed(state, scene, options).success;
}

export function importSceneDetailed(state, scene, options) {
    const result = createCommandResult(state, "scene-import", scene?.sceneId || "");
    cancelCommandStageRunner(state, "scene-import");
    updateState(state, scene, options || state.options);
    state.scheduleRender("scene-import");
    result.affectedObjectIds.push(...(state.sceneModel.objects || []).map(item => item.id));
    result.affectedLinkIds.push(...(state.sceneModel.links || []).map(item => item.id));
    return completeCommandResult(state, result);
}

export function resolveState(host) {
    return host?.__webglSceneState || null;
}

export function exportImageData(state) {
    return state.renderer.domElement
        .toDataURL("image/png")
        .replace(/^data:image\/png;base64,/, "");
}

export function exportScene(state) {
    updateCameraModel(state);
    const exported = clonePayload(state.sceneModel);
    exported.revision = resolveSceneRevision(state.sceneModel);
    exported.uiState = exported.uiState || {};
    exported.uiState.hoveredObjectId = state.hoveredObjectId || "";
    exported.uiState.selection = {
        selectedObjectIds: Array.from(state.selectedObjectIds || []),
        primaryObjectId: Array.from(state.selectedObjectIds || [])[0] || "",
        contextActionId: ""
    };
    exported.uiState.activeAssetProfile = resolveActiveAssetProfile(state);
    exported.uiState.revision = exported.revision;
    return exported;
}

export function notifyCreateError(dotNetRef, sceneId, error) {
    if (!dotNetRef) {
        return;
    }

    dotNetRef
        .invokeMethodAsync("OnRuntimeError", JSON.stringify({
            sceneId: sceneId || "",
            message: "WebGL scene create failed.",
            detail: error?.message || String(error || "Create returned false.")
        }))
        .catch(callbackError => console.warn("WebGL scene create error callback failed.", callbackError));
}

export function notifyRuntimeError(state, message, error) {
    state.diagnostics.lastError = error?.message || String(error || message);
    if (!state.dotNetRef) {
        return;
    }

    state.dotNetRef
        .invokeMethodAsync("OnRuntimeError", JSON.stringify({
            sceneId: state.sceneModel.sceneId || "",
            message,
            detail: state.diagnostics.lastError
        }))
        .catch(callbackError => console.warn("WebGL scene error callback failed.", callbackError));
}

export function dispose(state) {
    if (!state) {
        return;
    }

    state.disposed = true;
    releaseBindings(state);
    if (state.animationHandle) {
        cancelAnimationFrame(state.animationHandle);
    }
    clearLabelHoverState(state);
    cancelCommandStageRunner(state, "dispose");

    state.resizeObserver?.disconnect();
    state.renderer.domElement.removeEventListener("pointermove", state.handlers.pointerMove);
    state.renderer.domElement.removeEventListener("pointerdown", state.handlers.pointerDown);
    state.renderer.domElement.removeEventListener("pointerup", state.handlers.pointerUp);
    state.renderer.domElement.removeEventListener("pointercancel", state.handlers.pointerCancel);
    state.renderer.domElement.removeEventListener("click", state.handlers.click);
    state.renderer.domElement.removeEventListener("dblclick", state.handlers.doubleClick);
    state.host.removeEventListener("keydown", state.handlers.keyDown);
    state.controls.removeEventListener("change", state.handlers.controlsChange);
    state.controls.dispose();
    clearDynamicScene(state);
    disposeAssetCache(state);
    for (const decoration of Object.values(state.decorations || {})) {
        state.scene.remove(decoration);
        disposeSceneObjectTree(decoration, state.diagnostics);
    }

    const context = state.renderer.getContext();
    state.renderer.dispose();
    if (!context.isContextLost()) context.getExtension("WEBGL_lose_context")?.loseContext();
    state.diagnostics.disposeCount += 1;
    state.host.replaceChildren();
    delete state.host.__webglSceneState;
}

function buildState(host, dotNetRef, sceneModel, options, shell, scene, renderer, camera, controls, viewport) {
    return {
        host,
        dotNetRef,
        shell,
        scene,
        renderer,
        camera,
        controls,
        viewport,
        raycaster: new THREE.Raycaster(),
        sceneModel,
        initialCamera: clonePayload(sceneModel.camera || {}),
        options,
        assetLookup: buildAssetLookup(sceneModel.assetCatalog),
        assetCache: createAssetCache(),
        objectLookup: new Map(),
        objectGroups: new Map(),
        objectPositions: new Map(),
        hitMeshes: [],
        linkGroups: [],
        linkGroupsByObjectId: new Map(),
        symbolGroups: new Map(),
        labelElements: new Map(),
        selectedObjectIds: new Set(sceneModel.uiState?.selection?.selectedObjectIds || []),
        hoveredObjectId: sceneModel.uiState?.hoveredObjectId || "",
        labelHoverObjectId: "",
        labelHoverExpiresAt: 0,
        labelHoverHideTimer: 0,
        labelHoverHideTimerExpiresAt: 0,
        motions: new Map(),
        motionQueuesByObjectId: new Map(),
        commandStageRunner: null,
        dragState: null,
        animationHandle: 0,
        disposed: false,
        renderRequested: true,
        renderReason: "create",
        frame: 0,
        lastRenderTimestamp: 0,
        cameraDampingFrames: 0,
        diagnostics: createDiagnostics(),
        commandResults: [],
        nextCommandSequence: 0,
        nextMotionSequence: 0,
        decorations: {},
        handlers: {}
    };
}

function clearLabelHoverState(state) {
    if (state.labelHoverHideTimer) {
        window.clearTimeout(state.labelHoverHideTimer);
    }

    state.labelHoverObjectId = "";
    state.labelHoverExpiresAt = 0;
    state.labelHoverHideTimer = 0;
    state.labelHoverHideTimerExpiresAt = 0;
}

function attachHandlers(state) {
    state.handlers.pointerMove = event => handlePointerMove(state, event);
    state.handlers.pointerDown = event => handlePointerDown(state, event);
    state.handlers.pointerUp = event => handlePointerUp(state, event);
    state.handlers.pointerCancel = event => handlePointerCancel(state, event);
    state.handlers.keyDown = event => handleKeyDown(state, event);
    state.handlers.click = event => handleClick(state, event);
    state.handlers.doubleClick = event => handleDoubleClick(state, event);
    state.handlers.controlsChange = () => {
        updateCameraModel(state);
        state.cameraDampingFrames = 12;
        state.scheduleRender("camera");
    };
    state.handlers.resize = () => state.scheduleRender("resize");

    state.renderer.domElement.addEventListener("pointermove", state.handlers.pointerMove);
    state.renderer.domElement.addEventListener("pointerdown", state.handlers.pointerDown);
    state.renderer.domElement.addEventListener("pointerup", state.handlers.pointerUp);
    state.renderer.domElement.addEventListener("pointercancel", state.handlers.pointerCancel);
    state.renderer.domElement.addEventListener("click", state.handlers.click);
    state.renderer.domElement.addEventListener("dblclick", state.handlers.doubleClick);
    state.host.addEventListener("keydown", state.handlers.keyDown);
    state.controls.addEventListener("change", state.handlers.controlsChange);
    state.resizeObserver = new ResizeObserver(state.handlers.resize);
    state.resizeObserver.observe(state.host);
}

function notifyRuntimeReady(state) {
    state.dotNetRef?.invokeMethodAsync("OnRuntimeReady", JSON.stringify({
        sceneId: state.sceneModel.sceneId || "",
        diagnostics: buildDiagnosticsSnapshot(state)
    })).catch(error => console.warn("WebGL scene ready callback failed.", error));
}
