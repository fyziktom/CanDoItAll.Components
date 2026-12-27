import { THREE } from "./02-webgl-scene-core.js";
import { fail, instance } from "./43-webgl-scene-identity.js";

function clipIndex(model, command) {
    if (command.index != null) {
        if (!Number.isSafeInteger(command.index) || command.index < 0 || command.name != null) {
            fail("InvalidValue", command.objectId);
        }
        return command.index;
    }
    if (typeof command.name !== "string" || !command.name.trim() || command.name.length > 256) {
        fail("InvalidValue", command.objectId);
    }
    const matches = model.clipInfo.filter(c => c.name === command.name);
    if (matches.length > 1) {
        fail("AmbiguousClip", command.objectId);
    }
    return matches[0]?.index;
}

function createPlayback(model, command) {
    const index = clipIndex(model, command);
    const clip = model.clips[index];
    if (!clip) {
        fail("MissingClip", command.objectId);
    }
    if (clip.duration <= 0 || !Number.isFinite(clip.duration) || !clip.tracks.length) {
        fail("InvalidValue", command.objectId);
    }

    const channels = new Map();
    const tracks = clip.tracks.map(track => {
        const separator = track.name.lastIndexOf(".");
        const target = model.trackTargets.get(track.name.slice(0, separator));
        const key = track.name.slice(separator + 1);
        if (!target || !["position", "quaternion", "scale", "morphTargetInfluences"].includes(key) || !target[key]) {
            fail("UnsupportedTrack", command.objectId);
        }
        const fields = channels.get(target) ?? new Set();
        fields.add(key === "quaternion" ? "rotation" : key);
        channels.set(target, fields);
        const local = track.clone();
        local.name = target.uuid + "." + key;
        return local;
    });
    return {
        root: model.model, channels, index, duration: clip.duration, clip: new THREE.AnimationClip(clip.name, clip.duration, tracks),
        time: 0, speed: command.speed ?? 1, paused: false, finished: false, loop: !!command.loop, hold: !!command.hold
    };
}

function planClip(state, previous, command) {
    const model = instance(state, command.objectId);
    const { action, seconds, speed, loop, hold } = command;
    if ((loop != null && typeof loop !== "boolean") || (hold != null && typeof hold !== "boolean") || (loop && hold) ||
        (action !== "Play" && (command.name != null || command.index != null || loop || hold)) ||
        (speed != null && (!Number.isFinite(speed) || speed <= 0 || !["Play", "Speed"].includes(action))) ||
        (seconds != null && (!Number.isFinite(seconds) || !["Play", "Seek"].includes(action))) ||
        (action === "Speed" && speed == null) || (action === "Seek" && seconds == null)) {
        fail("InvalidValue", command.objectId);
    }
    if (action === "Stop") {
        return null;
    }
    if (!["Play", "Seek", "Pause", "Resume", "Speed"].includes(action)) {
        fail("InvalidValue", command.objectId);
    }
    if (!previous && action !== "Play") {
        fail("NotReady", command.objectId);
    }
    const item = action === "Play" ? createPlayback(model, command) : { ...previous };
    if (action === "Pause" || action === "Resume") {
        if (item.finished && action === "Resume") {
            fail("NotReady", command.objectId);
        }
        item.paused = action === "Pause";
    } else if (action === "Speed") {
        item.speed = speed;
    }
    if (seconds != null) {
        item.time = Math.max(0, Math.min(item.duration, seconds));
    }
    return item;
}

export function planClipChanges(state, current, commands) {
    const next = new Map(current);
    const touched = new Set();
    for (const command of commands) {
        const id = command.objectId;
        try {
            if (touched.has(id)) {
                fail("Conflict", id);
            }
            touched.add(id);
            const item = planClip(state, current.get(id), command);
            if (item) {
                next.set(id, item);
            } else {
                next.delete(id);
            }
        } catch (error) {
            error.index = command.indexInBatch;
            throw error;
        }
    }
    return next;
}

function sample(item) {
    item.action.time = item.time;
    item.mixer.update(0);
}

export function switchClips(state, previous, next, applyOverrides) {
    for (const [id, item] of previous) {
        if (item.clip !== next.get(id)?.clip) {
            item.mixer?.stopAllAction();
        }
    }
    applyOverrides();
    for (const [id, item] of next) {
        if (item === previous.get(id)) {
            continue;
        }
        if (!item.mixer) {
            item.mixer = new THREE.AnimationMixer(item.root);
            state.createdMixers++;
            item.action = item.mixer.clipAction(item.clip);
            item.action.setLoop(THREE.LoopOnce, 1);
            item.action.clampWhenFinished = true;
        }
        item.action.play();
        item.action.paused = true;
        sample(item);
    }
}

export function retireClips(state, previous, next) {
    for (const [id, item] of previous) {
        if (item.mixer && item.clip !== next.get(id)?.clip) {
            item.mixer.uncacheRoot(item.root);
            state.releasedMixers++;
        }
    }
}

export function releaseClip(state, id) {
    const item = state.clips.get(id);
    if (item) {
        item.mixer.stopAllAction();
        item.mixer.uncacheRoot(item.root);
        state.clips.delete(id);
        state.releasedMixers++;
    }
}

export function advanceClips(state, live, delta) {
    for (const [id, item] of live.clips) {
        if (item.paused) {
            continue;
        }
        item.time += delta * item.speed;
        if (item.time >= item.duration && !item.loop) {
            item.paused = true;
            item.finished = true;
            item.time = item.duration;
            if (item.hold) {
                sample(item);
            } else {
                releaseClip(live, id);
            }
            state.bindings.emit("ClipFinished", id, String(item.index));
            continue;
        }
        if (item.loop) {
            item.time %= item.duration;
        }
        sample(item);
    }
}
