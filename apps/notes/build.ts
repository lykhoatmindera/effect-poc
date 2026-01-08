import * as esbuild from "esbuild";

await esbuild.build({
    entryPoints: ["src/index.ts"],
    bundle: true,
    minify: true,
    platform: "node",
    target: "node20",
    format: "esm",
    outfile: "dist/index.js",
    treeShaking: true,
    external: [
        "pg-native"
    ],
    banner: {
        js: "import { createRequire } from 'module'; const require = createRequire(import.meta.url);"
    }
});

console.log("Notes Lambda build complete: dist/index.js");
