/* =====================================================================
 * grafos_conjuntos.js — BUSCADOR Y CLASIFICADOR DE CONJUNTOS CON SELECTORES
 *   Módulo 2: Grafos (Subgrupo F)
 *   Permite filtrar combinaciones simultáneas (Máximo, Maximal, Mínimo,
 *   Minimal, Independiente, Dominante, Conexo, Total, Perfecto y Tamaño)
 *   sobre:
 *     · Independientes de vértices  (α(G), i(G))
 *     · Independientes de aristas / Pareamientos (α'(G))
 *     · Dominantes de vértices      (γ(G), Γ(G))
 *     · Cubrimientos de vértices    (τ(G))
 *     · Cubrimientos de aristas     (ρ(G))
 *   Incluye además un verificador interactivo para evaluar un conjunto
 *   elegido manualmente por el usuario.
 * ===================================================================== */
'use strict';

const GraphSetAnalyzer = {
    MAX_EXACT: 18,

    /** Precalcula adyacencias no dirigidas (detectando lazos). */
    vertexContext(g) {
        const ids = g.ids();
        const n = ids.length;
        const ix = {};
        ids.forEach((id, i) => { ix[id] = i; });
        const nb = ids.map(() => 0);
        const selfLoop = ids.map(() => false);
        const simpleEdges = [];
        const edgeSeen = new Set();

        g.edges.forEach(e => {
            const a = ix[e.u], b = ix[e.v];
            if (a === undefined || b === undefined) return;
            if (a === b) {
                selfLoop[a] = true;
                return;
            }
            nb[a] |= (1 << b);
            nb[b] |= (1 << a);
            const key = a < b ? `${a}-${b}` : `${b}-${a}`;
            if (!edgeSeen.has(key)) {
                edgeSeen.add(key);
                simpleEdges.push([a, b]);
            }
        });

        return { ids, n, ix, nb, selfLoop, simpleEdges };
    },

    /** Precalcula incidencias de aristas para conjuntos de aristas. */
    edgeContext(g) {
        const ids = g.ids();
        const n = ids.length;
        const ix = {};
        ids.forEach((id, i) => { ix[id] = i; });
        const edges = g.edges.slice();
        const m = edges.length;
        const endpoints = edges.map(e => [ix[e.u], ix[e.v]]);
        const isLoop = edges.map(e => e.u === e.v);
        const vMask = edges.map((e, i) => (1 << endpoints[i][0]) | (1 << endpoints[i][1]));
        const hasIsolated = ids.some(id => g.incident(id).length === 0);
        const fullV = n > 0 ? ((1 << n) - 1) : 0;
        return { ids, n, ix, edges, m, endpoints, isLoop, vMask, hasIsolated, fullV };
    },

    isIndependentVertexMask(mask, ctx) {
        for (let i = 0; i < ctx.n; i++) {
            if (!(mask & (1 << i))) continue;
            if (ctx.selfLoop[i]) return false;
            if (ctx.nb[i] & mask) return false;
        }
        return true;
    },

    isDominatingVertexMask(mask, ctx) {
        if (mask === 0) return false;
        let covered = mask;
        for (let i = 0; i < ctx.n; i++) {
            if (mask & (1 << i)) covered |= ctx.nb[i];
        }
        return covered === ((1 << ctx.n) - 1);
    },

    isTotalDominatingMask(mask, ctx) {
        if (mask === 0) return false;
        let covered = 0;
        for (let i = 0; i < ctx.n; i++) {
            if (mask & (1 << i)) covered |= ctx.nb[i];
        }
        return covered === ((1 << ctx.n) - 1);
    },

    isVertexCoverMask(mask, ctx) {
        for (let i = 0; i < ctx.n; i++) {
            if (ctx.selfLoop[i] && !(mask & (1 << i))) return false;
        }
        for (const [a, b] of ctx.simpleEdges) {
            if (!(mask & (1 << a)) && !(mask & (1 << b))) return false;
        }
        return true;
    },

    isConnectedVertexMask(mask, ctx) {
        if (mask === 0) return false;
        let first = -1;
        for (let i = 0; i < ctx.n; i++) {
            if (mask & (1 << i)) { first = i; break; }
        }
        let seen = 1 << first;
        const q = [first];
        while (q.length) {
            const u = q.shift();
            let adj = ctx.nb[u] & mask & ~seen;
            while (adj) {
                const lsb = adj & -adj;
                const v = Math.clz32(lsb) ^ 31;
                seen |= lsb;
                q.push(v);
                adj &= adj - 1;
            }
        }
        return seen === mask;
    },

    isMatchingEdgeMask(mask, ectx) {
        let usedV = 0;
        for (let i = 0; i < ectx.m; i++) {
            if (!(mask & (1 << i))) continue;
            if (ectx.isLoop[i]) return false;
            if (usedV & ectx.vMask[i]) return false;
            usedV |= ectx.vMask[i];
        }
        return true;
    },

    isEdgeCoverMask(mask, ectx) {
        if (ectx.n === 0 || ectx.hasIsolated) return false;
        let cov = 0;
        for (let i = 0; i < ectx.m; i++) {
            if (mask & (1 << i)) cov |= ectx.vMask[i];
        }
        return cov === ectx.fullV;
    },

    /**
     * Enumera y clasifica todos los conjuntos válidos no vacíos de una familia.
     * family: 'indep-v' | 'indep-e' | 'dom-v' | 'cover-v' | 'cover-e'
     */
    analyze(g, family) {
        const isEdgeFamily = family === 'indep-e' || family === 'cover-e';

        if (!isEdgeFamily) {
            const ctx = this.vertexContext(g);
            if (ctx.n === 0) return { empty: true, items: [], metrics: {} };
            if (ctx.n > this.MAX_EXACT) {
                return { tooBig: true, limit: this.MAX_EXACT, count: ctx.n, kind: 'vértices', items: [], metrics: {} };
            }

            const totalMasks = 1 << ctx.n;
            const valid = new Uint8Array(totalMasks);
            const raw = [];

            for (let mask = 1; mask < totalMasks; mask++) {
                let ok = false;
                if (family === 'indep-v') ok = this.isIndependentVertexMask(mask, ctx);
                else if (family === 'dom-v') ok = this.isDominatingVertexMask(mask, ctx);
                else if (family === 'cover-v') ok = this.isVertexCoverMask(mask, ctx);
                if (ok) {
                    valid[mask] = 1;
                    raw.push(mask);
                }
            }

            if (!raw.length) return { items: [], metrics: { total: 0 }, isEdgeFamily: false };

            let maxSize = 0, minSize = Infinity;
            raw.forEach(m => {
                const sz = U.popcount(m);
                if (sz > maxSize) maxSize = sz;
                if (sz < minSize) minSize = sz;
            });

            const items = raw.map(mask => {
                const size = U.popcount(mask);
                // Maximal: no existe superconjunto propio válido
                let maximal = true;
                for (let i = 0; i < ctx.n; i++) {
                    if (!(mask & (1 << i)) && valid[mask | (1 << i)]) {
                        maximal = false;
                        break;
                    }
                }
                // Minimal: no existe subconjunto propio NO VACÍO válido
                let minimal = true;
                for (let i = 0; i < ctx.n; i++) {
                    if (mask & (1 << i)) {
                        const sub = mask ^ (1 << i);
                        if (sub !== 0 && valid[sub]) {
                            minimal = false;
                            break;
                        }
                    }
                }

                const indep = family === 'indep-v' ? true : this.isIndependentVertexMask(mask, ctx);
                const dom = family === 'dom-v' ? true : this.isDominatingVertexMask(mask, ctx);
                const conn = this.isConnectedVertexMask(mask, ctx);
                const totalDom = dom ? this.isTotalDominatingMask(mask, ctx) : false;

                const memberIds = U.maskToIdx(mask, ctx.n).map(i => ctx.ids[i]);
                const labels = memberIds.map(id => g.label(id));

                return {
                    mask,
                    size,
                    memberIds,
                    labels,
                    text: U.setStr(labels),
                    props: {
                        maximo: size === maxSize,
                        maximal,
                        minimo: size === minSize,
                        minimal,
                        independiente: indep,
                        dominante: dom,
                        conexo: conn,
                        total: totalDom,
                        perfecto: false
                    }
                };
            });

            // Métricas adicionales: i(G) = menor maximal en independientes; Γ(G) = mayor minimal en dominantes
            const maximals = items.filter(it => it.props.maximal);
            const minimals = items.filter(it => it.props.minimal);
            const minMaximal = maximals.length ? Math.min(...maximals.map(x => x.size)) : null;
            const maxMinimal = minimals.length ? Math.max(...minimals.map(x => x.size)) : null;

            items.sort((a, b) => {
                if (family === 'indep-v') {
                    return (b.props.maximo - a.props.maximo) || (b.props.maximal - a.props.maximal) || (b.size - a.size) || a.text.localeCompare(b.text);
                }
                return (b.props.minimo - a.props.minimo) || (b.props.minimal - a.props.minimal) || (a.size - b.size) || a.text.localeCompare(b.text);
            });

            return {
                isEdgeFamily: false,
                items,
                metrics: {
                    total: items.length,
                    maxSize,
                    minSize,
                    maximalCount: maximals.length,
                    minimalCount: minimals.length,
                    minMaximal,
                    maxMinimal
                }
            };
        } else {
            const ectx = this.edgeContext(g);
            if (ectx.n === 0 || ectx.m === 0) return { empty: true, items: [], metrics: {}, isEdgeFamily: true };
            if (family === 'cover-e' && ectx.hasIsolated) {
                return {
                    impossible: 'El grafo tiene vértices aislados: NO existe ningún cubrimiento de aristas (ρ(G) indefinido).',
                    items: [],
                    metrics: { total: 0 },
                    isEdgeFamily: true
                };
            }
            if (ectx.m > this.MAX_EXACT) {
                return { tooBig: true, limit: this.MAX_EXACT, count: ectx.m, kind: 'aristas', items: [], metrics: {}, isEdgeFamily: true };
            }

            const totalMasks = 1 << ectx.m;
            const valid = new Uint8Array(totalMasks);
            const raw = [];

            for (let mask = 1; mask < totalMasks; mask++) {
                let ok = false;
                if (family === 'indep-e') ok = this.isMatchingEdgeMask(mask, ectx);
                else if (family === 'cover-e') ok = this.isEdgeCoverMask(mask, ectx);
                if (ok) {
                    valid[mask] = 1;
                    raw.push(mask);
                }
            }

            if (!raw.length) return { items: [], metrics: { total: 0 }, isEdgeFamily: true };

            let maxSize = 0, minSize = Infinity;
            raw.forEach(m => {
                const sz = U.popcount(m);
                if (sz > maxSize) maxSize = sz;
                if (sz < minSize) minSize = sz;
            });

            const items = raw.map(mask => {
                const size = U.popcount(mask);
                let maximal = true;
                for (let i = 0; i < ectx.m; i++) {
                    if (!(mask & (1 << i)) && valid[mask | (1 << i)]) {
                        maximal = false;
                        break;
                    }
                }
                let minimal = true;
                for (let i = 0; i < ectx.m; i++) {
                    if (mask & (1 << i)) {
                        const sub = mask ^ (1 << i);
                        if (sub !== 0 && valid[sub]) {
                            minimal = false;
                            break;
                        }
                    }
                }

                const indep = family === 'indep-e' ? true : this.isMatchingEdgeMask(mask, ectx);
                const covAll = this.isEdgeCoverMask(mask, ectx);
                const perfecto = indep && (size * 2 === ectx.n) && ectx.n > 0;

                const memberIds = U.maskToIdx(mask, ectx.m).map(i => ectx.edges[i].id);
                const labels = memberIds.map(id => {
                    const e = g.edge(id);
                    return `${e.name}(${g.edgeStr(e)})`;
                });

                return {
                    mask,
                    size,
                    memberIds,
                    labels,
                    text: U.setStr(labels),
                    props: {
                        maximo: size === maxSize,
                        maximal,
                        minimo: size === minSize,
                        minimal,
                        independiente: indep,
                        dominante: covAll,
                        conexo: false,
                        total: false,
                        perfecto
                    }
                };
            });

            const maximals = items.filter(it => it.props.maximal);
            const minimals = items.filter(it => it.props.minimal);
            const minMaximal = maximals.length ? Math.min(...maximals.map(x => x.size)) : null;
            const maxMinimal = minimals.length ? Math.max(...minimals.map(x => x.size)) : null;

            items.sort((a, b) => {
                if (family === 'indep-e') {
                    return (b.props.maximo - a.props.maximo) || (b.props.maximal - a.props.maximal) || (b.size - a.size) || a.text.localeCompare(b.text);
                }
                return (b.props.minimo - a.props.minimo) || (b.props.minimal - a.props.minimal) || (a.size - b.size) || a.text.localeCompare(b.text);
            });

            return {
                isEdgeFamily: true,
                items,
                metrics: {
                    total: items.length,
                    maxSize,
                    minSize,
                    maximalCount: maximals.length,
                    minimalCount: minimals.length,
                    minMaximal,
                    maxMinimal
                }
            };
        }
    }
};

/* =====================================================================
 * REGISTRO DEL MÓDULO: g-buscador-conjuntos
 * ===================================================================== */
App.register('g-buscador-conjuntos', (() => {
    const FAMILIES = [
        ['indep-v', 'Independientes de vértices — α(G)'],
        ['indep-e', 'Independientes de aristas / Pareamientos — α′(G)'],
        ['dom-v', 'Dominantes de vértices — γ(G)'],
        ['cover-v', 'Cubrimientos de vértices (Envolvente) — τ(G)'],
        ['cover-e', 'Cubrimientos de aristas (Envolvente) — ρ(G)']
    ];

    const SELECTOR_DEFS = [
        { key: 'maximo', label: 'Máximo', desc: 'Cardinalidad máxima de la familia', families: ['indep-v', 'indep-e', 'dom-v', 'cover-v', 'cover-e'] },
        { key: 'maximal', label: 'Maximal', desc: 'No se puede agregar ningún elemento sin perder la propiedad', families: ['indep-v', 'indep-e', 'dom-v', 'cover-v', 'cover-e'] },
        { key: 'minimo', label: 'Mínimo', desc: 'Cardinalidad mínima de la familia', families: ['indep-v', 'indep-e', 'dom-v', 'cover-v', 'cover-e'] },
        { key: 'minimal', label: 'Minimal', desc: 'No se puede quitar ningún elemento sin perder la propiedad', families: ['indep-v', 'indep-e', 'dom-v', 'cover-v', 'cover-e'] },
        { key: 'independiente', label: 'Independiente', desc: 'Ningún par de elementos es adyacente/incidente', families: ['dom-v', 'cover-v', 'cover-e'] },
        { key: 'dominante', label: 'Dominante / Cubre S', desc: 'Todo vértice fuera del conjunto tiene un vecino dentro', families: ['indep-v', 'cover-v'] },
        { key: 'conexo', label: 'Conexo', desc: 'El subgrafo inducido G[X] es conexo', families: ['dom-v', 'cover-v'] },
        { key: 'total', label: 'Total', desc: 'Todo vértice (incluso los de X) tiene al menos un vecino en X', families: ['dom-v'] },
        { key: 'perfecto', label: 'Perfecto', desc: 'Satura todos los vértices (2|M| = |S|)', families: ['indep-e'] }
    ];

    const TRI_OPTS = [
        ['any', 'Indiferente'],
        ['yes', 'Sí'],
        ['no', 'No']
    ];

    let ui = {};
    let editor = null;
    let currentAnalysis = null;
    let currentFiltered = [];
    let selectedItemIdx = -1;
    let manualSelection = new Set();

    function highlightItem(item) {
        if (!editor || !item) {
            if (editor) editor.clearOverlay();
            return;
        }
        const g = editor.getGraph();
        if (!currentAnalysis.isEdgeFamily) {
            const nodeCls = {};
            const edgeCls = {};
            const setIds = new Set(item.memberIds);
            g.ids().forEach(id => {
                if (setIds.has(id)) {
                    nodeCls[id] = 'c-perm';
                } else {
                    const dominated = g.neighbors(id).some(nb => setIds.has(nb));
                    nodeCls[id] = dominated ? 'c-hl' : 'c-dim';
                }
            });
            g.edges.forEach(e => {
                if (setIds.has(e.u) && setIds.has(e.v)) edgeCls[e.id] = 'c-path';
                else if (setIds.has(e.u) || setIds.has(e.v)) edgeCls[e.id] = 'c-hl';
                else edgeCls[e.id] = 'c-dim';
            });
            editor.setOverlay({ nodeCls, edgeCls });
        } else {
            const nodeCls = {};
            const edgeCls = {};
            const setIds = new Set(item.memberIds);
            const sat = new Set();
            g.edges.forEach(e => {
                if (setIds.has(e.id)) {
                    edgeCls[e.id] = 'c-match';
                    sat.add(e.u);
                    sat.add(e.v);
                } else {
                    edgeCls[e.id] = 'c-dim';
                }
            });
            g.ids().forEach(id => {
                nodeCls[id] = sat.has(id) ? 'c-sat' : 'c-free';
            });
            editor.setOverlay({ nodeCls, edgeCls });
        }
    }

    function activeFilterSummary() {
        const fam = ui.family.value;
        const active = [];
        SELECTOR_DEFS.forEach(def => {
            if (!def.families.includes(fam)) return;
            const v = ui.selectors[def.key].value;
            if (v !== 'any') active.push(`${def.label} = ${v === 'yes' ? 'Sí' : 'No'}`);
        });
        if (ui.sizeSel.value !== 'any') {
            active.push(`|X| = ${ui.sizeSel.value}`);
        }
        return active;
    }

    function syncSelectorVisibility() {
        const fam = ui.family.value;
        SELECTOR_DEFS.forEach(def => {
            const visible = def.families.includes(fam);
            ui.selectorWraps[def.key].style.display = visible ? 'inline-flex' : 'none';
            if (!visible) ui.selectors[def.key].value = 'any';
        });
    }

    function syncSizeOptions() {
        const prev = ui.sizeSel.value;
        ui.sizeSel.innerHTML = '';
        ui.sizeSel.appendChild(h('option', { value: 'any' }, 'Cualquiera'));
        if (currentAnalysis && currentAnalysis.items.length) {
            const sizes = Array.from(new Set(currentAnalysis.items.map(it => it.size))).sort((a, b) => a - b);
            sizes.forEach(sz => ui.sizeSel.appendChild(h('option', { value: String(sz) }, String(sz))));
            if (sizes.map(String).includes(prev)) ui.sizeSel.value = prev;
        }
    }

    function renderQuickCombos() {
        const fam = ui.family.value;
        ui.quickBar.innerHTML = '';
        const presets = [];

        if (fam === 'indep-v') {
            presets.push(['Máximo y Maximal', { maximo: 'yes', maximal: 'yes' }]);
            presets.push(['Maximal pero NO Máximo', { maximal: 'yes', maximo: 'no' }]);
            presets.push(['Máximo y Dominante', { maximo: 'yes', dominante: 'yes' }]);
            presets.push(['Todos los Maximales', { maximal: 'yes' }]);
        } else if (fam === 'indep-e') {
            presets.push(['Máximo y Maximal', { maximo: 'yes', maximal: 'yes' }]);
            presets.push(['Maximal pero NO Máximo', { maximal: 'yes', maximo: 'no' }]);
            presets.push(['Máximo y Perfecto', { maximo: 'yes', perfecto: 'yes' }]);
        } else if (fam === 'dom-v') {
            presets.push(['Mínimo y Minimal', { minimo: 'yes', minimal: 'yes' }]);
            presets.push(['Minimal pero NO Mínimo', { minimal: 'yes', minimo: 'no' }]);
            presets.push(['Mínimo y Conexo', { minimo: 'yes', conexo: 'yes' }]);
            presets.push(['Minimal e Independiente', { minimal: 'yes', independiente: 'yes' }]);
            presets.push(['Mínimo y Total', { minimo: 'yes', total: 'yes' }]);
        } else if (fam === 'cover-v') {
            presets.push(['Mínimo y Minimal', { minimo: 'yes', minimal: 'yes' }]);
            presets.push(['Minimal pero NO Mínimo', { minimal: 'yes', minimo: 'no' }]);
            presets.push(['Mínimo y Conexo', { minimo: 'yes', conexo: 'yes' }]);
        } else if (fam === 'cover-e') {
            presets.push(['Mínimo y Minimal', { minimo: 'yes', minimal: 'yes' }]);
            presets.push(['Minimal pero NO Mínimo', { minimal: 'yes', minimo: 'no' }]);
        }

        ui.quickBar.appendChild(h('span', { class: 'input-label', text: 'Atajos:' }));
        presets.forEach(([label, cfg]) => {
            ui.quickBar.appendChild(
                UI.btn(label, () => {
                    resetSelectors(false);
                    Object.entries(cfg).forEach(([k, v]) => {
                        if (ui.selectors[k]) ui.selectors[k].value = v;
                    });
                    applyFilters(true);
                }, 'btn-small')
            );
        });
        ui.quickBar.appendChild(UI.btn('Limpiar selectores', () => resetSelectors(true), 'btn-small'));
    }

    function resetSelectors(runAfter = true) {
        SELECTOR_DEFS.forEach(def => { ui.selectors[def.key].value = 'any'; });
        ui.sizeSel.value = 'any';
        ui.logicMode.value = 'and';
        if (runAfter) applyFilters(true);
    }

    function renderTags(item, fam) {
        const pills = [];
        const add = (cond, text, cls) => { if (cond) pills.push(h('span', { class: 'pill ' + cls, text })); };
        add(item.props.maximo, 'Máximo', 'ok');
        add(item.props.maximal, 'Maximal', 'peach');
        add(item.props.minimo, 'Mínimo', 'blue');
        add(item.props.minimal, 'Minimal', '');
        if (fam !== 'indep-v' && fam !== 'indep-e') add(item.props.independiente, 'Indep.', 'ok');
        if (fam === 'indep-v' || fam === 'cover-v') add(item.props.dominante, 'Dom.', 'blue');
        if (fam === 'dom-v' || fam === 'cover-v') add(item.props.conexo, 'Conexo', 'peach');
        if (fam === 'dom-v') add(item.props.total, 'Total', 'blue');
        if (fam === 'indep-e') add(item.props.perfecto, 'Perfecto', 'ok');
        return pills;
    }

    function renderMetricsBar() {
        ui.metricsBox.innerHTML = '';
        if (!currentAnalysis || currentAnalysis.empty || currentAnalysis.tooBig || currentAnalysis.impossible || !currentAnalysis.items.length) return;
        const m = currentAnalysis.metrics;
        const fam = ui.family.value;
        const cards = [];

        if (fam === 'indep-v') {
            cards.push(['α(G) Máximo', m.maxSize, 'mayor independiente']);
            cards.push(['i(G) Maximal mín.', m.minMaximal ?? '—', 'menor maximal']);
            cards.push(['Maximales', m.maximalCount, `de ${m.total} válidos`]);
            cards.push(['Coincidencias', currentFiltered.length, 'según selectores']);
        } else if (fam === 'indep-e') {
            cards.push(['α′(G) Máximo', m.maxSize, 'mayor pareamiento']);
            cards.push(['Maximal mín.', m.minMaximal ?? '—', 'menor maximal']);
            cards.push(['Maximales', m.maximalCount, `de ${m.total} válidos`]);
            cards.push(['Coincidencias', currentFiltered.length, 'según selectores']);
        } else if (fam === 'dom-v') {
            cards.push(['γ(G) Mínimo', m.minSize, 'menor dominante']);
            cards.push(['Γ(G) Minimal máx.', m.maxMinimal ?? '—', 'mayor minimal']);
            cards.push(['Minimales', m.minimalCount, `de ${m.total} válidos`]);
            cards.push(['Coincidencias', currentFiltered.length, 'según selectores']);
        } else if (fam === 'cover-v') {
            cards.push(['τ(G) Mínimo', m.minSize, 'menor cubrimiento']);
            cards.push(['Minimal máx.', m.maxMinimal ?? '—', 'mayor minimal']);
            cards.push(['Minimales', m.minimalCount, `de ${m.total} válidos`]);
            cards.push(['Coincidencias', currentFiltered.length, 'según selectores']);
        } else {
            cards.push(['ρ(G) Mínimo', m.minSize, 'menor cubrimiento']);
            cards.push(['Minimal máx.', m.maxMinimal ?? '—', 'mayor minimal']);
            cards.push(['Minimales', m.minimalCount, `de ${m.total} válidos`]);
            cards.push(['Coincidencias', currentFiltered.length, 'según selectores']);
        }

        ui.metricsBox.appendChild(
            h('div', { class: 'blk-cost-grid' },
                cards.map(([lbl, val, sub]) =>
                    h('div', { class: 'blk-cost-item' },
                        h('span', { class: 'blk-cost-label', text: lbl }),
                        h('strong', { class: 'blk-cost-val', text: String(val) }),
                        h('span', { class: 'blk-cost-sub', text: sub })
                    )
                )
            )
        );
    }

    function renderManualChecker() {
        ui.checkerBox.innerHTML = '';
        const g = editor.getGraph();
        const fam = ui.family.value;
        const isEdge = fam === 'indep-e' || fam === 'cover-e';
        const universe = isEdge ? g.edges : g.nodes;

        if (!universe.length) {
            ui.checkerBox.appendChild(h('div', { class: 'muted', text: 'Agregue elementos al grafo para verificar un conjunto manualmente.' }));
            return;
        }

        // Mantener solo IDs existentes
        const validIds = new Set(universe.map(x => x.id));
        Array.from(manualSelection).forEach(id => { if (!validIds.has(id)) manualSelection.delete(id); });

        const chips = h('div', { class: 'gb-chips' },
            universe.map(el => {
                const label = isEdge ? `${el.name}(${g.edgeStr(el)})` : el.label;
                const active = manualSelection.has(el.id);
                return h('button', {
                    type: 'button',
                    class: 'chip' + (active ? ' active' : ''),
                    text: label,
                    onclick: () => {
                        if (manualSelection.has(el.id)) manualSelection.delete(el.id);
                        else manualSelection.add(el.id);
                        renderManualChecker();
                    }
                });
            }),
            manualSelection.size
                ? UI.btn('Limpiar selección', () => { manualSelection.clear(); editor.clearOverlay(); renderManualChecker(); }, 'btn-small')
                : null
        );

        const verdictBox = h('div', { class: 'set-verdict-box' });

        if (manualSelection.size === 0) {
            verdictBox.appendChild(h('span', { class: 'muted', text: 'Marque uno o más elementos arriba para determinar si el conjunto es máximo, maximal, mínimo, minimal, etc.' }));
        } else {
            const chosenIds = Array.from(manualSelection);
            const chosenLabels = chosenIds.map(id => isEdge ? `${g.edge(id).name}(${g.edgeStr(g.edge(id))})` : g.label(id));

            // Construir máscara del conjunto manual y buscarlo en el análisis exacto
            let match = null;
            if (currentAnalysis && currentAnalysis.items.length) {
                const sortedKey = chosenIds.slice().sort((a, b) => a - b).join(',');
                match = currentAnalysis.items.find(it => it.memberIds.slice().sort((a, b) => a - b).join(',') === sortedKey);
            }

            if (match) {
                highlightItem(match);
                const visibleDefs = SELECTOR_DEFS.filter(d => d.families.includes(fam));
                verdictBox.append(
                    h('div', { class: 'set-verdict-head ok', html: `<strong>X = ${esc(U.setStr(chosenLabels))}</strong> (|X| = ${match.size}) — <b>ES un conjunto válido</b> de esta familia.` }),
                    h('div', { class: 'set-verdict-grid' },
                        visibleDefs.map(d => {
                            const ok = !!match.props[d.key];
                            return h('span', {
                                class: 'pill ' + (ok ? 'ok' : 'bad'),
                                title: d.desc,
                                text: `${ok ? '✔' : '✖'} ${d.label}`
                            });
                        })
                    )
                );
            } else if (currentAnalysis && (currentAnalysis.tooBig || currentAnalysis.impossible)) {
                verdictBox.appendChild(h('div', { class: 'muted', text: currentAnalysis.impossible || 'El grafo supera el límite de enumeración exacta.' }));
            } else {
                const reason = fam === 'indep-v'
                    ? 'Contiene al menos dos vértices adyacentes (o un lazo), por lo que NO es independiente.'
                    : fam === 'indep-e'
                        ? 'Contiene aristas que comparten un vértice (o un lazo), por lo que NO es un pareamiento.'
                        : fam === 'dom-v'
                            ? 'Queda al menos un vértice fuera de X sin vecino en X, por lo que NO es dominante.'
                            : fam === 'cover-v'
                                ? 'Queda al menos una arista sin extremo en X, por lo que NO cubre todas las aristas.'
                                : 'Queda al menos un vértice sin arista incidente en X, por lo que NO es cubrimiento de aristas.';
                verdictBox.appendChild(
                    h('div', { class: 'set-verdict-head bad', html: `<strong>X = ${esc(U.setStr(chosenLabels))}</strong> — <b>NO pertenece</b> a esta familia. ${reason}` })
                );
            }
        }

        ui.checkerBox.append(chips, verdictBox);
    }

    function applyFilters(loadSim = true) {
        const fam = ui.family.value;
        const logic = ui.logicMode.value; // 'and' | 'or'
        const sizeVal = ui.sizeSel.value;

        ui.resultsBox.innerHTML = '';
        selectedItemIdx = -1;

        if (!currentAnalysis || currentAnalysis.empty) {
            currentFiltered = [];
            renderMetricsBar();
            ui.resultsBox.appendChild(h('div', { class: 'blk-empty-state', html: 'El grafo está vacío. Agregue vértices y aristas arriba o seleccione un preset de clase.' }));
            Sim.clear();
            return;
        }
        if (currentAnalysis.impossible) {
            currentFiltered = [];
            renderMetricsBar();
            ui.resultsBox.appendChild(UI.alert('warn', 'Familia vacía en este grafo', currentAnalysis.impossible));
            Status.set(currentAnalysis.impossible, 'warn');
            Sim.clear();
            return;
        }
        if (currentAnalysis.tooBig) {
            currentFiltered = [];
            renderMetricsBar();
            ui.resultsBox.appendChild(UI.alert('warn', 'Límite de enumeración exacta', `El grafo tiene ${currentAnalysis.count} ${currentAnalysis.kind} (límite exacto: ${currentAnalysis.limit}). Reduzca el grafo para enumerar los 2ⁿ subconjuntos.`));
            Sim.clear();
            return;
        }

        const activeConds = [];
        SELECTOR_DEFS.forEach(def => {
            if (!def.families.includes(fam)) return;
            const val = ui.selectors[def.key].value;
            if (val !== 'any') activeConds.push({ key: def.key, want: val === 'yes' });
        });

        currentFiltered = currentAnalysis.items.filter(item => {
            if (sizeVal !== 'any' && item.size !== Number(sizeVal)) return false;
            if (!activeConds.length) return true;
            if (logic === 'and') return activeConds.every(c => Boolean(item.props[c.key]) === c.want);
            return activeConds.some(c => Boolean(item.props[c.key]) === c.want);
        });

        renderMetricsBar();

        const summary = activeFilterSummary();
        const condText = summary.length ? summary.join(logic === 'and' ? '  Y  ' : '  O  ') : 'Todos los conjuntos válidos';
        Formula.set(`Filtro (${logic === 'and' ? 'Y' : 'O'}): ${condText}  ⇒  <strong>${currentFiltered.length}</strong> resultado(s)`);

        if (!currentFiltered.length) {
            editor.clearOverlay();
            ui.resultsBox.appendChild(
                UI.alert('info', 'Ningún conjunto cumple esta combinación', `No existe en el grafo actual ningún conjunto con: <b>${esc(condText)}</b>.`)
            );
            Status.set(`0 conjuntos cumplen: <strong>${esc(condText)}</strong>.`, 'notfound');
            Log.add(`Búsqueda (${condText}): 0 coincidencias.`, 'notfound');
            Sim.clear();
            return;
        }

        const listEl = h('div', { class: 'set-list' });
        const itemEls = [];

        const selectIndex = idx => {
            selectedItemIdx = idx;
            itemEls.forEach((el, i) => el.classList.toggle('active', i === idx));
            const it = currentFiltered[idx];
            highlightItem(it);
            Status.set(`Mostrando <strong>${esc(it.text)}</strong> (|X| = ${it.size}) — resultado ${idx + 1} de ${currentFiltered.length}.`, 'found');
        };

        currentFiltered.forEach((it, idx) => {
            const row = h('div', {
                class: 'set-item',
                onclick: () => selectIndex(idx)
            },
                h('span', { html: `<b>#${idx + 1}</b> ${esc(it.text)} <em class="muted">(|X|=${it.size})</em>` }),
                h('div', { class: 'tags' }, renderTags(it, fam))
            );
            itemEls.push(row);
            listEl.appendChild(row);
        });

        ui.resultsBox.appendChild(listEl);

        if (loadSim) {
            const frames = currentFiltered.map((it, idx) => ({
                draw: () => selectIndex(idx),
                log: `Conjunto #${idx + 1}: <strong>${esc(it.text)}</strong> (|X| = ${it.size}) · ${SELECTOR_DEFS.filter(d => d.families.includes(fam) && it.props[d.key]).map(d => d.label).join(', ')}`,
                type: 'found',
                status: `Resultado ${idx + 1} / ${currentFiltered.length}: <strong>${esc(it.text)}</strong> (|X| = ${it.size})`,
                statusType: 'found'
            }));
            Sim.load(frames, {
                base: () => {
                    selectedItemIdx = -1;
                    itemEls.forEach(el => el.classList.remove('active'));
                    editor.clearOverlay();
                },
                firstStep: true
            });
        } else {
            selectIndex(0);
        }
    }

    function recompute() {
        const g = editor.getGraph();
        syncSelectorVisibility();
        renderQuickCombos();
        currentAnalysis = GraphSetAnalyzer.analyze(g, ui.family.value);
        syncSizeOptions();
        renderManualChecker();
        applyFilters(true);
    }

    return {
        run() { applyFilters(true); },
        mount({ controls, stage, side }) {
            App.showPlayer(true);
            manualSelection = new Set();

            ui.family = UI.select(FAMILIES, 'indep-v', () => {
                manualSelection.clear();
                recompute();
            });
            ui.logicMode = UI.select([['and', 'Cumplir TODOS (Y)'], ['or', 'Cumplir ALGUNO (O)']], 'and', () => applyFilters(true));
            ui.sizeSel = UI.select([['any', 'Cualquiera']], 'any', () => applyFilters(true));

            ui.selectors = {};
            ui.selectorWraps = {};
            const selRow = h('div', { class: 'ctrl-row set-selectors-row' });

            SELECTOR_DEFS.forEach(def => {
                const sel = UI.select(TRI_OPTS, 'any', () => applyFilters(true));
                sel.title = def.desc;
                const wrap = UI.field(def.label + ':', sel, 'set-sel-field');
                ui.selectors[def.key] = sel;
                ui.selectorWraps[def.key] = wrap;
                selRow.appendChild(wrap);
            });

            // Por defecto dejar pre-seleccionado Máximo = Sí y Maximal = Sí para demostrar combinación
            ui.selectors.maximo.value = 'yes';
            ui.selectors.maximal.value = 'yes';

            ui.quickBar = h('div', { class: 'ctrl-row set-quick-bar' });

            controls.append(
                h('div', { class: 'ctrl-row' },
                    UI.field('Tipo de Conjunto:', ui.family),
                    UI.field('Combinación:', ui.logicMode),
                    UI.field('Tamaño |X|:', ui.sizeSel),
                    UI.btn('Buscar Conjuntos', () => applyFilters(true), 'btn-primary')
                ),
                h('div', { class: 'ext-divider' }),
                selRow,
                ui.quickBar
            );

            const editorHost = h('div');
            ui.metricsBox = h('div');
            ui.resultsBox = h('div');
            ui.checkerBox = h('div', { class: 'stage-col' });

            const tabs = UI.tabs([
                {
                    id: 'resultados',
                    label: 'Conjuntos Encontrados',
                    render(body) { body.append(ui.metricsBox, ui.resultsBox); }
                },
                {
                    id: 'verificador',
                    label: 'Evaluar Conjunto Manual',
                    render(body) { body.appendChild(ui.checkerBox); }
                }
            ], 'resultados');

            stage.append(editorHost, tabs);

            side.appendChild(
                UI.card('Guía de Propiedades', h('div', {
                    class: 'hint',
                    html: '• <b>Máximo</b>: mayor cardinalidad posible (α, α′).<br>'
                        + '• <b>Maximal</b>: no se le puede agregar otro elemento sin dañar la propiedad.<br>'
                        + '• <b>Mínimo</b>: menor cardinalidad posible (γ, τ, ρ).<br>'
                        + '• <b>Minimal</b>: si quitas cualquier elemento deja de cumplir.<br>'
                        + '• Use <b>Sí / No / Indiferente</b> para combinar (ej. <i>Maximal = Sí</i> y <i>Máximo = No</i>).'
                }))
            );

            editor = new GraphEditor(editorHost, {
                title: 'G = (S, A)',
                height: 340,
                presets: ['indep-clase', 'dominante-clase', 'cubo-clase', 'parcial-octagono', 'clase-basico', 'camino-p8', 'bipartito', 'c5', 'k4'],
                allowDirected: false,
                allowWeighted: false,
                forceDirected: false,
                forceWeighted: false,
                showNames: true,
                onChange: () => recompute()
            });

            recompute();
        },
        reset() {
            resetSelectors(true);
        }
    };
})());
