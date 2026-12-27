import { registerHooks } from "node:module";

const vendor = new URL("../../src/CanDoItAll.Components.WebGlLib/wwwroot/vendor/", import.meta.url);
registerHooks({
    load(url, context, nextLoad) {
        if (url.startsWith(vendor.href) && url.endsWith(".js")) {
            return nextLoad(url, { ...context, format: "module" });
        }
        return nextLoad(url, context);
    }
});
