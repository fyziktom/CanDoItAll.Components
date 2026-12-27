import { chromium } from "playwright";
import path from "node:path";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../src/CanDoItAll.Components.WebGlLib/wwwroot/", import.meta.url));
const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] });
try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("console", msg => {
        if (msg.type() === "error" || msg.text().includes("INVALID_OPERATION")) {
            errors.push({ message: msg.text(), protocol: new URL(msg.location().url || "about:blank").protocol });
        }
    });
    await page.route("**/*", route => {
        const { origin, pathname } = new URL(route.request().url());
        const file = path.join(root, pathname);
        if (origin !== "http://localhost" || !file.startsWith(root)) {
            errors.push("Unexpected source request");
            return route.abort();
        }
        if (pathname === "/") {
            return route.fulfill({ contentType: "text/html", body: "<!doctype html><body></body>" });
        }
        return route.fulfill({ path: file, contentType: "text/javascript" });
    });
    await page.goto("http://localhost/");
    const result = await page.evaluate(testSurfaceSources);
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ version: browser.version(), ...result }));
} finally {
    await browser.close();
}

async function testSurfaceSources() {
    const { THREE } = await import("/js/runtime/scene/02-webgl-scene-core.js");
    const {
        prepareSurfaces, surfaceDiagnostics, writeSurface, flushSurfaces, disposeSurfaces, stopSurfaces, restoreSurfaces
    } = await import("/js/runtime/scene/80-webgl-scene-surfaces.js");
    function check(value, message) {
        if (!value) {
            throw new Error(message);
        }
    }

    function reject(operation, code) {
        try {
            operation();
        } catch (error) {
            check(error.code === code, "Unexpected failure " + error);
            return;
        }
        throw new Error("Missing " + code);
    }

    const wait = duration => new Promise(resolve => setTimeout(resolve, duration));
    async function until(predicate, reason) {
        for (let i = 0; i < 250; i++) {
            if (predicate()) {
                return;
            }
            await wait(20);
        }
        throw new Error(reason);
    }

    const renderer = new THREE.WebGLRenderer({ preserveDrawingBuffer: true });
    renderer.setSize(64, 64);
    const gl = renderer.getContext();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 10);
    camera.position.z = 2;
    const scene = new THREE.Scene();
    const geometry = new THREE.PlaneGeometry(2, 2);
    const uv = geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
        uv.setY(i, 1 - uv.getY(i));
    }
    const colors = ["#ff0000", "#00ff00", "#0000ff", "#ffff00"];
    const tile = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial());
    const other = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial());
    other.position.z = -.2;
    const pattern = new THREE.Group();
    for (const [index, color] of colors.entries()) {
        const shape = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color }));
        shape.scale.setScalar(.5);
        shape.position.set(index % 2 - .5, .5 - Math.floor(index / 2), -.1);
        pattern.add(shape);
    }
    const objects = new Map([["A", tile], ["B", other], ["C", pattern]]);
    for (const object of objects.values()) {
        object.bindingSource = { model: object };
        object.userData.generation = 1;
        scene.add(object);
    }
    let requests = 0;
    const events = [];
    const state = {
        renderer, camera, scene, objectGroups: objects,
        bindings: { epoch: "view", revision: 0, emit: (...args) => events.push(args) },
        scheduleRender: () => requests++
    };
    const destination = { target: { node: { objectId: "A", root: true } }, channel: "Map" };
    const second = { target: { node: { objectId: "B", root: true } }, channel: "Map" };
    const diagnostics = () => surfaceDiagnostics(state);
    const status = () => diagnostics().surfaces[0];
    function configure(source, size = 16, destinations = [destination]) {
        const descriptor = {
            source, width: size, height: size, id: "tile", destinations,
            includedObjectIds: source === "RenderTarget" ? ["C"] : []
        };
        const commit = prepareSurfaces(state, [descriptor]);
        state.bindings.revision++;
        commit();
    }
    function write(payload, bytes) {
        const { id, identity, width, height } = status();
        identity.sequence++;
        writeSurface(state, { id, identity, width, height, ...payload }, bytes);
    }
    function render() {
        flushSurfaces(state);
        renderer.render(scene, camera);
    }
    function read() {
        render();
        const pixels = new Uint8Array(4);
        const quadrants = [];
        for (let i = 0; i < 4; i++) {
            gl.readPixels(16 + i % 2 * 32, i < 2 ? 48 : 16, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
            quadrants.push(Array.from(pixels.slice(0, 3), x => x > 127 ? "ff" : "00").join(""));
        }
        check(gl.getError() === gl.NO_ERROR, "GL error");
        return quadrants.join();
    }
    const expected = colors.map(c => c.slice(1)).join();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 16;
    const ctx = canvas.getContext("2d");
    document.body.appendChild(canvas);
    function paint(solid = null) {
        for (let i = 0; i < 4; i++) {
            ctx.fillStyle = solid ?? colors[i];
            ctx.fillRect(i % 2 * 8, Math.floor(i / 2) * 8, 8, 8);
        }
    }
    const sources = {};
    paint();
    const rgba = new Uint8Array(ctx.getImageData(0, 0, 16, 16).data.buffer);
    for (const source of ["Canvas2D", "Pixels", "RenderTarget"]) {
        configure(source);
        if (source === "Canvas2D") {
            write({ element: canvas });
            const another = { ...state, bindings: { epoch: "second", revision: 1, emit() {} } };
            prepareSurfaces(another, [{ id: "canvas", source, width: 16, height: 16, destinations: [second] }])();
            const registration = surfaceDiagnostics(another).surfaces[0];
            registration.identity.sequence++;
            reject(() => writeSurface(another, { ...registration, element: canvas }), "Conflict");
            disposeSurfaces(another);
        } else if (source === "Pixels") {
            write({}, rgba);
        }
        sources[source] = read();
        check(sources[source] === expected, source + " orientation " + sources[source]);
        const texture = tile.material.map;
        if (source === "Canvas2D") {
            paint("#ffffff");
            write();
        } else if (source === "Pixels") {
            write({}, new Uint8Array(16 * 16 * 4).fill(255));
        } else {
            pattern.children[0].material.color.set("#ffffff");
            write();
        }
        check(read().startsWith("ffffff"), source + " second frame");
        check(tile.material.map === texture, source + " texture was replaced");
    }

    reject(() => prepareSurfaces(state, [{
        id: "feedback", source: "RenderTarget", width: 16, height: 16, destinations: [destination], includedObjectIds: ["A"]
    }]), "Cycle");
    configure("Svg");
    const svg = content => "<svg xmlns='http://www.w3.org/2000/svg'>" + content + "</svg>";
    for (const content of ["<rect onload='x'/>", "<rect fill='url(#x)'/>", "<image href='a'/>",
        "<rect style='fill:red'/>", "<script/>", "<!DOCTYPE svg>", "<rect width='NaN'/>"]) {
        reject(() => write({ svg: svg(content) }), "InvalidValue");
    }
    const red = svg("<rect fill='red' width='16' height='16'/>");
    const blue = svg("<rect fill='blue' width='16' height='16'/>");
    write({ svg: red });
    await until(() => status().dirty, "SVG first decode");
    check(read().startsWith("ff0000"), "SVG first frame");
    const svgTexture = tile.material.map;
    write({ svg: blue });
    write({ svg: red });
    write({ svg: blue });
    check(diagnostics().pendingUploads === 2, "SVG outstanding work");
    await until(() => status().dirty, "SVG latest decode");
    sources.Svg = read();
    check(sources.Svg.startsWith("0000ff") && tile.material.map === svgTexture, "SVG last frame");
    write({ svg: red });
    configure("Pixels");
    await wait(30);
    check(!tile.material.map && !status().dirty, "Stale SVG activated");
    check(diagnostics().decodesReleased === diagnostics().decodesStarted, "Decoder leaked");

    const video = document.createElement("video");
    video.muted = true;
    document.body.appendChild(video);
    paint();
    const stream = canvas.captureStream(0);
    const track = stream.getVideoTracks()[0];
    const recorder = new MediaRecorder(stream);
    const segments = [];
    recorder.ondataavailable = event => segments.push(event.data);
    recorder.start();
    video.srcObject = stream;
    const playback = video.play();
    paint();
    track.requestFrame();
    await playback;
    configure("Video");
    write({ element: video });
    sources.Video = read();
    check(sources.Video === expected && status().playing, "Video first frame " + sources.Video);
    paint("#00ff00");
    track.requestFrame();
    await until(() => status().dirty && read().startsWith("00ff00"), "Video second frame");
    video.pause();
    await until(() => !status().playing, "Video pause");
    render();
    const paused = requests;
    await wait(100);
    check(requests === paused, "Video pause caused more work");
    await video.play();
    await until(() => status().playing, "Video resume");
    configure("Canvas2D");
    check(!video.paused && diagnostics().videoListeners === 0 && track.readyState === "live", "Video ownership");
    video.pause();
    video.srcObject = null;
    paint("#ff0000");
    track.requestFrame();
    await wait(100);
    recorder.stop();
    await until(() => segments.length, "Synthetic clip");
    track.stop();
    const clipUrl = URL.createObjectURL(new Blob(segments, { type: recorder.mimeType }));
    video.src = clipUrl;
    await video.play();
    configure("Video");
    write({ element: video });
    await until(() => video.ended && !status().playing, "Video did not end");
    render();
    configure("Canvas2D");
    check(!diagnostics().videoListeners, "Listeners retained after end");
    URL.revokeObjectURL(clipUrl);
    video.remove();
    canvas.remove();
    reject(() => write({ element: canvas }), "SourceFailed");

    configure("Pixels");
    reject(() => write({}, new Uint8Array(15)), "InvalidValue");
    write({}, rgba);
    check(read() === expected, "Initial upload");
    reject(() => write({ identity: status().identity }, rgba), "StaleGeneration");
    const initial = diagnostics();
    const eventCount = events.length;
    const start = performance.now();
    const delays = [];
    let submitted = 0;
    let pending = 0;
    while (submitted < 1200) {
        const due = Math.min(1200, Math.floor((performance.now() - start) * .24));
        const before = performance.now();
        while (submitted < due) {
            write({}, rgba);
            submitted++;
        }
        pending = Math.max(pending, diagnostics().pendingUploads);
        await new Promise(requestAnimationFrame);
        if (status().dirty) {
            render();
            delays.push(performance.now() - before);
        }
    }
    delays.sort((a, b) => a - b);
    const load = {
        submitted, frames: delays.length, pending, ms: performance.now() - start, callbacks: events.length - eventCount,
        bytes: diagnostics().acceptedBytes - initial.acceptedBytes, dropped: diagnostics().droppedFrames - initial.droppedFrames,
        medianMs: delays[Math.floor(delays.length * .5)], p95Ms: delays[Math.floor(delays.length * .95)]
    };
    check(!load.callbacks && pending === 1 && load.dropped + load.frames === submitted, "High rate writes");
    check(status().presentedSequence === 1201 && read() === expected, "Final frame");
    const extension = gl.getExtension("WEBGL_lose_context");
    if (extension) {
        const once = type => new Promise(resolve => renderer.domElement.addEventListener(type, resolve, { once: true }));
        const lost = once("webglcontextlost");
        extension.loseContext();
        await lost;
        stopSurfaces(state);
        reject(() => write({}, rgba), "SourceFailed");
        await wait(100);
        const restored = once("webglcontextrestored");
        extension.restoreContext();
        await restored;
        restoreSurfaces(state);
        check(read() === expected, "Context restoration");
    }
    disposeSurfaces(state);
    const borrowed = new THREE.DataTexture(new Uint8Array([255,255,255,255]), 1, 1);
    borrowed.needsUpdate = true;
    let retired = 0;
    borrowed.addEventListener("dispose", () => retired++);
    other.material.map = tile.material.map = tile.material.alphaMap = borrowed;
    other.material.needsUpdate = true;
    tile.material.needsUpdate = true;
    configure("Pixels", 16, [destination, second]);
    write({}, rgba);
    check(read() === expected && other.material.map === tile.material.map, "Shared map");
    const shared = tile.material.map;
    configure("Pixels");
    write({}, new Uint8Array(16 * 16 * 4).fill(255));
    check(read().startsWith("ffffff") && other.material.map === borrowed && tile.material.map === shared, "Shared detach");
    disposeSurfaces(state);
    check(!retired && tile.material.map === borrowed && tile.material.alphaMap === borrowed, "Borrowed map");
    tile.material.map = tile.material.alphaMap = other.material.map = null;
    tile.material.needsUpdate = true;
    other.material.needsUpdate = true;
    borrowed.dispose();
    render();
    const baseline = renderer.info.memory.textures;
    let maximum = baseline;
    for (let i = 0; i < 100; i++) {
        configure("RenderTarget");
        render();
        configure("Pixels", i % 2 ? 16 : 8);
        write({}, i % 2 ? rgba : new Uint8Array(8 * 8 * 4));
        render();
        maximum = Math.max(maximum, renderer.info.memory.textures);
        prepareSurfaces(state, [])();
        render();
        check(renderer.info.memory.textures === baseline, "GPU count at cycle " + i);
    }
    const stats = diagnostics();
    check(stats.targetsReleased === stats.targetsCreated && stats.texturesReleased === stats.texturesCreated,
        "Resource imbalance");
    check(!stats.pendingUploads && !stats.activeBytes && !stats.videoListeners, "Active work after dispose");
    geometry.dispose();
    tile.material.dispose();
    other.material.dispose();
    for (const shape of pattern.children) {
        shape.material.dispose();
    }
    renderer.dispose();
    check(gl.getError() === gl.NO_ERROR, "GL teardown error");
    return { sources, load, requests, events: events.length, cycles: 100, contextLoss: !!extension, baseline, maximum, stats };
}
