const grid = document.getElementById("project-grid");
const emptyState = document.getElementById("empty-state");
const countLabel = document.getElementById("project-count");
const filterBar = document.getElementById("project-filters");
let allProjects = [];
let activeFilter = "all";

document.getElementById("year").textContent = String(new Date().getFullYear());

function escapeHTML(value) {
  return String(value == null ? "" : value).replace(/[&<>"']/g, function (char) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char];
  });
}

function projectCover(project) {
  if (project.cover) {
    return '<img src="' + escapeHTML(project.cover) + '" alt="' + escapeHTML(project.title) + ' CAD preview" loading="lazy">';
  }
  return '<div class="project-cover-placeholder" aria-hidden="true"><svg viewBox="0 0 80 80"><path d="m40 7 29 17v32L40 73 11 56V24L40 7Z"/><path d="M11 24 40 41l29-17M40 41v32M25 16l29 17"/></svg></div>';
}

function renderProjects() {
  const visible = allProjects.filter(function (project) {
    return activeFilter === "all" || project.category === activeFilter;
  });
  countLabel.textContent = visible.length + (visible.length === 1 ? " project" : " projects");
  emptyState.hidden = allProjects.length > 0;
  grid.hidden = allProjects.length === 0;
  filterBar.hidden = allProjects.length === 0;

  grid.innerHTML = visible.map(function (project) {
    const slug = encodeURIComponent(project.slug);
    const category = escapeHTML(project.category || "Project");
    const software = Array.isArray(project.software) ? project.software.slice(0, 2).join(" · ") : "";
    return '<a class="project-card" href="./project.html?project=' + slug + '">' +
      '<div class="project-cover">' + projectCover(project) + '<span class="project-type">' + category + '</span></div>' +
      '<div class="project-card-body"><h3 class="project-card-title">' + escapeHTML(project.title) + '</h3>' +
      '<p class="project-card-summary">' + escapeHTML(project.summary || project.description || "") + '</p>' +
      '<div class="project-card-foot"><span>' + escapeHTML(software || "CAD MODEL") + '</span><strong>VIEW PROJECT ↗</strong></div></div></a>';
  }).join("");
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
    if (profile.email) {
      const emailLink = document.getElementById("email-link");
      emailLink.href = "mailto:" + profile.email;
      emailLink.hidden = false;
    }
    if (profile.linkedin) {
      const linkedinLink = document.getElementById("linkedin-link");
      linkedinLink.href = profile.linkedin;
      linkedinLink.hidden = false;
    }
    renderProjects();
  })
  .catch(function (error) {
    countLabel.textContent = "Catalogue unavailable";
    emptyState.hidden = false;
    emptyState.querySelector("h3").textContent = "Project library unavailable.";
    emptyState.querySelector("p:last-child").textContent = error.message + " Please refresh the page.";
  });