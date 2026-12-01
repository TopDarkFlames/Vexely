// Sandbox do renderer (build 2): roda SEM --no-sandbox e confirma que o app continua funcionando.
// Rode com: npm run build && node tests/electron-sandbox.mjs  (exige DISPLAY e Playwright, ver PLAYWRIGHT_DIR)
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { readFileSync, readlinkSync } from 'node:fs'
import path from 'node:path'

const PW = process.env.PLAYWRIGHT_DIR ?? '/tmp/claude-1000/-home-nero/31470d5d-7e31-42f8-b870-9ab204a67ae1/scratchpad/pw'
const require = createRequire(path.join(PW, 'package.json'))
const { _electron: electron } = require('playwright')

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const electronBin = path.join(root, 'node_modules', 'electron', 'dist', 'electron')

const results = []
const check = (name, ok, detail = '') => {
  results.push({ name, ok })
  console.log(`${ok ? 'PASSOU' : 'FALHOU'}: ${name}${detail ? ' — ' + detail : ''}`)
}

// Com sandbox o preload só pode usar require('electron'): o ../shared/ipc tem que estar embutido.
const preload = readFileSync(path.join(root, 'out', 'preload', 'index.js'), 'utf8')
const requires = [...preload.matchAll(/require\(["']([^"']+)["']\)/g)].map((m) => m[1])
check('preload do build só faz require("electron")', requires.length > 0 && requires.every((r) => r === 'electron'), requires.join(', '))
check('canais do IPC embutidos no preload', preload.includes('"pty:spawn"'))

const app = await electron.launch({
  executablePath: electronBin,
  args: [path.join(root, 'out', 'main', 'index.js')], // sem --no-sandbox, de propósito
  // Sem isto o Playwright põe --no-sandbox sozinho (playwright-core/lib/server/electron/electron.js).
  chromiumSandbox: true,
  cwd: root,
  // O shell é escolhido pelo main a partir do $SHELL dele; /bin/sh evita o assistente do p10k do usuário.
  env: { ...process.env, SHELL: '/bin/sh' },
  timeout: 60000
})

// Diagnóstico: se o Electron sair ou registrar erro fatal durante o teste, aparece no relatório.
app.process().on('exit', (code, signal) => console.log(`[electron saiu: code=${code} signal=${signal}]`))
app.process().stderr?.on('data', (d) => {
  const t = String(d)
  if (/FATAL|Uncaught|Error/.test(t) && !/GetVSyncParameters/.test(t)) console.log('[stderr] ' + t.trim().slice(0, 300))
})

try {
  const win = await app.firstWindow()
  await win.waitForSelector('.react-flow', { timeout: 30000 })

  const prefs = await app.evaluate(({ BrowserWindow }) => {
    const wc = BrowserWindow.getAllWindows()[0].webContents
    const p = wc.getLastWebPreferences()
    return { sandbox: p.sandbox, contextIsolation: p.contextIsolation, nodeIntegration: p.nodeIntegration, pid: wc.getOSProcessId() }
  })
  check('webPreferences: sandbox true', prefs.sandbox === true)
  check('webPreferences: contextIsolation true e nodeIntegration false', prefs.contextIsolation === true && !prefs.nodeIntegration)

  // No Linux, o sandbox do Chromium põe o renderer num user namespace próprio.
  const ns = (pid) => readlinkSync(`/proc/${pid}/ns/user`)
  const mine = ns(process.pid)
  const renderer = ns(prefs.pid)
  check('renderer isolado pelo sandbox do SO (user namespace diferente)', renderer !== mine, `${mine} vs ${renderer}`)

  const api = await win.evaluate(() => ({
    vexely: typeof window.vexely,
    pty: Object.keys(window.vexely?.pty ?? {}).sort().join(','),
    require: typeof window.require,
    process: typeof window.process
  }))
  check('window.vexely existe com a API do pty', api.vexely === 'object' && api.pty === 'kill,onData,onExit,resize,spawn,write', api.pty)
  check('renderer sem require nem process', api.require === 'undefined' && api.process === 'undefined')

  const saida = await win.evaluate(
    () =>
      new Promise((resolve) => {
        const id = 'sandbox-teste'
        let buf = ''
        const off = window.vexely.pty.onData((e) => {
          if (e.nodeId !== id) return
          buf += e.data
          if (buf.includes('vexely-5')) done()
        })
        const timer = setTimeout(() => done(), 15000)
        function done() {
          clearTimeout(timer)
          off()
          window.vexely.pty.kill(id)
          resolve(buf)
        }
        window.vexely.pty.spawn({ nodeId: id, cols: 80, rows: 24 }).then(() => window.vexely.pty.write(id, 'echo vexely-$((2+3))\r'))
      })
  )
  check('pty abre e devolve saída pelo IPC com sandbox', saida.includes('vexely-5'), JSON.stringify(saida.slice(-80)))

  // Ajudantes no renderer: coleta saída e encerramentos, abre um pty e descobre o PID do shell.
  const instalar = () =>
    win.evaluate(() => {
      window.__out = {}
      window.__exits = []
      window.vexely.pty.onData((e) => (window.__out[e.nodeId] = (window.__out[e.nodeId] ?? '') + e.data))
      window.vexely.pty.onExit((e) => window.__exits.push(e.nodeId))
    })
  const esperar = (id, texto, ms = 10000) =>
    win
      .waitForFunction(([i, t]) => (window.__out[i] ?? '').includes(t), [id, texto], { timeout: ms })
      .then(() => true, () => false)
  const abrirComPid = async (id) => {
    await win.evaluate((i) => window.vexely.pty.spawn({ nodeId: i, cols: 80, rows: 24 }), id)
    await win.evaluate((i) => window.vexely.pty.write(i, 'echo PID=$$\r'), id)
    await esperar(id, 'PID=')
    await win.waitForTimeout(200)
    const out = await win.evaluate((i) => window.__out[i], id)
    return Number((out.match(/PID=(\d+)/) ?? [])[1])
  }
  // Morto = não existe mais ou ficou zumbi.
  const vivo = (pid) => {
    try {
      return !/\) Z /.test(readFileSync(`/proc/${pid}/stat`, 'utf8'))
    } catch {
      return false
    }
  }
  const esperarMorrer = async (pids, ms = 5000) => {
    const fim = Date.now() + ms
    while (Date.now() < fim && pids.some(vivo)) await new Promise((r) => setTimeout(r, 100))
    return pids.filter(vivo)
  }

  // Item 1: entrada inválida do renderer é ignorada e não derruba o main.
  await instalar()
  const pidVal = await abrirComPid('val')
  check('pty de controle abre (PID do shell lido)', pidVal > 0, `${pidVal}`)
  const spawnsRuins = await win.evaluate(async () => {
    const ruins = [
      null,
      'texto',
      { nodeId: '', cols: 80, rows: 24 },
      { nodeId: 'a\0b', cols: 80, rows: 24 },
      { nodeId: 'x'.repeat(500), cols: 80, rows: 24 },
      { nodeId: 'ruim-cols0', cols: 0, rows: 24 },
      { nodeId: 'ruim-neg', cols: -1, rows: 24 },
      { nodeId: 'ruim-grande', cols: 100000, rows: 24 },
      { nodeId: 'ruim-frac', cols: 80.5, rows: 24 },
      { nodeId: 'ruim-nan', cols: NaN, rows: 24 },
      { nodeId: 123, cols: 80, rows: 24 }
    ]
    const r = []
    for (const o of ruins) r.push(await window.vexely.pty.spawn(o).then(() => 'ok', (e) => 'erro: ' + e.message))
    return r
  })
  await win.waitForTimeout(1000)
  const idsComSaida = await win.evaluate(() => Object.keys(window.__out).filter((k) => k !== 'val'))
  check('spawn inválido é ignorado sem erro', spawnsRuins.every((r) => r === 'ok'), spawnsRuins.join(', '))
  check('spawn inválido não abre pty', idsComSaida.length === 0, idsComSaida.join(','))
  await win.evaluate(() => {
    const p = window.vexely.pty
    p.resize('val', 0, 0)
    p.resize('val', -1, 24)
    p.resize('val', NaN, Infinity)
    p.resize('val', 'a', 'b')
    p.resize('val', 100000, 24)
    p.write('val', 123)
    p.write('val', null)
    p.write('val', {})
    p.write('nao-existe', 'x')
    p.write(null, 'x')
    p.kill(123)
    p.kill(null)
    p.resize('val', 100, 30) // válido, depois dos ruins
  })
  const mainVivo = await app.evaluate(() => 'vivo').catch(() => 'morto')
  check('main continua vivo depois de resize/write/kill inválidos', mainVivo === 'vivo')
  await win.evaluate(() => window.vexely.pty.write('val', 'echo vexely-$((3+4))\r'))
  check('o pty segue respondendo depois das entradas inválidas', await esperar('val', 'vexely-7'))
  const tamanho = await win.evaluate(() => {
    window.vexely.pty.write('val', 'stty size\r')
  }).then(() => esperar('val', '30 100'))
  check('resize válido depois dos inválidos funciona (stty size = 30 100)', tamanho)

  // Item 2: respawn do mesmo nodeId; o pty antigo não manda exit nem saída para o novo.
  await win.evaluate(async () => {
    await window.vexely.pty.spawn({ nodeId: 'resp', cols: 80, rows: 24 })
    await window.vexely.pty.spawn({ nodeId: 'resp', cols: 80, rows: 24 })
  })
  await win.waitForTimeout(1500)
  const exitsResp = await win.evaluate(() => window.__exits.filter((i) => i === 'resp').length)
  check('respawn: o exit do pty antigo não chega ao renderer', exitsResp === 0, `${exitsResp} exit(s)`)
  await win.evaluate(() => window.vexely.pty.write('resp', 'echo vexely-$((4+5))\r'))
  check('respawn: o pty novo responde', await esperar('resp', 'vexely-9'))

  // Item 3a: reload da página mata os ptys daquele renderer.
  const pidR1 = await abrirComPid('r1')
  const pidR2 = await abrirComPid('r2')
  const pidResp = await (async () => {
    await win.evaluate(() => window.vexely.pty.write('resp', 'echo PID=$$\r'))
    await esperar('resp', 'PID=')
    await win.waitForTimeout(200)
    return Number(((await win.evaluate(() => window.__out.resp)).match(/PID=(\d+)/) ?? [])[1])
  })()
  const antes = [pidVal, pidR1, pidR2, pidResp]
  check('antes do reload, os shells estão vivos', antes.every((p) => p > 0 && vivo(p)), `${antes}`)
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.reload())
  await win.waitForSelector('.react-flow', { timeout: 30000 })
  const sobraReload = await esperarMorrer(antes)
  check('reload mata os ptys antigos', sobraReload.length === 0, `vivos: ${sobraReload}`)

  // Item 3b: crash do renderer também mata.
  await instalar()
  const pidC = await abrirComPid('c1')
  check('pty abre depois do reload', pidC > 0 && vivo(pidC), `${pidC}`)
  // Crash real: SIGKILL no processo do renderer (forcefullyCrashRenderer é instável com o Playwright).
  const rendererPid = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.getOSProcessId())
  process.kill(rendererPid, 'SIGKILL')
  const sobraCrash = await esperarMorrer([pidC])
  check('crash do renderer mata os ptys dele', sobraCrash.length === 0, `vivos: ${sobraCrash}`)
  // Depois do crash o Playwright pode recusar evaluate; o que importa é o processo do main.
  await new Promise((r) => setTimeout(r, 1000))
  const mainPid = app.process().pid
  check('main continua vivo depois do crash', vivo(mainPid) && app.process().exitCode === null, `pid ${mainPid}`)
} catch (err) {
  check('execução do teste sem exceção', false, String(err?.message ?? err))
} finally {
  await app.close()
}

const failed = results.filter((r) => !r.ok).length
console.log(`\n${results.length - failed}/${results.length} passaram.`)
process.exit(failed ? 1 : 0)
