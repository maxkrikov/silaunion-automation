/*
 * sila-union-api.js -- page-context helper for SILA Union (rea.silaunion.ru).
 *
 * HOW TO USE
 *   1. Open a logged-in SILA Union tab in a browser your agent controls.
 *   2. Inject this whole file into the page (page.evaluate / Runtime.evaluate / act:evaluate).
 *      It installs a global object: window.SilaAPI.
 *   3. await SilaAPI.init() -- discovers the repository and loads the OpenAPI spec.
 *   4. Use the helpers. All calls are in-page fetches so session cookies apply.
 *
 * All methods return parsed JSON unless stated otherwise. Errors throw with status + body.
 */
(function () {
  'use strict';

  const state = { repoId: null, serverId: null, spec: null };

  async function api(path, opts) {
    opts = opts || {};
    const init = {
      method: opts.method || 'GET',
      headers: Object.assign({}, opts.headers || {}),
      credentials: 'include',
    };
    if (opts.body !== undefined) {
      if (typeof opts.body === 'string') {
        init.body = opts.body;
      } else {
        init.headers['Content-Type'] = init.headers['Content-Type'] || 'application/json';
        init.body = JSON.stringify(opts.body);
      }
    }
    const r = await fetch(path, init);
    const text = await r.text();
    let json = null;
    try { json = JSON.parse(text); } catch (e) { /* non-JSON (e.g. rename) */ }
    if (!r.ok) {
      throw new Error('SilaAPI ' + init.method + ' ' + path + ' -> ' + r.status + ': ' + text.slice(0, 300));
    }
    return json !== null ? json : text;
  }

  function collectDBs(nodes, out) {
    out = out || [];
    for (const n of (nodes || [])) {
      if (n.type === 'DB') out.push(n);
      if (n.children && n.children.length) collectDBs(n.children, out);
    }
    return out;
  }
  async function init(opts) {
    opts = opts || {};
    state.spec = await api('/v3/api-docs');
    if (opts.repoId) {
      state.repoId = opts.repoId;
    } else {
      const roots = await api('/api/tree/nodes');
      const arr = Array.isArray(roots) ? roots : (roots.children || roots.nodes || roots.data || []);
      const dbs = collectDBs(arr).filter(n => n.nodeId && n.nodeId.id);
      if (!dbs.length) throw new Error('SilaAPI.init: no DB node found in /api/tree/nodes');
      // Skip built-in demo/system DBs (slug ids like 'standard-...'); prefer real UUID repositories.
      const isSystem = (n) => /^standard-/.test(n.nodeId.id) || /демо|информац/i.test(n.name || '');
      const real = dbs.filter(n => !isSystem(n));
      const pool = real.length ? real : dbs;
      if (pool.length > 1 && !opts.repoId) {
        throw new Error('SilaAPI.init: multiple repositories found (' +
          pool.map(n => n.name + '=' + n.nodeId.id).join('; ') + ') - pass init({repoId}) explicitly');
      }
      state.repoId = pool[0].nodeId.id;
    }
    state.serverId = opts.serverId || undefined;
    return { repoId: state.repoId, specVersion: state.spec && state.spec.info && state.spec.info.version };
  }

  const repo = function () {
    if (!state.repoId) throw new Error('SilaAPI.init() first');
    return state.repoId;
  };
  const nid = function (id) { return { id: id, repositoryId: repo(), serverId: state.serverId }; };

  async function listChildren(parentId) {
    const j = await api('/api/tree/nodes/' + repo() + '/' + parentId);
    return Array.isArray(j) ? j : (j.children || j.nodes || []);
  }
  async function flatTree(rootId) {
    const j = await api('/api/tree/' + repo() + '/' + (rootId || repo()) + '/flat-tree');
    return Array.isArray(j) ? j : (j.nodes || j.items || []);
  }
  async function findByName(parentId, namePrefix) {
    const kids = await listChildren(parentId);
    return kids.filter(n => (n.name || '').indexOf(namePrefix) === 0);
  }
  async function renameNode(nodeId, name) {
    return api('/api/tree/' + repo() + '/' + nodeId + '/actions/rename', {
      method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(name),
    });
  }
  async function createNode(parentId, type, typeId, name) {
    return api('/api/tree/actions/create', {
      method: 'POST',
      body: { parentNodeId: nid(parentId), type: type, typeId: typeId, name: { ru: name }, userAttributes: [] },
    });
  }

  async function getModelDefinition(modelId) {
    return api('/api/model/' + repo() + '/' + modelId + '/definition');
  }
  function elementsArray(model) {
    const els = model.elements;
    return Array.isArray(els) ? els : Object.values(els || {});
  }
  async function saveModel(defOrModel) {
    const m = defOrModel.model || defOrModel;
    const body = Object.assign({}, m, { elements: elementsArray(m) });
    return api('/api/model/actions/save?forceSaveHistory=false', { method: 'POST', body: body });
  }
  async function cloneModel(modelId, o) {
    const j = await api('/api/model/clone/' + repo() + '/' + modelId, {
      method: 'POST',
      body: {
        newParentId: o.newParentId,
        modelCloneStrategy: o.modelCloneStrategy || 'CREATE_NEW_NODES_IN_MODEL_FOLDER',
        createNewOriginId: o.createNewOriginId !== false,
      },
    });
    const newId = j.nodeId && j.nodeId.id;
    if (newId && o.name) await renameNode(newId, o.name);
    return { nodeId: newId, node: j };
  }
  async function repointElement(modelId, fromObjectDefId, toObjectDefId) {
    const def = await getModelDefinition(modelId);
    const els = elementsArray(def.model);
    let n = 0;
    for (const e of els) {
      if (e.objectDefinitionId === fromObjectDefId) { e.objectDefinitionId = toObjectDefId; n++; }
    }
    if (!n) throw new Error('repointElement: no element with objectDefinitionId ' + fromObjectDefId);
    await saveModel(def);
    return { replaced: n };
  }

  async function getObject(objectId) {
    return api('/api/object-definitions/' + repo() + '/' + objectId);
  }
  async function saveObject(obj) {
    return api('/api/object-definitions', { method: 'POST', body: obj });
  }
  async function saveObjectsBulk(objs) {
    return api('/api/object-definitions/bulk', { method: 'POST', body: objs });
  }
  async function renameObjects(modelId, prefixMap) {
    const def = await getModelDefinition(modelId);
    const upd = [], miss = [];
    for (const o of def.objects) {
      let nn = null;
      for (const k in prefixMap) { if (o.name.indexOf(k) === 0) { nn = prefixMap[k]; break; } }
      if (!nn) { miss.push(o.name); continue; }
      o.name = nn;
      o.multilingualName = Object.assign({}, o.multilingualName, { ru: nn });
      o.maskName = nn;
      upd.push(o);
    }
    if (upd.length) await saveObjectsBulk(upd);
    return { updated: upd.map(o => o.name), unmatched: miss };
  }

  async function setDecomposition(o) {
    const obj = await getObject(o.subject.objectId);
    obj.modelAssignments = (o.assignments || []).map(a => ({
      modelId: a.modelId, modelName: a.modelName, modelPath: a.modelPath || ('*/' + o.modelName),
      modelTypeId: a.modelTypeId || o.modelTypeId, modelTypeName: a.modelTypeName || o.modelTypeName, nodeType: 'MODEL',
    }));
    await saveObject(obj);
    const def = await getModelDefinition(o.modelId);
    def.model.parentNodesInfo = [{
      nodeAllocations: (o.placements || []).map(p => ({
        repositoryId: repo(), modelId: p.modelId, modelName: p.modelName,
        modelTypeId: p.modelTypeId, branchId: '0',
      })),
      nodeName: o.subject.nodeName,
      elementTypeId: o.subject.elementTypeId || 'objectType.function',
      elementType: o.subject.elementType || 'Функция',
      nodeId: o.subject.objectId,
      nodeType: 'OBJECT',
    }];
    await saveModel(def);
    return { ok: true };
  }

  async function getSpreadsheet(id) { return api('/api/spreadsheet/' + repo() + '/' + id); }
  async function saveSpreadsheet(node) { return api('/api/spreadsheet', { method: 'POST', body: node }); }

  async function renderJpeg(modelId, maxWidth, quality) {
    const r = await fetch('/api/model/' + repo() + '/' + modelId + '/image/png');
    const bmp = await createImageBitmap(await r.blob());
    const scale = Math.min(1, (maxWidth || 1400) / bmp.width);
    const cv = new OffscreenCanvas(Math.round(bmp.width * scale), Math.round(bmp.height * scale));
    const cx = cv.getContext('2d');
    cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height);
    cx.drawImage(bmp, 0, 0, cv.width, cv.height);
    const blob = await cv.convertToBlob({ type: 'image/jpeg', quality: quality || 0.72 });
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let s = ''; const chunk = 8192;
    for (let i = 0; i < bytes.length; i += chunk) s += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    return btoa(s);
  }

  async function selfTest(o) {
    o = o || {};
    const rep = { steps: [] };
    const step = (name, fn) => fn().then(v => rep.steps.push({ name: name, ok: true, info: v }))
      .catch(e => { rep.steps.push({ name: name, ok: false, error: String(e).slice(0, 300) }); });
    await step('init', async () => init({ repoId: o.repoId }));
    await step('openapi', async () => ({ paths: Object.keys(state.spec.paths).length }));
    if (o.folderId) {
      await step('listChildren', async () => {
        const kids = await listChildren(o.folderId);
        return { count: kids.length, sample: kids.slice(0, 3).map(n => n.name) };
      });
    }
    if (o.modelId) {
      await step('getModelDefinition', async () => {
        const d = await getModelDefinition(o.modelId);
        return { objects: d.objects.length, elements: elementsArray(d.model).length };
      });
      await step('renderJpeg', async () => ({ base64Length: (await renderJpeg(o.modelId, 600)).length }));
    }
    if (o.testRenameNodeId) {
      await step('renameNode round-trip', async () => {
        const kids = await listChildren(o.folderId || repo());
        const node = kids.find(n => (n.nodeId && n.nodeId.id) === o.testRenameNodeId);
        if (!node) throw new Error('test node not found');
        await renameNode(o.testRenameNodeId, node.name + ' ');
        await renameNode(o.testRenameNodeId, node.name);
        return { name: node.name };
      });
    }
    rep.ok = rep.steps.every(s => s.ok);
    return rep;
  }

  window.SilaAPI = {
    init: init, api: api, repo: repo, nid: nid,
    listChildren: listChildren, flatTree: flatTree, findByName: findByName,
    renameNode: renameNode, createNode: createNode,
    getModelDefinition: getModelDefinition, elementsArray: elementsArray,
    saveModel: saveModel, cloneModel: cloneModel, repointElement: repointElement,
    getObject: getObject, saveObject: saveObject, saveObjectsBulk: saveObjectsBulk,
    renameObjects: renameObjects, setDecomposition: setDecomposition,
    getSpreadsheet: getSpreadsheet, saveSpreadsheet: saveSpreadsheet,
    renderJpeg: renderJpeg, selfTest: selfTest,
    state: state,
  };
})();
