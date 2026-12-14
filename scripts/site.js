import * as THREE from "three";

const grid = document.getElementById("project-grid");
const emptyState = document.getElementById("empty-state");
const countLabel = document.getElementById("project-count");
const filterBar = document.getElementById("project-filters");
let allProjects = [];
let activeFilter = "all";
const activePreviews = new Set();

document.getElementById("year").textContent = String(new Date().getFullYear());

function escapeHTML(value) {
  return String(value == null ? "" : value).replace(/[&<>"']/g, function (char) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char];
  });
}

function setContactLink(id, href, label) {
  const link = document.getElementById(id);
  if (!link || !href) return;
  link.href = href;
  link.textContent = label;
  link.hidden = false;
}

function updatePortfolioMetrics() {
  const assemblies = allProjects.filter(function (project) { return project.category === "Assembly"; }).length;
  const parts = allProjects.filter(function (project) { return project.category === "Part"; }).length;
  document.getElementById("total-projects").textContent = String(allProjects.length);
  document.getElementById("assembly-total").textContent = String(assemblies);
  document.getElementById("part-total").textContent = String(parts);
}

function projectCover(project) {
  const stepPath = project.step || "";
  const inferredCover = stepPath ? stepPath.slice(0, stepPath.lastIndexOf("/") + 1) + "cover.png" : "";
  const coverPath = project.cover || inferredCover;
  const fallback = project.step
    ? '<div class="project-model-preview" data-step="' + escapeHTML(project.step) + '" hidden aria-label="' + escapeHTML(project.title) + ' automatically generated 3D preview"><canvas></canvas><span class="project-preview-status">LOADING 3D PREVIEW</span></div>'
    : '<div class="project-cover-placeholder" aria-hidden="true"><svg viewBox="0 0 80 80"><path d="m40 7 29 17v32L40 73 11 56V24L40 7Z"/><path d="M11 24 40 41l29-17M40 41v32M25 16l29 17"/></svg></div>';

  if (!coverPath) return fallback;
  return '<img class="project-cover-image" src="' + escapeHTML(coverPath) + '" alt="' + escapeHTML(project.title) + ' CAD preview" loading="lazy">' + fallback;
}

function setupProjectCoverFallbacks() {
  grid.querySelectorAll(".project-cover-image").forEach(function (image) {
    const fallback = image.parentElement.querySelector(".project-model-preview");
    image.addEventListener("load", function () {
      image.hidden = false;
      if (fallback) fallback.hidden = true;
    }, { once: true });
    image.addEventListener("error", function () {
      image.hidden = true;
      if (fallback) {
        fallback.hidden = false;
        loadStepPreview(fallback);
      } else {
        image.parentElement.innerHTML = '<div class="project-cover-placeholder" aria-hidden="true"><svg viewBox="0 0 80 80"><path d="m40 7 29 17v32L40 73 11 56V24L40 7Z"/><path d="M11 24 40 41l29-17M40 41v32M25 16l29 17"/></svg></div>';
      }
    }, { once: true });
    if (image.complete && image.naturalWidth > 0) {
      image.hidden = false;
      if (fallback) fallback.hidden = true;
    } else if (image.complete && image.naturalWidth === 0) {
      image.dispatchEvent(new Event("error"));
    }
  });
}

function buildPreview(container, meshes) {
  const canvas = container.querySelector("canvas");
  const width = Math.max(1, container.clientWidth);
  const height = Math.max(1, container.clientHeight);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(width, height, false);
  renderer.setClearColor(0xedf3f6, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xedf3f6);
  const camera = new THREE.PerspectiveCamera(38, width / height, 0.001, 100000);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8798a7, 2.0));
  const keyLight = new THREE.DirectionalLight(0xffffff, 2.4);
  keyLight.position.set(5, 8, 6);
  scene.add(keyLight);
  const fillLight = new THREE.DirectionalLight(0xc5e1f3, 1.0);
  fillLight.position.set(-6, 3, -4);
  scene.add(fillLight);

  const pivot = new THREE.Group();
  const model = new THREE.Group();
  meshes.forEach(function (item, index) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(item.position, 3));
    if (item.normal) geometry.setAttribute("normal", new THREE.BufferAttribute(item.normal, 3));
    else geometry.computeVertexNormals();
    if (item.index) geometry.setIndex(new THREE.BufferAttribute(item.index, 1));

    const palette = ["#9eafbc", "#6f8ea3", "#c4d1da", "#7c9caa", "#b2bec8"];
    const color = item.color && item.color.length >= 3
      ? new THREE.Color(item.color[0], item.color[1], item.color[2])
      : new THREE.Color(palette[index % palette.length]);
    const material = new THREE.MeshStandardMaterial({
      color: color,
      metalness: 0.28,
      roughness: 0.42,
      side: THREE.DoubleSide
    });
    model.add(new THREE.Mesh(geometry, material));
  });

  const bounds = new THREE.Box3().setFromObject(model);
  if (bounds.isEmpty()) throw new Error("The STEP file contains no displayable geometry.");
  const center = bounds.getCenter(new THREE.Vector3());
  const sphere = bounds.getBoundingSphere(new THREE.Sphere());
  const radius = sphere.radius || 1;

  // Keep the model offset inside a dedicated pivot so rotation happens
  // around the model's bounding-box center, not the original STEP origin.
  model.position.sub(center);
  pivot.add(model);
  scene.add(pivot);

  const viewDirection = new THREE.Vector3(2.7, 1.9, 3.0).normalize();
  function fitCamera() {
    const verticalFov = THREE.MathUtils.degToRad(camera.fov);
    const horizontalFov = 2 * Math.atan(Math.tan(verticalFov / 2) * camera.aspect);
    const limitingHalfFov = Math.min(verticalFov, horizontalFov) / 2;
    const distance = radius / Math.sin(limitingHalfFov) * 1.15;
    camera.position.copy(viewDirection).multiplyScalar(distance);
    camera.near = Math.max(distance - radius * 1.5, 0.001);
    camera.far = Math.max(distance + radius * 2, 1000);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
  }
  fitCamera();

  let frame = 0;
  let visible = true;
  let disposed = false;
  function render() {
    if (!visible || disposed) return;
    pivot.rotation.y += 0.003;
    renderer.render(scene, camera);
    frame = requestAnimationFrame(render);
  }
  render();

  const resizeObserver = new ResizeObserver(function () {
    const nextWidth = Math.max(1, container.clientWidth);
    const nextHeight = Math.max(1, container.clientHeight);
    camera.aspect = nextWidth / nextHeight;
    fitCamera();
    renderer.setSize(nextWidth, nextHeight, false);
  });
  resizeObserver.observe(container);

  const preview = {
    setVisible: function (next) {
      visible = next;
      if (visible && !disposed && !frame) render();
      if (!visible && frame) {
        cancelAnimationFrame(frame);
        frame = 0;
      }
    },
    dispose: function () {
      disposed = true;
      visible = false;
      if (frame) cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      scene.traverse(function (object) {
        if (object.geometry) object.geometry.dispose();
        if (object.material) {
          if (Array.isArray(object.material)) object.material.forEach(function (material) { material.dispose(); });
          else object.material.dispose();
        }
      });
      renderer.dispose();
    }
  };
  return preview;
}

async function loadStepPreview(container) {
  if (container.dataset.loaded === "true") return;
  container.dataset.loaded = "true";
  const stepPath = container.dataset.step;
  const status = container.querySelector(".project-preview-status");
  let worker;
  try {
    status.textContent = "READING STEP FILE";
    const response = await fetch(stepPath);
    if (!response.ok) throw new Error("STEP request failed (" + response.status + ").");
    const buffer = await response.arrayBuffer();
    if (!buffer.byteLength) throw new Error("STEP file is empty.");

    worker = new Worker("./scripts/step-worker.js");
    const meshes = await new Promise(function (resolve, reject) {
      worker.onmessage = function (event) {
        const message = event.data || {};
        if (message.type === "status") {
          status.textContent = "GENERATING 3D PREVIEW";
        } else if (message.type === "result") {
          resolve(message.meshes);
        } else if (message.type === "error") {
          reject(new Error(message.message || "STEP preview failed."));
        }
      };
      worker.onerror = function () {
        reject(new Error("The browser CAD engine could not start."));
      };
      worker.postMessage({ type: "parse", buffer: buffer, fileName: stepPath.split("/").pop(), preview: true }, [buffer]);
    });
    worker.terminate();
    worker = null;

    const preview = buildPreview(container, meshes);
    container._cadPreview = preview;
    activePreviews.add(preview);
    status.hidden = true;
    container.dataset.ready = "true";
  } catch (error) {
    if (worker) worker.terminate();
    status.textContent = "3D PREVIEW UNAVAILABLE";
    status.title = error.message;
    container.classList.add("preview-error");
  }
}

let previewObserver = null;
function observePreviews() {
  const containers = grid.querySelectorAll(".project-model-preview[data-step]");
  if ("IntersectionObserver" in window) {
    if (!previewObserver) {
      previewObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          const container = entry.target;
          if (entry.isIntersecting) {
            loadStepPreview(container);
            const preview = container._cadPreview;
            if (preview) preview.setVisible(true);
          } else if (container._cadPreview) {
            container._cadPreview.setVisible(false);
          }
        });
      }, { rootMargin: "160px" });
    }
    containers.forEach(function (container) { previewObserver.observe(container); });
  } else {
    containers.forEach(loadStepPreview);
  }
}

function renderProjects() {
  const visible = allProjects.filter(function (project) {
    return activeFilter === "all" || project.category === activeFilter;
  });
  countLabel.textContent = visible.length + (visible.length === 1 ? " project" : " projects");
  emptyState.hidden = allProjects.length > 0;
  grid.hidden = allProjects.length === 0;
  filterBar.hidden = allProjects.length === 0;

  activePreviews.forEach(function (preview) { preview.dispose(); });
  activePreviews.clear();
  if (previewObserver) {
    previewObserver.disconnect();
    previewObserver = null;
  }

  grid.innerHTML = visible.map(function (project) {
    const slug = encodeURIComponent(project.slug);
    const category = escapeHTML(project.category || "Project");
    const software = Array.isArray(project.software) ? project.software.slice(0, 2).join(" · ") : "";
    return '<a class="project-card" href="./project.html?project=' + slug + '">' +
      '<div class="project-cover">' + projectCover(project) + '<span class="project-type">' + category + '</span></div>' +
      '<div class="project-card-body"><h3 class="project-card-title">' + escapeHTML(project.title) + '</h3>' +
      '<p class="project-card-summary">' + escapeHTML(project.summary || project.description || "") + '</p>' +
      '<div class="project-card-foot"><span>' + escapeHTML(software || "CAD MODEL") + '</span><strong>View details →</strong></div></div></a>';
  }).join("");

  setupProjectCoverFallbacks();
  observePreviews();
}

filterBar.addEventListener("click", function (event) {
  const button = event.target.closest("[data-filter]");
  if (!button) return;
  activeFilter = button.dataset.filter;
  filterBar.querySelectorAll(".filter-button").forEach(function (item) {
    item.classList.toggle("is-active", item === button);
  });
  renderProjects();
});

fetch("./data/projects.json")
  .then(function (response) {
    if (!response.ok) throw new Error("Could not load the project catalogue.");
    return response.json();
  })
  .then(function (data) {
    const profile = data.profile || {};
    allProjects = Array.isArray(data.projects) ? data.projects : [];
    if (profile.email) setContactLink("email-link", "mailto:" + profile.email, profile.email);
    if (profile.linkedin) {
      const linkedinUrl = /^https?:\/\//i.test(profile.linkedin) ? profile.linkedin : "https://" + profile.linkedin;
      setContactLink("linkedin-link", linkedinUrl, profile.linkedin.replace(/^https?:\/\//i, ""));
    }
    if (profile.phone) {
      const phoneDigits = profile.phone.replace(/\D/g, "");
      setContactLink("whatsapp-link", "https://wa.me/" + phoneDigits, "WhatsApp · " + profile.phone);
      setContactLink("phone-link", "tel:+" + phoneDigits, "Phone · " + profile.phone);
    }
    if (profile.github) setContactLink("github-link", profile.github, "GitHub · github.com/Mamen014");
    updatePortfolioMetrics();
    renderProjects();
  })
  .catch(function (error) {
    countLabel.textContent = "Catalogue unavailable";
    emptyState.hidden = false;
    emptyState.querySelector("h3").textContent = "Project library unavailable.";
    emptyState.querySelector("p:last-child").textContent = error.message + " Please refresh the page.";
  });
