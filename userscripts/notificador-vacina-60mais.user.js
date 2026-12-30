// ==UserScript==
// @name         e-SUS PEC - Notificador Vacina 60+
// @namespace    esus-pec-notificador-vacina-60mais
// @version      1.3
// @author       Alexandre Saikali
// @description  Toca um beep e mostra (ícone da aba, título e selo na página) quantas pessoas com 60 anos ou mais aguardam atendimento no serviço VACINA.
// @match        https://esus.suacidade.sp.gov.br/*
// @match        https://esus-treina.suacidade.sp.gov.br/*
// @updateURL    https://raw.githubusercontent.com/alesaikali/esus-notificadores/main/userscripts/notificador-vacina-60mais.user.js
// @downloadURL  https://raw.githubusercontent.com/alesaikali/esus-notificadores/main/userscripts/notificador-vacina-60mais.user.js
// @run-at       document-idle
// ==/UserScript==

// Histórico
// 1.3 - Corrige a leitura do nome: horário/status/serviço em negrito não são mais
//       confundidos com o nome (dois pacientes no mesmo minuto contavam como um).

(function () {
    'use strict';

    // ------------------ CONFIGURAÇÕES ------------------
    const STATUS_AGUARDANDO = 'Aguardando atendimento';
    const SERVICO_ALVO = 'VACINA';
    const IDADE_MINIMA = 60;
    const CHECK_INTERVAL_MS = 3000; // intervalo da leitura periódica
    const DEBOUNCE_MS = 500; // espera após mudanças na tela antes de ler
    const TOCAR_SOM = true; // false = sem beep
    const MOSTRAR_SELO = true; // selo flutuante no canto da página
    const DEBUG = true; // true = funil no selo + logs no Console (F12)
    const COR_BADGE = '#e65100';
    // -----------------------------------------------------

    const TODOS_OS_STATUS = [
        'AGUARDANDO ATENDIMENTO',
        'EM ATENDIMENTO',
        'EM ESCUTA INICIAL',
        'ATENDIMENTO REALIZADO'
    ];

    const PREFIXO_RE = /^\[Vacina 60\+: \d+\]\s*/;
    let conhecidos = new Set();
    let baselineDefinida = false;
    let totalAtual = 0;
    let ultimaAssinatura = '';
    let ultimoFunil = { aguardando: 0, horario: 0, vacina: 0, idade60: 0 };
    let faviconAnterior = null;
    let faviconNossoHref = null;
    let seloEl = null;
    let seloTextoAnterior = '';

    function normalizar(txt) {
        return (txt || '')
            .trim()
            .toUpperCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/\s+/g, ' ');
    }

    function tocarBeep() {
        if (!TOCAR_SOM) return;
        try {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            const ctx = new AudioCtx();
            const t = ctx.currentTime;
            [[660, 0], [990, 0.25]].forEach(([freq, atraso]) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.type = 'sine';
                osc.frequency.value = freq;
                gain.gain.setValueAtTime(0.25, t + atraso);
                osc.start(t + atraso);
                osc.stop(t + atraso + 0.2);
            });
            setTimeout(() => ctx.close().catch(() => {}), 1000);
        } catch (_) { /* navegador pode bloquear áudio sem interação */ }
    }

    function getFaviconLink() {
        let link = document.querySelector('link[rel~="icon"]');
        if (!link) {
            link = document.createElement('link');
            link.rel = 'icon';
            document.head.appendChild(link);
        }
        return link;
    }

    function criarIcone(numero) {
        const size = 32;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        ctx.beginPath();
        ctx.arc(size / 2, size / 2, size / 2 - 1, 0, 2 * Math.PI);
        ctx.fillStyle = COR_BADGE;
        ctx.fill();
        const texto = numero > 99 ? '99+' : String(numero);
        ctx.fillStyle = '#ffffff';
        ctx.font = `bold ${texto.length > 2 ? 11 : 16}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(texto, size / 2, size / 2 + 1);
        return canvas.toDataURL('image/png');
    }

    function aplicarTitulo() {
        const base = document.title.replace(PREFIXO_RE, '');
        const novo = totalAtual > 0 ? `[Vacina 60+: ${totalAtual}] ${base}` : base;
        if (document.title !== novo) document.title = novo;
    }

    function aplicarFavicon() {
        const link = getFaviconLink();
        if (totalAtual > 0) {
            window.__esusBadgeOwner = { script: 'vacina60', count: totalAtual };
            const alvo = criarIcone(totalAtual);
            if (link.href !== alvo) {
                if (link.href !== faviconNossoHref) faviconAnterior = link.href;
                link.href = alvo;
                faviconNossoHref = alvo;
            }
        } else {
            if (window.__esusBadgeOwner && window.__esusBadgeOwner.script === 'vacina60') {
                window.__esusBadgeOwner = null;
            }
            if (faviconNossoHref && link.href === faviconNossoHref) {
                link.href = faviconAnterior && faviconAnterior !== location.href ? faviconAnterior : '/favicon.ico';
                faviconNossoHref = null;
            }
        }
    }

    function atualizarSelo() {
        if (!MOSTRAR_SELO || !document.body) return;
        if (!seloEl) {
            seloEl = document.createElement('div');
            seloEl.id = 'vacina60-selo';
            seloEl.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:2147483647;' +
                'color:#fff;font:bold 13px/1.3 sans-serif;padding:6px 12px;border-radius:14px;' +
                'box-shadow:0 2px 6px rgba(0,0,0,.35);pointer-events:none;text-align:center;';
        }
        if (!seloEl.isConnected) document.body.appendChild(seloEl);

        const linha1 = `Vacina 60+: ${totalAtual}`;
        const f = ultimoFunil;
        const linha2 = DEBUG
            ? `aguardando ${f.aguardando} · hora ${f.horario} · vacina ${f.vacina} · 60+ ${f.idade60}`
            : '';
        const texto = linha1 + '|' + linha2;
        if (texto === seloTextoAnterior) return;
        seloTextoAnterior = texto;

        seloEl.style.background = totalAtual > 0 ? COR_BADGE : '#757575';
        const l1 = document.createElement('div');
        l1.textContent = linha1;
        seloEl.replaceChildren(l1);
        if (linha2) {
            const l2 = document.createElement('div');
            l2.textContent = linha2;
            l2.style.cssText = 'font:normal 10px/1.3 sans-serif;opacity:.9;';
            seloEl.appendChild(l2);
        }
    }

    function atualizarIndicadores() {
        aplicarTitulo();
        aplicarFavicon();
        atualizarSelo();
    }

    function contarStatusDentro(el) {
        let total = 0;
        const nos = [el, ...el.querySelectorAll('*')];
        for (const n of nos) {
            if (n.children.length === 0 && TODOS_OS_STATUS.includes(normalizar(n.textContent))) {
                total += 1;
            }
        }
        return total;
    }

    function encontrarLinha(elStatus) {
        let atual = elStatus;
        while (atual.parentElement && atual.parentElement !== document.body) {
            const pai = atual.parentElement;
            if (contarStatusDentro(pai) > 1) return atual;
            if (/\b\d+\s+resultados?\b/i.test(pai.innerText || pai.textContent || '')) return atual;
            atual = pai;
        }
        return atual;
    }

    function extrairHorarioLinha(texto) {
        const semData = texto.replace(/\b\d{2}\/\d{2}\/\d{4}\s*-\s*/g, '');
        const m = semData.match(/\b([01]?\d|2[0-3]):[0-5]\d\b/);
        return m ? m[0] : '';
    }

    // Nome do paciente: primeiro destaque (negrito/título) que pareça um nome,
    // ignorando horário, status e serviço (que também podem estar em negrito).
    function extrairNome(row, textoRow) {
        const candidatos = row.querySelectorAll('strong, b, h3, h4, [class*="nome"]');
        for (const c of candidatos) {
            const t = normalizar(c.textContent);
            if (t.length < 3 || /\d/.test(t) || !/[A-Z]{2,}/.test(t)) continue;
            if (TODOS_OS_STATUS.includes(t) || t === normalizar(SERVICO_ALVO)) continue;
            return t;
        }
        const m = textoRow.match(/\b[A-ZÀ-Ú]{2,}(?:\s+[A-ZÀ-Ú]{2,}){1,5}\b/);
        return m ? normalizar(m[0]) : '';
    }

    function getEntradasValidas() {
        const entradas = [];
        const vistos = new Set();
        const funil = { aguardando: 0, horario: 0, vacina: 0, idade60: 0 };

        const folhasStatus = Array.from(document.body.querySelectorAll('*')).filter(
            (el) => el.children.length === 0 && normalizar(el.textContent) === normalizar(STATUS_AGUARDANDO)
        );

        for (const el of folhasStatus) {
            funil.aguardando += 1;
            const row = encontrarLinha(el);
            const textoRow = (row.innerText || row.textContent || '').replace(/\s+/g, ' ').trim();

            const horario = extrairHorarioLinha(textoRow);
            if (!horario) continue;
            funil.horario += 1;

            const folhas = Array.from(row.querySelectorAll('*')).filter((n) => n.children.length === 0);
            const temServico = folhas.some((n) => normalizar(n.textContent) === SERVICO_ALVO);
            if (!temServico) continue;
            funil.vacina += 1;

            const idadeEl = folhas.find((n) => /^\d+\s*anos?\b/i.test((n.textContent || '').trim()));
            if (!idadeEl) {
                if (DEBUG) console.log('[Vacina 60+] Idade não encontrada:', textoRow.slice(0, 100));
                continue;
            }
            const idade = parseInt(idadeEl.textContent.trim(), 10);
            if (idade < IDADE_MINIMA) continue;
            funil.idade60 += 1;

            const nome = extrairNome(row, textoRow);

            const chave = `${nome || 'SEM_NOME'}|${horario}`;
            if (vistos.has(chave)) continue;
            vistos.add(chave);
            entradas.push({ chave, nome, horario, idade });
        }

        ultimoFunil = funil;
        return entradas;
    }

    function verificar() {
        const entradas = getEntradasValidas();
        const atuais = new Set(entradas.map((e) => e.chave));

        if (baselineDefinida) {
            for (const c of atuais) {
                if (!conhecidos.has(c)) {
                    tocarBeep();
                    break;
                }
            }
        }

        conhecidos = atuais;
        totalAtual = atuais.size;
        atualizarIndicadores();

        if (DEBUG) {
            const assinatura = Array.from(atuais).sort().join(';');
            if (assinatura !== ultimaAssinatura) {
                ultimaAssinatura = assinatura;
                console.log(`[Vacina 60+] Aguardando (${SERVICO_ALVO}, ${IDADE_MINIMA}+):`, entradas.length);
                if (entradas.length) console.table(entradas);
            }
        }
    }

    function definirBaseline() {
        conhecidos = new Set(getEntradasValidas().map((e) => e.chave));
        baselineDefinida = true;
        totalAtual = conhecidos.size;
        atualizarIndicadores();
    }

    // ------------------ INICIALIZAÇÃO ------------------
    atualizarSelo();
    setTimeout(definirBaseline, 2500);

    function mutacaoDoSelo(m) {
        if (!seloEl) return false;
        if (seloEl.contains(m.target)) return true;
        return m.removedNodes.length === 0 && m.addedNodes.length > 0 &&
            Array.from(m.addedNodes).every((n) => n === seloEl);
    }

    const observer = new MutationObserver((mutacoes) => {
        if (mutacoes.every(mutacaoDoSelo)) return; // ignora mudanças do próprio selo
        clearTimeout(window.__vacina60Debounce);
        window.__vacina60Debounce = setTimeout(verificar, DEBOUNCE_MS);
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });

    setInterval(verificar, CHECK_INTERVAL_MS);
})();
