import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { PLYLoader } from "three/addons/loaders/PLYLoader.js";
import * as Splat3D from "@mkkellogg/gaussian-splats-3d";

const element = document.getElementById("app");
const input = document.getElementById("scene-file");
const status = document.getElementById("status");
const toolbar = document.getElementById("toolbar");
if (window.ReactNativeWebView) {
  toolbar.hidden = true;
} else {
  // The app bundles this page for offline use and hides these panels, so only the website needs the font.
  document.head.append(
    Object.assign(document.createElement("link"), {
      rel: "stylesheet",
      href: "https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@200;300;400;500&display=swap",
    }),
  );
}
const post = (type, message) => {
  window.ReactNativeWebView?.postMessage(JSON.stringify({ type, message }));
  status.textContent = message;
  status.setAttribute("role", type === "error" ? "alert" : "status");
};
let disposer = null;
const models = document.getElementById("models");
const resourceBase = new URL("./resources/", document.baseURI);
const FIRST = "White Rose.ply"; // opened when the address names no model
const megabytes = (bytes) => (bytes / 1048576).toFixed(1) + " MB";
const title = (name) => {
  const base = name.replace(/\.(ply|splat)$/i, "");
  return base[0].toUpperCase() + base.slice(1);
};
const buttons = new Map();
const lock = (busy) => {
  input.disabled = busy;
  for (const button of buttons.values()) button.disabled = busy;
};
const mark = (name) => {
  for (const [key, button] of buttons) button.setAttribute("aria-pressed", key === name);
};
async function initLibrary() {
  try {
    const response = await fetch(new URL("manifest.json", resourceBase));
    if (!response.ok) throw new Error("Resource manifest unavailable");
    const entries = await response.json();
    if (!Array.isArray(entries)) throw new Error("Invalid resource manifest");
    const largest = Math.max(1, ...entries.map((entry) => entry.size));
    for (const entry of entries) {
      const button = document.createElement("button");
      const cells = ["", "ticks", "num"].map((className) =>
        Object.assign(document.createElement("span"), { className }),
      );
      button.className = "model";
      cells[0].textContent = title(entry.name);
      cells[1].style.setProperty("--p", (entry.size / largest) * 100 + "%");
      cells[2].textContent = megabytes(entry.size);
      button.append(...cells);
      // A fresh document per library selection releases the old WebGL context and workers.
      button.addEventListener("click", () => {
        const next = new URL(location.href);
        next.searchParams.set("model", entry.name);
        location.assign(next.href);
      });
      buttons.set(entry.name, button);
      models.append(button);
    }
    if (!entries.length) models.textContent = "No bundled models yet. Open a file instead.";
  } catch (error) {
    models.textContent = "The model library could not be loaded. Open a file instead.";
  }
}
async function bootLibrary() {
  await initLibrary();
  const name = new URL(location.href).searchParams.get("model") ?? FIRST;
  if (!buttons.has(name)) return;
  mark(name);
  buttons.get(name).scrollIntoView({ block: "nearest", inline: "center" });
  lock(true);
  try {
    post("status", "Downloading " + title(name) + "…");
    const response = await fetch(new URL(encodeURIComponent(name), resourceBase));
    if (!response.ok) throw new Error("Resource unavailable: " + name);
    await load({
      format: name.split(".").pop().toLowerCase(),
      buffer: await response.arrayBuffer(),
      name,
    });
  } catch (error) {
    post("error", error.message);
  } finally {
    lock(false);
  }
}
function describe(name, buffer, format, gaussian) {
  const header = new TextDecoder().decode(
    new Uint8Array(buffer, 0, Math.min(buffer.byteLength, 16384)),
  );
  const count =
    format === "splat"
      ? buffer.byteLength / 32
      : Number(/element vertex (\d+)/.exec(header)?.[1] ?? 0);
  document.getElementById("info-name").textContent = title(name);
  document.getElementById("info-unit").textContent = gaussian ? "Splats" : "Points";
  document.getElementById("info-count").textContent = count.toLocaleString("en");
  document.getElementById("info-size").textContent = megabytes(buffer.byteLength);
  document.getElementById("info").hidden = false;
}

function isGaussianPly(buffer) {
  const header = new TextDecoder().decode(
    new Uint8Array(buffer, 0, Math.min(buffer.byteLength, 16384)),
  );
  return /element vertex \d+/.test(header) && (/f_dc_0/.test(header) || /opacity/.test(header));
}
async function loadPointCloud(blob) {
  const buffer = await blob.arrayBuffer();
  const geometry = new PLYLoader().parse(buffer);
  geometry.computeBoundingSphere();
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  element.replaceChildren(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  const material = new THREE.PointsMaterial({
    size: 0.025,
    vertexColors: geometry.hasAttribute("color"),
    color: 0xffffff,
    sizeAttenuation: true,
  });
  const cloud = new THREE.Points(geometry, material);
  scene.add(cloud);
  const center = geometry.boundingSphere?.center ?? new THREE.Vector3();
  const radius = Math.max(geometry.boundingSphere?.radius ?? 1, 0.1);
  const camera = new THREE.PerspectiveCamera(
    60,
    innerWidth / innerHeight,
    0.01,
    Math.max(100, radius * 30),
  );
  camera.position.copy(center).add(new THREE.Vector3(radius * 1.7, radius * 1.2, radius * 1.7));
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(center);
  controls.update();
  let active = true;
  const resize = () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  };
  addEventListener("resize", resize);
  const draw = () => {
    if (!active) return;
    controls.update();
    renderer.render(scene, camera);
    requestAnimationFrame(draw);
  };
  draw();
  disposer = () => {
    active = false;
    removeEventListener("resize", resize);
    controls.dispose();
    geometry.dispose();
    material.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    element.replaceChildren();
  };
}
/**
 * Where the bulk of the splats sit: the middle of the central 80% and the distance that holds 85% of them.
 * Captures often carry far-away stray splats, so a plain bounding box would be much too large.
 */
function frameSplats(buffer, format) {
  let start = 0;
  let stride = 32;
  let offsets = [0, 4, 8];
  let count = buffer.byteLength / 32;
  if (format === "ply") {
    const head = new TextDecoder("latin1").decode(
      new Uint8Array(buffer, 0, Math.min(buffer.byteLength, 16384)),
    );
    const end = /end_header\r?\n/.exec(head);
    const vertex = /element vertex (\d+)\r?\n((?:property .*\r?\n)+)/.exec(head);
    if (!end || !vertex || !/format binary_little_endian/.test(head)) return null;
    const sizes = { char: 1, uchar: 1, int8: 1, uint8: 1, short: 2, ushort: 2, int16: 2 };
    Object.assign(sizes, { uint16: 2, double: 8, float64: 8 });
    const at = {};
    stride = 0;
    for (const [, type, name] of vertex[2].matchAll(/property (\w+) (\w+)/g)) {
      if (type === "float" || type === "float32") at[name] = stride;
      stride += sizes[type] ?? 4;
    }
    offsets = [at.x, at.y, at.z];
    if (offsets.includes(undefined)) return null; // for example compressed PLY
    start = end.index + end[0].length;
    count = Number(vertex[1]);
  }
  if (start + count * stride > buffer.byteLength || !count) return null;
  const view = new DataView(buffer);
  const step = Math.max(1, Math.floor(count / 20000));
  const points = [];
  for (let i = 0; i < count; i += step)
    points.push(offsets.map((offset) => view.getFloat32(start + i * stride + offset, true)));
  const pick = (values, share) =>
    values.sort((a, b) => a - b)[Math.floor((values.length - 1) * share)];
  const center = [0, 1, 2].map((axis) => {
    const values = points.map((point) => point[axis]);
    return (pick(values, 0.1) + pick(values, 0.9)) / 2;
  });
  const radius = pick(
    points.map((point) => Math.hypot(...point.map((v, axis) => v - center[axis]))),
    0.85,
  );
  return Number.isFinite(radius) && radius > 0 ? { center, radius } : null;
}
/** Outdoor captures look best from close in on the side they were filmed from; others open from +z. */
const VIEWS = { "eiffel.ply": [0, -0.05, -0.35], "house.ply": [0, -0.05, -0.35] };
async function loadGaussian(url, format, frame, name) {
  const { center, radius } = frame ?? { center: [0, 0, 0], radius: 1.7 };
  const narrow = Math.min(1, innerWidth / innerHeight);
  const distance = (radius * 2.9) / Math.max(narrow, 0.55);
  const viewer = new Splat3D.Viewer({
    rootElement: element,
    sharedMemoryForWorkers: false,
    gpuAcceleratedSort: false,
    cameraUp: [0, -1, 0],
    initialCameraPosition: center.map((v, axis) => v + (VIEWS[name] ?? [0, 0, 1])[axis] * distance),
    initialCameraLookAt: center,
  });
  try {
    await viewer.addSplatScene(url, {
      format: format === "ply" ? Splat3D.SceneFormat.Ply : Splat3D.SceneFormat.Splat,
      progressiveLoad: false,
      showLoadingUI: false,
    });
    viewer.start();
    disposer = async () => {
      await viewer.dispose();
    };
  } catch (error) {
    await viewer.dispose();
    throw error;
  }
}
async function load(data) {
  let url;
  try {
    post("status", "Decoding scene…");
    if (disposer) {
      const cleanup = disposer;
      disposer = null;
      await cleanup();
      element.replaceChildren();
    }
    let buffer = data.buffer;
    if (!buffer) {
      const raw = atob(data.base64),
        bytes = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
      buffer = bytes.buffer;
    }
    if (!buffer.byteLength) throw new Error("The selected file is empty.");
    if (
      data.format === "ply" &&
      !/^ply\r?\n/.test(
        new TextDecoder().decode(new Uint8Array(buffer, 0, Math.min(128, buffer.byteLength))),
      )
    )
      throw new Error("Invalid PLY file or missing Git LFS content.");
    if (data.format === "splat" && buffer.byteLength % 32 !== 0)
      throw new Error("Invalid SPLAT record length.");
    const gaussian = data.format === "splat" || isGaussianPly(buffer);
    if (gaussian) {
      const blob = new Blob([buffer], { type: "application/octet-stream" });
      url = URL.createObjectURL(blob);
      post("status", "Rendering Gaussian splats…");
      await loadGaussian(url, data.format, frameSplats(buffer, data.format), data.name);
    } else {
      post("status", "Rendering point cloud…");
      await loadPointCloud(new Blob([buffer]));
    }
    if (data.name) describe(data.name, buffer, data.format, gaussian);
    post("ready", data.name ? title(data.name) + " loaded" : "Ready");
  } catch (error) {
    post("error", error?.message ?? String(error));
  } finally {
    if (url) URL.revokeObjectURL(url);
  }
}
window.addEventListener("message", (event) => {
  try {
    const data = JSON.parse(event.data);
    if (data.type === "load") load(data);
  } catch {}
});
input.addEventListener("change", async () => {
  const file = input.files?.[0];
  if (!file) return;
  lock(true);
  try {
    const format = file.name.split(".").pop()?.toLowerCase();
    if (format !== "ply" && format !== "splat") throw new Error("Choose a .ply or .splat file.");
    post("status", "Reading " + file.name + "…");
    await load({ format, buffer: await file.arrayBuffer(), name: file.name });
    mark(null);
    const next = new URL(location.href);
    next.searchParams.delete("model");
    history.replaceState(null, "", next.href);
  } catch (error) {
    post("error", error?.message ?? String(error));
  } finally {
    input.value = "";
    lock(false);
  }
});
if (window.ReactNativeWebView) post("boot", "ready");
else bootLibrary();

/* Focus follows the pointer, as in Hyprland */
const focusTile = (event) => {
  const tile = event.target instanceof Element && event.target.closest(".tile");
  if (!tile) return;
  document.querySelectorAll(".tile.on").forEach((other) => other.classList.remove("on"));
  tile.classList.add("on");
};
document.addEventListener("pointerover", focusTile);
document.addEventListener("focusin", focusTile);
