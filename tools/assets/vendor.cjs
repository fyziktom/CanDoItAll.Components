const fs = require("node:fs");
const path = require("node:path");
const { transformSync } = require("esbuild");

const root = path.resolve(__dirname, "../..");
const modules = path.join(root, "node_modules");
const project = name => path.join(root, "src", "CanDoItAll.Components." + name);
const write = process.argv.includes("--write");

function sync(source, destination, transform) {
  const input = fs.readFileSync(path.join(modules, source));
  const bytes = transform ? Buffer.from(transform(input.toString("utf8"))) : input;
  if (write) {
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.writeFileSync(destination, bytes);
  } else if (!fs.readFileSync(destination).equals(bytes)) {
    throw new Error("Stale vendor asset " + destination + ". Run npm run assets:vendor.");
  }
}

const mermaid = project("Mermaid");
const diagrams = path.join(mermaid, "wwwroot/js/vendor");
sync("mermaid/LICENSE", path.join(mermaid, "LICENSE.mermaid"));
sync("mermaid/THIRD_PARTY_NOTICES", path.join(mermaid, "NOTICES.mermaid"));
sync("mermaid/dist/mermaid.esm.min.mjs", path.join(diagrams, "mermaid.esm.min.mjs"));
const chunks = fs.readdirSync(path.join(modules, "mermaid/dist/chunks")).filter(name => name.endsWith(".mjs"));
for (const name of chunks) {
  sync("mermaid/dist/chunks/" + name, path.join(diagrams, "chunks", name));
}
for (const name of fs.readdirSync(path.join(diagrams, "chunks"))) {
  if (!chunks.includes(name)) {
    throw new Error("Review and remove obsolete Mermaid chunk " + name);
  }
}

const webgl = project("WebGlLib");
const vendor = path.join(webgl, "wwwroot/vendor");
sync("three/LICENSE", path.join(webgl, "LICENSE.three"));
for (const name of ["three.core", "three.module"]) {
  sync("three/build/" + name + ".js", path.join(vendor, name + ".min.js"), source =>
    transformSync(source.replaceAll("./three.core.js", "./three.core.min.js"), {
      minify: true, format: "esm", legalComments: "inline"
    }).code);
}
for (const file of ["controls/OrbitControls.js", "loaders/GLTFLoader.js", "utils/BufferGeometryUtils.js", "utils/SkeletonUtils.js"]) {
  const utility = file.startsWith("utils/");
  sync("three/examples/jsm/" + file, path.join(vendor, utility ? file : path.basename(file)), source =>
    source.replaceAll("from 'three';", "from '" + (utility ? "../" : "./") + "three.module.min.js';")
      .replaceAll("from '../utils/", "from './utils/"));
}

const font = "material-symbols-rounded.woff2";
sync("material-symbols/" + font, path.join(project("BaseLib"), "wwwroot/fonts/material-symbols", font));
