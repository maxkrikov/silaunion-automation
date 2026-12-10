# SILA Union API reference

All endpoints are relative to the instance origin (e.g. https://rea.silaunion.ru).
Call them as in-page fetch from a logged-in tab (session cookies). Before writing payloads,
consult the live OpenAPI spec: **GET /v3/api-docs** (authoritative DTO source).
The bundled Swagger UI is at /swagger-ui.html.

Two ids matter everywhere:
- **repositoryId (repo)** — the database node id (type "DB" in the tree), also used as tree root id.
- **nodeId** — id of a tree node (FOLDER / MODEL / OBJECT / SPREADSHEET ...).
NodeId DTO: { id, repositoryId, serverId? }.

## Discovery

| Method | Path | Notes |
|---|---|---|
| GET | /api/tree/nodes | Top-level nodes; first type "DB" entry is the repository |
| GET | /api/tree/nodes/{repo}/{id} | Children of a node (objects are included; UI hides them by default) |
| GET | /api/tree/{repo}/{id}/flat-tree | Whole subtree as a flat array (nodeId = {id, repositoryId}) |
| GET | /api/tree/path/{repo}/{id} | Path breadcrumbs |

## Node operations

| Method | Path | Body | Notes |
|---|---|---|---|
| POST | /api/tree/actions/create | NodeByTemplateRequest | Creates MODEL/WIKI nodes only ("the type of the element created by the template should be MODEL or WIKI"); body: {parentNode, type:'MODEL', typeId:'objectiveDiagram', name:{ru}, userAttributes:[]} |
| POST | /api/tree/{repo}/{nodeId}/actions/rename | text/plain | Body must be a **JSON-quoted string** (e.g. "\"New name\""). application/json -> 415; raw text -> 400 |
| POST | /api/tree/actions/clone | CloneOptions | Clones tree nodes but **shares objects** with the source — avoid for editable copies |
| DELETE | /api/tree/actions/erase | {repositoryId, ids[]} | **Always 403 "Access denied"** (any node, even own). Delete via the UI |

## Models

| Method | Path | Notes |
|---|---|---|
| GET | /api/model/{repo}/{modelId}/definition | Full definition: {model, objects, edges, images, modelType} |
| POST | /api/model/actions/save?forceSaveHistory=false | Body = model node JSON with **elements as an array** (Object.values(model.elements)). Accepts parentNodesInfo |
| POST | /api/model/clone/{repo}/{modelId} | Body {newParentId, modelCloneStrategy:'CREATE_NEW_NODES_IN_MODEL_FOLDER', createNewOriginId:true} -> **independent object copies** placed in the target folder. Returns the new node |
| GET | /api/model/{repo}/{modelId}/image/{png|...} | Server-side render (no UI badges). Downscale in-page for inspection |
| GET | /api/model/byNodeId/{repo}/{nodeId} | Resolve model by tree node |
| POST | /api/model/{repo}/{modelId}/lock / DELETE | Model edit lock |

## Objects (semantic layer)

| Method | Path | Notes |
|---|---|---|
| GET | /api/object-definitions/{repo}/{objectDefinitionId} | Full object: name, multilingualName, maskName, objectTypeId, modelAssignments, objectEntries, objectModelConnections |
| POST | /api/object-definitions | Save one object (send the full object JSON with edits) |
| POST | /api/object-definitions/bulk | Save an array of objects in one call (used for mass relabeling) |

## Spreadsheets (tables)

| Method | Path | Notes |
|---|---|---|
| GET | /api/spreadsheet/{repo}/{spreadsheetId} | Node + book.sheets[].cells |
| POST | /api/spreadsheet | Save the whole node back after editing cell values |

## Misc

- GET /api/search/principal/search, POST /api/tree/actions/refresh — UI support endpoints.
- **Image render**: GET /api/model/{repo}/{modelId}/image/png. For inspection: in-page
  createImageBitmap -> OffscreenCanvas (max width ~1400) -> convertToBlob(image/jpeg) -> base64.
- **Auth**: session cookies only (the web login posts to /api/login). No Bearer/XSRF headers were
  needed for any call except erase (which is blocked regardless). External HTTP clients will not
  share the session; always execute fetch **inside the logged-in page**.
