const assert = require("node:assert/strict");
const path = require("node:path");
const { after, before, test } = require("node:test");
const { chromium } = require("playwright");
const manifest = require("./asset-manifest.json");

const wwwroot = path.join(__dirname, "../../src/CanDoItAll.Components.CanvasLib/wwwroot");
let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser?.close(); });

async function fixture(t, { chrome = { allowVisualLinks: true }, theme = "dark", mode = "authoring", ports = false, links = [] } = {}) {
    const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    t.after(async () => {
        await page.close();
        assert.deepEqual(errors, []);
    });
    await page.route("https://canvas.test/", route => route.fulfill({ contentType: "text/html",
        body: `<!doctype html><main data-ui-theme="${theme}"><div class="cw-workbench-frame"><div class="cw-canvas-host" tabindex="0"></div></div></main>` }));
    await page.goto("https://canvas.test/");
    await page.addStyleTag({ path: path.join(wwwroot, "../../CanDoItAll.Components.BaseLib/wwwroot/css/output.css") });
    for (const { source } of manifest.styles) {
        await page.addStyleTag({ path: path.join(wwwroot, source) });
    }
    for (const { source } of manifest.runtimeScripts) {
        await page.addScriptTag({ path: path.join(wwwroot, source) });
    }
    await page.addStyleTag({ content: ".cw-canvas-host{width:1400px;height:750px;position:relative}" });
    await page.evaluate(({ chrome, mode, ports, links }) => {
        window.requests = [];
        const host = document.querySelector(".cw-canvas-host");
        const nodes = [
            { id: "a", title: "Draft", x: 300, y: 285, outputPorts: ports ? [{ id: "out", label: "Result" }] : [] },
            { id: "b", title: "Review", x: 955, y: 315, inputPorts: ports ? [{ id: "in", label: "Input" }] : [] }
        ];
        CanDoItAll.canvasWorkbench.create(host, {
            async invokeMethodAsync(method, json) {
                if (method === "OnContextActionRequest") {
                    requests.push(JSON.parse(json));
                }
            }
        }, { surfaceId: "links", mode, nodes, links, chrome, uiState: { zoom: 1, panX: 0, panY: 0, selectedNodeIds: ["a"] } }, 0, 0);
        window.state = host.__canvasWorkbenchState;
    }, { chrome, mode, ports, links });
    return page;
}

function body(page, nodeId) {
    return page.evaluate(id => {
        const { bounds } = state.sceneHotZones.find(zone => zone.metadata.type === "node-body" && zone.metadata.nodeId === id);
        const origin = state.host.getBoundingClientRect();
        return { x: origin.left + bounds.x + bounds.width * 0.35, y: origin.top + bounds.y + bounds.height * 0.4 };
    }, nodeId);
}

async function anchor(page, id, side) {
    const target = await body(page, id);
    await page.mouse.move(target.x, target.y);
    const locator = page.locator(`.cw-connector-anchor[data-node-id="${id}"][data-side="${side}"]`);
    await locator.waitFor({ state: "visible" });
    const bounds = await locator.boundingBox();
    return { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
}

async function pressHandle(page, id, side) {
    const start = await anchor(page, id, side);
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
}

test("all four standard handles can be dragged onto another node body or any handle", async t => {
    const page = await fixture(t);
    for (const [source, destination] of [["left", "left"], ["top", null], ["right", "right"], ["bottom", null]]) {
        await pressHandle(page, "a", source);
        const end = destination ? await anchor(page, "b", destination) : await body(page, "b");
        await page.mouse.move(end.x, end.y, { steps: 6 });
        assert.equal(await page.evaluate(() => state.previewLink?.targetId), "b");
        await page.mouse.up();
        assert.equal(await page.evaluate(() => state.connectionDraft), null);
    }
    const requests = await page.evaluate(() => window.requests);
    assert.equal(requests.length, 4);
    for (const request of requests) {
        assert.deepEqual([request.actionId, request.linkSourceId, request.linkTargetId], ["relationship:create", "a", "b"]);
        assert.equal(request.linkKind, undefined);
    }
});

test("self, empty space, Escape, cancelled pointer and outside releases discard a visual drag", async t => {
    const page = await fixture(t);
    for (const cancel of ["self", "empty", "escape", "pointercancel", "outside"]) {
        await pressHandle(page, "a", "bottom");
        const end = await body(page, cancel === "self" ? "a" : "b");
        await page.mouse.move(end.x, end.y);
        if (cancel === "escape") { await page.keyboard.press("Escape"); }
        if (cancel === "pointercancel") {
            await page.evaluate(() => window.dispatchEvent(new PointerEvent("pointercancel", { pointerId: state.connectionDraft.pointerId })));
        }
        if (cancel === "empty") { await page.mouse.move(1100, 700); }
        if (cancel === "outside") { await page.mouse.move(1480, 800); }
        await page.mouse.up();
        assert.equal(await page.evaluate(() => state.connectionDraft), null);
    }
    assert.deepEqual(await page.evaluate(() => requests), []);
});

test("a visual drag survives a host refresh of the same authoring surface", async t => {
    const page = await fixture(t);
    await pressHandle(page, "a", "top");
    const end = await body(page, "b");
    await page.mouse.move(end.x, end.y, { steps: 6 });
    assert.equal(await page.evaluate(() => state.connectionTarget?.nodeId), "b");
    await page.evaluate(() => {
        const next = structuredClone(state.surface);
        next.nodes[0].title = "Reviewed draft";
        CanDoItAll.canvasWorkbench.update(state.host, next, { preserveViewport: true });
    });
    assert.equal(await page.evaluate(() => state.connectionDraft?.nodeId), "a");
    assert.equal(await page.evaluate(() => state.previewLink?.targetId), "b");
    await page.mouse.up();
    assert.deepEqual(await page.evaluate(() => requests.map(request => [request.actionId, request.linkSourceId, request.linkTargetId])),
        [["relationship:create", "a", "b"]]);
});

test("a refreshed project, mode, missing source or disabled handles cancel the original drag", async t => {
    for (const reason of ["surface", "mode", "source", "disabled", "anchors", "ports"]) {
        const page = await fixture(t);
        await pressHandle(page, "a", "bottom");
        const end = await body(page, "b");
        await page.mouse.move(end.x, end.y);
        assert.equal(await page.evaluate(() => state.connectionTarget?.nodeId), "b");
        await page.evaluate(reason => {
            const next = structuredClone(state.surface);
            switch (reason) {
                case "surface":
                    next.surfaceId = "other";
                    break;
                case "mode":
                    next.mode = "dependency";
                    break;
                case "source":
                    next.nodes = next.nodes.filter(node => node.id !== "a");
                    break;
                case "disabled":
                    next.chrome.allowVisualLinks = false;
                    break;
                case "anchors":
                    next.chrome.connectorAnchors.isEnabled = false;
                    break;
                case "ports":
                    next.nodes[0].inputPorts = [{ id: "in" }];
                    break;
            }
            CanDoItAll.canvasWorkbench.update(state.host, next, { preserveViewport: true });
        }, reason);
        assert.equal(await page.evaluate(() => state.connectionDraft), null, reason);
        await page.mouse.up();
        assert.deepEqual(await page.evaluate(() => requests), [], reason);
    }
});

test("port-to-port flows retain their two-click input/output semantics", async t => {
    for (const ports of [false, true]) {
        const page = await fixture(t, { ports, chrome: { allowVisualLinks: ports } });
        await pressHandle(page, "a", "right");
        await page.mouse.up();
        assert.deepEqual(await page.evaluate(() => requests), []);
        const end = await anchor(page, "b", "left");
        await page.mouse.click(end.x, end.y);
        const [request] = await page.evaluate(() => requests);
        assert.equal(request.actionId, "connection:create");
        assert.equal(request.linkKind, "flow");
        if (ports) {
            assert.deepEqual([request.linkSourcePortId, request.linkTargetPortId], ["out", "in"]);
        }
    }
});

test("a read-only surface renders a host-defined visual association without arrows", async t => {
    const page = await fixture(t, { mode: "preview", chrome: {}, links: [
        { sourceId: "a", targetId: "b", kind: "Peer", isVisualLink: true }
    ] });
    const rendered = await page.evaluate(() => {
        const context = state.linkSurface.context;
        let arrowheads = 0;
        let dash;
        const fill = context.fill.bind(context);
        const stroke = context.stroke.bind(context);
        context.fill = () => {
            arrowheads++;
            fill();
        };
        context.stroke = () => {
            dash = context.getLineDash();
            stroke();
        };
        CanDoItAll.canvasWorkbenchModule.renderLinks(state, state.surface.nodes);
        context.fill = fill;
        context.stroke = stroke;
        return { kind: state.renderedLinks[0].kind, arrowheads, dash };
    });
    assert.deepEqual(rendered, { kind: "Peer", arrowheads: 0, dash: [8, 6] });
});

for (const theme of ["light", "dark"]) {
    test(`solid prerequisites and dashed visual links between the same nodes can each be selected in ${theme} mode`, async t => {
        const page = await fixture(t, { theme, mode: "delete", chrome: {}, links: [
            { sourceId: "b", targetId: "a", kind: "DependsOn", isUserAuthored: true },
            { sourceId: "a", targetId: "b", kind: "RelatedEvidence", isVisualLink: true, isUserAuthored: true }
        ] });
        const { strokes, targets } = await page.evaluate(() => {
            const context = state.linkSurface.context;
            const strokes = [];
            const stroke = context.stroke.bind(context);
            context.stroke = () => {
                strokes.push({ color: context.strokeStyle, dash: context.getLineDash() });
                stroke();
            };
            CanDoItAll.canvasWorkbenchModule.renderLinks(state, state.surface.nodes);
            context.stroke = stroke;
            const origin = state.host.getBoundingClientRect();
            const targets = state.renderedLinks.map(link => ({ x: link.midPoint.x + origin.left, y: link.midPoint.y + origin.top }));
            return { strokes, targets };
        });
        assert.deepEqual(strokes.map(stroke => stroke.dash), [[], [8, 6]]);
        assert.notEqual(strokes[0].color, strokes[1].color);
        for (const target of targets) {
            await page.mouse.click(target.x, target.y);
        }
        assert.deepEqual(await page.evaluate(() => requests.map(r => [r.actionId, r.linkKind])),
            [["delete-link", "DependsOn"], ["delete-link", "RelatedEvidence"]]);
    });
}
