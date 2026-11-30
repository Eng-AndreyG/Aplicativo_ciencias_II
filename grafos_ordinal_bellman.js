/* =====================================================================
 * grafos_ordinal_bellman.js — MÓDULO 2: GRAFOS (Caminos Mínimos)
 *   · Separa la Función Ordinal (g-ordinal) del Algoritmo de Bellman (g-bellman)
 *   · Desregistra los temas eliminados (g-fundamentos, g-euler, g-floyd)
 *   · Permite enviar directamente el grafo etiquetado desde Función Ordinal a Bellman
 * ===================================================================== */
'use strict';

/* Desregistrar temas eliminados del menú */
if (typeof App !== 'undefined' && App.impls) {
    delete App.impls['g-fundamentos'];
    delete App.impls['g-euler'];
    delete App.impls['g-floyd'];
}

/** Puente temporal para enviar el grafo etiquetado desde Función Ordinal hacia Bellman. */
window._sharedOrdinalGraph = null;

/* =====================================================================
 * Utilidades compartidas para DAGs (ordenación y generación de etiquetas)
 * ===================================================================== */
const DagTools = {
    /** Genera la etiqueta k-ésima según el tipo de contador: '0', '1' o 'a'. */
    ordinalLabel(idx, startMode) {
        if (startMode === '1') return String(idx + 1);
        if (startMode === 'a') {
            let n = idx;
            let s = '';
            do {
                s = String.fromCharCode(97 + (n % 26)) + s;
                n = Math.floor(n / 26) - 1;
            } while (n >= 0);
            return s;
        }
        return String(idx);
    },

    /** Orden visual de desempate usado en clase: izquierda a derecha, arriba hacia abajo. */
    visualCompare(a, b) {
        const dx = Math.round(a.x) - Math.round(b.x);
        if (Math.abs(dx) > 6) return dx;
        return Math.round(a.y) - Math.round(b.y);
    },

    /** Orden natural por etiqueta (numérico si ambos son números, alfabético si no). */
    labelCompare(a, b) {
        const na = Number(a.label), nb = Number(b.label);
        if (Number.isFinite(na) && Number.isFinite(nb) && a.label.trim() !== '' && b.label.trim() !== '') {
            return na - nb;
        }
        return a.label.localeCompare(b.label, 'es', { numeric: true });
    },

    /**
     * Orden topológico (Kahn) con desempate configurable.
     * Devuelve { ok, order:[nodeIds], cycle:[nodeIds]|null, steps:[...] }.
     */
    topological(g, tieBreak = 'visual') {
        const ids = g.ids();
        const remaining = new Set(ids);
        const labeled = new Set();
        const order = [];
        const steps = [];

        // Predecesores únicos por vértice (ignorando aristas duplicadas, detectando lazos)
        const predsMap = {};
        ids.forEach(id => { predsMap[id] = new Set(); });
        let selfLoopId = null;
        g.edges.forEach(e => {
            if (e.u === e.v) selfLoopId = e.u;
            if (predsMap[e.v]) predsMap[e.v].add(e.u);
        });

        if (selfLoopId !== null) {
            return { ok: false, order: [], cycle: [selfLoopId, selfLoopId], steps: [] };
        }

        const cmp = tieBreak === 'label' ? DagTools.labelCompare : DagTools.visualCompare;

        while (remaining.size > 0) {
            const candidates = [];
            remaining.forEach(id => {
                let ready = true;
                predsMap[id].forEach(p => { if (!labeled.has(p)) ready = false; });
                if (ready) candidates.push(g.node(id));
            });

            if (candidates.length === 0) {
                const cyc = GA.findDirectedCycle(g, Array.from(remaining));
                return { ok: false, order, cycle: cyc || Array.from(remaining), steps };
            }

            candidates.sort(cmp);
            const chosen = candidates[0];
            const prevPreds = Array.from(predsMap[chosen.id]);

            order.push(chosen.id);
            labeled.add(chosen.id);
            remaining.delete(chosen.id);

            steps.push({
                stepIdx: order.length - 1,
                chosenId: chosen.id,
                candidateIds: candidates.map(c => c.id),
                predIds: prevPreds,
                labeledSoFar: Array.from(labeled)
            });
        }

        return { ok: true, order, cycle: null, steps };
    },

    /** Resalta los arcos y nodos de un ciclo dirigido. */
    cycleOverlay(g, cycle) {
        const nodeCls = {};
        const edgeCls = {};
        const cycNodes = new Set(cycle || []);
        g.ids().forEach(id => { nodeCls[id] = cycNodes.has(id) ? 'c-bad' : 'c-dim'; });
        g.edges.forEach(e => {
            let inCyc = false;
            if (cycle && cycle.length >= 2) {
                for (let i = 0; i < cycle.length - 1; i++) {
                    if (e.u === cycle[i] && e.v === cycle[i + 1]) { inCyc = true; break; }
                }
            }
            edgeCls[e.id] = inCyc ? 'c-bad' : 'c-dim';
        });
        return { nodeCls, edgeCls };
    }
};

/* =====================================================================
 * 1. FUNCIÓN ORDINAL (Módulo independiente: g-ordinal)
 * ===================================================================== */
App.register('g-ordinal', (() => {
    let ui = {};
    let editor = null;
    let lastOrdinalMap = null; // { nodeId: labelStr }

    function applyLabelsToGraph() {
        if (!editor || !lastOrdinalMap) return;
        const g = editor.getGraph();
        if (!g.n) return;
        g.nodes.forEach(n => {
            if (lastOrdinalMap[n.id] !== undefined) n.label = lastOrdinalMap[n.id];
        });
        editor.clearOverlay();
        editor.changed();
        Log.add('Se aplicaron las etiquetas ordinales directamente a los vértices del grafo.', 'found');
        Status.set('Etiquetas ordinales aplicadas a los vértices del grafo.', 'found');
    }

    function sendToBellman() {
        if (!editor) return;
        const g = editor.getGraph();
        if (!g.n) return Status.set('Agregue vértices y aristas antes de enviar el grafo a Bellman.', 'warn');

        const clone = g.clone();
        clone.directed = true;
        clone.weighted = true;
        if (lastOrdinalMap) {
            clone.nodes.forEach(n => {
                if (lastOrdinalMap[n.id] !== undefined) n.label = lastOrdinalMap[n.id];
            });
        }
        window._sharedOrdinalGraph = clone;
        if (typeof loadAlgorithm === 'function') {
            loadAlgorithm('g-bellman');
        }
    }

    function run() {
        const g = editor.getGraph();
        ui.out.innerHTML = '';
        ui.alerts.innerHTML = '';
        lastOrdinalMap = null;
        ui.btnApply.disabled = true;
        ui.btnBellman.disabled = true;

        if (g.n === 0) {
            editor.clearOverlay();
            Sim.clear();
            Status.set('Grafo vacío. Agregue vértices y aristas dirigidas (o elija un preset) y pulse <strong>Ejecutar Función Ordinal</strong>.');
            return;
        }

        const startMode = ui.startMode.value;
        const res = DagTools.topological(g, 'visual');
        const frames = [];
        const assigned = {};
        const tableRows = [];

        const buildAnnotations = () => {
            const ann = {};
            Object.entries(assigned).forEach(([id, lbl]) => {
                ann[id] = [{ text: `f=${lbl}`, cls: 'ann-green' }];
            });
            return ann;
        };

        const renderTable = (rows, highlightLast = false) => {
            ui.out.innerHTML = '';
            if (!rows.length) return;
            ui.out.appendChild(
                UI.card('Tabla paso a paso — Función Ordinal',
                    UI.table(
                        ['Paso', 'Candidatos (predecesores listos)', 'Vértice elegido', 'Predecesores', 'Etiqueta f(v)'],
                        rows,
                        { rowCls: i => (highlightLast && i === rows.length - 1 ? 'row-found' : '') }
                    )
                )
            );
        };

        frames.push({
            draw: () => {
                editor.clearOverlay();
                ui.out.innerHTML = '';
                ui.alerts.innerHTML = '';
            },
            log: `Iniciando Función Ordinal sobre |S| = ${g.n}, |A| = ${g.m}. Contador inicia en <strong>${startMode}</strong> (empates: izquierda→derecha, arriba→abajo).`,
            type: 'step',
            formula: `f: S → {${DagTools.ordinalLabel(0, startMode)}, ${DagTools.ordinalLabel(1, startMode)}, …} tal que (u → v) ⇒ f(u) < f(v)`,
            status: 'Iniciando etiquetado por <strong>Función Ordinal</strong>.'
        });

        res.steps.forEach((st, idx) => {
            const ordLbl = DagTools.ordinalLabel(idx, startMode);
            const chosenLabel = g.label(st.chosenId);
            const candText = st.candidateIds.map(id => g.label(id)).join(', ');
            const predText = st.predIds.length ? st.predIds.map(id => `${g.label(id)}(${assigned[id]})`).join(', ') : '∅ (sin predecesores)';

            assigned[st.chosenId] = ordLbl;
            const annSnap = U.deepClone(buildAnnotations());
            const labeledSnap = new Set(st.labeledSoFar);
            const candSnap = new Set(st.candidateIds);

            tableRows.push([
                String(idx + 1),
                candText,
                `<b>${esc(chosenLabel)}</b>`,
                predText,
                `<b>${esc(ordLbl)}</b>`
            ]);
            const rowsSnap = tableRows.map(r => r.slice());

            frames.push({
                draw: () => {
                    const nodeCls = {};
                    const edgeCls = {};
                    g.ids().forEach(id => {
                        if (id === st.chosenId) nodeCls[id] = 'c-current';
                        else if (labeledSnap.has(id)) nodeCls[id] = 'c-perm';
                        else if (candSnap.has(id)) nodeCls[id] = 'c-hl';
                    });
                    g.edges.forEach(e => {
                        if (e.v === st.chosenId && labeledSnap.has(e.u)) edgeCls[e.id] = 'c-path';
                        else if (labeledSnap.has(e.u) && labeledSnap.has(e.v)) edgeCls[e.id] = 'c-hl';
                    });
                    editor.setOverlay({ nodeCls, edgeCls, nodeAnn: annSnap });
                    renderTable(rowsSnap, true);
                },
                log: `Paso ${idx + 1}: candidatos = { ${candText} }. Se elige <strong>${esc(chosenLabel)}</strong> (predecesores: ${predText}) ⇒ <strong>f(${esc(chosenLabel)}) = ${esc(ordLbl)}</strong>.`,
                type: 'compare',
                status: `Paso ${idx + 1}: <strong>f(${esc(chosenLabel)}) = ${esc(ordLbl)}</strong>`
            });
        });

        if (!res.ok) {
            const cycLabels = (res.cycle || []).map(id => g.label(id)).join(' → ');
            const cycOv = DagTools.cycleOverlay(g, res.cycle);
            const annSnap = U.deepClone(buildAnnotations());
            const rowsSnap = tableRows.map(r => r.slice());

            frames.push({
                draw: () => {
                    editor.setOverlay(Object.assign({}, cycOv, { nodeAnn: annSnap }));
                    renderTable(rowsSnap, false);
                    ui.alerts.innerHTML = '';
                    ui.alerts.appendChild(
                        UI.alert(
                            'inconsistency',
                            'Inconsistencia: el grafo contiene un ciclo dirigido',
                            `No quedan vértices con todos sus predecesores etiquetados. Ciclo detectado: <b>${esc(cycLabels)}</b>. Por lo tanto, el grafo <b>no admite función ordinal</b> y no se puede aplicar Bellman.`
                        )
                    );
                },
                log: `INCONSISTENCIA: ciclo dirigido detectado (${cycLabels}). El grafo NO admite función ordinal.`,
                type: 'error',
                status: `<strong>Inconsistencia:</strong> ciclo dirigido <strong>${esc(cycLabels)}</strong>. No existe función ordinal.`,
                statusType: 'error'
            });
        } else {
            const finalMap = {};
            res.order.forEach((id, i) => { finalMap[id] = DagTools.ordinalLabel(i, startMode); });
            const annSnap = U.deepClone(buildAnnotations());
            const rowsSnap = tableRows.map(r => r.slice());
            const orderText = res.order.map((id, i) => `${g.label(id)}→${DagTools.ordinalLabel(i, startMode)}`).join(', ');

            frames.push({
                draw: () => {
                    lastOrdinalMap = finalMap;
                    ui.btnApply.disabled = false;
                    ui.btnBellman.disabled = false;

                    const nodeCls = {};
                    const edgeCls = {};
                    g.ids().forEach(id => { nodeCls[id] = 'c-perm'; });
                    g.edges.forEach(e => { edgeCls[e.id] = 'c-path'; });
                    editor.setOverlay({ nodeCls, edgeCls, nodeAnn: annSnap });

                    renderTable(rowsSnap, false);
                    ui.alerts.innerHTML = '';
                    ui.alerts.appendChild(
                        UI.alert(
                            'ok',
                            'Función Ordinal completada (G es acíclico / DAG)',
                            `Todas las aristas cumplen f(u) &lt; f(v). Asignación: <span class="mono">${esc(orderText)}</span>. Puede aplicar estas etiquetas al grafo o enviar el grafo directamente a <b>Bellman</b>.`
                        )
                    );
                },
                log: `Función Ordinal completada con éxito: ${orderText}. Todas las aristas avanzan en orden creciente.`,
                type: 'found',
                status: `<strong>Función Ordinal válida:</strong> ${res.order.length} vértice(s) etiquetados sin ciclos.`,
                statusType: 'found'
            });
        }

        Sim.load(frames, {
            base: () => {
                editor.clearOverlay();
                ui.out.innerHTML = '';
                ui.alerts.innerHTML = '';
            }
        });
    }

    return {
        run,
        mount({ controls, stage, side }) {
            App.showPlayer(true);
            lastOrdinalMap = null;

            ui.startMode = UI.select([
                ['0', '0, 1, 2, …'],
                ['1', '1, 2, 3, …'],
                ['a', 'a, b, c, …']
            ], '0', () => { if (editor && editor.getGraph().n) run(); });

            ui.btnApply = UI.btn('Aplicar etiquetas al grafo', applyLabelsToGraph, 'btn-secondary', 'Renombra los vértices con su etiqueta ordinal');
            ui.btnApply.disabled = true;
            ui.btnBellman = UI.btn('Llevar a Bellman →', sendToBellman, 'btn-secondary', 'Abre el módulo de Bellman con este grafo ya etiquetado');
            ui.btnBellman.disabled = true;

            controls.append(
                h('div', { class: 'ctrl-row' },
                    UI.field('Contador inicial:', ui.startMode),
                    UI.btn('Ejecutar Función Ordinal', run, 'btn-primary'),
                    ui.btnApply,
                    ui.btnBellman
                )
            );

            const editorHost = h('div');
            ui.alerts = h('div', { class: 'stage-col' });
            ui.out = h('div', { class: 'stage-col' });
            stage.append(editorHost, ui.alerts, ui.out);

            side.appendChild(
                UI.card('Reglas de la Función Ordinal', h('div', {
                    class: 'hint',
                    html: '1. Solo aplica a <b>grafos dirigidos sin ciclos (DAG)</b>.<br>'
                        + '2. En cada paso se elige un vértice sin predecesores o cuyos predecesores ya estén todos etiquetados.<br>'
                        + '3. Empates: se desempata de <b>izquierda a derecha</b> y de <b>arriba hacia abajo</b>.<br>'
                        + '4. Si no existe ningún candidato y faltan vértices, hay un <b>ciclo dirigido</b> (inconsistencia).'
                }))
            );

            editor = new GraphEditor(editorHost, {
                title: 'G = (S, A) — Dirigido',
                height: 350,
                presets: ['bellman-sin-etiquetar', 'bellman-clase', 'bellman-8', 'bellman-ciclo', 'parcial-bellman-dijkstra', 'dirigido'],
                allowDirected: false,
                forceDirected: true,
                allowWeighted: true,
                plainWeights: true,
                onChange: () => {
                    lastOrdinalMap = null;
                    ui.btnApply.disabled = true;
                    ui.btnBellman.disabled = true;
                    ui.out.innerHTML = '';
                    ui.alerts.innerHTML = '';
                    Sim.clear();
                }
            });
        },
        reset() {
            if (editor && editor.getGraph().n) run();
        }
    };
})());

/* =====================================================================
 * 2. ALGORITMO DE BELLMAN (Módulo independiente: g-bellman)
 *    Calcula λ_origen = 0 y λ_j = mín { λ_i + d(i, j) } (o máx) sobre
 *    un grafo dirigido acíclico (DAG) y reconstruye todas las rutas óptimas.
 * ===================================================================== */
App.register('g-bellman', (() => {
    let ui = {};
    let editor = null;

    function syncEndpoints() {
        if (!editor || !ui.src || !ui.dst) return;
        const g = editor.getGraph();
        const prevSrc = ui.src.value;
        const prevDst = ui.dst.value;
        ui.src.innerHTML = '';
        ui.dst.innerHTML = '';

        if (!g.n) {
            ui.src.appendChild(h('option', { value: '' }, '—'));
            ui.dst.appendChild(h('option', { value: '' }, '—'));
            ui.src.disabled = true;
            ui.dst.disabled = true;
            return;
        }

        ui.src.disabled = false;
        ui.dst.disabled = false;

        // Orden sugerido: topológico por etiqueta si es DAG, o por etiqueta natural
        const topo = DagTools.topological(g, 'label');
        const orderedIds = topo.ok ? topo.order : g.nodes.slice().sort(DagTools.labelCompare).map(n => n.id);

        orderedIds.forEach(id => {
            const lbl = g.label(id);
            ui.src.appendChild(h('option', { value: id }, lbl));
            ui.dst.appendChild(h('option', { value: id }, lbl));
        });

        ui.src.value = (prevSrc && g.node(Number(prevSrc))) ? prevSrc : String(orderedIds[0]);
        ui.dst.value = (prevDst && g.node(Number(prevDst))) ? prevDst : String(orderedIds[orderedIds.length - 1]);
    }

    /** Reconstruye todas las rutas óptimas desde src hasta dst en reversa. */
    function reconstructPaths(srcId, dstId, bestPreds, limit = 30) {
        const paths = [];
        const curNodes = [dstId];
        const curEdges = [];

        function dfs(v) {
            if (paths.length >= limit) return;
            if (v === srcId) {
                paths.push({
                    nodes: curNodes.slice().reverse(),
                    edges: curEdges.slice().reverse()
                });
                return;
            }
            const list = bestPreds[v] || [];
            for (const item of list) {
                if (curNodes.includes(item.u)) continue;
                curNodes.push(item.u);
                curEdges.push(item.e.id);
                dfs(item.u);
                curEdges.pop();
                curNodes.pop();
            }
        }
        dfs(dstId);
        return paths;
    }

    function run() {
        const g = editor.getGraph();
        ui.out.innerHTML = '';
        ui.alerts.innerHTML = '';

        if (g.n === 0) {
            editor.clearOverlay();
            Sim.clear();
            Status.set('Grafo vacío. Ingrese los vértices y aristas ponderadas (o elija un preset) y pulse <strong>Ejecutar Bellman</strong>.');
            return;
        }

        const srcId = Number(ui.src.value);
        const dstId = Number(ui.dst.value);
        const optMode = ui.optMode.value; // 'min' | 'max'
        const isMin = optMode === 'min';
        const optSym = isMin ? 'mín' : 'máx';
        const initInf = isMin ? Infinity : -Infinity;

        const topo = DagTools.topological(g, 'label');
        if (!topo.ok) {
            const cycLabels = (topo.cycle || []).map(id => g.label(id)).join(' → ');
            const cycOv = DagTools.cycleOverlay(g, topo.cycle);
            editor.setOverlay(cycOv);
            ui.alerts.appendChild(
                UI.alert(
                    'inconsistency',
                    'Inconsistencia: Bellman no se puede aplicar',
                    `El grafo contiene el ciclo dirigido <b>${esc(cycLabels)}</b>. El algoritmo de Bellman solo funciona en grafos dirigidos acíclicos (ordenados por función ordinal).`
                )
            );
            Log.clear();
            Log.add(`INCONSISTENCIA: ciclo dirigido (${cycLabels}). Bellman NO se aplica.`, 'error');
            Status.set(`<strong>Inconsistencia:</strong> ciclo dirigido <strong>${esc(cycLabels)}</strong>.`, 'error');
            Sim.clear();
            return;
        }

        const order = topo.order;
        const srcPos = order.indexOf(srcId);
        const lambda = {};
        const bestPreds = {};
        const eqRows = [];
        order.forEach(id => { lambda[id] = initInf; bestPreds[id] = []; });

        const frames = [];

        const makeAnn = () => {
            const ann = {};
            order.forEach(id => {
                if (lambda[id] !== initInf) {
                    ann[id] = [{ text: `λ=${U.fmt(lambda[id])}`, cls: id === dstId ? 'ann-green' : 'ann-peach' }];
                }
            });
            return ann;
        };

        const renderEqTable = (rows, hlLast = false) => {
            ui.out.innerHTML = '';
            if (!rows.length) return;
            ui.out.appendChild(
                UI.card(`Ecuaciones de Bellman (${isMin ? 'Camino Mínimo' : 'Camino Máximo'})`,
                    UI.table(
                        ['Vértice j', `Ecuación λⱼ = ${optSym}{λᵢ + d(i, j)}`, 'λⱼ', 'Predecesor(es) óptimo(s)'],
                        rows,
                        { rowCls: i => (hlLast && i === rows.length - 1 ? 'row-active' : '') }
                    )
                )
            );
        };

        // Paso 0: inicialización
        lambda[srcId] = 0;
        eqRows.push([
            `<b>${esc(g.label(srcId))}</b>`,
            `Origen: λ${U.sub(g.label(srcId))} = 0`,
            '<b>0</b>',
            '—'
        ]);
        const initAnn = U.deepClone(makeAnn());
        const initRows = eqRows.map(r => r.slice());

        frames.push({
            draw: () => {
                const nodeCls = { [srcId]: 'c-src' };
                if (dstId !== srcId) nodeCls[dstId] = 'c-dst';
                editor.setOverlay({ nodeCls, nodeAnn: initAnn });
                renderEqTable(initRows, true);
            },
            log: `Bellman (${optSym}): origen <strong>${esc(g.label(srcId))}</strong> → destino <strong>${esc(g.label(dstId))}</strong>. Orden de evaluación: ${order.map(id => g.label(id)).join(' → ')}. Se fija λ(${esc(g.label(srcId))}) = 0.`,
            type: 'step',
            formula: `λⱼ = ${optSym}{ λᵢ + d(i, j) | (i → j) ∈ A }`,
            status: `Inicialización: <strong>λ(${esc(g.label(srcId))}) = 0</strong>.`
        });

        // Evaluar cada vértice j posterior al origen en el orden topológico
        const evaluated = new Set([srcId]);
        for (let idx = 0; idx < order.length; idx++) {
            const j = order[idx];
            if (j === srcId) continue;

            const incoming = g.preds(j); // [{from, e}]
            const terms = [];
            let bestVal = initInf;
            let winners = [];

            incoming.forEach(({ from, e }) => {
                if (lambda[from] === initInf) return;
                const w = g.w(e);
                const cand = lambda[from] + w;
                terms.push({ u: from, e, base: lambda[from], w, total: cand });
                const better = isMin ? cand < bestVal : cand > bestVal;
                if (better) {
                    bestVal = cand;
                    winners = [{ u: from, e, total: cand }];
                } else if (Math.abs(cand - bestVal) < 1e-9) {
                    winners.push({ u: from, e, total: cand });
                }
            });

            if (idx < srcPos || terms.length === 0) {
                evaluated.add(j);
                eqRows.push([
                    esc(g.label(j)),
                    'Sin predecesores alcanzables desde ' + esc(g.label(srcId)),
                    U.fmt(initInf),
                    '—'
                ]);
                const rowsSnap = eqRows.map(r => r.slice());
                const annSnap = U.deepClone(makeAnn());
                const evalSnap = new Set(evaluated);
                frames.push({
                    draw: () => {
                        const nodeCls = { [srcId]: 'c-src' };
                        evalSnap.forEach(id => { if (id !== srcId) nodeCls[id] = lambda[id] === initInf ? 'c-dim' : 'c-perm'; });
                        nodeCls[j] = 'c-dim';
                        editor.setOverlay({ nodeCls, nodeAnn: annSnap });
                        renderEqTable(rowsSnap, true);
                    },
                    log: `Vértice ${esc(g.label(j))}: no es alcanzable desde ${esc(g.label(srcId))} ⇒ λ(${esc(g.label(j))}) = ${U.fmt(initInf)}.`,
                    type: 'discard',
                    status: `<strong>${esc(g.label(j))}</strong> inalcanzable desde ${esc(g.label(srcId))}.`
                });
                continue;
            }

            lambda[j] = bestVal;
            bestPreds[j] = winners;
            evaluated.add(j);

            const exprSymbolic = terms.map(t => `λ(${g.label(t.u)}) + d(${g.label(t.u)},${g.label(j)})`).join(', ');
            const exprNumeric = terms.map(t => `${U.fmt(t.base)} + ${U.fmt(t.w)} = ${U.fmt(t.total)}`).join(' ; ');
            const winText = winners.map(w => `${g.label(w.u)} (${w.e.name})`).join(', ');

            eqRows.push([
                `<b>${esc(g.label(j))}</b>`,
                `<span class="mono">${optSym}{ ${esc(exprNumeric)} }</span>`,
                `<b>${U.fmt(bestVal)}</b>`,
                esc(winText)
            ]);

            const rowsSnap = eqRows.map(r => r.slice());
            const annSnap = U.deepClone(makeAnn());
            const evalSnap = new Set(evaluated);
            const winEdgeIds = new Set(winners.map(w => w.e.id));
            const allTermEdgeIds = new Set(terms.map(t => t.e.id));

            frames.push({
                draw: () => {
                    const nodeCls = {};
                    evalSnap.forEach(id => { nodeCls[id] = 'c-perm'; });
                    nodeCls[srcId] = 'c-src';
                    nodeCls[j] = 'c-current';
                    const edgeCls = {};
                    g.edges.forEach(e => {
                        if (winEdgeIds.has(e.id)) edgeCls[e.id] = 'c-path';
                        else if (allTermEdgeIds.has(e.id)) edgeCls[e.id] = 'c-reject';
                    });
                    editor.setOverlay({ nodeCls, edgeCls, nodeAnn: annSnap });
                    renderEqTable(rowsSnap, true);
                },
                log: `λ(${esc(g.label(j))}) = ${optSym}{ ${esc(exprSymbolic)} } = ${optSym}{ ${esc(exprNumeric)} } = <strong>${U.fmt(bestVal)}</strong> (desde ${esc(winText)}).`,
                type: 'compare',
                formula: `λ(${esc(g.label(j))}) = ${optSym}{ ${esc(exprNumeric)} } = <strong>${U.fmt(bestVal)}</strong>`,
                status: `Evaluando <strong>${esc(g.label(j))}</strong> ⇒ λ = <strong>${U.fmt(bestVal)}</strong>.`
            });
        }

        // Paso final: reconstrucción en reversa de todas las rutas óptimas
        const finalRows = eqRows.map(r => r.slice());
        const finalAnn = U.deepClone(makeAnn());
        const reachable = lambda[dstId] !== initInf;
        const paths = reachable ? reconstructPaths(srcId, dstId, bestPreds) : [];

        const drawPathOverlay = (pathObj) => {
            const nodeCls = {};
            const edgeCls = {};
            const pNodes = new Set(pathObj ? pathObj.nodes : []);
            const pEdges = new Set(pathObj ? pathObj.edges : []);
            g.ids().forEach(id => {
                if (id === srcId) nodeCls[id] = 'c-src';
                else if (id === dstId) nodeCls[id] = 'c-dst';
                else if (pNodes.has(id)) nodeCls[id] = 'c-perm';
                else nodeCls[id] = 'c-dim';
            });
            g.edges.forEach(e => {
                edgeCls[e.id] = pEdges.has(e.id) ? 'c-path' : 'c-dim';
            });
            editor.setOverlay({ nodeCls, edgeCls, nodeAnn: finalAnn });
        };

        frames.push({
            draw: () => {
                renderEqTable(finalRows, false);
                ui.alerts.innerHTML = '';

                if (!reachable || !paths.length) {
                    const nodeCls = { [srcId]: 'c-src', [dstId]: 'c-bad' };
                    editor.setOverlay({ nodeCls, nodeAnn: finalAnn });
                    ui.alerts.appendChild(
                        UI.alert('warn', 'Destino inalcanzable', `No existe camino dirigido desde <b>${esc(g.label(srcId))}</b> hasta <b>${esc(g.label(dstId))}</b>.`)
                    );
                    return;
                }

                drawPathOverlay(paths[0]);
                const pathChips = paths.map((p, i) => {
                    const routeStr = p.nodes.map(id => g.label(id)).join(' → ');
                    const revStr = p.nodes.slice().reverse().map(id => g.label(id)).join(' ← ');
                    return h('div', {
                        class: 'set-item' + (i === 0 ? ' active' : ''),
                        onclick: e => {
                            $$('.set-item', e.currentTarget.parentNode).forEach(el => el.classList.remove('active'));
                            e.currentTarget.classList.add('active');
                            drawPathOverlay(p);
                        }
                    },
                        h('span', { html: `<b>Ruta ${i + 1}:</b> ${esc(routeStr)}` }),
                        h('span', { class: 'muted', html: `(reversa: ${esc(revStr)})` }),
                        h('span', { class: 'pill ok', text: `Costo = ${U.fmt(lambda[dstId])}` })
                    );
                });

                ui.out.appendChild(
                    UI.card(
                        `Ruta(s) ${isMin ? 'Mínima(s)' : 'Máxima(s)'} Reconstruida(s) (${paths.length})`,
                        h('div', { class: 'set-list' }, pathChips)
                    )
                );
            },
            log: reachable
                ? `Resultado Bellman: costo óptimo λ(${esc(g.label(dstId))}) = <strong>${U.fmt(lambda[dstId])}</strong>. Ruta(s): ${paths.map(p => p.nodes.map(id => g.label(id)).join(' → ')).join(' | ')}.`
                : `No existe ruta dirigida de ${esc(g.label(srcId))} a ${esc(g.label(dstId))}.`,
            type: reachable ? 'found' : 'notfound',
            status: reachable
                ? `<strong>Bellman finalizado:</strong> costo óptimo = <strong>${U.fmt(lambda[dstId])}</strong> (${paths.length} ruta(s)).`
                : `<strong>Inalcanzable:</strong> no hay camino de ${esc(g.label(srcId))} a ${esc(g.label(dstId))}.`,
            statusType: reachable ? 'found' : 'notfound'
        });

        Sim.load(frames, {
            base: () => {
                editor.clearOverlay();
                ui.out.innerHTML = '';
                ui.alerts.innerHTML = '';
            }
        });
    }

    return {
        run,
        mount({ controls, stage, side }) {
            App.showPlayer(true);

            ui.src = h('select', { class: 'input-select' });
            ui.dst = h('select', { class: 'input-select' });
            ui.optMode = UI.select([['min', 'Camino mínimo (mín)'], ['max', 'Camino máximo (máx)']], 'min', () => {
                if (editor && editor.getGraph().n) run();
            });

            controls.append(
                h('div', { class: 'ctrl-row' },
                    UI.field('Origen:', ui.src),
                    UI.field('Destino:', ui.dst),
                    UI.field('Criterio:', ui.optMode),
                    UI.btn('Ejecutar Bellman', run, 'btn-primary'),
                    UI.btn('Ir a Función Ordinal', () => {
                        if (typeof loadAlgorithm === 'function') loadAlgorithm('g-ordinal');
                    }, 'btn-secondary', 'Abrir Función Ordinal por separado')
                )
            );

            const editorHost = h('div');
            ui.alerts = h('div', { class: 'stage-col' });
            ui.out = h('div', { class: 'stage-col' });
            stage.append(editorHost, ui.alerts, ui.out);

            side.appendChild(
                UI.card('Ecuación de Bellman', h('div', {
                    class: 'hint',
                    html: '• Requiere un <b>grafo dirigido acíclico (DAG)</b> y ponderado.<br>'
                        + '• Se fija <b>λ(origen) = 0</b> y se avanza en orden ordinal:<br>'
                        + '&nbsp;&nbsp;<code>λⱼ = mín { λᵢ + d(i, j) }</code><br>'
                        + '• Al terminar, las rutas óptimas se reconstruyen en reversa desde el destino.'
                }))
            );

            const incomingGraph = window._sharedOrdinalGraph;
            window._sharedOrdinalGraph = null;

            editor = new GraphEditor(editorHost, {
                title: 'G = (S, A) — Dirigido y Ponderado',
                height: 350,
                graph: incomingGraph || undefined,
                startEmpty: !incomingGraph,
                presets: ['bellman-clase', 'parcial-bellman-dijkstra', 'bellman-rutas', 'bellman-8', 'bellman-ciclo'],
                allowDirected: false,
                forceDirected: true,
                allowWeighted: false,
                forceWeighted: true,
                plainWeights: true,
                onChange: () => {
                    syncEndpoints();
                    ui.out.innerHTML = '';
                    ui.alerts.innerHTML = '';
                    Sim.clear();
                }
            });

            syncEndpoints();
            if (incomingGraph) {
                Status.set('Grafo etiquetado recibido desde <strong>Función Ordinal</strong>. Verifique los pesos y pulse <strong>Ejecutar Bellman</strong>.', 'found');
            }
        },
        reset() {
            if (editor && editor.getGraph().n) run();
        }
    };
})());
