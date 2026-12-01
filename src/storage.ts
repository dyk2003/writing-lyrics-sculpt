import { LOW_TIDE, type Version, type Take, type Song } from "./data";
const STORES = ["versions", "takes", "songs"] as const;
let connection: Promise<IDBDatabase> | undefined;
function db() {
  if (!connection)
    connection = new Promise<IDBDatabase>((resolve, reject) => {
      // v2 adds uploaded songs. Existing sculpts and takes are kept and
      // treated as belonging to the built-in Low Tide song.
      const req = indexedDB.open("sculpt-song-studio", 2);
      req.onupgradeneeded = () => {
        for (const name of STORES)
          if (!req.result.objectStoreNames.contains(name))
            req.result.createObjectStore(name, { keyPath: "id" });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        connection = undefined;
        reject(req.error);
      };
    });
  return connection;
}
export async function loadLibrary(): Promise<[Version[], Take[], Song[]]> {
  const database = await db();
  const tx = database.transaction([...STORES]);
  const all = <T extends { created: number }>(name: string) =>
    new Promise<T[]>((resolve, reject) => {
      const req = tx.objectStore(name).getAll();
      req.onsuccess = () =>
        resolve(req.result.sort((a: T, b: T) => a.created - b.created));
      req.onerror = () => reject(req.error);
    });
  const [versions, takes, songs] = await Promise.all([
    all<Version>("versions"),
    all<Take>("takes"),
    all<Song>("songs"),
  ]);
  return [
    versions.map((v) => ({ ...v, songId: v.songId ?? LOW_TIDE })),
    takes,
    songs,
  ];
}
function write(run: (tx: IDBTransaction) => void) {
  return db().then(
    (database) =>
      new Promise<void>((resolve, reject) => {
        const tx = database.transaction([...STORES], "readwrite");
        run(tx);
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error);
        tx.onerror = () => reject(tx.error);
      }),
  );
}
export function storeItems(version?: Version, take?: Take) {
  return write((tx) => {
    if (version) tx.objectStore("versions").put(version);
    if (take) tx.objectStore("takes").put(take);
  });
}
export function storeSong(song: Song) {
  return write((tx) => tx.objectStore("songs").put(song));
}
/** Removes an uploaded song with its sculpts and takes. */
export function deleteSong(song: Song, versions: Version[], takes: Take[]) {
  return write((tx) => {
    tx.objectStore("songs").delete(song.id);
    const ids = new Set(
      versions.filter((v) => v.songId === song.id).map((v) => v.id),
    );
    ids.forEach((id) => tx.objectStore("versions").delete(id));
    takes
      .filter((t) => ids.has(t.versionId))
      .forEach((t) => tx.objectStore("takes").delete(t.id));
  });
}
