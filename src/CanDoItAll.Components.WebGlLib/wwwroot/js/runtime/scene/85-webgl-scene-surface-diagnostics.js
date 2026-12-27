export function surfaceCounters(state) {
    return state.bindings.surfaceCounters ??= {
        acceptedBytes: 0,
        staleFrames: 0,
        droppedFrames: 0,
        peakPendingUploads: 0,
        texturesCreated: 0,
        texturesReleased: 0,
        targetsCreated: 0,
        targetsReleased: 0,
        decodesStarted: 0,
        decodesReleased: 0
    };
}

export function countSurfaceActivity(state) {
    const runtime = state.bindings;
    if (!runtime) {
        return;
    }
    let pending = 0;
    let playing = 0;
    let dirty = 0;
    for (const surface of runtime.surfaces?.values() ?? []) {
        pending += Number(!!surface.decode) + Number(!!surface.nextImage);
        playing += Number(!!surface.playing);
        dirty += Number(surface.dirty);
    }
    runtime.surfacePlaying = playing;
    runtime.surfacePending = pending;
    runtime.surfaceDirty = dirty;
    const counters = surfaceCounters(state);
    counters.peakPendingUploads = Math.max(counters.peakPendingUploads, pending + dirty);
}

export function surfaceDiagnostics(state) {
    const runtime = state.bindings;
    if (!runtime) {
        return null;
    }
    const surfaces = [];
    let activeBytes = 0;
    let borrowedTextures = 0;
    let videoListeners = 0;
    for (const surface of runtime.surfaces?.values() ?? []) {
        const { id, source, width, height, sequence, generation, presentedSequence, links, dirty, playing, code } = surface;
        const identity = { epoch: runtime.epoch, revision: runtime.revision, generation, sequence };
        surfaces.push({ id, identity, source, width, height, presentedSequence, destinations: links.length, dirty, playing, code });
        borrowedTextures += links.filter(link => link.original).length;
        videoListeners += surface.listenerCount ?? 0;
        const buffers = [surface.texture, surface.target, surface.pending, surface.decode, surface.scratch, surface.recovery];
        activeBytes += width * height * 4 * buffers.filter(Boolean).length;
    }
    return {
        surfaces,
        activeBytes,
        borrowedTextures,
        videoListeners,
        pendingUploads: (runtime.surfacePending ?? 0) + (runtime.surfaceDirty ?? 0),
        ...surfaceCounters(state)
    };
}

export function createSurface(state, plan) {
    const runtime = state.bindings;
    state.surfaceGeneration = (state.surfaceGeneration ?? 0) + 1;
    const surface = {
        ...plan,
        generation: state.surfaceGeneration,
        sequence: 0,
        presentedSequence: 0,
        dirty: false,
        playing: false,
        stopped: false,
        counters: surfaceCounters(state),
        live() {
            return !state.disposed && state.bindings === runtime && runtime.surfaces.get(surface.id) === surface;
        },
        count() {
            countSurfaceActivity(state);
        },
        status(code) {
            if (surface.live() && surface.code !== code) {
                surface.code = code;
                runtime.emit("Surface", surface.links[0].objectId, surface.id, code);
            }
        },
        invalidate() {
            if (!surface.dirty && !surface.stopped && surface.live()) {
                surface.dirty = true;
                surface.count();
                state.scheduleRender("surface");
            }
        }
    };
    return surface;
}
