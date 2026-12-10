# Smoke test results

Environment: SILA Union instance rea.silaunion.ru (logged-in Chrome tab), test run 2026-12-10.
Method: injected scripts/sila-union-api.js into the page and ran
SilaAPI.selfTest({folderId, modelId, testRenameNodeId}) against a live coursework repository.

## Run 2 (final) — PASSED (6/6)

~~~json
{
  "steps": [
    { "name": "init", "ok": true, "info": { "repoId": "11876f3b-eac7-4489-ab5c-f5d816a08bab" } },
    { "name": "openapi", "ok": true, "info": { "paths": 526 } },
    { "name": "listChildren", "ok": true, "info": { "count": 182,
        "sample": ["Подготовка механиков", "Ограниченный опыт молодых пилотов",
                   "Организационная структура команды Mercedes-AMG Petronas F1"] } },
    { "name": "getModelDefinition", "ok": true, "info": { "objects": 8, "elements": 8 } },
    { "name": "renderJpeg", "ok": true, "info": { "base64Length": 18776 } },
    { "name": "renameNode round-trip", "ok": true, "info": { "name": "Система процессов команды Формулы-1" } }
  ],
  "ok": true
}
~~~

What each step proves:
- **init** — repository discovery works (skips built-in demo/system DBs like "standard-demo-db").
- **openapi** — the live spec (/v3/api-docs) is readable (526 paths).
- **listChildren** — tree listing works (182 nodes in the tested folder).
- **getModelDefinition** — model definition parsing works (objects + elements counted).
- **renderJpeg** — PNG render -> in-page JPEG base64 pipeline works.
- **renameNode round-trip** — the quirky rename endpoint works and the name is restored.

## Run 1 (found a bug) — 3/6

The first run exposed a discovery bug: init() picked the built-in "Демо-база (не для редактирования)"
(id "standard-demo-db") instead of the working repository, so model reads failed with 403 and
renders could not decode. Fixed by filtering system DBs (slug ids "standard-...", names like
"Демо-база"/"Информация") and requiring an explicit init({repoId}) when several real repositories
exist. Run 2 confirms the fix.

## Not covered by smoke tests (documented instead)

- Mass relabeling via /api/object-definitions/bulk and model save with element edits — exercised
  extensively during real projects (see examples/workflow-clone-and-relabel.md).
- Decomposition links (modelAssignments + parentNodesInfo) — same.
- Node deletion: impossible via API by design (403); the documented UI flow is the only way.
