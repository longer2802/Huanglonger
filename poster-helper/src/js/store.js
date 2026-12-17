// 草稿存在手機瀏覽器的 IndexedDB，不上傳伺服器
const Store = (() => {
  const DB = 'poster-helper', ST = 'drafts';
  let dbp;
  function db() {
    if (!dbp) dbp = new Promise((res, rej) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(ST, { keyPath: 'id' });
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    return dbp;
  }
  function tx(mode, fn) {
    return db().then(d => new Promise((res, rej) => {
      const t = d.transaction(ST, mode);
      const req = fn(t.objectStore(ST));
      t.oncomplete = () => res(req && req.result);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error);
    }));
  }
  return {
    list: () => tx('readonly', s => s.getAll()).then(a => (a || []).sort((x, y) => y.updated - x.updated)),
    get: id => tx('readonly', s => s.get(id)),
    put: rec => tx('readwrite', s => s.put(rec)),
    del: id => tx('readwrite', s => s.delete(id)),
  };
})();
