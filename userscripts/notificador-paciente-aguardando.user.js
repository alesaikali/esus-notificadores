// ==UserScript==
// @name         e-SUS PEC - Notificador Paciente Aguardando
// @namespace    esus-pec-notificador-paciente-aguardando
// @version      2.6
// @author       Alexandre Saikali
// @description  Mostra na aba (título + favicon) o número atual de pacientes aguardando atendimento no e-SUS PEC, atualizando ao vivo, e toca um beep a cada novo paciente.
// @match        https://esus.suacidade.sp.gov.br/*
// @match        https://esus-treina.suacidade.sp.gov.br/*
// @updateURL    https://raw.githubusercontent.com/alesaikali/esus-notificadores/main/userscripts/notificador-paciente-aguardando.user.js
// @downloadURL  https://raw.githubusercontent.com/alesaikali/esus-notificadores/main/userscripts/notificador-paciente-aguardando.user.js
// @run-at       document-idle
// ==/UserScript==

// Histórico
// 2.6 - Corrige a leitura do nome: horário/status/serviço em negrito não são mais
//       confundidos com o nome (dois pacientes no mesmo minuto contavam como um).

(function () {
    'use strict';

    // ------------------ CONFIGURAÇÕES ------------------
    const STATUS_AGUARDANDO = 'Aguardando atendimento';
    const CHECK_INTERVAL_MS = 3000; // intervalo da leitura periódica
    const DEBOUNCE_MS = 500; // espera após mudanças na tela antes de ler
    const TOCAR_SOM = true; // false = sem beep
    const VOLUME = 0.8; // de 0 (mudo) a 1 (máximo)
    const QTD_BEEPS = 2; // beeps seguidos a cada paciente novo
    const SOMENTE_SEM_PROFISSIONAL = true; // true = ignora linhas que já têm profissional
    const DEBUG = true; // true = logs no Console (F12)
    // -----------------------------------------------------

    let knownWaiting = new Set();
    let baselineDefinida = false;
    let totalAtual = -1;
    let faviconOriginalHref = null;
    let tituloBase = document.title || 'e-SUS PEC';
    const COR_BADGE = '#2196f3';

    function normalizar(txt) {
        return (txt || '')
            .trim()
            .toUpperCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/\s+/g, ' ');
    }

    function garantirFaviconOriginal() {
        if (faviconOriginalHref !== null) return;
        const link = document.querySelector('link[rel~="icon"]');
        faviconOriginalHref = link ? link.href : '';
    }

    function setFavicon(href) {
        let link = document.querySelector('link[rel~="icon"]');
        if (!link) {
            link = document.createElement('link');
            link.rel = 'icon';
            document.head.appendChild(link);
        }
        if (link.href !== href) link.href = href;
    }

    function criarIconeContador(numero) {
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

    function atualizarBadgeSistema(numero) {
        if (numero > 0 && navigator.setAppBadge) {
            navigator.setAppBadge(numero).catch(() => {});
        } else if (numero === 0 && navigator.clearAppBadge) {
            navigator.clearAppBadge().catch(() => {});
        }
    }

    function atualizarContadorNaAba(total) {
        if (total === totalAtual) return;
        totalAtual = total;

        garantirFaviconOriginal();
        atualizarBadgeSistema(total);

        const tituloAtualLimpo = document.title.replace(/^\(\d+\)\s*(\[[^\]]+\]\s*)?/, '');
        if (tituloAtualLimpo && !tituloAtualLimpo.startsWith('🔔')) {
            tituloBase = tituloAtualLimpo;
        }

        // Convivência com o notificador Vacina 60+: se ele estiver com
        // contagem ativa, quem manda no ícone da aba é ele.
        const owner = window.__esusBadgeOwner;
        const vacinaAtiva = owner && owner.script === 'vacina60' && owner.count > 0;

        if (!vacinaAtiva) {
            document.title = total > 0 ? `(${total}) ${tituloBase}` : tituloBase;
            if (total > 0) {
                window.__esusBadgeOwner = { script: 'geral', count: total };
                setFavicon(criarIconeContador(total));
            } else {
                if (window.__esusBadgeOwner && window.__esusBadgeOwner.script === 'geral') {
                    window.__esusBadgeOwner = null;
                }
                if (faviconOriginalHref) setFavicon(faviconOriginalHref);
            }
        }
    }

    function tocarBeep() {
        if (!TOCAR_SOM) return;
        try {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            const ctx = new AudioCtx();
            const t = ctx.currentTime;
            for (let i = 0; i < QTD_BEEPS; i++) {
                const inicio = t + i * 0.45;
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.type = 'sine';
                osc.frequency.value = 880;
                gain.gain.setValueAtTime(Math.min(Math.max(VOLUME, 0), 1), inicio);
                osc.start(inicio);
                osc.stop(inicio + 0.35);
            }
            setTimeout(() => ctx.close().catch(() => {}), QTD_BEEPS * 450 + 500);
        } catch (_) { /* navegador pode bloquear áudio sem interação */ }
    }

    const TODOS_OS_STATUS = [
        'AGUARDANDO ATENDIMENTO',
        'EM ATENDIMENTO',
        'EM ESCUTA INICIAL',
        'ATENDIMENTO REALIZADO'
    ];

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

    // Sobe do status até o menor container que ainda contém só esse paciente.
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

    const TIPOS_SERVICO = [
        'ADM. MEDICAMENTO', 'ADM. MEDICAMENTOS', 'ARBOVIROSES', 'CURATIVO',
        'DEMANDA ESPONTANEA', 'ESCUTA INICIAL', 'EXAMES', 'NEBULIZACAO',
        'ODONTOLOGIA', 'PROCEDIMENTOS', 'VACINA'
    ];

    // Nome do paciente: primeiro destaque (negrito/título) que pareça um nome,
    // ignorando horário, status e tipo de serviço (que também podem estar em negrito).
    function extrairNome(row, textoRow) {
        const candidatos = row.querySelectorAll('strong, b, h3, h4, [class*="nome"]');
        for (const c of candidatos) {
            const t = normalizar(c.textContent);
            if (t.length < 3 || /\d/.test(t) || !/[A-Z]{2,}/.test(t)) continue;
            if (TODOS_OS_STATUS.includes(t) || TIPOS_SERVICO.includes(t)) continue;
            return t;
        }
        const m = textoRow.match(/\b[A-ZÀ-Ú]{2,}(?:\s+[A-ZÀ-Ú]{2,}){1,5}\b/);
        return m ? normalizar(m[0]) : '';
    }

    // true se existe nome de profissional depois da etiqueta do tipo de serviço
    function temProfissional(row) {
        const folhas = Array.from(row.querySelectorAll('*')).filter((n) => n.children.length === 0);
        const tag = folhas.find((n) => TIPOS_SERVICO.includes(normalizar(n.textContent)));
        if (!tag) return false;

        const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
        let no;
        while ((no = walker.nextNode())) {
            const texto = (no.textContent || '').trim();
            if (texto.length < 3 || !/[A-Za-zÀ-ú]{2,}/.test(texto)) continue;
            if (tag.contains(no)) continue;
            if (!(tag.compareDocumentPosition(no) & Node.DOCUMENT_POSITION_FOLLOWING)) continue;
            const pai = no.parentElement;
            if (!pai || pai.closest('button, svg, [role="button"], [aria-hidden="true"], script, style')) continue;
            if (pai.getClientRects().length === 0) continue;
            const norm = normalizar(texto);
            if (TODOS_OS_STATUS.includes(norm)) continue;
            if (/^\d+\s*(ANO|ANOS|MES|MESES|DIA|DIAS)/.test(norm)) continue;
            return true;
        }
        return false;
    }

    function extrairHorarioLinha(texto) {
        const semData = texto.replace(/\b\d{2}\/\d{2}\/\d{4}\s*-\s*/g, '');
        const m = semData.match(/\b([01]?\d|2[0-3]):[0-5]\d\b/);
        return m ? m[0] : '';
    }

    function getEntradasAguardando() {
        const entradas = [];
        const vistos = new Set();
        const folhas = Array.from(document.body.querySelectorAll('*')).filter(
            (el) => el.children.length === 0 && normalizar(el.textContent) === normalizar(STATUS_AGUARDANDO)
        );

        for (const el of folhas) {
            if (el.closest('[class*="legenda"], [class*="filtro"], [class*="status-bar"]')) continue;

            const row = encontrarLinha(el);
            const textoRow = (row.innerText || row.textContent || '').replace(/\s+/g, ' ').trim();
            if (/STATUS DO ATENDIMENTO:/i.test(textoRow)) continue;

            const horario = extrairHorarioLinha(textoRow);
            if (!horario) {
                if (DEBUG) console.log('[eSUS Notificador] Ignorado (sem horário):', textoRow.slice(0, 80));
                continue;
            }

            const nome = extrairNome(row, textoRow);

            if (SOMENTE_SEM_PROFISSIONAL && temProfissional(row)) {
                if (DEBUG) console.log('[eSUS Notificador] Ignorado (tem profissional):', nome, horario);
                continue;
            }

            const chave = `${nome || 'SEM_NOME'}|${horario}`;
            if (!vistos.has(chave)) {
                vistos.add(chave);
                entradas.push({ chave, nome, horario });
            }
        }

        if (DEBUG) {
            console.log('[eSUS Notificador v2.6] Contados:', entradas.length);
            if (entradas.length) console.table(entradas);
        }
        return entradas;
    }

    function verificarNovos() {
        const aguardando = getEntradasAguardando();
        const atuais = new Set(aguardando.map((e) => e.chave));

        if (baselineDefinida) {
            for (const chave of atuais) {
                if (!knownWaiting.has(chave)) {
                    tocarBeep();
                    break;
                }
            }
            atualizarContadorNaAba(atuais.size);
        }
        knownWaiting = atuais;
    }

    function definirBaseline() {
        const aguardando = getEntradasAguardando();
        knownWaiting = new Set(aguardando.map((e) => e.chave));
        baselineDefinida = true;
        atualizarContadorNaAba(knownWaiting.size);
    }

    // ------------------ INICIALIZAÇÃO ------------------
    setTimeout(definirBaseline, 2500);

    const observer = new MutationObserver(() => {
        clearTimeout(window.__esusDebounce);
        window.__esusDebounce = setTimeout(verificarNovos, DEBOUNCE_MS);
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });

    setInterval(verificarNovos, CHECK_INTERVAL_MS);
})();
