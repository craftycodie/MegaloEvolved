import path from "node:path";
import {
  ALL_MEGACROW_EXTENSIONS,
  DEFAULT_MEGACROW_EXTENSIONS,
} from "@megacrow/megalo";
import {
  commands,
  type ExtensionContext,
  type Position,
  Range,
  Selection,
  StatusBarAlignment,
  type StatusBarItem,
  type TextDocument,
  type TextEditor,
  window,
  workspace,
} from "vscode";
import {
  LanguageClient,
  type LanguageClientOptions,
  type ServerOptions,
  TransportKind,
} from "vscode-languageclient/node";
import {
  type ListDirectoryParams,
  MEGACROW_CONFIGURATION_SECTION,
  MEGACROW_ENTER_BLOCK_BODY_COMMAND,
  MEGACROW_LIST_DIRECTORY_METHOD,
  MEGACROW_RESOLVE_BASE_FILE_METHOD,
  MEGACROW_RESOLVE_INCLUDE_METHOD,
  type MegacrowConfig,
  type MegacrowInitializationOptions,
  type ResolveBaseFileParams,
  type ResolveIncludeParams,
} from "./protocol";
import {
  handleListDirectory,
  handleResolveBaseFile,
  handleResolveInclude,
} from "./resolveHandlers";
import {
  DEFAULT_MEGALO_VERSION,
  defaultGameBuildNumberFor,
  isMegaloVersionId,
  labelForMegaloVersion,
  MEGALO_VERSION_OPTIONS,
  type MegaloVersionId,
} from "./versions";

let client: LanguageClient | undefined;
let versionStatusBar: StatusBarItem | undefined;
/** Document URIs already offered a version picker this session. */
const promptedVersionUris = new Set<string>();

/** VS Code settings section, language client id and command prefix. */
const SETTINGS_SECTION = "megaloevolved";
const DISPLAY_NAME = "MegaloEvolved";

/** Documents the server handles: files on disk and unsaved new files. */
const DOCUMENT_SCHEMES = ["file", "untitled"];

const getServerModule = (extensionContext: ExtensionContext): string =>
  extensionContext.asAbsolutePath(path.join("dist", "server.js"));

const readConfiguredVersion = (): MegaloVersionId => {
  const raw = workspace
    .getConfiguration(SETTINGS_SECTION)
    .get<string>("megaloVersion", DEFAULT_MEGALO_VERSION);
  return isMegaloVersionId(raw) ? raw : DEFAULT_MEGALO_VERSION;
};

const writeConfiguredVersion = async (
  version: MegaloVersionId
): Promise<void> => {
  await workspace
    .getConfiguration(SETTINGS_SECTION)
    .update("megaloVersion", version, true);
};

const updateVersionStatusBar = (): void => {
  if (!versionStatusBar) {
    return;
  }
  const editor = window.activeTextEditor;
  if (!editor || editor.document.languageId !== "megalo") {
    versionStatusBar.hide();
    return;
  }
  const version = readConfiguredVersion();
  versionStatusBar.text = `Megalo ${version}`;
  versionStatusBar.tooltip = labelForMegaloVersion(version);
  versionStatusBar.show();
};

/** The whole server configuration, built from the `megaloevolved.*` settings. */
const buildServerConfig = (): MegacrowConfig => {
  const config = workspace.getConfiguration(SETTINGS_SECTION);
  const megaloVersion = readConfiguredVersion();
  return {
    compilerSettings: {
      strictStringLiterals: config.get<boolean>("strictStringLiterals", false),
      creatorGamertag: config.get<string>("gametypeAuthor", DISPLAY_NAME),
    },
    gameBuildNumber: defaultGameBuildNumberFor(megaloVersion),
    locale: config.get<string>("locale", "en") === "ja" ? "ja" : "en",
    megacrowExtensions: config.get<boolean>("languageExtensions", true)
      ? ALL_MEGACROW_EXTENSIONS
      : DEFAULT_MEGACROW_EXTENSIONS,
    megaloVersion,
    // VS Code uses the bundled object lists and always resolves base files.
    objectLists: null,
    resolveBaseFile: true,
  };
};

/** Send the whole configuration; the server re-analyzes only if it changed. */
const syncServerSettings = async (
  languageClient: LanguageClient
): Promise<void> => {
  await languageClient.sendNotification("workspace/didChangeConfiguration", {
    settings: { [MEGACROW_CONFIGURATION_SECTION]: buildServerConfig() },
  });
  updateVersionStatusBar();
};

const selectMegaloVersion = async (options?: {
  force?: boolean;
}): Promise<MegaloVersionId | undefined> => {
  const current = readConfiguredVersion();
  const picked = await window.showQuickPick(
    MEGALO_VERSION_OPTIONS.map((option) => ({
      label: option.label,
      description: option.description,
      detail: option.id === current ? "Current" : undefined,
      id: option.id,
    })),
    {
      title: "Megalo version",
      placeHolder: "Select the Megalo engine profile for this editor",
      ignoreFocusOut: true,
    }
  );
  if (!picked) {
    return options?.force ? undefined : current;
  }
  const next = picked.id;
  if (next !== current) {
    // The configuration-change listener sends the new version to the server.
    await writeConfiguredVersion(next);
  }
  updateVersionStatusBar();
  return next;
};

const maybePromptVersionForDocument = async (
  document: TextDocument
): Promise<void> => {
  if (
    document.languageId !== "megalo" ||
    !DOCUMENT_SCHEMES.includes(document.uri.scheme)
  ) {
    return;
  }
  const key = document.uri.toString();
  if (promptedVersionUris.has(key)) {
    return;
  }
  promptedVersionUris.add(key);
  await selectMegaloVersion();
};

/** The blank body line below the cursor's block header, if there is one. */
const blockBodyBelowCursor = (editor: TextEditor): Position | undefined => {
  const { document, selection } = editor;
  const bodyLine = selection.active.line + 1;
  if (bodyLine >= document.lineCount) {
    return;
  }
  const body = document.lineAt(bodyLine);
  return body.isEmptyOrWhitespace ? body.range.end : undefined;
};

/** After completing a block header, move onto the body line and reopen suggest. */
const enterBlockBodyAndSuggest = async (): Promise<void> => {
  const editor = window.activeTextEditor;
  if (!editor || editor.document.languageId !== "megalo") {
    return;
  }
  const target = blockBodyBelowCursor(editor);
  if (!target) {
    return;
  }
  // The block snippet may still be active; Tab in the body should indent.
  await commands.executeCommand("leaveSnippet");
  editor.selection = new Selection(target, target);
  editor.revealRange(new Range(target, target));
  await commands.executeCommand("editor.action.triggerSuggest", { auto: true });
};

/** A block header with its name (or type, scope, language) filled in. */
const FINISHED_HEADER =
  /^\s*(trigger|action\s+for_each|variables|string_table|map_object|loadout|loadout_palette|requisition_palette)\s+\w+\s*$/;

/**
 * Enter / Tab while a completion snippet is active. On a finished block header
 * go to the body; anywhere else do what the key normally does.
 */
const finishBlockHeader = async (key: "enter" | "tab"): Promise<void> => {
  const editor = window.activeTextEditor;
  if (editor) {
    const { document, selection } = editor;
    const { line } = selection.active;
    const closer = line + 2;
    if (
      FINISHED_HEADER.test(document.lineAt(line).text) &&
      blockBodyBelowCursor(editor) &&
      closer < document.lineCount &&
      document.lineAt(closer).text.trim() === "end"
    ) {
      await enterBlockBodyAndSuggest();
      return;
    }
  }
  if (key === "enter") {
    await commands.executeCommand("type", { text: "\n" });
  } else {
    await commands.executeCommand("jumpToNextSnippetPlaceholder");
  }
};

const createClient = (extensionContext: ExtensionContext): LanguageClient => {
  const serverModule = getServerModule(extensionContext);
  const serverOptions: ServerOptions = {
    run: { module: serverModule, transport: TransportKind.stdio },
    debug: {
      module: serverModule,
      transport: TransportKind.stdio,
      options: { execArgv: ["--nolazy", "--inspect=6009"] },
    },
  };

  const clientOptions: LanguageClientOptions = {
    documentSelector: DOCUMENT_SCHEMES.map((scheme) => ({
      scheme,
      language: "megalo",
    })),
    synchronize: {
      fileEvents: workspace.createFileSystemWatcher("**/*.{txt,mglo}"),
    },
    outputChannelName: DISPLAY_NAME,
    initializationOptions: (): MegacrowInitializationOptions => ({
      config: buildServerConfig(),
    }),
  };

  const languageClient = new LanguageClient(
    SETTINGS_SECTION,
    DISPLAY_NAME,
    serverOptions,
    clientOptions
  );

  languageClient.onRequest(
    MEGACROW_RESOLVE_INCLUDE_METHOD,
    (params: ResolveIncludeParams) => handleResolveInclude(params)
  );
  languageClient.onRequest(
    MEGACROW_RESOLVE_BASE_FILE_METHOD,
    (params: ResolveBaseFileParams) => handleResolveBaseFile(params)
  );
  languageClient.onRequest(
    MEGACROW_LIST_DIRECTORY_METHOD,
    (params: ListDirectoryParams) => handleListDirectory(params)
  );

  return languageClient;
};

const startClient = async (
  extensionContext: ExtensionContext
): Promise<void> => {
  client = createClient(extensionContext);
  // Settings go in `initializationOptions`; later changes use
  // `workspace/didChangeConfiguration` (see `syncServerSettings`).
  await client.start();
  updateVersionStatusBar();
};

export async function activate(
  extensionContext: ExtensionContext
): Promise<void> {
  versionStatusBar = window.createStatusBarItem(StatusBarAlignment.Right, 100);
  versionStatusBar.command = `${SETTINGS_SECTION}.selectMegaloVersion`;
  extensionContext.subscriptions.push(versionStatusBar);

  extensionContext.subscriptions.push(
    commands.registerCommand(`${SETTINGS_SECTION}.restartServer`, async () => {
      if (client) {
        await client.stop();
        client = undefined;
      }
      await startClient(extensionContext);
      void window.showInformationMessage(
        `${DISPLAY_NAME} language server restarted.`
      );
    })
  );

  extensionContext.subscriptions.push(
    commands.registerCommand(
      `${SETTINGS_SECTION}.selectMegaloVersion`,
      async () => {
        await selectMegaloVersion({ force: true });
      }
    )
  );

  extensionContext.subscriptions.push(
    commands.registerCommand(
      MEGACROW_ENTER_BLOCK_BODY_COMMAND,
      enterBlockBodyAndSuggest
    )
  );

  for (const key of ["enter", "tab"] as const) {
    extensionContext.subscriptions.push(
      commands.registerCommand(
        `${SETTINGS_SECTION}.finishBlockHeader.${key}`,
        () => finishBlockHeader(key)
      )
    );
  }

  extensionContext.subscriptions.push(
    workspace.onDidChangeConfiguration((event) => {
      if (!(event.affectsConfiguration(SETTINGS_SECTION) && client)) {
        return;
      }
      void syncServerSettings(client);
    })
  );

  extensionContext.subscriptions.push(
    workspace.onDidOpenTextDocument((document) => {
      void maybePromptVersionForDocument(document);
    })
  );

  extensionContext.subscriptions.push(
    window.onDidChangeActiveTextEditor(() => {
      updateVersionStatusBar();
    })
  );

  await startClient(extensionContext);

  const active = window.activeTextEditor?.document;
  if (active) {
    void maybePromptVersionForDocument(active);
  }
  updateVersionStatusBar();
}

export async function deactivate(): Promise<void> {
  if (!client) {
    return;
  }
  await client.stop();
  client = undefined;
}
