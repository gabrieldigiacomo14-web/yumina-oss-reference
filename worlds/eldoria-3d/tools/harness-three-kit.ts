// The harness's stand-in for Yumina's built-in `loadThree()` (packages/app/src/lib/tsx/three-kit.ts in Yumina 0.0.89):
// three.js r180 with GLTFLoader and the meshopt decoder, and a parseGLB that reads a model's embedded pictures through
// <img> (with createImageBitmap hidden while parsing starts) because the sandbox refuses fetch(blob:).
// build-harness-page.mjs bundles it against the three@0.180.0 package passed on its command line.
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { PointerLockControls } from "three/examples/jsm/controls/PointerLockControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";

function parseGLB(bytes: ArrayBuffer | Uint8Array): Promise<any> {
  const buffer = bytes instanceof Uint8Array ? bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) : bytes;
  return new Promise((resolve, reject) => {
    const scope = globalThis as any; const had = Object.prototype.hasOwnProperty.call(scope, "createImageBitmap"); const saved = scope.createImageBitmap;
    try { scope.createImageBitmap = undefined; new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parse(buffer as ArrayBuffer, "", resolve, (e: any) => reject(e instanceof Error ? e : new Error(String(e && e.message || e)))); }
    catch (e) { reject(e); }
    finally { if (had) scope.createImageBitmap = saved; else delete scope.createImageBitmap; }
  });
}

const kit = { THREE, OrbitControls, PointerLockControls, GLTFLoader, parseGLB };
(window as any).loadThree = () => Promise.resolve(kit);
