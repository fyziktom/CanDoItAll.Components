import { THREE, normalizeColor, resolveFiniteNumber } from "./02-webgl-scene-core.js";

export function createMaterial(color, options = {}) {
    return new THREE.MeshStandardMaterial({
        color: normalizeColor(color, options.fallbackColor || "#ffffff"),
        roughness: resolveFiniteNumber(options.roughness, 0.58),
        metalness: resolveFiniteNumber(options.metalness, 0.08),
        emissive: normalizeColor(options.emissive || "#000000", "#000000"),
        emissiveIntensity: resolveFiniteNumber(options.emissiveIntensity, 0),
        transparent: !!options.transparent,
        opacity: resolveFiniteNumber(options.opacity, 1),
        depthWrite: options.depthWrite !== false
    });
}

export function addLights(scene, environment) {
    scene.add(new THREE.AmbientLight("#f8fafc", environment.ambientLightIntensity || 0.62));
    scene.add(new THREE.HemisphereLight("#dbeafe", "#111827", 0.9));
    const directional = new THREE.DirectionalLight("#ffffff", environment.directionalLightIntensity || 1.2);
    directional.position.set(22, 38, 18);
    const rim = new THREE.DirectionalLight("#38bdf8", 0.32);
    rim.position.set(-18, 18, -24);
    scene.add(directional, rim);
}
