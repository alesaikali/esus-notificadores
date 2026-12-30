# Notificadores de Fila para e-SUS PEC (Tampermonkey)

Scripts de usuário (userscripts) para acompanhar a **Lista de atendimentos** do **e-SUS PEC** sem precisar ficar olhando a tela: mostram na aba do navegador quantos pacientes estão aguardando e tocam um beep quando chega alguém novo.

**Autor:** Alexandre Saikali

> Projeto independente e não oficial. Não tem vínculo com o Ministério da Saúde nem com nenhuma prefeitura. Use por sua conta e responsabilidade.

## Scripts incluídos

| Script | O que faz |
|---|---|
| [`userscripts/notificador-paciente-aguardando.user.js`](userscripts/notificador-paciente-aguardando.user.js) (v2.6) | Conta os pacientes "Aguardando atendimento", mostra o número no **título e no ícone da aba** (azul) e toca um **beep** a cada paciente novo. Filtro opcional para considerar só quem está **sem profissional** vinculado. |
| [`userscripts/notificador-vacina-60mais.user.js`](userscripts/notificador-vacina-60mais.user.js) (v1.3) | Avisa apenas sobre pessoas com **60 anos ou mais** aguardando no serviço **VACINA**: beep duplo, ícone laranja com o número e um pequeno selo no canto da página. |

Os dois podem ser instalados juntos ou separados.

## Instalação

1. Instale a extensão [Tampermonkey](https://www.tampermonkey.net/) no navegador.
2. No Chrome/Edge atualizados, abra os detalhes da extensão (`chrome://extensions`) e ative **"Permitir scripts de usuário"** (e, se pedir, o **Modo do desenvolvedor**), conforme a política da sua instituição.
3. Abra o arquivo `.user.js` desejado aqui no GitHub e clique em **Raw**. O Tampermonkey abre a tela de instalação; clique em **Instalar**.
4. Configure o endereço do seu e-SUS (próxima seção).

## Configure o endereço do seu e-SUS

Nos scripts, as linhas `@match` trazem endereços de exemplo:

```javascript
// @match        https://esus.suacidade.sp.gov.br/*
// @match        https://esus-treina.suacidade.sp.gov.br/*
```

Para o script rodar no seu e-SUS, o endereço real precisa estar na lista de sites do script. Duas opções:

- **Recomendada:** no Tampermonkey, abra o script, vá na aba **Configurações** (Settings) e, em **Includes/Excludes**, adicione o endereço real em **User matches** (por exemplo `https://esus.minhacidade.gov.br/*`). Esse ajuste **não é perdido** quando o script for atualizado.
- **Alternativa:** editar as linhas `@match` direto no código. Atenção: uma atualização automática do script volta o texto original.

## Parâmetros principais

No começo de cada arquivo, em `CONFIGURAÇÕES`:

| Opção | Script | Para que serve |
|---|---|---|
| `CHECK_INTERVAL_MS` e `DEBOUNCE_MS` | ambos | Frequência da leitura e espera após mudanças na tela. |
| `TOCAR_SOM`, `VOLUME`, `QTD_BEEPS` | geral (`VOLUME` e `QTD_BEEPS` só nele) | Controle do alerta sonoro (Web Audio API). |
| `SOMENTE_SEM_PROFISSIONAL` | geral | Ignora linhas que já têm profissional vinculado. |
| `SERVICO_ALVO` e `IDADE_MINIMA` | vacina 60+ | Serviço monitorado e idade mínima. |
| `MOSTRAR_SELO` | vacina 60+ | Mostra ou esconde o selo no canto da página. |
| `DEBUG` | ambos | Mostra logs no Console (F12) e, no script de vacina, o "funil" de contagem no selo. Use `false` no dia a dia. |

## Como funciona

Os scripts leem **somente o que já está na tela** do seu navegador: localizam as linhas com o status "Aguardando atendimento", extraem horário, serviço e idade e comparam com a leitura anterior para saber quem é novo. Nenhum dado é enviado para fora do computador e nada é gravado.

## Observações

- Evite manter cópias duplicadas ativas do mesmo script.
- Os dois scripts usam `window.__esusBadgeOwner` para conviver sem disputar o ícone da aba.
- **Não publique** capturas de tela, nomes de pacientes ou de profissionais, nomes de unidades ou endereços internos neste repositório (LGPD).
- A leitura depende do que está visível na lista. Se um filtro da tela esconder um serviço ou status, ele não será contado. Se uma versão do PEC mudar os textos de status ou de serviço, os rótulos no topo dos scripts precisam ser ajustados.
- O navegador pode bloquear o som até a página receber um clique; clicar uma vez na página resolve.

## Licença

[MIT](LICENSE)
