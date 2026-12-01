# BACKLOG do Vexely

Fonte: `docs/PLANO.md` (seção 6, ordem do MVP), com o ajuste aprovado pelo usuário. Cada item vira uma build (`teste-N`). O primeiro item não concluído é a build atual.

## Concluídos

- [x] **0. Esqueleto do projeto** — Electron + React + TypeScript, contrato de IPC em `src/shared/ipc.ts`, terminal único de teste (commit `8e1f3a4`).

## Pendentes

- [ ] **1. Quadro infinito** — pronta na `teste-1` (PR #1, aguardando merge do usuário)
  - Quadro com pan e zoom (React Flow, `@xyflow/react`).
  - Nenhum terminal nesta build: só o quadro vazio navegável.

- [ ] **2. Terminais no quadro** ← build 2 (`teste-2`)
  - Criar, arrastar e fechar terminais.
  - Ligar o sandbox do Electron (`sandbox: true` em `src/main/index.ts`) com teste próprio que confirme que o renderer continua funcionando.
  - Mover o `ipcMain.handle` do `pty.spawn` para fora do `createWindow`, para registrar os handlers uma única vez.
  - Ressalva do zoom pela roda: o passo 4 do roteiro não para em exatamente 1; passa de 1 para 2. Corrigir e cobrir com teste.
  - Fit view só é conclusivo com nós: testar nesta build.
  - Ressalvas da build 1 que sobram: arrays `nodes={[]}` e `edges={[]}` fora do componente (`Board.tsx`); remover `Terminal.tsx` sem uso e dependências `@xterm/*` que ficarem sem uso.
  - Nó `TerminalNode` com terminal real (xterm.js + node-pty já ligados por IPC).
  - WebGL só no terminal focado; os demais usam o renderizador DOM.
  - Zoom sem `fit()` a cada passo: ajustar o terminal só quando o zoom parar.

- [ ] **3. Salvar e carregar o quadro**
  - `WorkspaceStore` em JSON com gravação atômica (arquivo temporário → rename).
  - Guardar posição, tamanho, pasta e CLI de cada nó.

- [ ] **4. Status por hooks do Claude Code**
  - `HookServer` em `localhost` recebendo POST dos hooks (`UserPromptSubmit`, `PreToolUse`, `Notification`, `Stop`).
  - Variável `BOARD_NODE_ID` em cada pty para ligar o hook ao nó.
  - Selo em cada terminal: trabalhando / parado / esperando você.

- [ ] **5. Retomar sessões**
  - Guardar o ID da sessão de cada nó e, ao reabrir, rodar `claude --resume <id>`.

- [ ] **6. Notas e kanban**
  - Nó `NoteNode` e nó `KanbanNode` (kanban com `dnd-kit`).

## Plataformas (depois da build 6)

Objetivo: o Vexely roda em Windows, Linux e macOS, não só no PC de desenvolvimento. A ordem das builds 1 a 6 não muda.

- [ ] **7. Distribuição por instaladores (electron-builder, publicado na aba Releases)**
  - Ordem: **Linux primeiro** (AppImage), depois **Windows**, por último **macOS**.
  - Linux: gerar o AppImage com electron-builder e anexá-lo à Release.
  - Windows: gerar o instalador depois que o Linux estiver publicado. Aviso do SmartScreen fica registrado como risco, sem certificado.
  - macOS: por último e sem assinatura até haver conta Apple Developer (US$ 99/ano). Sem assinatura, o usuário precisa liberar o app manualmente.
- [ ] **8. Testes em Windows e macOS**
  - Rodar os testes Electron também em Windows e macOS, não só no Linux.
  - Hoje os testes usam `SHELL=/bin/sh` e caminhos de Linux.
- [ ] **9. Shell padrão e caminhos por sistema**
  - Revisar `defaultShell` (Windows usa `COMSPEC`/`powershell`, macOS usa `zsh` por padrão).
  - Revisar `safeCwd` e `os.homedir()` para caminhos com barra invertida e unidades diferentes no Windows.
- [ ] **10. Recompilação do node-pty por plataforma**
  - `@electron/rebuild` e o script `postinstall` precisam funcionar em cada sistema.
  - Confirmar que o `node-pty` compila no Windows e no macOS com a versão atual do Electron.
- [ ] **11. CI no GitHub Actions (publica na aba Releases)**
  - Rodar os testes em `ubuntu-latest`, `windows-latest` e `macos-latest` a cada push na branch de build.
  - Ordem igual à do item 7: primeiro job de Linux que gera o AppImage e publica na Release; Windows e macOS entram depois, cada um com seu job.
  - A Release só é criada numa tag de versão (ex.: `build-N`), não a cada push.
  - macOS sem assinatura até haver conta Apple Developer.

## Fora do MVP

- Voz com whisper.cpp.

## Pendências do plano

- Confirmar formato atual dos hooks do Codex e do Gemini CLI.
- Benchmark com 10–20 terminais ativos.
