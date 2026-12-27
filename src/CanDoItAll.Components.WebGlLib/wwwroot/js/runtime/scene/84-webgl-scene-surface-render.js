import { THREE } from "./02-webgl-scene-core.js";
import { fail, instance } from "./43-webgl-scene-identity.js";
import { applySurfaceSampling, assignSurfaceSlots } from "./81-webgl-scene-surface-slots.js";
import { copySurfaceImage } from "./82-webgl-scene-surface-media.js";

function drawIncluded(state, surface, target) {
    const { scene, camera, renderer } = state;
    const visible = new Set(surface.included.map(id => instance(state, id).root));
    const hidden = [];
    const previous = renderer.getRenderTarget();
    const face = renderer.getActiveCubeFace();
    const level = renderer.getActiveMipmapLevel();
    const viewport = renderer.getViewport(new THREE.Vector4());
    const scissor = renderer.getScissor(new THREE.Vector4());
    const scissorTest = renderer.getScissorTest();
    try {
        for (const item of scene.children) {
            if (!item.isLight && !item.isCamera && !visible.has(item)) {
                hide(item);
            }
        }
        for (const root of visible) {
            hide(root.userData.hitMesh);
            hide(root.userData.selectionRing);
            hide(root.userData.hoverRing);
        }
        renderer.setRenderTarget(target);
        renderer.render(scene, camera);
    } finally {
        for (const item of hidden) {
            item.visible = true;
        }
        renderer.setRenderTarget(previous, face, level);
        renderer.setViewport(viewport);
        renderer.setScissor(scissor);
        renderer.setScissorTest(scissorTest);
    }

    function hide(item) {
        if (item?.visible) {
            item.visible = false;
            hidden.push(item);
        }
    }
}

function newTexture(surface) {
    const { width, height, counters } = surface;
    let texture;
    if (surface.source === "RenderTarget") {
        surface.target = new THREE.WebGLRenderTarget(width, height);
        counters.targetsCreated++;
        texture = surface.target.texture;
    } else if (surface.source === "Pixels") {
        texture = new THREE.DataTexture(surface.pending, width, height, THREE.RGBAFormat);
    } else {
        texture = new THREE.CanvasTexture(copySurfaceImage(surface));
    }
    counters.texturesCreated++;
    applySurfaceSampling(surface, texture);
    return texture;
}

export function releaseSurfaceTexture(surface) {
    if (surface.texture) {
        assignSurfaceSlots(surface.links);
        if (surface.target) {
            surface.target.dispose();
            surface.counters.targetsReleased++;
            surface.target = null;
        } else {
            surface.texture.dispose();
        }
        surface.counters.texturesReleased++;
        surface.texture = null;
    }
    surface.scratch = null;
}

export function uploadSurface(state, surface) {
    if (state.renderer.getContext().isContextLost()) {
        fail("SourceFailed", surface.id);
    }
    const initial = !surface.texture;
    try {
        if (initial) {
            surface.texture = newTexture(surface);
        } else if (surface.source === "Pixels" && surface.pending) {
            surface.scratch = surface.texture.image.data;
            surface.texture.image.data = surface.pending;
        } else if (surface.element || surface.pending) {
            surface.texture.image = copySurfaceImage(surface);
        }
        if (surface.target) {
            drawIncluded(state, surface, surface.target);
        } else {
            surface.texture.needsUpdate = true;
        }
        if (initial) {
            assignSurfaceSlots(surface.links, surface.texture);
        }
        if (!surface.replay) {
            surface.presentedSequence = surface.sequence;
        }
    } catch (error) {
        if (initial) {
            releaseSurfaceTexture(surface);
        }
        throw error;
    } finally {
        surface.pending = null;
    }
}
