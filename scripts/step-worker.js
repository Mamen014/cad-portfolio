let occtEngine = null;
let enginePromise = null;

const OCCT_VERSION = "0.0.23";
const OCCT_BASE = "https://cdn.jsdelivr.net/npm/occt-import-js@" + OCCT_VERSION + "/dist/";

async function getEngine() {
  if (occtEngine) return occtEngine;
  if (enginePromise) return enginePromise;
  enginePromise = (async function () {
    importScripts(OCCT_BASE + "occt-import-js.js");
    const factory = self.occtimportjs || self.occtImportJs;
    if (typeof factory !== "function") {
      throw new Error("OpenCascade WebAssembly could not be initialized.");
    }
    occtEngine = await factory({ locateFile: function (file) { return OCCT_BASE + file; } });
    return occtEngine;
  })();
  try {
    return await enginePromise;
  } catch (error) {
    enginePromise = null;
    throw error;
  }
}

self.onmessage = async function (event) {
  const message = event.data || {};
  if (message.type !== "parse") return;
  try {
    self.postMessage({ type: "status", message: "Initializing CAD geometry engine…" });
    const occt = await getEngine();
    self.postMessage({ type: "status", message: "Tessellating STEP geometry…" });
    const result = occt.ReadStepFile(new Uint8Array(message.buffer), {
      linearUnit: "millimeter",
      linearDeflectionType: "bounding_box_ratio",
      linearDeflection: message.preview ? 0.16 : 0.08,
      angularDeflection: 0.5
    });
    if (!result || !result.success || !Array.isArray(result.meshes) || result.meshes.length === 0) {
      throw new Error("The STEP file could not be converted into display geometry.");
    }

    const meshes = [];
    const transfers = [];
    for (const source of result.meshes) {
      const position = Float32Array.from(source.attributes.position.array);
      transfers.push(position.buffer);

      let normal = null;
      if (source.attributes.normal && source.attributes.normal.array) {
        normal = Float32Array.from(source.attributes.normal.array);
        transfers.push(normal.buffer);
      }

      let index = null;
      if (source.index && source.index.array) {
        index = Uint32Array.from(source.index.array);
        transfers.push(index.buffer);
      }

      meshes.push({
        name: source.name || "",
        color: Array.isArray(source.color) ? source.color.slice(0, 3) : null,
        position: position,
        normal: normal,
        index: index
      });
    }

    self.postMessage({
      type: "result",
      meshes: meshes,
      partCount: meshes.length,
      fileName: message.fileName || "model.step"
    }, transfers);
  } catch (error) {
    self.postMessage({ type: "error", message: error && error.message ? error.message : "Unable to load the STEP model." });
  }
};