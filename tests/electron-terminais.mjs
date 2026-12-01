// Terminais no quadro (build 2): criar, digitar, WebGL só no focado, arrastar, fit view com nós,
// zoom da roda parando em 1 e fechar. Rode com: npm run build && node tests/electron-terminais.mjs
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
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

const app = await electron.launch({
  executablePath: electronBin,
  args: [path.join(root, 'out', 'main', 'index.js')],
  chromiumSandbox: true,
  cwd: root,
  // O main escolhe o shell pelo $SHELL dele; /bin/sh evita o assistente do p10k do usuário.
  env: { ...process.env, SHELL: '/bin/sh' },
  timeout: 60000
})

try {
  const win = await app.firstWindow()
  await win.waitForSelector('.react-flow', { timeout: 30000 })
  await win.setViewportSize({ width: 1280, height: 800 }).catch(() => {})

  // Guarda saída e encerramentos de todos os ptys, para conferir sem depender do renderizador.
  await win.evaluate(() => {
    window.__out = {}
    window.__exits = []
    window.vexely.pty.onData((e) => (window.__out[e.nodeId] = (window.__out[e.nodeId] ?? '') + e.data))
    window.vexely.pty.onExit((e) => window.__exits.push(e.nodeId))
  })

  const ids = () => win.$$eval('.react-flow__node', (els) => els.map((el) => el.dataset.id))
  const zoom = () =>
    win.$eval('.react-flow__viewport', (el) => Number((el.style.transform.match(/scale\(([^)]+)\)/) ?? [])[1]))
  const canvases = () =>
    win.$$eval('.react-flow__node', (els) => els.map((el) => el.querySelectorAll('.xterm-screen canvas:not(.xterm-link-layer)').length))

  check('abre sem nós', (await ids()).length === 0)

  // Criar o primeiro e digitar nele pelo teclado (o segundo nasce 30 px deslocado, por cima).
  await win.click('.toolbar-button')
  await win.waitForFunction(() => document.querySelectorAll('.react-flow__node .xterm').length === 1)
  const [a] = await ids()
  await win.click(`.react-flow__node[data-id="${a}"] .terminal-host`)
  await win.keyboard.type('echo vexely-$((2+3))')
  await win.keyboard.press('Enter')
  await win.waitForFunction((id) => (window.__out[id] ?? '').includes('vexely-5'), a, { timeout: 15000 }).catch(() => {})
  const outA = await win.evaluate((id) => window.__out[id] ?? '', a)
  check('digitar no terminal roda no pty e volta a saída', outA.includes('vexely-5'))
  await win.waitForTimeout(300)
  const c1 = await canvases()

  await win.click('.toolbar-button')
  await win.waitForFunction(() => document.querySelectorAll('.react-flow__node .xterm').length === 2)
  const b = (await ids()).find((id) => id !== a)
  check('+ Terminal cria um segundo nó com xterm', Boolean(b), `${a}, ${b}`)
  // O nó selecionado (a) sobe por cima; clica no canto de b que a não cobre.
  const hostB = await (await win.$(`.react-flow__node[data-id="${b}"] .terminal-host`)).boundingBox()
  await win.mouse.click(hostB.x + hostB.width - 10, hostB.y + hostB.height - 10)
  await win.waitForTimeout(300)
  const c2 = await canvases()
  const outB = await win.evaluate((id) => window.__out[id] ?? '', b)
  check('saída não vaza para o outro terminal', !outB.includes('vexely-5'))

  // WebGL só no focado e visível.
  const webglOk = c1[0] > 0 && c2[0] === 0 && c2[1] > 0
  check('WebGL só no terminal focado (canvas troca de nó com o foco)', webglOk, `foco em a: ${c1}; foco em b: ${c2}`)
  await win.click('.react-flow__pane', { position: { x: 1200, y: 760 } })
  await win.waitForTimeout(300)
  const c3 = await canvases()
  check('sem foco em terminal, nenhum usa WebGL', c3.every((n) => n === 0), `${c3}`)

  // Arrastar pela barra de título.
  const pos = (id) => win.$eval(`.react-flow__node[data-id="${id}"]`, (el) => el.style.transform)
  const before = await pos(b)
  const bar = await (await win.$(`.react-flow__node[data-id="${b}"] .node-titlebar`)).boundingBox()
  await win.mouse.move(bar.x + 40, bar.y + bar.height / 2)
  await win.mouse.down()
  await win.mouse.move(bar.x + 160, bar.y + bar.height / 2 + 60, { steps: 10 })
  await win.mouse.up()
  const after = await pos(b)
  check('arrastar a barra de título move o nó', before !== after, `${before} -> ${after}`)

  // Fit view com nós: leva o quadro para longe e confere que o fit traz os dois de volta à tela.
  const pane = await (await win.$('.react-flow__pane')).boundingBox()
  await win.mouse.move(pane.x + pane.width - 30, pane.y + pane.height - 30)
  await win.mouse.down()
  await win.mouse.move(pane.x + 30, pane.y + 30, { steps: 10 })
  await win.mouse.up()
  await win.click('.react-flow__controls-fitview')
  await win.waitForTimeout(500)
  const boxes = await win.$$eval('.react-flow__node', (els) => els.map((el) => el.getBoundingClientRect().toJSON()))
  const inside = boxes.every(
    (r) => r.left >= pane.x - 1 && r.top >= pane.y - 1 && r.right <= pane.x + pane.width + 1 && r.bottom <= pane.y + pane.height + 1
  )
  check('fit view enquadra todos os nós na tela', inside, boxes.map((r) => `${r.left|0},${r.top|0}..${r.right|0},${r.bottom|0}`).join(' | '))

  // Roda: de 0.1 subindo, um passo por vez, tem que parar exatamente em 1 (passo 4 do roteiro).
  const free = await win.evaluate(() => {
    const p = document.querySelector('.react-flow__pane').getBoundingClientRect()
    for (let y = p.top + 20; y < p.bottom; y += 40)
      for (let x = p.left + 20; x < p.right; x += 40) {
        const el = document.elementFromPoint(x, y)
        if (el?.classList.contains('react-flow__pane')) return { x, y }
      }
    return null
  })
  await win.mouse.move(free.x, free.y)
  for (let i = 0; i < 40; i++) await win.mouse.wheel(0, 200)
  await win.waitForTimeout(300)
  const min = await zoom()
  const vistos = []
  for (let i = 0; i < 40 && (vistos.at(-1) ?? 0) < 2; i++) {
    await win.mouse.wheel(0, -100)
    await win.waitForTimeout(60)
    vistos.push(await zoom())
  }
  check('roda chega ao mínimo 0.1', Math.abs(min - 0.1) < 1e-6, `${min}`)
  check('subindo com a roda, o zoom para exatamente em 1', vistos.includes(1), vistos.map((z) => z.toFixed(3)).join(' '))
  check('depois do 1, a roda continua subindo', vistos.at(-1) > 1, `${vistos.at(-1)}`)

  // Fechar: o nó some e o pty dele morre.
  await win.click('.react-flow__controls-fitview')
  await win.waitForTimeout(400)
  await win.click(`.react-flow__node[data-id="${a}"] .node-titlebar button`)
  await win.waitForFunction((id) => window.__exits.includes(id), a, { timeout: 10000 }).catch(() => {})
  const left = await ids()
  const exits = await win.evaluate(() => window.__exits)
  check('× fecha só aquele nó', left.length === 1 && left[0] === b, `${left}`)
  check('fechar o nó mata o pty dele', exits.includes(a) && !exits.includes(b), `${exits}`)

  // Delete não fecha terminal (deleteKeyCode null).
  await win.click(`.react-flow__node[data-id="${b}"] .node-titlebar`)
  await win.keyboard.press('Delete')
  await win.keyboard.press('Backspace')
  await win.waitForTimeout(300)
  check('Delete/Backspace não fecham o terminal selecionado', (await ids()).length === 1)
} catch (err) {
  check('execução do teste sem exceção', false, String(err?.message ?? err))
} finally {
  await app.close()
}

const failed = results.filter((r) => !r.ok).length
console.log(`\n${results.length - failed}/${results.length} passaram.`)
process.exit(failed ? 1 : 0)
