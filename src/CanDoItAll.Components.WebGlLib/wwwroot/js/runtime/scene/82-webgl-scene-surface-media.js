import { fail } from "./43-webgl-scene-identity.js";

const owners = new WeakMap();

function checkMedia(surface, element) {
    if (!element?.isConnected || element.ownerDocument !== document) {
        fail("SourceFailed", surface.id);
    }
    if (surface.source === "Video") {
        if (!(element instanceof HTMLVideoElement) || element.readyState < HTMLMediaElement.HAVE_CURRENT_DATA ||
            element.videoWidth !== surface.width || element.videoHeight !== surface.height) {
            fail("SourceFailed", surface.id);
        }
    } else if (!(element instanceof HTMLCanvasElement) || element.width !== surface.width ||
        element.height !== surface.height || !element.getContext("2d")) {
        fail("SourceFailed", surface.id);
    }
}

export function bindSurfaceElement(state, surface, element) {
    checkMedia(surface, element);
    const owner = owners.get(element);
    const host = element.closest(".wgl-scene-runtime-host");
    if ((owner && owner.state !== state) || (host && host !== state.host)) {
        fail("Conflict", surface.id);
    }
    if (surface.element === element && !surface.stopped && surface.releaseElement) {
        return;
    }
    surface.releaseElement?.();
    owners.set(element, { state, count: (owners.get(element)?.count ?? 0) + 1 });
    surface.element = element;
    const unlisten = surface.source === "Video" ? observeVideo(surface, element) : null;
    surface.releaseElement = () => {
        unlisten?.();
        const entry = owners.get(element);
        if (--entry.count === 0) {
            owners.delete(element);
        }
        surface.releaseElement = null;
    };
}

function observeVideo(surface, video) {
    let handle;
    let observing = true;
    const events = ["play", "playing", "pause", "ended", "seeked", "loadeddata", "emptied", "error"];
    if (!video.requestVideoFrameCallback) {
        events.push("timeupdate");
    }
    for (const name of events) {
        video.addEventListener(name, change);
    }
    surface.listenerCount = events.length;
    update();
    return () => {
        observing = false;
        for (const name of events) {
            video.removeEventListener(name, change);
        }
        surface.listenerCount = 0;
        surface.playing = false;
        cancel();
    };

    function change() {
        if (observing && !surface.stopped && surface.live() && surface.element === video) {
            update();
            surface.invalidate();
        }
    }

    function cancel() {
        if (handle !== undefined) {
            video.cancelVideoFrameCallback(handle);
            handle = undefined;
        }
    }

    function update() {
        surface.playing = !video.paused && !video.ended && !video.error && video.isConnected;
        if (!surface.playing) {
            cancel();
        } else if (video.requestVideoFrameCallback && handle === undefined) {
            handle = video.requestVideoFrameCallback(() => {
                handle = undefined;
                change();
            });
        }
        surface.count();
    }
}

export function copySurfaceImage(surface) {
    const { width, height, element, pending } = surface;
    if (element) {
        checkMedia(surface, element);
    }
    const canvas = surface.scratch ?? document.createElement("canvas");
    if (!surface.scratch) {
        canvas.width = width;
        canvas.height = height;
    }
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.clearRect(0, 0, width, height);
    context.drawImage(element ?? pending, 0, 0, width, height);
    try {
        context.getImageData(0, 0, 1, 1);
    } catch {
        surface.scratch = null;
        fail("SourceFailed", surface.id);
    }
    surface.scratch = surface.texture?.image;
    return canvas;
}
