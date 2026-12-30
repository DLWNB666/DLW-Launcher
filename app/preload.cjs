const { contextBridge, ipcRenderer: rawIpcRenderer, webUtils } = require('electron')

// Electron 的 ipcRenderer.invoke 失败时会给 message 加上
// "Error invoking remote method 'kernel:xxx': Error: ..." 前缀，这里统一剥掉，
// 让界面只显示业务错误，不再把内部 IPC 名称暴露给用户。
async function invoke(channel, ...args) {
  try {
    return await rawIpcRenderer.invoke(channel, ...args)
  } catch (err) {
    const raw = String(err?.message ?? err ?? '')
    let clean = raw
    for (let i = 0; i < 4; i++) {
      const next = clean.replace(/^Error invoking remote method '[^']+':\s*/i, '').replace(/^Error:\s*/i, '')
      if (next === clean) break
      clean = next
    }
    const e = new Error(clean || '操作失败')
    if (err && typeof err === 'object') {
      if (err.code) e.code = err.code
      if (err.stack) e.stack = String(err.stack).split(raw).join(clean)
    }
    throw e
  }
}

const ipcRenderer = new Proxy(rawIpcRenderer, {
  get(target, prop) {
    if (prop === 'invoke') return invoke
    const v = target[prop]
    return typeof v === 'function' ? v.bind(target) : v
  },
})

contextBridge.exposeInMainWorld('dlw', {
  // 拖入文件 → 磁盘真实路径（Electron 32+ 必须经 webUtils）
  pathForFile: (file) => {
    try { return webUtils.getPathForFile(file) || '' } catch { return '' }
  },
  window: (op) => ipcRenderer.invoke('dlw:window', op),
  commands: () => ipcRenderer.invoke('dlw:commands'),
  runCommand: (id) => ipcRenderer.invoke('dlw:run-command', id),
  kernel: {
    state: () => ipcRenderer.invoke('kernel:state'),
    pollState: () => ipcRenderer.invoke('kernel:poll-state'),
    javaList: (force) => ipcRenderer.invoke('kernel:java-list', force),
    javaEnsure: () => ipcRenderer.invoke('kernel:java-ensure'),
    javaStatus: () => ipcRenderer.invoke('kernel:java-status'),
    javaInstallMissing: (taskToken) => ipcRenderer.invoke('kernel:java-install-missing', taskToken),
    javaBind: (versionId, javaPath) => ipcRenderer.invoke('kernel:java-bind', versionId, javaPath),
    javaUnbind: (versionId) => ipcRenderer.invoke('kernel:java-unbind', versionId),
    javaAdd: () => ipcRenderer.invoke('kernel:java-add'),
    javaRemove: (javaPath) => ipcRenderer.invoke('kernel:java-remove', javaPath),
    install: (versionId, taskToken) => ipcRenderer.invoke('kernel:install', versionId, taskToken),
    installCancel: (taskToken) => ipcRenderer.invoke('kernel:install-cancel', taskToken),
    loaderVersions: (mcVersion, loader) => ipcRenderer.invoke('kernel:loader-versions', mcVersion, loader),
    loaderInstall: (payload, taskToken) => ipcRenderer.invoke('kernel:loader-install', payload, taskToken),
    uninstall: (versionId) => ipcRenderer.invoke('kernel:uninstall', versionId),
    versionUsage: (versionId) => ipcRenderer.invoke('kernel:version-usage', versionId),
    launch: (versionId, opts) => ipcRenderer.invoke('kernel:launch', versionId, opts ?? {}),
    preflight: (versionId) => ipcRenderer.invoke('kernel:preflight', versionId),
    repairVersionFiles: (versionId, taskToken) => ipcRenderer.invoke('kernel:repair-version-files', versionId, taskToken),
    repairMemory: (versionId, opts) => ipcRenderer.invoke('kernel:repair-memory', versionId, opts ?? {}),
    repairJava: (versionId, opts, taskToken) => ipcRenderer.invoke('kernel:repair-java', versionId, opts ?? {}, taskToken),
    repairUndo: (txId) => ipcRenderer.invoke('kernel:repair-undo', txId),
    analyzeCrash: (versionId) => ipcRenderer.invoke('kernel:analyze-crash', versionId),
    stop: () => ipcRenderer.invoke('kernel:stop'),
    setCurrentVersion: (versionId) => ipcRenderer.invoke('kernel:set-current-version', versionId),
    config: (patch) => ipcRenderer.invoke('kernel:config', patch),
    instanceMigrate: (versionId) => ipcRenderer.invoke('kernel:instance-migrate', versionId),
    accountAdd: (name) => ipcRenderer.invoke('kernel:account-add', name),
    accountRemove: (id) => ipcRenderer.invoke('kernel:account-remove', id),
    accountSelect: (id) => ipcRenderer.invoke('kernel:account-select', id),
    msLoginStart: () => ipcRenderer.invoke('kernel:ms-login-start'),
    msLoginCheckNow: () => ipcRenderer.invoke('kernel:ms-login-check-now'),
    msLoginStatus: () => ipcRenderer.invoke('kernel:ms-login-status'),
    msLoginCancel: () => ipcRenderer.invoke('kernel:ms-login-cancel'),
    yggdrasilResolve: (server) => ipcRenderer.invoke('kernel:yggdrasil-resolve', server),
    yggdrasilLogin: (payload) => ipcRenderer.invoke('kernel:yggdrasil-login', payload ?? {}),
    yggdrasilChoose: (payload) => ipcRenderer.invoke('kernel:yggdrasil-choose', payload ?? {}),
    yggdrasilCancel: (loginId) => ipcRenderer.invoke('kernel:yggdrasil-cancel', loginId),
    avatarSync: (force) => ipcRenderer.invoke('kernel:avatar-sync', !!force),
    avatarMode: (id, mode) => ipcRenderer.invoke('kernel:avatar-mode', id, mode),
    avatarImport: (id) => ipcRenderer.invoke('kernel:avatar-import', id),
    serverAdd: (addr) => ipcRenderer.invoke('kernel:server-add', addr),
    serverRemove: (id) => ipcRenderer.invoke('kernel:server-remove', id),
    serverPings: (mcVersion, opts) => ipcRenderer.invoke('kernel:server-pings', mcVersion, opts ?? {}),
    serverPing: (addr, opts) => ipcRenderer.invoke('kernel:server-ping', addr, opts ?? {}),
    skinImport: () => ipcRenderer.invoke('kernel:skin-import'),
    skinReset: () => ipcRenderer.invoke('kernel:skin-reset'),
    presetSkinAdd: () => ipcRenderer.invoke('kernel:preset-skin-add'),
    presetSkinExport: () => ipcRenderer.invoke('kernel:preset-skin-export'),
    presetSkinApply: (id) => ipcRenderer.invoke('kernel:preset-skin-apply', id),
    presetSkinDelete: (id) => ipcRenderer.invoke('kernel:preset-skin-delete', id),
    skinPremium: (name) => ipcRenderer.invoke('kernel:skin-premium', name),
    appearanceRefresh: () => ipcRenderer.invoke('kernel:appearance-refresh'),
    capeApply: (capeId) => ipcRenderer.invoke('kernel:cape-apply', capeId),
    skinUpload: (variant) => ipcRenderer.invoke('kernel:skin-upload', variant),
    toggleMod: (file) => ipcRenderer.invoke('kernel:mods-toggle', file),
    assetToggle: (kind, file) => ipcRenderer.invoke('kernel:asset-toggle', kind, file),
    assetDelete: (kind, file) => ipcRenderer.invoke('kernel:asset-delete', kind, file),
    assetBatch: (kind, files, action) => ipcRenderer.invoke('kernel:asset-batch', kind, files, action),
    favoriteToggle: (kind, key) => ipcRenderer.invoke('kernel:favorite-toggle', kind, key),
    setTags: (kind, key, tags) => ipcRenderer.invoke('kernel:tags-set', kind, key, tags),
    gameTune: (opts) => ipcRenderer.invoke('kernel:game-tune', opts ?? {}),
    themeExport: () => ipcRenderer.invoke('kernel:theme-export'),
    themeImport: () => ipcRenderer.invoke('kernel:theme-import'),
    rootsInfo: () => ipcRenderer.invoke('kernel:roots-info'),
    rootAdd: () => ipcRenderer.invoke('kernel:root-add'),
    rootRemove: (id) => ipcRenderer.invoke('kernel:root-remove', id),
    rootSwitch: (id) => ipcRenderer.invoke('kernel:root-switch', id),
    updateProjects: (projectIds, versionId, opts, taskToken) => ipcRenderer.invoke('kernel:update-projects', projectIds, versionId, opts ?? {}, taskToken),
    assetImport: (kind) => ipcRenderer.invoke('kernel:asset-import', kind),
    assetImportPaths: (kind, paths, opts) => ipcRenderer.invoke('kernel:asset-import-paths', kind, paths, opts ?? {}),
    dropClassify: (paths) => ipcRenderer.invoke('kernel:drop-classify', paths),
    assetOpen: (kind) => ipcRenderer.invoke('kernel:asset-open', kind),
    mrSearch: (opts) => ipcRenderer.invoke('kernel:mr-search', opts ?? {}),
    mrProject: (projectId) => ipcRenderer.invoke('kernel:mr-project', projectId),
    mrVersions: (projectId, opts) => ipcRenderer.invoke('kernel:mr-versions', projectId, opts ?? {}),
    mrInstall: (payload, taskToken) => ipcRenderer.invoke('kernel:mr-install', payload, taskToken),
    mrPreview: (payload) => ipcRenderer.invoke('kernel:mr-preview', payload),
    mrInstalled: (instanceId) => ipcRenderer.invoke('kernel:mr-installed', instanceId),
    recConfig: () => ipcRenderer.invoke('kernel:recommended-config'),
    recForLoader: (loader) => ipcRenderer.invoke('kernel:recommended-for-loader', loader),
    recCompatCheck: (payload) => ipcRenderer.invoke('kernel:recommended-compat-check', payload ?? {}),
    recInstall: (payload, taskToken) => ipcRenderer.invoke('kernel:recommended-install', payload, taskToken),
    presetsConfig: (opts) => ipcRenderer.invoke('kernel:presets-config', opts ?? {}),
    presetCompat: (payload) => ipcRenderer.invoke('kernel:preset-compat', payload ?? {}),
    presetInstall: (payload, taskToken) => ipcRenderer.invoke('kernel:preset-install', payload, taskToken),
    recommendProfile: () => ipcRenderer.invoke('kernel:recommend-profile'),
    sysStats: () => ipcRenderer.invoke('kernel:sys-stats'),
    appUpdateInfo: () => ipcRenderer.invoke('kernel:app-update-info'),
    appUpdateValidateUrl: (url) => ipcRenderer.invoke('kernel:app-update-validate-url', url ?? ''),
    appUpdateCheck: (opts) => ipcRenderer.invoke('kernel:app-update-check', opts ?? {}),
    appUpdateDownload: (info) => ipcRenderer.invoke('kernel:app-update-download', info ?? {}),
    appUpdateApply: (info) => ipcRenderer.invoke('kernel:app-update-apply', info ?? {}),
    checkUpdates: (versionId) => ipcRenderer.invoke('kernel:check-updates', versionId),
    updateProject: (projectId, opts, taskToken) => ipcRenderer.invoke('kernel:update-project', projectId, opts ?? {}, taskToken),
    updateAll: (versionId, opts, taskToken) => ipcRenderer.invoke('kernel:update-all', versionId, opts ?? {}, taskToken),
    modpackImport: (taskToken) => ipcRenderer.invoke('kernel:modpack-import', taskToken),
    modpackImportFile: (filePath, taskToken) => ipcRenderer.invoke('kernel:modpack-import-file', filePath, taskToken),
    modpackApply: (name, versionId) => ipcRenderer.invoke('kernel:modpack-apply', name, versionId ?? ''),
    resourceProviders: () => ipcRenderer.invoke('kernel:resource-providers'),
    curseforgeConfig: (opts) => ipcRenderer.invoke('kernel:curseforge-config', opts ?? {}),
    curseforgeSearch: (opts) => ipcRenderer.invoke('kernel:curseforge-search', opts ?? {}),
    curseforgeInstall: (payload, taskToken) => ipcRenderer.invoke('kernel:curseforge-install', payload ?? {}, taskToken),
    modpackDelete: (name) => ipcRenderer.invoke('kernel:modpack-delete', name),
    modpackOpen: (name) => ipcRenderer.invoke('kernel:modpack-open', name),
    instanceExport: (versionId) => ipcRenderer.invoke('kernel:instance-export', versionId),
    duplicateVersion: (versionId, newId) => ipcRenderer.invoke('kernel:duplicate-version', versionId, newId),
    renameVersion: (versionId, newId) => ipcRenderer.invoke('kernel:rename-version', versionId, newId),
    backupSave: (world, versionId) => ipcRenderer.invoke('kernel:save-backup', world, versionId),
    backupAllSaves: (versionId) => ipcRenderer.invoke('kernel:save-auto-backup', versionId),
    restoreSaveBackup: (file, versionId) => ipcRenderer.invoke('kernel:save-restore', file, versionId),
    deleteSaveBackup: (file) => ipcRenderer.invoke('kernel:save-backup-delete', file),
    sessions: () => ipcRenderer.invoke('kernel:sessions-list'),
    screenshots: (versionId) => ipcRenderer.invoke('kernel:screenshots-list', versionId),
    screenshotDelete: (name, versionId) => ipcRenderer.invoke('kernel:screenshot-delete', name, versionId),
    screenshotsDeleteBatch: (names, versionId) => ipcRenderer.invoke('kernel:screenshots-delete-batch', names, versionId),
    screenshotOpen: (name, versionId) => ipcRenderer.invoke('kernel:screenshot-open', name, versionId),
    screenshotReveal: (name, versionId) => ipcRenderer.invoke('kernel:screenshot-reveal', name, versionId),
    screenshotCopy: (name, versionId) => ipcRenderer.invoke('kernel:screenshot-copy', name, versionId),
    clipboardWriteText: (text) => ipcRenderer.invoke('kernel:clipboard-write-text', text),
    tasks: () => ipcRenderer.invoke('kernel:tasks-list'),
    taskPause: (id) => ipcRenderer.invoke('kernel:task-pause', id),
    taskResume: (id) => ipcRenderer.invoke('kernel:task-resume', id),
    taskCancel: (id) => ipcRenderer.invoke('kernel:task-cancel', id),
    taskRetry: (id) => ipcRenderer.invoke('kernel:task-retry', id),
    taskClear: () => ipcRenderer.invoke('kernel:task-clear'),
    taskHasRestoredQueued: () => ipcRenderer.invoke('kernel:task-has-restored-queued'),
    taskRestoreDecision: (accept) => ipcRenderer.invoke('kernel:task-restore-decision', accept),
    scanLocalDrives: (drives) => ipcRenderer.invoke('kernel:local-drive-scan', drives),
    importLocalSelection: (scanId, worldIds) => ipcRenderer.invoke('kernel:local-drive-import', scanId, worldIds),
    cancelLocalDriveJob: () => ipcRenderer.invoke('kernel:local-drive-cancel'),
    saveOpen: (world) => ipcRenderer.invoke('kernel:save-open', world),
    snapshots: (versionId) => ipcRenderer.invoke('kernel:snapshot-list', versionId),
    createSnapshot: (versionId, opts) => ipcRenderer.invoke('kernel:snapshot-create', versionId, opts ?? {}),
    restoreSnapshot: (versionId, id) => ipcRenderer.invoke('kernel:snapshot-restore', versionId, id),
    deleteSnapshot: (versionId, id) => ipcRenderer.invoke('kernel:snapshot-delete', versionId, id),
    modScan: (versionId) => ipcRenderer.invoke('kernel:mod-scan', versionId),
    logs: () => ipcRenderer.invoke('kernel:logs'),
    logSources: () => ipcRenderer.invoke('kernel:log-sources'),
    logClear: (opts) => ipcRenderer.invoke('kernel:log-clear', opts ?? {}),
    logRead: (key) => ipcRenderer.invoke('kernel:log-read', key),
    supportBundle: (opts) => ipcRenderer.invoke('kernel:support-bundle', opts ?? {}),
    reveal: (filePath) => ipcRenderer.invoke('kernel:reveal', filePath),
    bgImport: (kind) => ipcRenderer.invoke('kernel:bg-import', kind),
    bgPoster: (videoName, dataUrl) => ipcRenderer.invoke('kernel:bg-poster', videoName, dataUrl),
    bgReset: () => ipcRenderer.invoke('kernel:bg-reset'),
    createShortcut: () => ipcRenderer.invoke('kernel:create-shortcut'),
    open: (kind) => ipcRenderer.invoke('kernel:open', kind),
    openExternal: (url) => ipcRenderer.invoke('kernel:open-external', url),
    remoteVersions: () => ipcRenderer.invoke('kernel:remote-versions'),
  },
  on: (channel, cb) => {
    const handler = (_e, payload) => cb(payload)
    ipcRenderer.on(channel, handler)
    return () => ipcRenderer.removeListener(channel, handler)
  },
})
