import { THREE } from "./02-webgl-scene-core.js";
import { fail, instance, resolveMaterial } from "./43-webgl-scene-identity.js";

const sources = new Set(["Pixels", "Canvas2D", "Svg", "Video", "RenderTarget"]);
const mapKeys = new Map([["Map", "map"], ["EmissiveMap", "emissiveMap"]]);

function validId(id) {
    return typeof id === "string" && id.length <= 256 && id.trim().length > 0;
}

function sampling(original) {
    const matrix = new THREE.Matrix3();
    if (original?.matrixAutoUpdate) {
        const { offset, repeat, rotation, center } = original;
        matrix.setUvTransform(offset.x, offset.y, repeat.x, repeat.y, rotation, center.x, center.y);
    } else if (original) {
        matrix.copy(original.matrix);
    }
    return {
        matrix,
        channel: original?.channel ?? 0,
        wrapS: original?.wrapS ?? THREE.ClampToEdgeWrapping,
        wrapT: original?.wrapT ?? THREE.ClampToEdgeWrapping,
        magFilter: original?.magFilter ?? THREE.LinearFilter
    };
}

function resolveLinks(state, definition, originals, seen) {
    const links = [];
    let settings;
    for (const destination of definition.destinations) {
        const key = mapKeys.get(destination?.channel);
        if (!key || !destination?.target?.node) {
            fail("InvalidValue", definition.id);
        }
        const { material, node } = resolveMaterial(state, destination.target);
        if (!(key in material)) {
            fail("MissingSlot", definition.id);
        }
        const keys = seen.get(material) ?? new Set();
        if (keys.has(key)) {
            fail("Conflict", definition.id);
        }
        keys.add(key);
        seen.set(material, keys);
        const previous = originals.get(material);
        const original = previous?.has(key) ? previous.get(key) : material[key];
        const next = sampling(original);
        if (settings && !sameSampling(next, settings)) {
            fail("UnsupportedTransform", definition.id);
        }
        settings = next;
        links.push({ objectId: node.objectId, generation: node.generation, material, key, original });
    }
    return { links, settings };
}

function sameSampling(a, b) {
    return a.channel === b.channel && a.wrapS === b.wrapS && a.wrapT === b.wrapT &&
        a.magFilter === b.magFilter && a.matrix.equals(b.matrix);
}

export function planSurfaceSlots(state, definitions, old) {
    if (!Array.isArray(definitions) || definitions.length > 16) {
        fail("CapacityExceeded");
    }
    const originals = new Map();
    for (const surface of old.values()) {
        for (const link of surface.links) {
            const maps = originals.get(link.material) ?? new Map();
            maps.set(link.key, link.original);
            originals.set(link.material, maps);
        }
    }
    const seen = new Map();
    const consumers = new Set();
    const slots = new Map();
    for (const definition of definitions) {
        const { id, source, width, height, destinations, byteLimit = 1048576 } = definition ?? {};
        const included = definition?.includedObjectIds ?? [];
        if (!validId(id) || slots.has(id) || !sources.has(source) || !Array.isArray(destinations) ||
            destinations.length < 1 || destinations.length > 32 || !Array.isArray(included) ||
            (source === "RenderTarget" ? included.length < 1 || included.length > 32 : included.length > 0) ||
            !included.every(validId) || new Set(included).size !== included.length) {
            fail("InvalidValue", id);
        }
        const limit = Math.min(512, state.renderer.capabilities.maxTextureSize);
        if (![width, height].every(value => Number.isSafeInteger(value) && value > 0 && value <= limit) ||
            !Number.isSafeInteger(byteLimit) || byteLimit < width * height * 4 || byteLimit > 1048576) {
            fail("CapacityExceeded", id);
        }

        const { links, settings } = resolveLinks(state, definition, originals, seen);
        for (const link of links) {
            consumers.add(link.objectId);
        }

        const prior = old.get(id);
        const signature = JSON.stringify([source, width, height, included]);
        const retain = signature === prior?.signature && sameSampling(prior.settings, settings) &&
            links.some(link => prior.links.some(value => value.material === link.material && value.key === link.key));
        slots.set(id, { id, source, width, height, included, links, settings, signature, retain });
    }
    for (const slot of slots.values()) {
        for (const id of slot.included) {
            if (consumers.has(id)) {
                fail("Cycle", slot.id);
            }
            instance(state, id);
        }
    }
    return slots;
}

export function applySurfaceSampling(surface, texture) {
    const { matrix, channel, wrapS, wrapT, magFilter } = surface.settings;
    texture.matrixAutoUpdate = false;
    texture.matrix.copy(matrix);
    if (surface.source === "RenderTarget") {
        texture.matrix.premultiply(new THREE.Matrix3().set(1, 0, 0, 0, -1, 1, 0, 0, 1));
        texture.colorSpace = THREE.LinearSRGBColorSpace;
    } else {
        texture.colorSpace = THREE.SRGBColorSpace;
    }
    texture.flipY = false;
    texture.channel = channel;
    texture.wrapS = wrapS;
    texture.wrapT = wrapT;
    texture.magFilter = magFilter;
    texture.minFilter = magFilter;
    texture.generateMipmaps = false;
}

export function assignSurfaceSlots(links, texture = null) {
    for (const { material, key, original } of links) {
        const before = material[key];
        const after = texture ?? original;
        if (before !== after) {
            material[key] = after;
            if (!before || !after || before.channel !== after.channel) {
                material.needsUpdate = true;
            }
        }
    }
}
