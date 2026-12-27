import { fail } from "./43-webgl-scene-identity.js";

const svgNamespace = "http://www.w3.org/2000/svg";
const shapes = new Set(["rect", "circle", "ellipse"]);

function numeric(text, min = -100000, max = 100000) {
    const value = Number(text);
    return /^[-+.\dEe\s]+$/.test(text) && text.trim().length > 0 && value >= min && value <= max;
}

function staticAttribute(tag, name, value) {
    switch (name) {
        case "xmlns":
            return tag === "svg" && value === svgNamespace;
        case "viewBox": {
            const parts = value.trim().split(/[\s,]+/);
            return tag === "svg" && parts.length === 4 && parts.every(v => numeric(v)) &&
                Number(parts[2]) > 0 && Number(parts[3]) > 0;
        }
        case "fill":
            return /^(?:[A-Za-z]{1,24}|#(?:[a-f\d]{3,4}|[a-f\d]{6}|[a-f\d]{8}))$/i.test(value);
        case "opacity":
        case "fill-opacity":
            return numeric(value, 0, 1);
        case "width":
        case "height":
        case "rx":
        case "ry":
        case "r":
            return numeric(value, 0);
        case "x":
        case "y":
        case "cx":
        case "cy":
            return numeric(value);
        default:
            return false;
    }
}

export function staticSvg(surface, svg) {
    if (typeof svg !== "string" || !svg.length || svg.length > 16384 ||
        /&|<(?!\/?(?:svg|rect|circle|ellipse)(?:\s|\/?>))/.test(svg)) {
        fail("InvalidValue", surface.id);
    }
    const root = new DOMParser().parseFromString(svg, "image/svg+xml").documentElement;
    if (root?.tagName !== "svg" || !root.childElementCount || root.childElementCount > 128) {
        fail("InvalidValue", surface.id);
    }
    for (const element of [root, ...root.children]) {
        const tag = element.tagName;
        if (element.namespaceURI !== svgNamespace || (element !== root && (!shapes.has(tag) || element.childElementCount)) ||
            element.textContent.trim() || [...element.attributes].some(attr => !staticAttribute(tag, attr.name, attr.value))) {
            fail("InvalidValue", surface.id);
        }
    }
    root.setAttribute("width", String(surface.width));
    root.setAttribute("height", String(surface.height));
    return new XMLSerializer().serializeToString(root);
}

export function enqueueSvg(surface, svg) {
    if (surface.decode) {
        if (surface.nextImage) {
            surface.counters.droppedFrames++;
        }
        surface.nextImage = svg;
        surface.count();
        return;
    }

    const image = new Image();
    const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
    const sequence = surface.sequence;
    const timeout = setTimeout(() => finish(false), 5000);
    image.onload = () => finish(true);
    image.onerror = () => finish(false);
    surface.counters.decodesStarted++;
    surface.decode = release;
    surface.count();
    try {
        image.src = url;
    } catch {
        finish(false);
    }

    function release(loaded = false) {
        clearTimeout(timeout);
        image.onload = null;
        image.onerror = null;
        if (!loaded) {
            image.removeAttribute("src");
        }
        URL.revokeObjectURL(url);
        surface.decode = null;
        surface.counters.decodesReleased++;
    }

    function finish(success) {
        if (surface.decode !== release || !surface.live()) {
            return;
        }
        release(success);
        const next = surface.nextImage;
        surface.nextImage = null;
        if (next) {
            surface.counters.droppedFrames++;
            enqueueSvg(surface, next);
        } else if (!success || sequence !== surface.sequence) {
            surface.status("SourceFailed");
        } else {
            surface.pending = image;
            surface.invalidate();
        }
        surface.count();
    }
}
