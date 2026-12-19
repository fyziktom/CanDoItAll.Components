const assert = require("node:assert/strict");
const path = require("node:path");
const { test } = require("node:test");
const { chromium } = require("playwright");

test("vendored diagrams and three.js add-ons load without a CDN", async t => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== "https://components.test") {
      errors.push(url.origin);
      return route.abort();
    }
    if (url.pathname === "/") {
      return route.fulfill({ contentType: "text/html", body: "<!doctype html><main></main>" });
    }
    const [, name, ...parts] = url.pathname.split("/");
    if (!["Mermaid", "WebGlLib"].includes(name)) {
      return route.abort();
    }
    return route.fulfill({
      path: path.join(__dirname, "../../src/CanDoItAll.Components." + name, "wwwroot", ...parts),
      contentType: "text/javascript"
    });
  });
  await page.goto("https://components.test/");
  const result = await page.evaluate(async () => {
    const { render, destroy } = await import("/Mermaid/js/mermaidDiagram.js");
    const container = document.querySelector("main");
    for (const source of ["flowchart LR\n A-->B", "sequenceDiagram\n A->>B: Hello"]) {
      const response = await render(container, null, { source, diagramId: "chart" });
      if (!response.succeeded || !container.querySelector("svg")) {
        throw new Error(JSON.stringify(response.error));
      }
      destroy(container);
    }
    const { GLTFLoader } = await import("/WebGlLib/vendor/GLTFLoader.js");
    const { OrbitControls } = await import("/WebGlLib/vendor/OrbitControls.js");
    const { PerspectiveCamera } = await import("/WebGlLib/vendor/three.module.min.js");
    const controls = new OrbitControls(new PerspectiveCamera(), container);
    controls.dispose();
    const model = await new GLTFLoader().parseAsync(JSON.stringify({
      asset: { version: "2.0" }, scenes: [{ nodes: [0] }], nodes: [{ name: "sample" }]
    }), "");
    return model.scene.children[0].name;
  });
  assert.equal(result, "sample");
  assert.deepEqual(errors, []);
});
