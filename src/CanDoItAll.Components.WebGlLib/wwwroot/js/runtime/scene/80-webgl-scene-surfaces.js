import { releaseLostContext } from "./17-webgl-scene-resources.js";
import { fail } from "./43-webgl-scene-identity.js";
import { assignSurfaceSlots, planSurfaceSlots } from "./81-webgl-scene-surface-slots.js";
import { bindSurfaceElement } from "./82-webgl-scene-surface-media.js";
import { enqueueSvg, staticSvg } from "./83-webgl-scene-surface-svg.js";
import { releaseSurfaceTexture, uploadSurface } from "./84-webgl-scene-surface-render.js";
import { countSurfaceActivity, createSurface, surfaceCounters, surfaceDiagnostics } from "./85-webgl-scene-surface-diagnostics.js";

export { surfaceDiagnostics };

export function prepareSurfaces(state, definitions) {
    const old = state.bindings.surfaces ?? new Map();
    const plans = planSurfaceSlots(state, definitions, old);
    return () => {
        const runtime = state.bindings;
        const installed = new Map();
        for (const [id, prior] of old) {
            const plan = plans.get(id);
            if (!plan?.retain) {
                release(prior);
                continue;
            }
            const removed = prior.links.filter(link =>
                !plan.links.some(next => next.material === link.material && next.key === link.key));
            assignSurfaceSlots(removed);
            prior.links = plan.links;
            installed.set(id, prior);
        }
        runtime.surfaces = installed;
        for (const [id, plan] of plans) {
            const retained = installed.get(id);
            if (retained) {
                assignSurfaceSlots(plan.links, retained.texture);
            } else {
                const surface = createSurface(state, plan);
                installed.set(id, surface);
                surface.status("Ready");
                if (surface.source === "RenderTarget") {
                    surface.invalidate();
                }
            }
        }
        countSurfaceActivity(state);
    };
}

export function writeSurface(state, frame, rgba) {
    const runtime = state.bindings;
    const surface = runtime?.surfaces?.get(frame?.id);
    if (!surface || !surface.live()) {
        fail("NotReady", frame?.id);
    }
    const { id, identity, width, height, svg, element } = frame;
    if (identity?.epoch !== runtime.epoch || identity.revision !== runtime.revision ||
        identity.generation !== surface.generation || identity.sequence <= surface.sequence) {
        surfaceCounters(state).staleFrames++;
        fail("StaleGeneration", id);
    }
    if (!Number.isSafeInteger(identity.sequence) || width !== surface.width || height !== surface.height ||
        (surface.source !== "Svg" && svg != null) || (surface.source !== "Pixels" && rgba != null) ||
        (surface.source !== "Canvas2D" && surface.source !== "Video" && element != null)) {
        fail("InvalidValue", id);
    }
    if (state.renderer.getContext().isContextLost()) {
        fail("SourceFailed", id);
    }
    let image;
    switch (surface.source) {
        case "Pixels":
            if (!(rgba instanceof Uint8Array) || rgba.length !== width * height * 4) {
                fail("InvalidValue", id);
            }
            surface.counters.acceptedBytes += rgba.length;
            surface.pending ??= surface.scratch ?? new Uint8Array(rgba.length);
            surface.scratch = null;
            surface.pending.set(rgba);
            break;
        case "Canvas2D":
        case "Video":
            bindSurfaceElement(state, surface, element ?? surface.element);
            break;
        case "Svg":
            image = staticSvg(surface, svg);
            break;
        case "RenderTarget":
            break;
        default:
            fail("InvalidValue", id);
    }
    surface.sequence = identity.sequence;
    surface.recovery = null;
    surface.replay = false;
    surface.stopped = false;
    if (surface.dirty) {
        surface.counters.droppedFrames++;
    }
    if (image) {
        surface.dirty = false;
        surface.pending = null;
        enqueueSvg(surface, image);
    } else {
        surface.invalidate();
    }
}

export function flushSurfaces(state) {
    const runtime = state.bindings;
    if (!runtime?.surfaceDirty) {
        return;
    }
    for (const surface of runtime.surfaces.values()) {
        if (!surface.dirty) {
            continue;
        }
        surface.dirty = false;
        try {
            uploadSurface(state, surface);
            surface.status(surface.replay ? "ReplayRequired" : "Applied");
        } catch {
            suspend(surface);
            surface.status("SourceFailed");
        }
    }
    countSurfaceActivity(state);
}

function suspend(surface) {
    surface.replay = !surface.element && !surface.target && surface.sequence !== surface.presentedSequence;
    surface.stopped = true;
    surface.dirty = false;
    surface.decode?.();
    surface.nextImage = null;
    surface.pending = null;
    surface.releaseElement?.();
}

function release(surface) {
    suspend(surface);
    surface.element = null;
    surface.recovery = null;
    releaseSurfaceTexture(surface);
}

export function stopSurfaces(state) {
    for (const surface of state.bindings?.surfaces?.values() ?? []) {
        suspend(surface);
        if (surface.texture && state.renderer.getContext().isContextLost()) {
            if (surface.source === "Pixels") {
                surface.recovery = surface.texture.image.data;
            } else if (surface.source === "Svg") {
                surface.recovery = surface.texture.image;
            }
            releaseSurfaceTexture(surface);
        }
    }
    releaseLostContext(state);
    countSurfaceActivity(state);
}

export function restoreSurfaces(state) {
    if (state.bindings) {
        state.bindings.contextReleased = false;
    }
    for (const surface of state.bindings?.surfaces?.values() ?? []) {
        try {
            if (surface.element) {
                bindSurfaceElement(state, surface, surface.element);
            }
            surface.stopped = false;
            if (surface.recovery) {
                surface.pending = surface.recovery;
                surface.recovery = null;
            }
            if (surface.pending || surface.element || surface.texture || surface.source === "RenderTarget") {
                surface.invalidate();
            } else {
                surface.status("ReplayRequired");
            }
        } catch {
            suspend(surface);
            surface.status("SourceFailed");
        }
    }
    countSurfaceActivity(state);
}

export function disposeSurfaces(state, objectId) {
    const all = state.bindings?.surfaces;
    if (!all) {
        return;
    }
    for (const [id, surface] of all) {
        if (objectId != null && !surface.included.includes(objectId)) {
            const removed = surface.links.filter(link => link.objectId === objectId);
            if (removed.length !== surface.links.length) {
                assignSurfaceSlots(removed);
                surface.links = surface.links.filter(link => link.objectId !== objectId);
                continue;
            }
        }
        release(surface);
        all.delete(id);
    }
    countSurfaceActivity(state);
}
