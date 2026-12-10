# Worked example: clone an example diagram and adapt it

Task pattern: build a diagram set for a new company from a reference set ("Проект" folder),
keeping formatting identical and changing only content.

All calls below run **inside the logged-in SILA Union page** (inject scripts/sila-union-api.js first).

## 1. Discover

~~~js
await SilaAPI.init();                       // -> { repoId, specVersion }
const folder = await SilaAPI.findByName(repoId, 'Максим');   // target folder
const examples = await SilaAPI.listChildren('04a8b7a5-e01c-42d8-b030-018294600e06');
// examples.filter(n => n.type === 'MODEL') -> the reference diagrams with modelTypeId
~~~

## 2. Study the example

~~~js
const def = await SilaAPI.getModelDefinition(exampleModelId);
// def.objects  -> semantic content (names to replace)
// def.model.elements -> geometry, styles, edge labels (name / metaInfo)
~~~

Build a rename map old-name-prefix -> new-name. Keep lengths close (label clipping!).

## 3. Clone with independent objects

~~~js
const { nodeId: newId } = await SilaAPI.cloneModel(exampleModelId, {
  newParentId: folderId,
  name: 'Система процессов команды Формулы-1',
});
// Verify: the clone's objects must have NEW nodeIds with parent = folderId
const cloneDef = await SilaAPI.getModelDefinition(newId);
~~~

Underlying request (for reference):

~~~http
POST /api/model/clone/{repo}/{exampleModelId}
Content-Type: application/json

{ "newParentId": "folder-uuid",
  "modelCloneStrategy": "CREATE_NEW_NODES_IN_MODEL_FOLDER",
  "createNewOriginId": true }
~~~

Rename is a separate call:

~~~http
POST /api/tree/{repo}/{newId}/actions/rename
Content-Type: text/plain

"Система процессов команды Формулы-1"     <-- JSON-quoted string!
~~~

## 4. Relabel objects (the visible block text)

~~~js
const res = await SilaAPI.renameObjects(newId, {
  'Продажа алкогольной продукции':  'Проектирование и производство болида',
  'Продажа безалкогольной продукции': 'Подготовка и участие в этапах Формулы-1',
  'Бугхалтерский процесс':          'Бухгалтерский и финансовый процесс',
});
// res.unmatched lists names your map missed (fix by prefix) — must be empty or intentional
~~~

## 5. Element-level edits (edge labels, text boxes, geometry)

~~~js
const def = await SilaAPI.getModelDefinition(newId);
for (const e of SilaAPI.elementsArray(def.model)) {
  if (e.type === 'edge' && e.name === 'Продажа разрешена') {
    e.name = 'Готовность подтверждена';
    e.multilingualName = Object.assign({}, e.multilingualName, { ru: 'Готовность подтверждена' });
  }
  if (e.type === 'shape' && (e.metaInfo || '').length > 200) {
    e.metaInfo = '...new commentary text...';
  }
}
await SilaAPI.saveModel(def);   // elements map -> array handled for you
~~~

## 6. Decomposition link (block -> diagram that unfolds it)

The subject block must be the SAME object in both models.

~~~js
// a) make both models reference one object
await SilaAPI.repointElement(parentModelId, oldCopyObjectId, subjectObjectId);

// b) wire both sides of the link
await SilaAPI.setDecomposition({
  subject: { objectId: subjectObjectId, nodeName: 'Участие в этапе чемпионата Формулы-1',
             elementType: 'Функция', elementTypeId: 'objectType.function' },
  modelId: decompositionModelId,
  modelName: 'Декомпозиция 1. Обеспечить участие в этапе',
  modelTypeId: 'valueAddedDiagram1Level',
  modelTypeName: 'Диаграмма цепочки добавленной стоимости (VAD)',
  assignments: [{ modelId: decompositionModelId, modelName: 'Декомпозиция 1. Обеспечить участие в этапе' }],
  placements: [
    { modelId: decompositionModelId, modelName: 'Декомпозиция 1. Обеспечить участие в этапе', modelTypeId: 'valueAddedDiagram1Level' },
    { modelId: parentModelId,        modelName: 'Система процессов команды Формулы-1',        modelTypeId: 'valueAddedDiagram1Level' },
  ],
});
~~~

Check: GET the subject object — modelAssignments lists the decomposition model; open the parent
model in the UI — the block shows the "go to decomposition" badge.

## 7. Verify visually

~~~js
const b64 = await SilaAPI.renderJpeg(newId);   // decode base64 -> .jpg and LOOK at it
~~~

Watch for: ellipsis-clipped labels (shorten text or grow the box), broken layout, untranslated
edge labels / metaInfo texts.

## 8. Cleanup

Deletion is **UI-only** (the erase API always answers 403):
1. Navigator "Фильтры" -> enable "Отображать объекты" to see stray OBJECT nodes.
2. Right-click node -> Удалить -> confirm. Repeat.
3. Switch the filter back off.
