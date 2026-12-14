import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const titleNode = document.getElementById("detail-title");
const notFoundNode = document.getElementById("not-found");
const detailContent = document.getElementById("detail-content");
const statusNode = document.getElementById("viewer-status");
const stage = document.getElementById("viewer-stage");
const placeholder = document.getElementById("viewer-placeholder");
const canvasHost = document.getElementById("viewer-canvas");
let viewer = null;
let loadedMeshes = [];
let worker = null;

function escapeHTML(value) {
  return String(value == null ? "" : value).replace(/[&<>"']/g, function (char) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char];
  });
}

function setStatus(message) {
  statusNode.textContent = message;
}

function initViewer() {
  if (viewer) return viewer;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(stage.clientWidth, stage.clientHeight);
  renderer.setClearColor(0xeaf0f4, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  canvasHost.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xeaf0f4);
  const camera = new THREE.PerspectiveCamera(42, stage.clientWidth / stage.clientHeight, 0.001, 100000);
  camera.position.set(4, 3, 5);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.075;
  controls.screenSpacePanning = true;
  controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };

  scene.add(new THREE.HemisphereLight(0xffffff, 0x8798a7, 2.1));
  const keyLight = new THREE.DirectionalLight(0xffffff, 2.5);
  keyLight.position.set(5, 8, 6);
  scene.add(keyLight);
  const fillLight = new THREE.DirectionalLight(0xc5e1f3, 1.15);
  fillLight.position.set(-6, 3, -4);
  scene.add(fillLight);

  const grid = new THREE.GridHelper(10, 20, 0x9fb2bf, 0xd1dce3);
  grid.material.transparent = true;
  grid.material.opacity = 0.45;
  scene.add(grid);

  let animationId = 0;
  function animate() {
    animationId = requestAnimationFrame(animate);
    controls.update();
    renderer.render(scene, camera);
  }
  animate();

  const resizeObserver = new ResizeObserver(function () {
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
  });
  resizeObserver.observe(stage);

  viewer = {
    renderer: renderer,
    scene: scene,
    camera: camera,
    controls: controls,
    grid: grid,
    resizeObserver: resizeObserver,
    stop: function () {
      cancelAnimationFrame(animationId);
      resizeObserver.disconnect();
      controls.dispose();
      renderer.dispose();
    }
  };
  return viewer;
}

function focusModel(group) {
  const box = new THREE.Box3().setFromObject(group);
  if (box.isEmpty()) return;
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const radius = Math.max(size.x, size.y, size.z) * 0.5 || 1;
  group.position.sub(center);
  const v = initViewer();
  v.camera.near = Math.max(radius / 1000, 0.001);
  v.camera.far = Math.max(radius * 100, 1000);
  v.camera.updateProjectionMatrix();
  v.controls.target.set(0, 0, 0);
  v.camera.position.set(radius * 2.5, radius * 1.8, radius * 2.7);
  v.controls.minDistance = radius * 0.12;
  v.controls.maxDistance = radius * 30;
  v.controls.update();
  const floor = -size.y / 2;
  v.grid.scale.setScalar(Math.max(size.x, size.y, size.z) / 5 || 1);
  v.grid.position.set(0, floor - radius * 0.003, 0);
  v.renderer.render(v.scene, v.camera);
}

function renderMeshes(meshes) {
  const v = initViewer();
  const group = new THREE.Group();
  loadedMeshes = [];

  meshes.forEach(function (item, index) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(item.position, 3));
    if (item.normal) geometry.setAttribute("normal", new THREE.BufferAttribute(item.normal, 3));
    else geometry.computeVertexNormals();
    if (item.index) geometry.setIndex(new THREE.BufferAttribute(item.index, 1));

    let color;
    if (item.color && item.color.length >= 3) {
      color = new THREE.Color(item.color[0], item.color[1], item.color[2]);
    } else {
      const palette = ["#9eafbc", "#6f8ea3", "#c4d1da", "#7c9caa", "#b2bec8"];
      color = new THREE.Color(palette[index % palette.length]);
    }
    const material = new THREE.MeshStandardMaterial({
      color: color,
      metalness: 0.28,
      roughness: 0.42,
      side: THREE.DoubleSide,
      wireframe: false
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = item.name || ("Part " + (index + 1));
    loadedMeshes.push(mesh);
    group.add(mesh);
  });

  v.scene.add(group);
  focusModel(group);
  placeholder.hidden = true;
  setStatus(meshes.length + (meshes.length === 1 ? " solid loaded" : " solids loaded") + " · Model parsed locally in your browser");
}

function startWorker() {
  if (!worker) {
    worker = new Worker("./scripts/step-worker.js");
    worker.onmessage = function (event) {
      const message = event.data || {};
      if (message.type === "status") {
        setStatus(message.message);
      } else if (message.type === "result") {
        renderMeshes(message.meshes);
      } else if (message.type === "error") {
        setStatus("Model could not be loaded: " + message.message);
        placeholder.hidden = false;
        placeholder.querySelector("strong").textContent = "Unable to display this STEP file";
        placeholder.querySelector("p").textContent = message.message;
      }
    };
    worker.onerror = function () {
      setStatus("The browser CAD engine could not start. Check the connection and reload this page.");
    };
  }
  return worker;
}

async function loadStep(url, fileName) {
  if (!url) {
    setStatus("No STEP/STP preview has been attached to this project.");
    return;
  }
  placeholder.hidden = false;
  placeholder.querySelector("strong").textContent = "Loading 3D model…";
  placeholder.querySelector("p").textContent = "The STEP file is downloaded and tessellated locally in your browser.";
  setStatus("Downloading " + (fileName || "STEP model") + "…");
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error("STEP file request failed (" + response.status + ").");
    const buffer = await response.arrayBuffer();
    if (!buffer.byteLength) throw new Error("The STEP file is empty.");
    startWorker().postMessage({ type: "parse", buffer: buffer, fileName: fileName }, [buffer]);
  } catch (error) {
    setStatus("Model could not be loaded: " + error.message);
    placeholder.querySelector("strong").textContent = "Unable to display this STEP file";
    placeholder.querySelector("p").textContent = error.message;
  }
}

function addDownload(container, title, detail, url) {
  const link = document.createElement("a");
  link.className = "download-item" + (url ? "" : " is-disabled");
  link.href = url || "#";
  if (url) link.setAttribute("download", "");
  link.innerHTML = '<span><strong>' + escapeHTML(title) + '</strong><small>' + escapeHTML(detail) + '</small></span><span class="download-arrow">↓</span>';
  container.appendChild(link);
}


function renderReferences(project) {
  const wrapper = document.getElementById("reference-list");
  const target = document.getElementById("reference-links");
  target.innerHTML = "";
  const references = Array.isArray(project.references) ? project.references : [];

  references.forEach(function (reference) {
    if (!reference || !reference.url) return;
    let url;
    try {
      url = new URL(reference.url, window.location.href);
    } catch (error) {
      return;
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") return;
    const link = document.createElement("a");
    link.href = url.href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = reference.label || reference.url;
    target.appendChild(link);
  });
  wrapper.hidden = target.childElementCount === 0;
}

function renderDrawing(project) {
  const target = document.getElementById("drawing-content");
  target.innerHTML = "";
  if (project.drawingPreview) {
    const image = document.createElement("img");
    image.src = project.drawingPreview;
    image.alt = project.title + " technical drawing";
    image.loading = "lazy";
    target.appendChild(image);
  } else if (project.drawing) {
    const frame = document.createElement("iframe");
    frame.src = project.drawing + "#toolbar=1&navpanes=0&view=FitH";
    frame.title = project.title + " technical drawing PDF";
    target.appendChild(frame);
  } else {
    target.innerHTML = '<div class="drawing-empty">No drawing preview attached to this project yet.</div>';
  }
  const label = document.getElementById("drawing-label");
  label.textContent = project.drawing ? "PDF DRAWING" : project.drawingPreview ? "IMAGE PREVIEW" : "NOT PROVIDED";
  if (project.drawing || project.drawingPreview) {
    const source = project.drawing || project.drawingPreview;
    const open = document.createElement("a");
    open.href = source;
    open.target = "_blank";
    open.rel = "noreferrer";
    open.className = "download-item";
    open.innerHTML = '<span><strong>Open drawing</strong><small>View full-size document</small></span><span class="download-arrow">↗</span>';
    target.parentElement.appendChild(open);
  }
}

function populate(project) {
  document.title = project.title + " — Ryan Iaska Pratama CAD Portfolio";
  titleNode.textContent = project.title;
  document.getElementById("breadcrumb-title").textContent = String(project.title).toUpperCase();
  document.getElementById("detail-category").textContent = (project.category || "CAD PROJECT").toUpperCase();
  document.getElementById("detail-summary").textContent = project.summary || "";
  document.getElementById("detail-description").textContent = project.description || project.summary || "";

  const tags = document.getElementById("detail-tags");
  const labels = (project.tags || []).concat(project.software || []);
  tags.innerHTML = labels.map(function (tag) { return "<span>" + escapeHTML(tag) + "</span>"; }).join("");

  const specList = document.getElementById("detail-specs");
  const specs = Array.isArray(project.specs) ? project.specs : [];
  specList.innerHTML = specs.map(function (spec) {
    return "<div><dt>" + escapeHTML(spec.label) + "</dt><dd>" + escapeHTML(spec.value) + "</dd></div>";
  }).join("");

  const downloads = document.getElementById("download-list");
  downloads.innerHTML = "";
  addDownload(downloads, "STEP / STP model", project.step ? "Neutral CAD export · 3D preview" : "Not provided", project.step);
  addDownload(downloads, "Technical drawing", project.drawing || project.drawingPreview ? "2D drawing document" : "Not provided", project.drawing || project.drawingPreview);
  if (project.nativeFile) addDownload(downloads, "Native CAD file", project.nativeFile.split("/").pop(), project.nativeFile);
  if (project.nativeZip) addDownload(downloads, "Native CAD package · ZIP", project.nativeZip.split("/").pop(), project.nativeZip);
  if (!project.nativeFile && !project.nativeZip) addDownload(downloads, "Native CAD source", "Not provided", "");

  document.getElementById("model-file-label").textContent = project.step ? project.step.split("/").pop() : "NO STEP FILE";
  detailContent.hidden = false;
  renderDrawing(project);
  renderReferences(project);
  loadStep(project.step || "", project.step ? project.step.split("/").pop() : "");
}

document.getElementById("fit-view").addEventListener("click", function () {
  if (!viewer) return;
  const model = viewer.scene.children.find(function (child) { return child.type === "Group"; });
  if (model) {
    const box = new THREE.Box3().setFromObject(model);
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    const radius = sphere.radius || 1;
    viewer.camera.position.set(radius * 2.5, radius * 1.8, radius * 2.7);
    viewer.controls.target.set(0, 0, 0);
    viewer.controls.update();
  }
});
document.getElementById("wireframe-toggle").addEventListener("click", function (event) {
  const enabled = event.currentTarget.getAttribute("aria-pressed") !== "true";
  event.currentTarget.setAttribute("aria-pressed", String(enabled));
  event.currentTarget.classList.toggle("is-active", enabled);
  loadedMeshes.forEach(function (mesh) { mesh.material.wireframe = enabled; });
});
document.getElementById("view-preset").addEventListener("change", function (event) {
  if (!viewer) return;
  const group = viewer.scene.children.find(function (child) { return child.type === "Group"; });
  if (!group) return;
  const box = new THREE.Box3().setFromObject(group);
  const radius = box.getBoundingSphere(new THREE.Sphere()).radius || 1;
  const views = {
    iso: [2.5, 1.8, 2.7], front: [0, 0.15, 3.2],
    back: [0, 0.15, -3.2], top: [0, 3.2, 0.001],
    bottom: [0, -3.2, 0.001], right: [3.2, 0.15, 0],
    left: [-3.2, 0.15, 0]
  };
  const direction = views[event.target.value] || views.iso;
  viewer.camera.position.set(direction[0] * radius, direction[1] * radius, direction[2] * radius);
  viewer.camera.lookAt(0, 0, 0);
  viewer.controls.target.set(0, 0, 0);
  viewer.controls.update();
});
document.getElementById("fullscreen-view").addEventListener("click", function () {
  if (stage.requestFullscreen) stage.requestFullscreen();
});

const projectSlug = new URLSearchParams(window.location.search).get("project");
fetch("./data/projects.json")
  .then(function (response) {
    if (!response.ok) throw new Error("Could not load the project catalogue.");
    return response.json();
  })
  .then(function (data) {
    const project = (data.projects || []).find(function (item) { return item.slug === projectSlug; });
    if (!project) {
      titleNode.textContent = "Project not found";
      notFoundNode.hidden = false;
      return;
    }
    populate(project);
  })
  .catch(function () {
    titleNode.textContent = "Project catalogue unavailable";
    notFoundNode.hidden = false;
  });

window.addEventListener("pagehide", function () {
  if (worker) worker.terminate();
  if (viewer) viewer.stop();
});