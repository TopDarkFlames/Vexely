// Teste de segurança básica e regressão da build 1. Sem dependências: node tests/seguranca-regressao.mjs
import assert from 'node:assert/strict'
import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const sh = (cmd) => execSync(cmd, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
const read = (p) => readFileSync(join(root, p), 'utf8')

let falhas = 0
function teste(nome, fn) {
  try {
    fn()
    console.log(`PASSOU  ${nome}`)
  } catch (e) {
    falhas++
    console.log(`FALHOU  ${nome}\n        ${String(e.message).split('\n').slice(0, 4).join('\n        ')}`)
  }
}

// --- Segurança ---
teste('.gitignore cobre .env e .env.*, exceto .env.example', () => {
  const gi = read('.gitignore')
  assert.match(gi, /^\.env$/m)
  assert.match(gi, /^\.env\.\*$/m)
  assert.match(gi, /^!\.env\.example$/m)
})

teste('nenhum arquivo .env ou chave/credencial rastreado pelo git', () => {
  const arquivos = sh('git ls-files').split('\n')
  const suspeitos = arquivos.filter((f) => /(^|\/)\.env(\.|$)|\.(pem|p12|key|pfx)$|credential|secret/i.test(f))
  assert.deepEqual(suspeitos, [])
})

teste('nenhum padrão de segredo em arquivos rastreados', () => {
  const padroes = [
    /AKIA[0-9A-Z]{16}/,
    /ghp_[A-Za-z0-9]{36}/,
    /sk-[A-Za-z0-9]{32,}/,
    /-----BEGIN [A-Z ]*PRIVATE KEY-----/
  ]
  const arquivos = sh('git ls-files').split('\n').filter((f) => f && !f.endsWith('package-lock.json'))
  const achados = []
  for (const f of arquivos) {
    let txt
    try { txt = read(f) } catch { continue }
    for (const p of padroes) if (p.test(txt)) achados.push(`${f} (${p})`)
  }
  assert.deepEqual(achados, [])
})

teste('BrowserWindow mantém contextIsolation true e nodeIntegration ausente/false', () => {
  const main = read('src/main/index.ts')
  assert.match(main, /contextIsolation:\s*true/)
  assert.doesNotMatch(main, /nodeIntegration:\s*true/)
})

// Build 2: o sandbox virou obrigatório (o teste de execução real é tests/electron-sandbox.mjs).
teste('BrowserWindow com sandbox true', () => {
  const main = read('src/main/index.ts')
  assert.match(main, /sandbox:\s*true/)
  assert.doesNotMatch(main, /sandbox:\s*false/)
})

teste('preload expõe só a API vexely (sem ipcRenderer/require cru)', () => {
  const pre = read('src/preload/index.ts')
  assert.match(pre, /contextBridge\.exposeInMainWorld\('vexely'/)
  assert.doesNotMatch(pre, /exposeInMainWorld\('(ipcRenderer|require|process)'/)
  assert.doesNotMatch(pre, /window\.(require|ipcRenderer)/)
})

// --- Regressão ---
// Build 2 mexe em src/main (sandbox e handlers); src/shared continua igual ao main.
teste('src/shared idêntico ao main (git diff vazio)', () => {
  assert.equal(sh('git diff main -- src/shared'), '', 'houve mudança em src/shared')
})

teste('shell fixo pelo main e cwd validado por safeCwd (renderer não escolhe)', () => {
  const main = read('src/main/index.ts')
  assert.match(main, /pty\.spawn\(defaultShell\(\), \[\],/)
  // Do opts só saem nodeId, cols, rows e cwd; shell e args nunca são lidos.
  assert.match(main, /const \{ nodeId, cols, rows, cwd \} = opts as Partial<PtySpawnOptions>/)
  assert.match(main, /cwd: safeCwd\(cwd\)/)
  assert.doesNotMatch(main, /opts\.(shell|args)|\b(shell|args)\b[^\n]*= opts/)
  assert.doesNotMatch(read('src/shared/ipc.ts'), /^\s*(shell|args)\??:/m)
})

teste('corpo do safeCwd não regrediu (absoluto, realpath, diretório, dentro do home)', () => {
  const main = read('src/main/index.ts')
  const corpo = (main.match(/function safeCwd\(cwd: unknown\): string \{[\s\S]*?\n\}/) ?? [])[0]
  assert.ok(corpo, 'safeCwd não encontrado')
  assert.match(corpo, /const home = os\.homedir\(\)/)
  assert.match(corpo, /typeof cwd !== 'string' \|\| !isAbsolute\(cwd\)\) return home/)
  assert.match(corpo, /const real = realpathSync\(cwd\)/)
  assert.match(corpo, /if \(!statSync\(real\)\.isDirectory\(\)\) return home/)
  assert.match(corpo, /const rel = relative\(realpathSync\(home\), real\)/)
  assert.match(corpo, /rel === '' \|\| \(!rel\.startsWith\('\.\.'\) && !isAbsolute\(rel\)\) \? real : home/)
  assert.match(corpo, /catch \{\s*return home/)
})

teste('webPreferences sem webSecurity: false nem nodeIntegration: true', () => {
  const main = read('src/main/index.ts')
  assert.doesNotMatch(main, /webSecurity:\s*false/)
  assert.doesNotMatch(main, /nodeIntegration:\s*true/)
})

teste('IPC valida nodeId, cols, rows e data em tempo de execução, com try/catch no node-pty', () => {
  const main = read('src/main/index.ts')
  // Validadores
  assert.match(main, /const isNodeId = \(v: unknown\): v is string =>\s*typeof v === 'string' && v\.length > 0 && v\.length <= \d+ && !v\.includes\('\\0'\)/)
  assert.match(main, /const isDim = \(v: unknown\): v is number => Number\.isInteger\(v\) && \(v as number\) >= 1 && \(v as number\) <= MAX_DIM/)
  assert.match(main, /const MAX_DIM = \d+/)
  // spawn: opts precisa ser objeto e passar nos três validadores antes de qualquer coisa.
  const spawn = main.slice(main.indexOf('ipcMain.handle(IPC.ptySpawn'), main.indexOf('ipcMain.on(IPC.ptyWrite'))
  assert.match(spawn, /if \(typeof opts !== 'object' \|\| opts === null\) return/)
  assert.match(spawn, /if \(!isNodeId\(nodeId\) \|\| !isDim\(cols\) \|\| !isDim\(rows\)\) return/)
  assert.ok(spawn.indexOf('!isNodeId(nodeId)') < spawn.indexOf('pty.spawn('), 'validação depois do spawn')
  assert.match(spawn, /try \{[\s\S]*pty\.spawn\(defaultShell\(\)[\s\S]*\} catch/)
  // write, resize e kill: validam e protegem a chamada ao node-pty.
  const handler = (canal) => {
    const i = main.indexOf(`ipcMain.on(IPC.${canal}`)
    return main.slice(i, main.indexOf('\n})', i))
  }
  const write = handler('ptyWrite')
  assert.match(write, /if \(typeof data !== 'string'\) return/)
  assert.match(write, /try \{\s*owned\(e\.sender, nodeId\)\?\.write\(data\)\s*\} catch/)
  const resize = handler('ptyResize')
  assert.match(resize, /if \(!isDim\(cols\) \|\| !isDim\(rows\)\) return/)
  assert.match(resize, /try \{\s*owned\(e\.sender, nodeId\)\?\.resize\(cols, rows\)\s*\} catch/)
  assert.match(handler('ptyKill'), /try \{\s*owned\(e\.sender, nodeId\)\?\.kill\(\)\s*\} catch/)
  // owned() valida o nodeId e só devolve o pty do mesmo webContents.
  assert.match(main, /const owned = [\s\S]*?if \(!isNodeId\(nodeId\)\) return undefined[\s\S]*?entry\?\.owner === sender/)
})

teste('respawn e limpeza por sender: pty antigo calado e ptys mortos em reload/crash/destroyed', () => {
  const main = read('src/main/index.ts')
  assert.match(main, /const live = \(\): boolean => ptys\.get\(nodeId\)\?\.p === p/)
  assert.match(main, /p\.onData\(\(data\) => \{\s*if \(live\(\) &&/)
  assert.match(main, /p\.onExit\(\(\{ exitCode \}\) => \{\s*if \(!live\(\)\) return/)
  for (const ev of ['destroyed', 'render-process-gone', 'did-start-navigation'])
    assert.match(main, new RegExp(`sender\\.on\\('${ev}'`), `sem limpeza em ${ev}`)
  assert.match(main, /details\.isMainFrame && !details\.isSameDocument\) killAllOf\(sender\)/)
})

teste('handlers do pty registrados uma vez, fora do createWindow, respondendo a e.sender', () => {
  const main = read('src/main/index.ts')
  const cw = main.indexOf('function createWindow')
  for (const h of ['ipcMain.handle(IPC.ptySpawn', 'ipcMain.on(IPC.ptyWrite', 'ipcMain.on(IPC.ptyResize', 'ipcMain.on(IPC.ptyKill']) {
    const i = main.indexOf(h)
    assert.ok(i !== -1 && i < cw, `${h} ausente ou dentro do createWindow`)
    assert.equal(main.indexOf(h, i + 1), -1, `${h} registrado mais de uma vez`)
  }
  assert.match(main, /sender\.send\(IPC\.ptyData/)
  assert.doesNotMatch(main, /win\.webContents\.send/)
})

teste('npm run typecheck termina com código 0', () => {
  sh('npm run typecheck')
})

teste('npm run build termina com código 0', () => {
  sh('npm run build')
})

teste('contrato IPC preservado (canais pty:*)', () => {
  const ipc = read('src/shared/ipc.ts')
  for (const canal of ["'pty:spawn'", "'pty:write'", "'pty:resize'", "'pty:kill'", "'pty:data'", "'pty:exit'"]) {
    assert.ok(ipc.includes(canal), `canal ausente: ${canal}`)
  }
})

console.log(falhas === 0 ? '\nTudo ok.' : `\n${falhas} teste(s) falharam.`)
process.exit(falhas === 0 ? 0 : 1)
