import { app, BrowserWindow, ipcMain, type WebContents } from 'electron'
import { isAbsolute, join, relative } from 'node:path'
import { realpathSync, statSync } from 'node:fs'
import os from 'node:os'
import * as pty from 'node-pty'
import { IPC, type PtySpawnOptions } from '../shared/ipc'
import { flushBoard, loadBoard, saveBoard } from './boardStore'

// shortcut: um pty por nó, sem envio em lotes; o PtyManager da tarefa 2 substitui isto.
const ptys = new Map<string, { p: pty.IPty; owner: WebContents }>()

function defaultShell(): string {
  if (process.platform === 'win32') return process.env.COMSPEC || 'powershell.exe'
  return process.env.SHELL || '/bin/bash'
}

// Aceita só um diretório existente dentro da pasta do usuário; qualquer outra coisa cai na pasta pessoal.
function safeCwd(cwd: unknown): string {
  const home = os.homedir()
  if (typeof cwd !== 'string' || !isAbsolute(cwd)) return home
  try {
    const real = realpathSync(cwd)
    if (!statSync(real).isDirectory()) return home
    const rel = relative(realpathSync(home), real)
    return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel)) ? real : home
  } catch {
    return home
  }
}

// O renderer é fronteira não confiável: tudo que chega pelo IPC é validado em tempo de execução,
// entrada inválida é ignorada e exceção do node-pty não sobe como uncaughtException.
const MAX_DIM = 1000
const isNodeId = (v: unknown): v is string =>
  typeof v === 'string' && v.length > 0 && v.length <= 200 && !v.includes('\0')
const isDim = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= MAX_DIM

// Só o webContents que criou o pty mexe nele.
const owned = (sender: WebContents, nodeId: unknown): pty.IPty | undefined => {
  if (!isNodeId(nodeId)) return undefined
  const entry = ptys.get(nodeId)
  return entry?.owner === sender ? entry.p : undefined
}

function killAllOf(owner: WebContents): void {
  for (const [id, entry] of ptys) {
    if (entry.owner !== owner) continue
    ptys.delete(id)
    try {
      entry.p.kill()
    } catch {
      // processo já morreu
    }
  }
}

// Reload, navegação, crash ou janela fechada: o React não roda o cleanup, então o main mata os ptys daquele renderer.
const watched = new WeakSet<WebContents>()
function watch(sender: WebContents): void {
  if (watched.has(sender)) return
  watched.add(sender)
  sender.on('destroyed', () => killAllOf(sender))
  sender.on('render-process-gone', () => killAllOf(sender))
  sender.on('did-start-navigation', (details) => {
    if (details.isMainFrame && !details.isSameDocument) killAllOf(sender)
  })
}

// Registrados uma única vez, fora do createWindow; a janela de destino é quem chamou (e.sender).
ipcMain.handle(IPC.ptySpawn, (e, opts: unknown) => {
  if (typeof opts !== 'object' || opts === null) return
  const { nodeId, cols, rows, cwd } = opts as Partial<PtySpawnOptions>
  if (!isNodeId(nodeId) || !isDim(cols) || !isDim(rows)) return
  const sender = e.sender
  watch(sender)
  const old = ptys.get(nodeId)
  // Outro renderer não pode derrubar o pty de um nodeId que não é dele.
  if (old && old.owner !== sender) return
  ptys.delete(nodeId)
  try {
    old?.p.kill()
  } catch {
    // processo já morreu
  }
  let p: pty.IPty
  try {
    // O renderer não escolhe o shell nem os argumentos: o main decide sozinho.
    p = pty.spawn(defaultShell(), [], {
      name: 'xterm-256color',
      cols,
      rows,
      cwd: safeCwd(cwd),
      env: { ...process.env, BOARD_NODE_ID: nodeId } as Record<string, string>
    })
  } catch (err) {
    // Vira rejeição do invoke no renderer, que mostra a mensagem no terminal.
    throw new Error(`não foi possível abrir o shell: ${(err as Error).message}`)
  }
  // Um pty antigo do mesmo nó (respawn) não fala mais com o renderer.
  const live = (): boolean => ptys.get(nodeId)?.p === p
  p.onData((data) => {
    if (live() && !sender.isDestroyed()) sender.send(IPC.ptyData, { nodeId, data })
  })
  p.onExit(({ exitCode }) => {
    if (!live()) return
    ptys.delete(nodeId)
    if (!sender.isDestroyed()) sender.send(IPC.ptyExit, { nodeId, exitCode })
  })
  ptys.set(nodeId, { p, owner: sender })
})
ipcMain.on(IPC.ptyWrite, (e, nodeId: unknown, data: unknown) => {
  if (typeof data !== 'string') return
  try {
    owned(e.sender, nodeId)?.write(data)
  } catch {
    // pty fechando; ignora
  }
})
ipcMain.on(IPC.ptyResize, (e, nodeId: unknown, cols: unknown, rows: unknown) => {
  if (!isDim(cols) || !isDim(rows)) return
  try {
    owned(e.sender, nodeId)?.resize(cols, rows)
  } catch {
    // pty fechando; ignora
  }
})
ipcMain.on(IPC.ptyKill, (e, nodeId: unknown) => {
  try {
    owned(e.sender, nodeId)?.kill()
  } catch {
    // processo já morreu
  }
})

ipcMain.handle(IPC.boardLoad, () => loadBoard())
ipcMain.on(IPC.boardSave, (_e, state: unknown) => saveBoard(state))

function createWindow(): void {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    backgroundColor: '#0f1115',
    webPreferences: {
      // Com sandbox, o preload só pode usar require('electron'); o ../shared/ipc vai embutido no bundle.
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: true
    }
  })

  if (process.env.ELECTRON_RENDERER_URL) win.loadURL(process.env.ELECTRON_RENDERER_URL)
  else win.loadFile(join(__dirname, '../renderer/index.html'))
}

app.whenReady().then(createWindow)

app.on('window-all-closed', () => {
  for (const { p } of ptys.values()) {
    try {
      p.kill()
    } catch {
      // processo já morreu
    }
  }
  ptys.clear()
  void flushBoard().then(() => app.quit())
})
