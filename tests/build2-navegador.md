# Teste no navegador: build 2 (teste-2, sem commit)

Ambiente: só o renderer em http://localhost:5173 (Vite, sem Electron). Sem `window.vexely` (preload só no Electron).

## Resultado por passo
1. **Quadro carrega:** PASSOU. 0 nós, transform identidade, controles Zoom In / Zoom Out / Fit View / Toggle Interactivity, botão "+ Terminal" no canto. Print: tests/build2-01-inicial.jpg
2. **Pan:** PASSOU. Arrasto de (800,250) para (600,200) mudou o transform para `matrix(1,0,0,1,-326,-82)`.
3. **Zoom pela roda e encaixe em 1:** PASSOU.
   - 3 ticks para baixo: scale 0.6598.
   - 2 ticks para cima: scale 0.8706.
   - 1 tick para cima (cruzou 100%): `matrix(1,0,0,1,-298,-75)`, scale exatamente 1.
   - 25 ticks para baixo: `matrix(0.1,…)`, botão Zoom Out desabilitado. Mínimo 0.1 respeitado.
4. **Controles:**
   - Zoom In: PASSOU (0.1 → 0.12).
   - Fit View: PASSOU sem nós, transform não muda (não conclusivo).
   - Zoom Out: NÃO TESTADO nesta rodada (já passou nas rodadas 1 e 2 no Electron e no navegador).
5. **+ Terminal:** FALHOU. Ao clicar, o quadro inteiro desmonta: `#root` fica vazio (0 elementos, 0 botões, 0 `.react-flow`). Não há aviso na tela.
   - Console: `TypeError: Cannot destructure property 'pty' of 'window.vexely' as it is undefined.` em `src/Terminal.tsx:69-70`.
   - Seguido de `An error occurred in the <Terminal> component`.
   - Causa: falta de error boundary, e o componente acessa `window.vexely.pty` sem checar. Print: tests/build2-02-apos-clicar-terminal.jpg

## O que não dá para testar no navegador
- pty.spawn (shell fixo, cwd validado): depende do main do Electron.
- Terminal digitando e recebendo saída pelo IPC: depende do preload.
- Sandbox (`sandbox: false`): só se vê no Electron.
- Escape de cwd por symlink e handler duplicado: só no Electron.

## Testes estáticos (sem commit)
- `node --test tests/zoom-snap.test.mjs`: 5/5 PASSOU.
- `node --test tests/board.static.test.mjs`: 12/12 PASSOU.
- `node tests/seguranca-regressao.mjs`: "Tudo ok.".

## Bugs achados
1. **Alta (no navegador):** clicar em "+ Terminal" sem `window.vexely` desmonta o app inteiro (tela preta, `#root` vazio). Esperado: aviso na tela, sem travar. Falta error boundary e checagem de `window.vexely` em `src/Terminal.tsx`.
