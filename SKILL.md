---
name: silaunion-automation
description: Automate the SILA Union (rea.silaunion.ru) business-process modeling platform — explore repositories, clone and adapt diagram sets (VAD, goal trees, goal-context, EPC, BPMN, org charts, spreadsheets), relabel models and objects, wire decomposition links, render and verify diagrams. Use whenever the task involves SILA Union diagrams, models, repositories, or ARIS-style business-process coursework.
---

# SILA Union Automation

SILA Union stores business-process models in a repository tree (FOLDER / MODEL / OBJECT / SPREADSHEET nodes).
Diagrams are mxGraph-style models bound to semantic OBJECT nodes; a "model definition" is
`{model, objects, edges, images, modelType}` where `model.elements` holds the graphics.

## Prerequisites

1. A **logged-in SILA Union tab** in a browser the agent can control (e.g. `rea.silaunion.ru`).
   Auth is session-cookie based; all API calls must run **inside the page** so cookies apply.
2. A browser-control capability that can execute JavaScript in the page
   (Playwright `page.evaluate`, CDP `Runtime.evaluate`, OpenClaw `browser act evaluate`, etc.).

## Core technique

Run every API call as in-page `fetch` from the open SILA Union tab. Never call the API from
outside the browser — you will get 401/403.

```js
// In the page context (via your harness's evaluate):
const r = await fetch('/api/tree/nodes/' + repoId + '/' + folderId);
const nodes = await r.json();
```

Use the helper library **`scripts/sila-union-api.js`** (paste/eval it in the page, it exposes
`SilaAPI`): it wraps discovery, cloning, renaming, object relabeling, model save, spreadsheets,
decomposition links and rendering. See `references/api.md` for the full endpoint list and
`references/data-model.md` for DTOs.

**First steps in any session:**

1. Eval the helper, then `await SilaAPI.init()` — it reads `/v3/api-docs` (OpenAPI) and discovers
   the repository id. Never guess DTOs: the OpenAPI spec is authoritative.
2. Locate the working folder and the example sources with `SilaAPI.listChildren(parentId)` /
   `SilaAPI.flatTree()`.

## Workflows

### A. Build a diagram set from examples (coursework pattern)

Format new diagrams **maximally like the examples**: same notation, layout, styles, element counts.
Change only the content that changes with the company's activity. Keep replacement labels near the
original character count.

1. **Study each example**: `SilaAPI.getModelDefinition(modelId)` — note objects, elements
   (geometry, styles), edges (edgeType names), and any element-level text (`metaInfo` on plain
   shapes, `name`/`multilingualName` on edge labels).
2. **Clone with independent objects**:
   `await SilaAPI.cloneModel(exampleId, { newParentId, name })`
   (POST `/api/model/clone/{repo}/{modelId}` with `modelCloneStrategy:'CREATE_NEW_NODES_IN_MODEL_FOLDER'`,
   `createNewOriginId:true`). Verify the clone's objects have **new nodeIds** whose parent is the
   target folder. Never use `/api/tree/actions/clone` for editable copies — it shares objects with
   the source and relabeling would corrupt the originals.
3. **Rename the model**: `SilaAPI.renameNode(nodeId, name)` (POST text/plain with a JSON-quoted
   string; `application/json` is refused with 415, raw text with 400).
4. **Relabel content on the object level** (`SilaAPI.renameObjects` / `saveObjectsBulk`):
   set `name`, `multilingualName.ru`, `maskName` on each object and POST `/api/object-definitions/bulk`.
   Match existing names by **unique prefix**, never exact equality — original names drift on ё/е,
   quotes and whitespace.
5. **Edit element-level text and geometry** with `SilaAPI.saveModel`
   (POST `/api/model/actions/save?forceSaveHistory=false`, `elements` as an array:
   `Object.values(model.elements)`).
6. **Tables (SPREADSHEET)**: `SilaAPI.getSpreadsheet(id)` / `saveSpreadsheet(node)`
   (GET/POST `/api/spreadsheet/{repo}/{id}`); cells are `book.sheets[0].cells`
   `{rowId, columnId, value, formatting}` — replace `value`, post the whole node back.

### B. Decomposition links (block → diagram that unfolds it)

A block on one model links to the diagram that decomposes it. The link is stored on **both sides**:

1. The **same object instance** must be placed in both models: re-point the decomposition model's
   element `objectDefinitionId` to the subject object from the parent model
   (`SilaAPI.repointElement`), and delete the now-unused copy.
2. Set `modelAssignments` on the subject object (a list of
   `{modelId, modelName, modelPath, modelTypeId, modelTypeName, nodeType:'MODEL'}`) via
   `/api/object-definitions`.
3. Set `model.parentNodesInfo` on the decomposition model (via model save):
   `[{nodeAllocations:[...placements], nodeName, elementTypeId, elementType, nodeId, nodeType:'OBJECT'}]`.
   The server recomputes `nodeAllocations` itself.

`SilaAPI.setDecomposition({subjectObjectId, modelId, ...})` performs both sides.
Check: the object GET lists the assignment and the UI shows the link badge on the block.

### C. Verify before reporting

Render each changed diagram and **look at it**:
`const b64 = await SilaAPI.renderJpeg(modelId)` (PNG → OffscreenCanvas → JPEG base64),
decode to a file and inspect for truncated labels or layout damage.

## Hard-won rules

- **Label clipping**: the label region (`labelHeight ≈ 0.82 × element height`) clips longer text
  with an ellipsis. Keep replacements near the original length, or grow `height`/`labelHeight`.
- **Names live on objects**, not on graphic elements. Plain text boxes carry their visible text in
  element `metaInfo`; edge labels in element `name`/`multilingualName`.
- **Deletion is UI-only**: `DELETE /api/tree/actions/erase` answers **403 Access denied for any
  node**, even your own. Delete via the UI tree (right-click → Удалить/Delete → confirm).
  OBJECT nodes are hidden in the navigator: enable the navigator "Фильтры/Filters →
  Отображать объекты/Show objects" first, delete, then switch the filter back.
- **Never modify source examples** — clone first. Renaming shared objects corrupts every diagram
  that uses them.
- Long Russian names: verify wraps visually; a mid-word break is acceptable, an ellipsis is not.

## Reference files

- `references/api.md` — endpoint catalogue, request formats, quirks.
- `references/data-model.md` — node types, model definition DTO, element shapes, spreadsheet book.
- `examples/workflow-clone-and-relabel.md` — a worked end-to-end example with real payloads.
- `scripts/sila-union-api.js` — page-context helper library (also contains `SilaAPI.selfTest()`).
