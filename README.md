# CAD Modeling Portfolio

A static CAD portfolio for Ryan Iaska Pratama. The site is designed for public GitHub Pages hosting and needs no paid backend, database, or CAD-rendering service.

## Features

- Interactive STEP/STP model preview using Three.js and OpenCascade WebAssembly.
- Browser-side geometry parsing: STEP files are fetched from the portfolio and tessellated on the visitor's device.
- Technical drawing preview using PDF, PNG, or JPG exports.
- Download links for STEP exports, individual native CAD files, and ZIP packages for assemblies.
- Optional reference links for each project.
- Responsive project catalogue with Part / Assembly filters.
- GitHub Actions deployment to GitHub Pages.

## Add a project

1. Create a folder under assets/projects/, using a lowercase project slug, for example assets/projects/shaft-support/.
2. Add the exported STEP file, drawing, preview image (optional), and native CAD ZIP to that folder.
3. Edit data/projects.json and add an object to the projects array:

~~~json
{
  "slug": "shaft-support",
  "title": "Shaft Support Assembly",
  "category": "Assembly",
  "summary": "Compact support assembly with a machined housing and bearing interfaces.",
  "description": "A short project description. Explain the design intent, modeling scope, and any important engineering considerations.",
  "software": ["SOLIDWORKS"],
  "tags": ["Assembly modeling", "Mechanical design"],
  "specs": [
    { "label": "Units", "value": "mm" },
    { "label": "Components", "value": "6" },
    { "label": "Revision", "value": "A" }
  ],
  "step": "assets/projects/shaft-support/model.step",
  "drawing": "assets/projects/shaft-support/drawing.pdf",
  "drawingPreview": "assets/projects/shaft-support/drawing-preview.jpg",
  "nativeZip": "assets/projects/shaft-support/native-source.zip",
  "nativeFile": "assets/projects/shaft-support/part.SLDPRT",
  "references": [
    { "label": "Design reference", "url": "https://example.com/reference" }
  ],
  "cover": "assets/projects/shaft-support/cover.jpg"
}
~~~

The drawing, preview image, cover, nativeZip, nativeFile, and references fields are optional. Use nativeFile for an individual CAD file such as SLDPRT, or nativeZip when the project requires a package of linked assembly files. Both native fields can be used when useful. Each references item contains a label and an http(s) URL. Use the STEP path for the interactive model; omit it when no STEP export is available. For drawing display, PDF is preferred. The optional preview image is used on the catalogue card when present.

For a native source package, include the files needed to reopen the model in SOLIDWORKS. For assemblies, include referenced component parts and any required design tables or linked files. A ZIP should preserve the relative folder structure so references are easier to resolve after extraction.

## Configure contact details

Edit the profile object in data/projects.json. Set email, linkedin, phone, and github to show the corresponding contact links. Leave optional values empty to hide them. The phone number is used for both a direct call link and a WhatsApp link.

## Publish on GitHub Pages

This branch includes .github/workflows/pages.yml, which builds and deploys the static site whenever a commit is pushed to main.

1. Open the repository Settings → Pages and ensure the publishing source is GitHub Actions if GitHub has not enabled it automatically.
2. Check the Actions tab for the workflow named Deploy CAD portfolio.
3. Once the workflow succeeds, the project site is available at the Pages URL shown in the deployment job.

GitHub Pages requires this repository to be public when using GitHub Free.

## File-size and confidentiality notes

GitHub repositories are public when the site is public. Only publish CAD assets that you have permission to share. Remove customer names, internal drawing numbers, title blocks, proprietary dimensions, and metadata when required.

Keep individual repository files below GitHub's 100 MB hard limit. For a lightweight portfolio, try to keep each ZIP and STEP export reasonably compact and the total Pages site under 1 GB. Large or confidential source packages should not be committed to this public repository.

## Technical dependencies

- Three.js — MIT License.
- occt-import-js — LGPL-2.1; OpenCascade WebAssembly STEP importer.
- GitHub Pages — static website hosting.

The Three.js and occt-import-js browser assets are loaded from jsDelivr at pinned versions. No server-side model conversion or upload endpoint is used.