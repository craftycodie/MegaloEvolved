import { describe, expect, it, vi } from "vitest";
import type {
  HostedDocumentInfo,
  StoredTextResult,
} from "../editor/editorHost";
import {
  type ExternalChangeHost,
  installExternalFileChanges,
  parentFolder,
  pathIdentity,
} from "./externalFileChanges";

interface FakeDocument extends HostedDocumentInfo {
  saved: string;
  text: string;
}

function fakeHost(documents: FakeDocument[]) {
  const listeners = new Set<() => void>();
  const host: ExternalChangeHost = {
    applyStoredText(key: string, text: string): StoredTextResult {
      const document = documents.find((candidate) => candidate.key === key);
      if (!document) {
        return "missing";
      }
      if (document.text !== document.saved) {
        return document.text === text ? "unchanged" : "kept-unsaved";
      }
      if (document.text === text) {
        return "unchanged";
      }
      document.text = text;
      document.saved = text;
      return "updated";
    },
    getSavedText: (key) =>
      documents.find((candidate) => candidate.key === key)?.saved ?? null,
    listDocuments: () => documents.map((document) => ({ ...document })),
    subscribeDocumentSet(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  return {
    host,
    documentSetChanged: () => {
      for (const listener of listeners) {
        listener();
      }
    },
  };
}

function fakeWatcher() {
  const watched = new Map<string, (paths: string[]) => void>();
  const stopped: string[] = [];
  return {
    watched,
    stopped,
    watchFolder: vi.fn(
      async (folder: string, onChange: (paths: string[]) => void) => {
        watched.set(folder, onChange);
        return () => {
          stopped.push(folder);
          watched.delete(folder);
        };
      }
    ),
  };
}

function doc(path: string, text: string): FakeDocument {
  return {
    displayName: path,
    key: `file:///${path}`,
    kind: "megalo",
    path,
    saved: text,
    text,
  };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("path helpers", () => {
  it("treats Windows paths case- and separator-insensitively", () => {
    expect(pathIdentity("D:\\HREK\\Data\\a.txt")).toBe(
      pathIdentity("d:/hrek/data/A.TXT")
    );
  });

  it("keeps case for POSIX paths", () => {
    expect(pathIdentity("/home/a/A.txt")).not.toBe(
      pathIdentity("/home/a/a.txt")
    );
  });

  it("finds the parent folder", () => {
    expect(parentFolder("D:\\HREK\\data\\a.txt")).toBe("D:\\HREK\\data");
    expect(parentFolder("a.txt")).toBeNull();
  });
});

describe("installExternalFileChanges", () => {
  it("reloads an open file that changed on disk", async () => {
    const document = doc("D:\\ws\\elimination.txt", "old");
    const { host } = fakeHost([document]);
    const watcher = fakeWatcher();
    const disk = new Map([[document.path as string, "new"]]);
    installExternalFileChanges({
      host,
      readText: async (path) => disk.get(path) ?? null,
      watchFolder: watcher.watchFolder,
    });
    await flush();
    expect([...watcher.watched.keys()]).toEqual(["D:\\ws"]);

    watcher.watched.get("D:\\ws")?.(["d:/ws/ELIMINATION.txt"]);
    await flush();
    expect(document.text).toBe("new");
  });

  it("ignores changes to other files in the folder", async () => {
    const document = doc("D:\\ws\\a.txt", "old");
    const { host } = fakeHost([document]);
    const watcher = fakeWatcher();
    const readText = vi.fn(async () => "new");
    installExternalFileChanges({
      host,
      readText,
      watchFolder: watcher.watchFolder,
    });
    await flush();

    watcher.watched.get("D:\\ws")?.(["D:\\ws\\b.txt"]);
    await flush();
    expect(readText).not.toHaveBeenCalled();
    expect(document.text).toBe("old");
  });

  it("re-reads every open file in the folder when no paths are given", async () => {
    const a = doc("D:\\ws\\a.txt", "a0");
    const b = doc("D:\\ws\\b.txt", "b0");
    const { host } = fakeHost([a, b]);
    const watcher = fakeWatcher();
    installExternalFileChanges({
      host,
      readText: async (path) => (path.endsWith("a.txt") ? "a1" : "b1"),
      watchFolder: watcher.watchFolder,
    });
    await flush();

    watcher.watched.get("D:\\ws")?.([]);
    await flush();
    expect([a.text, b.text]).toEqual(["a1", "b1"]);
  });

  it("ignores reads equal to the saved text (our own autosave)", async () => {
    const document = doc("D:\\ws\\a.txt", "same");
    const { host } = fakeHost([document]);
    const apply = vi.spyOn(host, "applyStoredText");
    const watcher = fakeWatcher();
    installExternalFileChanges({
      host,
      readText: async () => "same",
      watchFolder: watcher.watchFolder,
    });
    await flush();

    watcher.watched.get("D:\\ws")?.(["D:\\ws\\a.txt"]);
    await flush();
    expect(apply).not.toHaveBeenCalled();
  });

  it("keeps unsaved edits", async () => {
    const document = doc("D:\\ws\\a.txt", "saved");
    document.text = "typing";
    const { host } = fakeHost([document]);
    const watcher = fakeWatcher();
    installExternalFileChanges({
      host,
      readText: async () => "outside",
      watchFolder: watcher.watchFolder,
    });
    await flush();

    watcher.watched.get("D:\\ws")?.(["D:\\ws\\a.txt"]);
    await flush();
    expect(document.text).toBe("typing");
  });

  it("does nothing when the file can no longer be read", async () => {
    const document = doc("D:\\ws\\a.txt", "old");
    const { host } = fakeHost([document]);
    const watcher = fakeWatcher();
    installExternalFileChanges({
      host,
      readText: async () => null,
      watchFolder: watcher.watchFolder,
    });
    await flush();

    watcher.watched.get("D:\\ws")?.(["D:\\ws\\a.txt"]);
    await flush();
    expect(document.text).toBe("old");
  });

  it("follows the open document set and stops everything on uninstall", async () => {
    const documents = [doc("D:\\one\\a.txt", "a")];
    const { host, documentSetChanged } = fakeHost(documents);
    const watcher = fakeWatcher();
    const stop = installExternalFileChanges({
      host,
      readText: async () => null,
      watchFolder: watcher.watchFolder,
    });
    await flush();

    documents.splice(0, 1, doc("D:\\two\\b.txt", "b"));
    documentSetChanged();
    await flush();
    expect([...watcher.watched.keys()]).toEqual(["D:\\two"]);
    expect(watcher.stopped).toEqual(["D:\\one"]);

    stop();
    expect(watcher.stopped).toEqual(["D:\\one", "D:\\two"]);
  });

  it("does not watch documents without a path (browser storage)", async () => {
    const document = doc("a.txt", "a");
    document.path = null;
    const { host } = fakeHost([document]);
    const watcher = fakeWatcher();
    installExternalFileChanges({
      host,
      readText: async () => null,
      watchFolder: watcher.watchFolder,
    });
    await flush();
    expect(watcher.watchFolder).not.toHaveBeenCalled();
  });
});
