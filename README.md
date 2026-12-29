# Notificadores de Fila para e-SUS PEC (Tampermonkey)

Scripts de usuário (userscripts) para acompanhar listas de atendimento no **e-SUS PEC**, atualizar indicadores visuais na aba do navegador (título, favicon e badge) e emitir alertas sonoros quando novos registros entram em espera.

## Scripts

* `userscripts/esus-notificador-atendimento.user.js` — Conta entradas em estado de espera, aplica filtro opcional para itens sem profissional associado e toca sinal sonoro configurável.
* `userscripts/esus-notificador-vacina-60mais.user.js` — Conta entradas em estado de espera filtradas por tipo de serviço e faixa etária mínima, com badge próprio e selo opcional de diagnóstico.

## Instalação

1. Instale o **Tampermonkey** no navegador.
2. Abra o painel do Tampermonkey e crie um novo script (ou importe o arquivo `.user.js`).
3. Cole o código e salve (`Ctrl+S` / `Cmd+S`).
4. Se o navegador exigir permissão para scripts de usuário/modo desenvolvedor nas extensões, ative conforme a política local.

## Parâmetros principais

* `CHECK_INTERVAL_MS` e `DEBOUNCE_MS`: frequência de leitura e resposta a alterações na tela.
* `TOCAR_SOM`, `VOLUME`, `QTD_BEEPS`: controle do alerta sonoro via Web Audio API.
* `SOMENTE_SEM_PROFISSIONAL`: ignora linhas que já possuem profissional vinculado.
* `SERVICO_ALVO` e `IDADE_MINIMA`: critérios do notificador segmentado.
* `DEBUG`: exibe logs no console e, no script segmentado, o funil de contagem no selo.

## Observações

* Evite manter cópias duplicadas ativas do mesmo script.
* Não publique capturas de tela, nomes de pacientes, profissionais, unidades ou URLs internas no repositório.
* A leitura depende do DOM visível e pode exigir ajuste de rótulos se a versão do PEC alterar textos de status ou serviços.
