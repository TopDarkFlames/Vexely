# HANDOFF: build 2

## O que foi feito nesta build
- **Terminais no quadro:** botão "+ Terminal" cria um nó `TerminalNode` com terminal real (xterm.js + node-pty via IPC). Arrastar pela barra de título, redimensionar (NodeResizer, mínimo 240x140) e fechar pelo "×" que mata o pty do nó.
- **WebGL só no terminal focado e visível;** os demais usam o renderizador DOM. Sem nenhum terminal focado, nenhum usa WebGL.
- **Fit no terminal só pelo ResizeObserver com debounce**, não a cada passo do zoom.
- **Zoom da roda encaixa em exatamente 1** ao cruzar 100% (`src/renderer/src/zoomSnap.ts`), corrigindo o passo que pulava de 1 para 2.
- **Fit view enquadra os nós** (testado no Electron).
- **Sandbox do Electron ligado** (`sandbox: true` em `src/main/index.ts`), com preload que só faz `require("electron")`.
- **`ipcMain.handle` do pty registrado uma única vez, fora do `createWindow`,** respondendo para `e.sender`.
- **Validação no main:** `nodeId` é string de 1 a 200 caracteres sem `\0`; `cols` e `rows` são inteiros de 1 a 1000; `data` é string; `opts` inválido é ignorado; falha do `node-pty` vira rejeição do invoke, nunca `uncaughtException`.
- **Shell fixo escolhido pelo main e `cwd` validado por `safeCwd`** (mantido da build 1).
- **Respawn do mesmo `nodeId`:** o pty antigo não envia mais `data` nem `exit`.
- **Ptys pertencem ao `webContents` que os criou:** morrem em `destroyed`, `render-process-gone` e `reload`/navegação.
- **Error boundary** (`src/renderer/src/ErrorBoundary.tsx`) em volta do quadro: mostra aviso e botão Recarregar em vez de tela preta.
- **Sem `window.vexely`** (abrir o Vite no navegador), o terminal escreve "[Vexely: API do Electron indisponível; abra pelo app]" e não toca no pty.
- **Limpeza:** `nodeTypes`, `initialNodes` e `edges` fora do componente em `Board.tsx`; `Terminal.tsx` e as `@xterm/*` estão em uso pelo `TerminalNode`.
- **Dependências novas:** `@xterm/addon-webgl` 0.19.0 e `@xterm/addon-unicode11` 0.9.0 (versões exatas, 0 vulnerabilidades).
- **Arquivos novos:** `src/renderer/src/nodes/TerminalNode.tsx`, `src/renderer/src/zoomSnap.ts`, `src/renderer/src/ErrorBoundary.tsx`, e os testes listados abaixo.

## Como instalar e rodar
```
npm install
npm run dev
```
Verificação: `npm run typecheck` e `npm run build`.

Testes Electron (precisam de `DISPLAY` e do Playwright fora do repositório, em `PLAYWRIGHT_DIR`; use `SHELL=/bin/sh` para não abrir o assistente do p10k):
```
npm run build
SHELL=/bin/sh PLAYWRIGHT_DIR=<pasta com playwright> node tests/electron-pan-zoom.mjs
SHELL=/bin/sh PLAYWRIGHT_DIR=<pasta com playwright> node tests/electron-sandbox.mjs
SHELL=/bin/sh PLAYWRIGHT_DIR=<pasta com playwright> node tests/electron-terminais.mjs
```

Testes sem Electron:
```
node --test tests/zoom-snap.test.mjs tests/erro-boundary.static.test.mjs tests/board.static.test.mjs
node tests/seguranca-regressao.mjs
```

## O que deve funcionar (critérios de aceite)
- O quadro abre escuro; "+ Terminal" cria um nó com um shell real que aceita digitação e mostra a saída.
- Arrastar a barra do nó move o nó; redimensionar respeita o mínimo; "×" fecha só aquele nó e mata o pty dele.
- Roda do mouse dá zoom com mínimo 0.1 e encaixa em exatamente 1 ao subir; a roda continua subindo depois do 1.
- Fit view enquadra todos os nós.
- Só o terminal focado usa WebGL.
- Dois terminais não trocam saída entre si.
- Respawn e reload não deixam pty antigo vivo nem mandam `exit` para o renderer novo.
- `npm run typecheck` e `npm run build` terminam com código 0.

## Resultados desta rodada
- **Typecheck:** código 0. **Build:** código 0.
- **Sem Electron:**
  - `zoom-snap.test.mjs`: 5/5.
  - `erro-boundary.static.test.mjs`: 3/3.
  - `board.static.test.mjs`: 12/12.
  - `seguranca-regressao.mjs`: "Tudo ok."
- **Electron, um por vez, `SHELL=/bin/sh`, sem ydotool/xdotool, sem processo sobrando:**
  - `electron-pan-zoom`: 7/7.
  - `electron-sandbox`: 21/21.
  - `electron-terminais`: 14/14.
- **Navegador (Vite, sem Electron):** quadro, pan, zoom com encaixe em 1, mínimo 0.1, Zoom In e Fit View passaram. O bug de tela preta ao clicar em "+ Terminal" sem `window.vexely` foi corrigido nesta build e o relatório está em `tests/build2-navegador.md`.

## O que testar de novo (regressão)
- Build 1: quadro, pan, zoom, mínimo 0.1 e controles (`electron-pan-zoom`).
- Shell fixo e `cwd` inválido caindo em `~` (`seguranca-regressao` e `electron-sandbox`).
- Teste manual de mouse e teclado no Electron, ainda pendente do usuário (roteiro de 7 passos em `RESULTADO-TESTES.md` da build 1).

## Pontos de risco
- **Falha intermitente:** em 1 de 5 rodadas do `electron-sandbox`, antes da correção final, a janela recebeu um pedido de close sem crash e sem sinal no main. Não está provado que é bug do app; pode ser algo externo.
- **Terminal borrado com zoom acima de 1:** o zoom é CSS e o terminal não redesenha; não tratado nesta build.
- **`Terminal.tsx`** (catch do spawn, dispose do WebGL, sem nova tentativa, `visible` inicial) não tem teste automático; só o `electron-terminais` cobre o caminho feliz.
- **Tamanho 0 no spawn:** o main ignora e o terminal fica mudo sem mensagem. Raro, porque o nó tem mínimo 240x140.
- **Error boundary:** não pega erros em handlers de evento nem em código assíncrono.
- **Testes Electron usam `SHELL=/bin/sh`;** com o zsh real, o assistente do p10k aparece em todo terminal novo.
- **Testes Electron dependem de `DISPLAY` e de Playwright fora do repositório;** não rodam em CI.
- **Só Linux foi testado.** `safeCwd`, `defaultShell` e o `node-pty` nunca rodaram em Windows ou macOS (ver BACKLOG, seção Plataformas).
- **Sandbox ligado:** o preload só pode usar `require("electron")`; qualquer nova importação no preload precisa ser revista.

## Fica para a build 3 (depois de salvar e carregar)
- Terminal borrado em zoom acima de 1 (redesenho do terminal ou escala com a fonte).
- PtyManager com envio em lotes a cada ~16 ms (hoje cada pty envia dados um a um).
- Novo nó nascendo em cima de outro (posicionamento).
- `zoomSnap` com o último valor não sincronizado no `onInit`.
- `PLAYWRIGHT_DIR` padrão apontando para `/tmp` (trocar por caminho relativo ou variável).
- Itens de plataforma (BACKLOG, seção Plataformas) ficam para depois da build 6.

## Testes que já existem
- `tests/zoom-snap.test.mjs`, `tests/erro-boundary.static.test.mjs`, `tests/board.static.test.mjs`, `tests/seguranca-regressao.mjs` (sem Electron).
- `tests/electron-pan-zoom.mjs`, `tests/electron-sandbox.mjs`, `tests/electron-terminais.mjs` (Electron, com `PLAYWRIGHT_DIR` e `SHELL=/bin/sh`).
