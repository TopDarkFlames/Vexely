# HANDOFF: build 3

## O que foi feito nesta build
- **Salvar e carregar o quadro em JSON** (versão 1): nós com posição, tamanho, `cwd` e `cli`, mais o viewport (x, y, zoom). Não guarda conteúdo de terminal nem PID.
- **Store no main** (`src/main/boardStore.ts`, novo): lê e valida `board.json` em `app.getPath('userData')`, grava com `board.json.tmp` → `fsync` → `rename`, e tem um único escritor com fila (só o estado mais novo é gravado).
- **JSON inválido** não é sobrescrito: vai para `board.json.<timestamp>.bak` e o quadro começa vazio.
- **Validação dos dados** que chegam do renderer e do disco: `version` 1, id string de até 200 caracteres sem `\0`, ids únicos, até 500 nós, coordenadas e tamanhos numéricos finitos, tamanho positivo, zoom positivo.
- **IPC:** canais `board:load` (invoke) e `board:save` (send), em `src/shared/ipc.ts`, expostos no preload como `window.vexely.board.load()` e `window.vexely.board.save(state)`.
- **Handlers registrados no nível do módulo** do `src/main/index.ts`, fora do `createWindow`, como os do pty.
- **Renderer (`Board.tsx`):** carrega o quadro ao abrir e salva com debounce ao mudar nós ou viewport. `cwd` e `cli` ficam em `data` do nó.
- **Ao fechar a janela,** o main espera a gravação pendente antes de sair (`flushBoard`).
- **Arquivos alterados:** `src/shared/ipc.ts`, `src/main/index.ts`, `src/preload/index.ts`, `src/renderer/src/Board.tsx`, `src/renderer/src/Terminal.tsx`, `src/renderer/src/nodes/TerminalNode.tsx`.
- **Arquivo novo:** `src/main/boardStore.ts`.

## Como instalar e rodar
```
npm install
npm run dev
```
Verificação: `npm run typecheck` e `npm run build`.

O arquivo do quadro fica em `app.getPath('userData')/board.json`: no Linux `~/.config/vexely/board.json` (o nome depende do `name` do `package.json`).

## O que deve funcionar (critérios de aceite)
- Mover nós e dar zoom, fechar o app e reabrir: os nós e o viewport voltam nas mesmas posições.
- Os nós voltam como `TerminalNode` com um pty novo; o conteúdo antigo do terminal não volta.
- Um `board.json` inválido vai para `.bak` e o app abre com o quadro vazio.
- `npm run typecheck` e `npm run build` terminam com código 0.

## O que testar de novo (regressão)
- Terminais: criar, arrastar, redimensionar e fechar (build 2).
- Shell fixo e `cwd` validado pelo `safeCwd` (build 1 e 2).
- Error boundary e aviso sem `window.vexely` (build 2).

## Pontos de risco
- **Gravação não testada:** nenhum teste automático nem teste no Electron foi rodado nesta build, por decisão de projeto. O comportamento de gravação atômica, `.bak` e carregamento está verificado só pela leitura do código.
- **Últimos 300 ms:** o debounce de salvamento pode não ter disparado quando a janela fecha; o `flushBoard` só espera a gravação que já começou.
- **`writeSync` com string:** não há laço para escrita parcial; em disco cheio, o `tmp` pode ficar incompleto e o `rename` não acontece, então o arquivo antigo é mantido.
- **Sem `fsync` no diretório:** em queda de energia, o `rename` pode não estar persistido. Aceitável para o uso local, mas fica registrado.
- **Windows:** `rename` sobre arquivo existente depende do sistema e não foi testado (ver BACKLOG, seção Plataformas).
- **Nós órfãos:** um nó salvo cujo `cwd` não existe mais cai no `safeCwd` e vai para a home. A retomada real da sessão é a build 5.

## Fica para depois desta build
- Retomada de sessão com `claude --resume <id>` (build 5).
- Status por hooks (build 4).
- PtyManager com envio em lotes (pendente desde a build 2).

## Testes que já existem
- `tests/zoom-snap.test.mjs`, `tests/erro-boundary.static.test.mjs`, `tests/board.static.test.mjs`, `tests/seguranca-regressao.mjs` (sem Electron).
- `tests/electron-pan-zoom.mjs`, `tests/electron-sandbox.mjs`, `tests/electron-terminais.mjs` (Electron): não rodados nesta build, por decisão de projeto.
