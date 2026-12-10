# SILA Union data model

## Tree node types

DB (repository) > FOLDER > { MODEL, OBJECT, SPREADSHEET, WIKI, ... }

- **MODEL** — a diagram; has modelTypeId (notation) and a graphic definition.
- **OBJECT** — a semantic entity (function, goal, role, event, document, KPI...). Objects are
  **shared across models**: one object can be placed in several diagrams (objectEntries lists
  placements). The UI navigator hides OBJECT nodes unless "Filters -> Show objects" is enabled.
- **SPREADSHEET** — a table node (registry-style content).

## Model definition (GET /api/model/{repo}/{id}/definition)

~~~json
{
  "model":   { ...node fields..., "modelTypeId": "valueAddedDiagram1Level",
               "parentNodesInfo": [ ...decomposition links... ], "elements": { id: element, ... } },
  "objects": [ ...object nodes placed on this model... ],
  "edges":   [],
  "images":  [ ...embedded images... ],
  "modelType": { ...notation metadata: symbols, edgeTypes, decompositions... }
}
~~~

### model.elements

A map keyed by element id; send it back as an **array** on save.

**Vertex (placed object):**

~~~json
{ "type": "object", "id": "uuid", "style": "objectType.function.functionSymbol;...",
  "labelStyle": "strokeColor=none;fillColor=none;...", "labelWidth": 118, "labelHeight": 46,
  "labelXOffset": 41, "labelYOffset": 5, "parent": "1",
  "x": 291.5, "y": 241.2, "width": 165, "height": 64,
  "symbolId": "objectType.function.functionSymbol", "objectDefinitionId": "uuid-of-OBJECT" }
~~~

**Edge:**

~~~json
{ "type": "edge", "id": "uuid", "style": "edgeStyle=orthogonalEdgeStyle;...",
  "source": "elementId", "target": "elementId", "waypoints": [], "parent": "1",
  "name": "edge label", "multilingualName": { "ru": "edge label" },
  "edgeType": { "id": "...", "name": "Состоит из", ... }, "edgeTypeId": "..." }
~~~

**Plain shape (text box / annotation):** type "shape", no objectDefinitionId; the visible text
lives in **metaInfo**.

### Important rendering facts

- The block **label comes from the referenced OBJECT** (name / multilingualName.ru), not from the
  element. To change visible block text: rename the object (POST /api/object-definitions).
- The label is clipped to the label region (**labelHeight is approx 0.82 x element height**) with
  an ellipsis. Keep replacement text near the original length, or grow height/labelHeight.
- Symbols carry fixed styles (e.g. objectType.objective.objectiveSymbol -> orange goal box).

## Objects

~~~json
{
  "type": "OBJECT", "nodeId": { "id": "...", "repositoryId": "..." },
  "name": "Оформить продажу на кассе",
  "multilingualName": { "ru": "Оформить продажу на кассе" },
  "maskName": "Оформить продажу на кассе",
  "objectTypeId": "objectType.function",
  "modelAssignments": [ { "modelId": "...", "modelName": "Паспорт регистрации чека",
                          "modelPath": "...", "modelTypeId": "valueAddedDiagram1Level",
                          "modelTypeName": "Диаграмма цепочки добавленной стоимости (VAD)",
                          "nodeType": "MODEL" } ],
  "objectEntries": [ { "modelId": "...", "objectInstanceInfoList": [ { "elementId": "...", "symbolId": "..." } ] } ],
  "objectModelConnections": [ ... ],
  "idSymbol": "objectType.function.functionSymbol"
}
~~~

- **objectEntries** — where the object is placed (computed by the server from elements).
- **modelAssignments** — models that *decompose/analyze* this object (drives the "go to
  decomposition" badge in the UI).

## Decomposition links

Stored on both sides:

1. The subject object is placed in BOTH models (the same objectDefinitionId on both elements).
2. subject.modelAssignments lists the decomposition model(s).
3. The decomposition model has model.parentNodesInfo:

~~~json
[ { "nodeAllocations": [ { "repositoryId": "...", "modelId": "...", "modelName": "...",
                          "modelTypeId": "...", "branchId": "0" } ],
    "nodeName": "Оформить продажу на кассе",
    "elementTypeId": "objectType.function", "elementType": "Функция",
    "nodeId": "subject-object-uuid", "nodeType": "OBJECT" } ]
~~~

The server recomputes nodeAllocations from actual placements after save.

## Model types seen in coursework sets

| modelTypeId | Notation |
|---|---|
| valueAddedDiagram1Level | Диаграмма цепочки добавленной стоимости (VAD) |
| objectiveDiagram | Диаграмма целей |
| 402890876787fb6301679825450b004d | Диаграмма окружения цели |
| eEPCChart | Событийная цепочка процессов (EPC) |
| m_bpmn | BPMN 2.0 |
| orgChart | Диаграмма организационной структуры |
| spreadsheet | Таблица (registry) |

## Spreadsheet (SPREADSHEET node)

GET /api/spreadsheet/{repo}/{id} returns the node plus:

~~~json
"book": { "sheets": [ { "id": "...", "name": "Реестр процессов",
  "rows": [ { "id": "rowId0", "row": 0 } ],
  "columns": [ { "id": "colId0" }, { "id": "colId1", "width": 125 } ],
  "cells": [ { "rowId": "rowId1", "columnId": "colId1", "value": "Код",
               "valueType": "text", "formatting": { "style": { ... }, "borders": { ... } } } ] } ] }
~~~

Edit cell.value and POST the whole node back to /api/spreadsheet. Formatting is preserved as-is.
