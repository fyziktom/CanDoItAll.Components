import { createState, dispose, importSceneDetailed, notifyCreateError, resolveState, updateState } from "./10-webgl-scene-lifecycle.js";

export function create(host, dotNetRef, scene, options) {
    if (!host) return false;
    try {
        const existing = resolveState(host);
        if (existing) dispose(existing);
        createState(host, dotNetRef, scene, options);
        return true;
    } catch (error) {
        console.error("CanDoItAll WebGL scene failed to create.", error);
        notifyCreateError(dotNetRef, scene?.sceneId || "", error);
        return false;
    }
}

export function changeSession(host, scene, options, importing) {
    const state = resolveState(host);
    if (!state) return null;
    try {
        if (importing) return importSceneDetailed(state, scene, options);
        updateState(state, scene, options);
        return true;
    } catch (error) {
        state.notifyRuntimeError(importing ? "WebGL scene import failed." : "WebGL scene update failed.", error);
        return null;
    }
}
