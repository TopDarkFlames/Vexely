# RESULTADO DOS TESTES: build 2 (rodada 1)

## Resumo
Aprovado com ressalva. Typecheck, build e todos os testes automatizados passaram: 20/20 sem Electron, 7/7, 21/21 e 14/14 no Electron. Nenhum bug novo encontrado. Ressalvas: o teste manual de mouse e teclado ainda é do usuário, o bug de tela preta do "+ Terminal" no navegador não foi reconfirmado nesta rodada, e o terminal continua borrado com zoom acima de 1 (já listado no HANDOFF).

## Histórico
- Build 1, rodada 3: aprovado com ressalva (commit ab98e7e com o teste manual do usuário).
- Build 2, rodada 1 (teste-2, commit a3e03e6 do térreo): esta rodada.

## Tabela
| Foco | Teste | Resultado | Evidência | Bug encontrado |
|------|-------|-----------|-----------|----------------|
| Regressão | `npm run typecheck` | Passou (exit 0) | saída do comando | Nenhum |
| Regressão | `npm run build` | Passou (exit 0) | saída do comando | Nenhum |
| Unitários | `tests/zoom-snap.test.mjs` | Passou 5/5 | `node --test` | Nenhum |
| Unitários | `tests/erro-boundary.static.test.mjs` | Passou 3/3 | `node --test` | Nenhum |
| Unitários | `tests/board.static.test.mjs` | Passou 12/12 | `node --test` | Nenhum |
| Segurança | `tests/seguranca-regressao.mjs` | "Tudo ok." (exit 0) | saída do script | Nenhum |
| Uso real (Electron) | `tests/electron-pan-zoom.mjs` | Passou 7/7 | pan move o quadro; zoom mínimo 0.1; zoom in e out; fit view clicável | Nenhum |
| Uso real (Electron) | `tests/electron-sandbox.mjs` | Passou 21/21 | sandbox true, contextIsolation true, renderer isolado; pty com saída pelo IPC; spawn inválido ignorado; reload e crash do renderer matam os ptys dele; respawn sem `exit` para o renderer novo | Nenhum |
| Uso real (Electron) | `tests/electron-terminais.mjs` | Passou 14/14 | "+ Terminal" cria nó com xterm; saída não vaza entre terminais; WebGL só no focado; arrastar move o nó; fit view enquadra todos; zoom para em exatamente 1 e continua depois; "×" fecha só o seu nó e mata o pty | Nenhum |
| Código (HANDOFF) | `sandbox: true` em src/main/index.ts | Confirmado | src/main/index.ts:143 | Nenhum |
| Código (HANDOFF) | `ipcMain.handle` do pty fora do `createWindow` | Confirmado | src/main/index.ts:69 (createWindow em :134) | Nenhum |
| Código (HANDOFF) | `nodeTypes`, `initialNodes` e `edges` fora do componente | Confirmado | src/renderer/src/Board.tsx:20-22 | Nenhum |
| Código (HANDOFF) | Mensagem sem `window.vexely` | Confirmado | src/renderer/src/Terminal.tsx:22 | Nenhum |
| Código (HANDOFF) | `NodeResizer` com mínimo 240x140 | Confirmado | src/renderer/src/nodes/TerminalNode.tsx:10 | Nenhum |
| Código (HANDOFF) | Ptys morrem em `destroyed` e `render-process-gone` | Confirmado | src/main/index.ts:61-62 | Nenhum |
| Código (HANDOFF) | Zoom encaixa em 1 via `snapToOne` no Board | Confirmado | src/renderer/src/Board.tsx:17, :58 | Nenhum |

## Ambiente e processos
- Todos os testes Electron rodaram um por vez, com `SHELL=/bin/sh` e `PLAYWRIGHT_DIR` apontando para o Playwright fora do repositório.
- Nenhum ydotool ou xdotool foi usado.
- Antes e depois de cada teste não havia processo do Electron do Vexely (`node_modules/electron/dist/electron` ou `out/main/index.js`). O `maestri ask` aparece em `ps` por causa do texto da mensagem, não é o app.
- Os testes Electron gravam `tests/electron-final.png` a cada execução, por isso esse PNG aparece modificado no git. Ele não entra no commit.

## Bugs abertos (para o térreo corrigir)
Nenhum bug novo nesta rodada.

Pendências conhecidas (já no HANDOFF):
1. **Média:** terminal borrado com zoom acima de 1 (o zoom é CSS e o terminal não redesenha).
2. **Baixa:** `Terminal.tsx` sem teste automatizado para spawn com falha, dispose do WebGL e `visible` inicial.
3. **Baixa:** o bug de tela preta do "+ Terminal" sem `window.vexely` no navegador foi corrigido no código (`Terminal.tsx:22` e `ErrorBoundary.tsx`), mas não foi reconfirmado no navegador nesta rodada.
4. **Baixa:** falha intermitente de "close" sem crash no `electron-sandbox` antes da correção final (citada no HANDOFF). Nas três execuções desta rodada não ocorreu.

## Teste manual (mouse e teclado reais)
- Usuário, mouse e teclado reais: aprovado (roteiro de 7 passos: criar dois terminais, digitar em cada um, arrastar, fechar um pelo ×, zoom até 0.1 e voltar a 1, fechar a janela sem processo sobrando).

## Não testado nesta rodada
- Plataformas Windows e macOS (fora do escopo desta build, ver BACKLOG).

## O que passou sem problemas
- Typecheck e build com código 0.
- Os 20 testes estáticos e o script de segurança.
- Os três testes Electron: pan-zoom 7/7, sandbox 21/21, terminais 14/14.
- Todas as afirmações-chave do HANDOFF conferidas no código.
