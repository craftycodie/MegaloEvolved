import { _event_status, _event_warning, event } from "@blamnetwork/datamine";
import type {
  HostedDocumentInfo,
  StoredTextResult,
} from "../editor/editorHost";

/** What the watcher needs from the editor (the real one is `editorHost`). */
export interface ExternalChangeHost {
  applyStoredText(key: string, text: string): StoredTextResult;
  getSavedText(key: string): string | null;
  listDocuments(): HostedDocumentInfo[];
  subscribeDocumentSet(listener: () => void): () => void;
}

export interface ExternalChangeDeps {
  host: ExternalChangeHost;
  /** Decoded file text, or null when it cannot be read (deleted, locked…). */
  readText(path: string): Promise<string | null>;
  /**
   * Watch one folder (not recursive). `onChange` gets the changed paths, or
   * an empty list when the platform does not say which. Resolves to an
   * unwatch function, or null when watching is unavailable.
   */
  watchFolder(
    folder: string,
    onChange: (paths: string[]) => void
  ): Promise<(() => void) | null>;
}

/**
 * A key for comparing paths: separators unified, trailing separators
 * dropped, and case folded for Windows paths (drive letter or `\`), whose
 * file system ignores case.
 */
export function pathIdentity(path: string): string {
  const windows = /^[a-zA-Z]:|\\/.test(path);
  const unified = path.replace(/\\/g, "/").replace(/\/+$/, "");
  return windows ? unified.toLowerCase() : unified;
}

export function parentFolder(path: string): string | null {
  const index = Math.max(path.lastIndexOf("\\"), path.lastIndexOf("/"));
  return index > 0 ? path.slice(0, index) : null;
}

interface FolderWatch {
  /** Path identity of the folder. */
  id: string;
  stop: (() => void) | null;
  /** False once the folder is no longer needed (a late watch then stops). */
  wanted: boolean;
}

/**
 * Keep open on-disk documents in step with their files: when a file changes
 * outside the IDE, re-read it and give the document the new text (one
 * undoable edit). Our own autosaves read back equal to the saved text and
 * are ignored; unsaved edits in the IDE are never overwritten.
 * Returns a function that stops all watching.
 */
export function installExternalFileChanges(
  deps: ExternalChangeDeps
): () => void {
  const folders = new Map<string, FolderWatch>();
  /** One re-read per path at a time; a change during a read queues one more. */
  const reading = new Map<string, Promise<void>>();
  const readAgain = new Set<string>();
  let stopped = false;

  const documentsIn = (folderId: string): HostedDocumentInfo[] =>
    deps.host.listDocuments().filter((document) => {
      const folder = document.path ? parentFolder(document.path) : null;
      return folder !== null && pathIdentity(folder) === folderId;
    });

  const reloadOnce = async (document: HostedDocumentInfo): Promise<void> => {
    const path = document.path;
    if (!path) {
      return;
    }
    const text = await deps.readText(path);
    if (stopped || text === null) {
      // Deleted or unreadable: rename/delete handling owns that case.
      return;
    }
    // Re-check: the document may have closed or been renamed meanwhile.
    const current = deps.host
      .listDocuments()
      .find((candidate) => candidate.key === document.key);
    if (!current || current.path !== path) {
      return;
    }
    if (text === deps.host.getSavedText(current.key)) {
      return;
    }
    // The edit this makes recompiles and re-syncs the LSP like any other.
    const result = deps.host.applyStoredText(current.key, text);
    if (result === "updated") {
      event(_event_status, "ide:files: reloaded %s (changed on disk)", path);
    } else if (result === "kept-unsaved") {
      event(
        _event_warning,
        "ide:files: %s changed on disk but has unsaved edits; keeping the editor's text",
        path
      );
    }
  };

  const reload = (document: HostedDocumentInfo): void => {
    const id = pathIdentity(document.path ?? "");
    if (reading.has(id)) {
      readAgain.add(id);
      return;
    }
    const run = (async () => {
      do {
        readAgain.delete(id);
        await reloadOnce(document);
      } while (readAgain.has(id) && !stopped);
    })()
      .catch((error: unknown) => {
        event(
          _event_warning,
          "ide:files: could not re-read %s: %s",
          document.path ?? document.displayName,
          String(error)
        );
      })
      .finally(() => {
        reading.delete(id);
      });
    reading.set(id, run);
  };

  const onFolderChange = (folderId: string, changed: string[]) => {
    if (stopped) {
      return;
    }
    const changedIds = new Set(changed.map(pathIdentity));
    for (const document of documentsIn(folderId)) {
      const id = pathIdentity(document.path ?? "");
      if (changedIds.size === 0 || changedIds.has(id)) {
        reload(document);
      }
    }
  };

  const sync = () => {
    if (stopped) {
      return;
    }
    const needed = new Map<string, string>();
    for (const document of deps.host.listDocuments()) {
      const folder = document.path ? parentFolder(document.path) : null;
      if (folder) {
        needed.set(pathIdentity(folder), folder);
      }
    }
    for (const [id, watch] of folders) {
      if (!needed.has(id)) {
        watch.wanted = false;
        watch.stop?.();
        folders.delete(id);
      }
    }
    for (const [id, folder] of needed) {
      if (folders.has(id)) {
        continue;
      }
      const watch: FolderWatch = { id, stop: null, wanted: true };
      folders.set(id, watch);
      deps
        .watchFolder(folder, (paths) => onFolderChange(id, paths))
        .then((stop) => {
          if (watch.wanted && !stopped) {
            watch.stop = stop;
          } else {
            stop?.();
          }
        })
        .catch((error: unknown) => {
          event(
            _event_warning,
            "ide:files: could not watch %s for outside edits: %s",
            folder,
            String(error)
          );
        });
    }
  };

  const unsubscribe = deps.host.subscribeDocumentSet(sync);
  sync();

  return () => {
    stopped = true;
    unsubscribe();
    for (const watch of folders.values()) {
      watch.wanted = false;
      watch.stop?.();
    }
    folders.clear();
  };
}
