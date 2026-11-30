/* =====================================================================
 * busquedas_externas.js — BÚSQUEDAS EXTERNAS (Módulo 1 del syllabus)
 *   · Configuración manual: Memoria (M) + Tamaño de Bloque (m / R) -> b = ⌈M / m⌉
 *   · Ventana deslizante compacta (··· entre bloques y ⋮ dentro del bloque)
 *     para evitar scroll aunque haya muchos bloques o registros.
 *   · Inserción animada paso a paso (igual que en búsquedas internas).
 *   · Cálculo de Accesos a Disco (ext-io) con estructura interactiva de
 *     bloques de datos + índice primario disperso + inserción animada.
 * ===================================================================== */
'use strict';

/* =====================================================================
 * Utilidades comunes de bloques, ventaneo y validación
 * ===================================================================== */
const Bloques = {
    MAX_VISIBLE_BLOCKS: 5,
    MAX_ACTIVE_ROWS: 6,

    /** Selecciona hasta maxVisible índices priorizando foco/punteros y rellenando alrededor. */
    selectVisibleIndices(total, maxVisible, priorities = []) {
        if (total <= maxVisible) return U.range(total);
        const chosen = new Set();
        const add = idx => {
            if (Number.isInteger(idx) && idx >= 0 && idx < total && chosen.size < maxVisible) {
                chosen.add(idx);
            }
        };
        priorities.forEach(add);
        const anchor = priorities.find(idx => Number.isInteger(idx) && idx >= 0 && idx < total) ?? 0;
        for (let d = 1; chosen.size < maxVisible && d < total; d++) {
            add(anchor + d);
            add(anchor - d);
        }
        return Array.from(chosen).sort((a, b) => a - b);
    },

    /** Construye los b = ⌈M / m⌉ bloques respetando la capacidad total de memoria M. */
    buildBlocks(keys, M, m) {
        const b = Math.ceil(M / m);
        const blocks = [];
        for (let bi = 0; bi < b; bi++) {
            const cap = Math.min(m, M - bi * m);
            const items = [];
            for (let i = 0; i < cap; i++) {
                const idx = bi * m + i;
                items.push(idx < keys.length ? keys[idx] : null);
            }
            const filled = items.filter(v => v !== null);
            blocks.push({ index: bi, cap, items, filled });
        }
        return blocks;
    },

    /** Valida una clave entera opcionalmente contra una cantidad exacta de dígitos. */
    validateKey(raw, expectedDigits) {
        const s = String(raw ?? '').trim();
        if (s === '') return { ok: false, msg: 'Ingrese un valor numérico.' };
        const val = Number(s);
        if (!Number.isInteger(val)) return { ok: false, msg: 'La clave debe ser un número entero.' };
        if (expectedDigits > 0 && Math.abs(val).toString().length !== expectedDigits) {
            return { ok: false, msg: `La clave debe tener exactamente <strong>${expectedDigits}</strong> dígitos según la configuración.` };
        }
        return { ok: true, val };
    },

    numInput(value, { min, max, width = '80px', placeholder = '', title = '' } = {}) {
        return h('input', {
            type: 'number',
            class: 'input-data',
            value: value === '' || value === undefined ? '' : value,
            min,
            max,
            placeholder,
            title,
            style: { width }
        });
    },

    /**
     * Dibuja una ventana compacta de bloques (máx. 5 visibles en 1 fila) con ··· entre
     * bloques omitidos y ⋮ dentro de cada bloque para mantener el alto constante.
     */
    draw(container, blocks, m, cfg, filledCount, st = {}) {
        container.innerHTML = '';
        if (!cfg.created || !blocks.length) {
            container.appendChild(
                h('div', {
                    class: 'blk-empty-state',
                    html: 'Configure la <strong>Cantidad de Memoria</strong> y el <strong>Tamaño de Bloque</strong>, verifique los bloques calculados y presione <strong>Crear Estructura</strong>.'
                })
            );
            return;
        }

        const totalBlocks = blocks.length;
        const activeBlock = Number.isInteger(st.cur)
            ? st.cur
            : (st.row && Number.isInteger(st.row.b) ? st.row.b : (Number.isInteger(st.focus) ? st.focus : 0));

        const blockPriorities = [];
        if (Number.isInteger(activeBlock)) blockPriorities.push(activeBlock);
        if (st.row && Number.isInteger(st.row.b)) blockPriorities.push(st.row.b);
        if (Number.isInteger(st.mid)) blockPriorities.push(st.mid);
        if (st.range) { blockPriorities.push(st.range[0], st.range[1]); }
        blockPriorities.push(0, totalBlocks - 1);
        if (Number.isInteger(activeBlock)) blockPriorities.push(activeBlock - 1, activeBlock + 1);

        const visibleBlocks = Bloques.selectVisibleIndices(totalBlocks, Bloques.MAX_VISIBLE_BLOCKS, blockPriorities);

        const summaryChildren = [
            h('span', { class: 'pill peach', html: `Memoria: <b>${cfg.M}</b>` }),
            h('span', { class: 'pill', html: `Bloque: <b>${cfg.m}</b> reg` }),
            h('span', { class: 'pill blue', html: `Bloques: <b>${cfg.b}</b>` }),
            h('span', { class: 'pill ok', html: `Ocupados: <b>${filledCount}/${cfg.M}</b>` })
        ];

        if (totalBlocks > Bloques.MAX_VISIBLE_BLOCKS && st.onFocus) {
            summaryChildren.push(
                h('span', { class: 'blk-nav-group' },
                    h('button', {
                        type: 'button',
                        class: 'btn-small blk-nav-btn',
                        title: 'Ver bloque anterior',
                        disabled: activeBlock <= 0,
                        text: '◀',
                        onclick: () => st.onFocus(Math.max(0, activeBlock - 1))
                    }),
                    h('span', { class: 'blk-nav-pos', text: `Enfoque: B${activeBlock + 1}/${totalBlocks}` }),
                    h('button', {
                        type: 'button',
                        class: 'btn-small blk-nav-btn',
                        title: 'Ver bloque siguiente',
                        disabled: activeBlock >= totalBlocks - 1,
                        text: '▶',
                        onclick: () => st.onFocus(Math.min(totalBlocks - 1, activeBlock + 1))
                    })
                )
            );
        }

        container.appendChild(h('div', { class: 'blk-summary-bar' }, summaryChildren));

        const wrap = h('div', { class: 'index-layout blk-layout' });
        let lastBi = -1;

        visibleBlocks.forEach(bi => {
            if (lastBi !== -1 && bi - lastBi > 1) {
                const skipped = bi - lastBi - 1;
                wrap.appendChild(
                    h('div', { class: 'blk-ellipsis', title: `${skipped} bloque(s) oculto(s)` },
                        h('span', { class: 'blk-ellipsis-dots', html: '&middot;&middot;&middot;' }),
                        h('span', { class: 'blk-ellipsis-count', text: `+${skipped} blq` })
                    )
                );
            }
            lastBi = bi;

            const B = blocks[bi];
            const isActive = bi === activeBlock;
            let cls = 'disk-block';
            if (st.cur === bi) cls += ' read';
            else if (isActive) cls += ' blk-focused';
            else cls += ' blk-compact';
            if (st.read && st.read.has(bi) && st.cur !== bi) cls += ' blk-visited';
            if (st.discard && st.discard.has(bi)) cls += ' blk-discard';
            if (st.range && (bi < st.range[0] || bi > st.range[1])) cls += ' blk-discard';
            if (B.filled.length === 0 && !isActive) cls += ' blk-empty-card';

            const tags = [];
            if (st.range && st.range[0] === bi) tags.push('Izq');
            if (st.mid === bi) tags.push('Med');
            if (st.range && st.range[1] === bi) tags.push('Der');

            const rangeText = B.filled.length
                ? `[${B.filled[0]} … ${B.filled[B.filled.length - 1]}]`
                : '(vacío)';

            const lastFilledIdx = B.filled.length > 0 ? B.filled.length - 1 : B.cap - 1;
            let rowIndices;

            if (isActive) {
                if (B.cap <= Bloques.MAX_ACTIVE_ROWS) {
                    rowIndices = U.range(B.cap);
                } else {
                    const rowPrios = [];
                    if (st.row && st.row.b === bi) {
                        rowPrios.push(st.row.i, st.row.i - 1, st.row.i + 1);
                    }
                    rowPrios.push(0, lastFilledIdx);
                    if (st.mark && st.mark.b === bi && st.mark.i.length) {
                        rowPrios.push(st.mark.i[0], st.mark.i[st.mark.i.length - 1]);
                    }
                    rowPrios.push(B.cap - 1);
                    rowIndices = Bloques.selectVisibleIndices(B.cap, Bloques.MAX_ACTIVE_ROWS, rowPrios);
                }
            } else {
                rowIndices = B.cap <= 3
                    ? U.range(B.cap)
                    : Bloques.selectVisibleIndices(B.cap, 2, [0, lastFilledIdx > 0 ? lastFilledIdx : B.cap - 1]);
            }

            const rowsDom = [];
            let prevRow = -1;
            rowIndices.forEach(i => {
                if (prevRow !== -1 && i - prevRow > 1) {
                    rowsDom.push(
                        h('div', { class: 'disk-row disk-row-ellipsis', title: `${i - prevRow - 1} registro(s) oculto(s)` },
                            h('span', { text: `⋮  +${i - prevRow - 1}` })
                        )
                    );
                }
                prevRow = i;

                const k = B.items[i];
                const isTargetRow = st.row && st.row.b === bi && st.row.i === i;
                let rc = 'disk-row';
                if (k === null) rc += ' disk-row-empty';
                if (isTargetRow) rc += ' ' + st.row.cls;
                if (st.mark && st.mark.b === bi && st.mark.i.includes(i)) rc += ' hl';

                const tagEl = (isTargetRow && st.row.tag)
                    ? h('span', {
                        class: 'disk-row-tag ' + (st.row.cls === 'found' ? 'tag-found' : 'tag-hl'),
                        text: st.row.tag
                    })
                    : null;

                rowsDom.push(
                    h('div', { class: rc },
                        h('span', { class: 'k', text: k === null ? '–' : k }),
                        tagEl,
                        h('span', { class: 'p', text: `r${bi * m + i + 1}` })
                    )
                );
            });

            if (prevRow < B.cap - 1) {
                rowsDom.push(
                    h('div', { class: 'disk-row disk-row-ellipsis' },
                        h('span', { text: `⋮  +${B.cap - 1 - prevRow}` })
                    )
                );
            }

            const card = h('div', {
                class: cls + (st.onFocus ? ' blk-clickable' : ''),
                title: st.onFocus ? `Clic para expandir el Bloque ${bi + 1}` : null,
                onclick: st.onFocus ? () => st.onFocus(bi) : null
            },
                h('div', { class: 'disk-block-head' },
                    h('span', { text: `B${bi + 1}${tags.length ? ' · ' + tags.join('/') : ''}` }),
                    h('span', { text: rangeText })
                ),
                rowsDom
            );
            wrap.appendChild(card);
        });

        container.appendChild(wrap);
    },

    /**
     * Versión virtualizada de draw() para archivos grandes (ej. N = 30.000 en ext-io):
     * construye únicamente los <= 5 bloques visibles en O(1) sin saturar memoria ni DOM.
     */
    drawVirtual(container, keys, cfg, st = {}) {
        container.innerHTML = '';
        if (!cfg.created || !(cfg.b >= 1)) {
            container.appendChild(
                h('div', {
                    class: 'blk-empty-state',
                    html: 'Configure <strong>N, R, B, V y P</strong> y pulse <strong>Crear Estructura</strong> para generar los bloques de disco e ingresar datos.'
                })
            );
            return;
        }

        const totalBlocks = cfg.b;
        const m = cfg.bfr;
        const M = cfg.N;
        const filledCount = keys.length;
        const activeBlock = Math.max(0, Math.min(totalBlocks - 1,
            Number.isInteger(st.cur)
                ? st.cur
                : (st.row && Number.isInteger(st.row.b) ? st.row.b : (Number.isInteger(st.focus) ? st.focus : 0))
        ));

        const blockPriorities = [];
        if (Number.isInteger(activeBlock)) blockPriorities.push(activeBlock);
        if (st.row && Number.isInteger(st.row.b)) blockPriorities.push(st.row.b);
        if (Number.isInteger(st.mid)) blockPriorities.push(st.mid);
        if (st.range) blockPriorities.push(st.range[0], st.range[1]);
        blockPriorities.push(0, totalBlocks - 1);
        if (Number.isInteger(activeBlock)) blockPriorities.push(activeBlock - 1, activeBlock + 1);

        const visibleBlocks = Bloques.selectVisibleIndices(totalBlocks, Bloques.MAX_VISIBLE_BLOCKS, blockPriorities);

        const summaryChildren = [
            h('span', { class: 'pill peach', html: `N: <b>${M}</b> reg` }),
            h('span', { class: 'pill', html: `bfr: <b>${m}</b> reg/blq` }),
            h('span', { class: 'pill blue', html: `Datos (b): <b>${totalBlocks}</b> blq` }),
            h('span', { class: 'pill', html: `Índice (bᵢ): <b>${cfg.bi}</b> blq` }),
            h('span', { class: 'pill ok', html: `Ingresados: <b>${filledCount}/${M}</b>` })
        ];

        if (totalBlocks > Bloques.MAX_VISIBLE_BLOCKS && st.onFocus) {
            summaryChildren.push(
                h('span', { class: 'blk-nav-group' },
                    h('button', {
                        type: 'button',
                        class: 'btn-small blk-nav-btn',
                        title: 'Ver bloque anterior',
                        disabled: activeBlock <= 0,
                        text: '◀',
                        onclick: () => st.onFocus(Math.max(0, activeBlock - 1))
                    }),
                    h('span', { class: 'blk-nav-pos', text: `Enfoque: B${activeBlock + 1}/${totalBlocks}` }),
                    h('button', {
                        type: 'button',
                        class: 'btn-small blk-nav-btn',
                        title: 'Ver bloque siguiente',
                        disabled: activeBlock >= totalBlocks - 1,
                        text: '▶',
                        onclick: () => st.onFocus(Math.min(totalBlocks - 1, activeBlock + 1))
                    })
                )
            );
        }

        container.appendChild(h('div', { class: 'blk-summary-bar' }, summaryChildren));

        // Franja compacta del Índice Primario Disperso (muestra hasta 5 entradas ancla con ···)
        const occupiedBlocks = Math.ceil(filledCount / m);
        const idxChildren = [
            h('span', { class: 'io-index-title', html: `Índice Primario <em>(bfrᵢ=${cfg.bfri}, bᵢ=${cfg.bi})</em>:` })
        ];

        if (occupiedBlocks === 0) {
            idxChildren.push(h('span', { class: 'muted', text: 'Sin entradas aún — inserte datos para poblar el índice.' }));
        } else {
            const idxFocus = Number.isInteger(st.idxCur)
                ? st.idxCur
                : Math.min(occupiedBlocks - 1, activeBlock);
            const idxPrios = [idxFocus];
            if (st.idxRange) idxPrios.push(st.idxRange[0], st.idxRange[1]);
            idxPrios.push(0, occupiedBlocks - 1);
            const visIdx = Bloques.selectVisibleIndices(occupiedBlocks, 5, idxPrios);

            let prevIdx = -1;
            visIdx.forEach(bi => {
                if (prevIdx !== -1 && bi - prevIdx > 1) {
                    idxChildren.push(h('span', { class: 'io-idx-dots', text: `··· +${bi - prevIdx - 1}` }));
                }
                prevIdx = bi;
                const anchorKey = keys[bi * m];
                const idxBlockNum = Math.floor(bi / cfg.bfri) + 1;
                let ic = 'io-idx-chip';
                if (st.idxCur === bi) ic += ' active';
                else if (st.idxFound === bi) ic += ' found';
                else if (st.idxRange && (bi < st.idxRange[0] || bi > st.idxRange[1])) ic += ' discard';

                idxChildren.push(
                    h('button', {
                        type: 'button',
                        class: ic,
                        title: `Entrada en Bloque de Índice I${idxBlockNum}: clave ancla ${anchorKey} → Bloque de datos B${bi + 1}`,
                        onclick: st.onFocus ? () => st.onFocus(bi) : null,
                        html: `<span class="io-idx-blk">I${idxBlockNum}</span> <b>${anchorKey}</b> &rarr; B${bi + 1}`
                    })
                );
            });
        }
        container.appendChild(h('div', { class: 'io-index-bar' }, idxChildren));

        // Fila única de Bloques de Datos (máx. 5 visibles)
        const wrap = h('div', { class: 'index-layout blk-layout' });
        let lastBi = -1;

        visibleBlocks.forEach(bi => {
            if (lastBi !== -1 && bi - lastBi > 1) {
                const skipped = bi - lastBi - 1;
                wrap.appendChild(
                    h('div', { class: 'blk-ellipsis', title: `${skipped} bloque(s) oculto(s)` },
                        h('span', { class: 'blk-ellipsis-dots', html: '&middot;&middot;&middot;' }),
                        h('span', { class: 'blk-ellipsis-count', text: `+${skipped} blq` })
                    )
                );
            }
            lastBi = bi;

            const start = bi * m;
            const cap = Math.min(m, M - start);
            const filledInBlock = Math.max(0, Math.min(cap, filledCount - start));
            const isActive = bi === activeBlock;

            let cls = 'disk-block';
            if (st.cur === bi) cls += ' read';
            else if (isActive) cls += ' blk-focused';
            else cls += ' blk-compact';
            if (st.read && st.read.has(bi) && st.cur !== bi) cls += ' blk-visited';
            if (st.discard && st.discard.has(bi)) cls += ' blk-discard';
            if (st.range && (bi < st.range[0] || bi > st.range[1])) cls += ' blk-discard';
            if (filledInBlock === 0 && !isActive) cls += ' blk-empty-card';

            const tags = [];
            if (st.range && st.range[0] === bi) tags.push('Izq');
            if (st.mid === bi) tags.push('Med');
            if (st.range && st.range[1] === bi) tags.push('Der');

            const rangeText = filledInBlock > 0
                ? `[${keys[start]} … ${keys[start + filledInBlock - 1]}]`
                : '(vacío)';

            const lastFilledIdx = filledInBlock > 0 ? filledInBlock - 1 : cap - 1;
            let rowIndices;

            if (isActive) {
                if (cap <= Bloques.MAX_ACTIVE_ROWS) {
                    rowIndices = U.range(cap);
                } else {
                    const rowPrios = [];
                    if (st.row && st.row.b === bi) {
                        rowPrios.push(st.row.i, st.row.i - 1, st.row.i + 1);
                    }
                    rowPrios.push(0, lastFilledIdx);
                    if (st.mark && st.mark.b === bi && st.mark.i.length) {
                        rowPrios.push(st.mark.i[0], st.mark.i[st.mark.i.length - 1]);
                    }
                    rowPrios.push(cap - 1);
                    rowIndices = Bloques.selectVisibleIndices(cap, Bloques.MAX_ACTIVE_ROWS, rowPrios);
                }
            } else {
                rowIndices = cap <= 3
                    ? U.range(cap)
                    : Bloques.selectVisibleIndices(cap, 2, [0, lastFilledIdx > 0 ? lastFilledIdx : cap - 1]);
            }

            const rowsDom = [];
            let prevRow = -1;
            rowIndices.forEach(i => {
                if (prevRow !== -1 && i - prevRow > 1) {
                    rowsDom.push(
                        h('div', { class: 'disk-row disk-row-ellipsis', title: `${i - prevRow - 1} registro(s) oculto(s)` },
                            h('span', { text: `⋮  +${i - prevRow - 1}` })
                        )
                    );
                }
                prevRow = i;

                const k = (start + i < filledCount) ? keys[start + i] : null;
                const isTargetRow = st.row && st.row.b === bi && st.row.i === i;
                let rc = 'disk-row';
                if (k === null) rc += ' disk-row-empty';
                if (isTargetRow) rc += ' ' + st.row.cls;
                if (st.mark && st.mark.b === bi && st.mark.i.includes(i)) rc += ' hl';

                const tagEl = (isTargetRow && st.row.tag)
                    ? h('span', {
                        class: 'disk-row-tag ' + (st.row.cls === 'found' ? 'tag-found' : 'tag-hl'),
                        text: st.row.tag
                    })
                    : null;

                rowsDom.push(
                    h('div', { class: rc },
                        h('span', { class: 'k', text: k === null ? '–' : k }),
                        tagEl,
                        h('span', { class: 'p', text: `r${start + i + 1}` })
                    )
                );
            });

            if (prevRow < cap - 1) {
                rowsDom.push(
                    h('div', { class: 'disk-row disk-row-ellipsis' },
                        h('span', { text: `⋮  +${cap - 1 - prevRow}` })
                    )
                );
            }

            const card = h('div', {
                class: cls + (st.onFocus ? ' blk-clickable' : ''),
                title: st.onFocus ? `Clic para expandir el Bloque ${bi + 1}` : null,
                onclick: st.onFocus ? () => st.onFocus(bi) : null
            },
                h('div', { class: 'disk-block-head' },
                    h('span', { text: `B${bi + 1}${tags.length ? ' · ' + tags.join('/') : ''}` }),
                    h('span', { text: rangeText })
                ),
                rowsDom
            );
            wrap.appendChild(card);
        });

        container.appendChild(wrap);
    },

    /** Franja compacta de costos (1 sola fila, sin agrandar la página). */
    renderCostStrip(container, items) {
        container.innerHTML = '';
        container.appendChild(
            h('div', { class: 'blk-cost-grid' },
                items.map(([label, val, sub]) =>
                    h('div', { class: 'blk-cost-item' },
                        h('span', { class: 'blk-cost-label', html: label }),
                        h('strong', { class: 'blk-cost-val', html: String(val) }),
                        sub ? h('span', { class: 'blk-cost-sub', html: sub }) : null
                    )
                )
            )
        );
    },

    counters(acc, cmp) {
        return `<span class="io-counter">Accesos a disco: ${acc}</span> &nbsp;·&nbsp; <span class="mono">Comparaciones: ${cmp}</span>`;
    },

    randomSortedKeys(count, digits) {
        const min = digits > 0 ? (digits === 1 ? 0 : Math.pow(10, digits - 1)) : 1;
        const max = digits > 0 ? Math.pow(10, digits) - 1 : Math.max(99, count * 5);
        const maxPossible = max - min + 1;
        const target = Math.min(count, maxPossible);
        const set = new Set();
        while (set.size < target) {
            set.add(Math.floor(Math.random() * maxPossible) + min);
        }
        return Array.from(set).sort((a, b) => a - b);
    }
};

/* =====================================================================
 * 1 y 2. BÚSQUEDA SECUENCIAL Y BINARIA POR BLOQUES
 * ===================================================================== */
function createBlockSearchModule(mode) {
    const isBinary = mode === 'binaria';
    let ui = {};
    let state = {
        keys: [],
        focusBlock: 0,
        isInserting: false,
        insertTimer: null,
        cfg: { M: 0, m: 0, b: 0, digits: 0, created: false }
    };

    function updatePreview() {
        const M = parseInt(ui.M.value, 10);
        const m = parseInt(ui.m.value, 10);
        if (M > 0 && m > 0) {
            const b = Math.ceil(M / m);
            const rem = M % m;
            ui.calcPill.innerHTML = rem === 0
                ? `Bloques: ⌈${M} / ${m}⌉ = <strong>${b}</strong>`
                : `Bloques: ⌈${M} / ${m}⌉ = <strong>${b}</strong> (último: ${rem} reg)`;
        } else {
            ui.calcPill.innerHTML = 'Bloques: <strong>—</strong>';
        }
    }

    function onFocusBlock(bi) {
        if (state.isInserting) return;
        state.focusBlock = bi;
        drawCurrent();
    }

    function drawCurrent(extra = {}) {
        const blocks = state.cfg.created ? Bloques.buildBlocks(state.keys, state.cfg.M, state.cfg.m) : [];
        Bloques.draw(
            ui.view,
            blocks,
            state.cfg.m,
            state.cfg,
            state.keys.length,
            Object.assign({ focus: state.focusBlock, onFocus: onFocusBlock }, extra)
        );
    }

    function setInsertLock(locked) {
        state.isInserting = locked;
        $$('#ext-controls button, #ext-controls input, #ext-controls select, #ext-player button').forEach(el => {
            el.disabled = locked;
        });
        if (!locked && !state.cfg.created) {
            ui.insertInp.disabled = true;
            ui.btnInsert.disabled = true;
            ui.btnRandom.disabled = true;
        }
    }

    function cancelInsertAnim() {
        if (state.insertTimer) {
            clearTimeout(state.insertTimer);
            state.insertTimer = null;
        }
        if (state.isInserting) setInsertLock(false);
    }

    function insertDelay() {
        return Math.max(180, Math.min(850, Math.round(Sim.speed() * 0.45)));
    }

    function createStructure() {
        cancelInsertAnim();
        const M = parseInt(ui.M.value, 10);
        const m = parseInt(ui.m.value, 10);
        const digits = parseInt(ui.digits.value, 10) || 0;

        if (!(M >= 1)) return Status.set('Ingrese una <strong>Cantidad de Memoria</strong> mayor a 0.', 'error');
        if (!(m >= 1)) return Status.set('Ingrese un <strong>Tamaño de Bloque</strong> mayor a 0.', 'error');
        if (m > M) return Status.set(`El tamaño de bloque (${m}) no puede ser mayor que la cantidad de memoria (${M}).`, 'error');

        const b = Math.ceil(M / m);
        state.cfg = { M, m, b, digits, created: true };
        state.keys = [];
        state.focusBlock = 0;

        Sim.clear();
        Log.clear();
        ui.out.innerHTML = '';
        ui.insertInp.disabled = false;
        ui.btnInsert.disabled = false;
        ui.btnRandom.disabled = false;

        Formula.set(`b = ⌈M / m⌉ = ⌈${M} / ${m}⌉ = <strong>${b} bloques</strong> (${m} reg/bloque · memoria total ${M})`);
        drawCurrent();
        Log.add(`Estructura creada: Memoria M = ${M}, Bloque m = ${m} ⇒ <strong>${b} bloques</strong> vacíos.`, 'step');
        Status.set(`Estructura lista con <strong>${b} bloque(s)</strong>. Ingrese los datos uno a uno en <strong>Insertar</strong>.`, 'found');
        ui.insertInp.focus();
    }

    function insertOne() {
        if (state.isInserting) return;
        if (!state.cfg.created) {
            return Status.set('Primero configure la memoria y el tamaño de bloque y pulse <strong>Crear Estructura</strong>.', 'warn');
        }
        if (state.keys.length >= state.cfg.M) {
            return Status.set(`Memoria llena (Overflow): ya existen ${state.keys.length} / ${state.cfg.M} registros.`, 'error');
        }
        const check = Bloques.validateKey(ui.insertInp.value, state.cfg.digits);
        if (!check.ok) return Status.set(check.msg, 'error');

        const val = check.val;
        if (state.keys.includes(val)) {
            return Status.set(`La clave <strong>${val}</strong> ya existe en el archivo.`, 'warn');
        }

        const { M, m, b } = state.cfg;
        const n = state.keys.length;
        const blocksBefore = Bloques.buildBlocks(state.keys, M, m);

        const steps = [];
        let insertPos = n;
        let foundPos = false;

        for (let bi = 0; bi < b && !foundPos; bi++) {
            const B = blocksBefore[bi];
            const filled = B.filled;

            if (filled.length === 0) {
                insertPos = bi * m;
                steps.push({
                    b: bi,
                    i: 0,
                    msg: `Bloque ${bi + 1} vacío en r${insertPos + 1}. Insertando <strong>${val}</strong>...`
                });
                foundPos = true;
                break;
            }

            const lastIdx = filled.length - 1;
            const lastVal = filled[lastIdx];

            if (filled.length === B.cap && lastVal < val) {
                steps.push({
                    b: bi,
                    i: lastIdx,
                    msg: `Analizando Bloque ${bi + 1}: último registro (${lastVal}) &lt; ${val}. Avanzando al siguiente bloque...`
                });
                continue;
            }

            for (let i = 0; i < filled.length; i++) {
                const pos = bi * m + i;
                if (filled[i] < val) {
                    steps.push({
                        b: bi,
                        i,
                        msg: `Buscando posición ordenada para <strong>${val}</strong>: Bloque ${bi + 1} [r${pos + 1}] = ${filled[i]} &lt; ${val}...`
                    });
                } else {
                    insertPos = pos;
                    steps.push({
                        b: bi,
                        i,
                        msg: `Bloque ${bi + 1} [r${pos + 1}] = ${filled[i]} &gt; ${val}. Desplazando registros e insertando <strong>${val}</strong>...`
                    });
                    foundPos = true;
                    break;
                }
            }

            if (!foundPos) {
                insertPos = bi * m + filled.length;
                if (filled.length < B.cap) {
                    steps.push({
                        b: bi,
                        i: filled.length,
                        msg: `Espacio libre encontrado en Bloque ${bi + 1} [r${insertPos + 1}]. Insertando <strong>${val}</strong>...`
                    });
                }
                foundPos = true;
            }
        }

        if (!foundPos) {
            insertPos = n;
            steps.push({
                b: Math.floor(n / m),
                i: n % m,
                msg: `Espacio libre encontrado en Bloque ${Math.floor(n / m) + 1} [r${n + 1}]. Insertando <strong>${val}</strong>...`
            });
        }

        Sim.clear();
        ui.out.innerHTML = '';
        ui.insertInp.value = '';
        ui.k.value = val;
        setInsertLock(true);

        const visited = new Set();
        let stepIdx = 0;

        const playStep = () => {
            if (stepIdx < steps.length) {
                const s = steps[stepIdx];
                visited.add(s.b);
                state.focusBlock = s.b;
                Bloques.draw(ui.view, blocksBefore, m, state.cfg, n, {
                    cur: s.b,
                    read: new Set(visited),
                    row: { b: s.b, i: s.i, cls: 'hl', tag: 'Analizando' }
                });
                Status.set(s.msg);
                stepIdx++;
                state.insertTimer = setTimeout(playStep, insertDelay());
                return;
            }

            state.insertTimer = null;
            state.keys.splice(insertPos, 0, val);
            const finalBi = Math.floor(insertPos / m);
            const finalIdx = insertPos % m;
            const shifted = n - insertPos;
            state.focusBlock = finalBi;

            setInsertLock(false);
            drawCurrent({
                cur: finalBi,
                row: { b: finalBi, i: finalIdx, cls: 'found', tag: 'Insertado' }
            });

            Log.add(
                `Dato <strong>${val}</strong> insertado y ordenado → Bloque ${finalBi + 1}, r${insertPos + 1}${shifted > 0 ? ` (${shifted} registro(s) desplazado(s))` : ''} [${state.keys.length}/${M}].`,
                'found'
            );
            Status.set(
                `Dato <strong>${val}</strong> insertado y ordenado en el <strong>Bloque ${finalBi + 1}</strong> (r${insertPos + 1}). Listo para continuar.`,
                'found'
            );
            ui.insertInp.focus();
        };

        playStep();
    }

    function fillRandom() {
        cancelInsertAnim();
        if (!state.cfg.created) {
            return Status.set('Primero cree la estructura indicando memoria y tamaño de bloque.', 'warn');
        }
        const count = Math.max(1, Math.min(state.cfg.M, Math.round(state.cfg.M * 0.85)));
        state.keys = Bloques.randomSortedKeys(count, state.cfg.digits);
        state.focusBlock = 0;
        if (state.keys.length) {
            ui.k.value = state.keys[Math.floor(Math.random() * state.keys.length)];
        }
        Sim.clear();
        ui.out.innerHTML = '';
        drawCurrent();
        Log.add(`Se cargaron ${state.keys.length} claves aleatorias ordenadas en los ${state.cfg.b} bloques.`, 'info');
        Status.set(`Se generaron <strong>${state.keys.length}</strong> claves ordenadas. Seleccione operación y presione <strong>Siguiente Paso</strong>.`);
    }

    function run() {
        cancelInsertAnim();
        ui.out.innerHTML = '';
        if (!state.cfg.created) {
            return Status.set('Primero configure la memoria y el tamaño de bloque y pulse <strong>Crear Estructura</strong>.', 'error');
        }
        if (!state.keys.length) {
            return Status.set('La estructura está vacía. Ingrese datos manualmente uno a uno antes de buscar o eliminar.', 'warn');
        }

        const check = Bloques.validateKey(ui.k.value, state.cfg.digits);
        if (!check.ok) return Status.set(check.msg, 'error');

        const k = check.val;
        const action = ui.op.value;
        const actionLabel = action === 'delete' ? 'Eliminar' : 'Buscar';

        const keysBefore = state.keys.slice();
        const { M, m, b } = state.cfg;
        const n = keysBefore.length;
        const blocks = Bloques.buildBlocks(keysBefore, M, m);
        const frames = [];
        let acc = 0, cmp = 0, found = null;
        const read = new Set(), discard = new Set();

        const snap = (extra = {}) => {
            const r = new Set(read), d = new Set(discard);
            return () => Bloques.draw(ui.view, blocks, m, state.cfg, n, Object.assign({ read: r, discard: d }, extra));
        };

        if (!isBinary) {
            frames.push({
                draw: snap({ focus: 0 }),
                log: `Operación <strong>${actionLabel} ${k}</strong>: n = ${n} registros en b = ${b} bloques (m = ${m}).`,
                type: 'step',
                formula: `b = ⌈M / m⌉ = ${b} bloques; peor caso: b accesos y b + m comparaciones`
            });

            let stop = false;
            for (let bi = 0; bi < b && !stop; bi++) {
                const B = blocks[bi].filled;
                if (B.length === 0) {
                    frames.push({
                        draw: snap({ cur: bi }),
                        log: `Bloque ${bi + 1} vacío alcanzado ⇒ la clave ${k} NO existe.`,
                        type: 'notfound',
                        status: Bloques.counters(acc, cmp)
                    });
                    stop = true;
                    break;
                }
                const last = B[B.length - 1];
                acc++; read.add(bi); cmp++;
                if (k > last) {
                    discard.add(bi);
                    frames.push({
                        draw: snap({ cur: bi, row: { b: bi, i: B.length - 1, cls: 'hl' } }),
                        log: `Acceso ${acc}: Bloque ${bi + 1}. Último = ${last}; como ${k} &gt; ${last}, se pasa al siguiente bloque.`,
                        type: 'discard',
                        status: Bloques.counters(acc, cmp)
                    });
                    continue;
                }
                frames.push({
                    draw: snap({ cur: bi, row: { b: bi, i: B.length - 1, cls: 'hl' } }),
                    log: `Acceso ${acc}: Bloque ${bi + 1}. ${k} ≤ ${last} ⇒ búsqueda secuencial dentro del bloque (en memoria).`,
                    type: 'compare',
                    status: Bloques.counters(acc, cmp)
                });
                for (let i = 0; i < B.length; i++) {
                    cmp++;
                    if (B[i] === k) {
                        found = { b: bi, i };
                        frames.push({
                            draw: snap({ cur: bi, row: { b: bi, i, cls: 'found' } }),
                            log: `Comparación ${cmp}: r${bi * m + i + 1} = ${B[i]} = ${k} ⇒ ENCONTRADA en el Bloque ${bi + 1}.`,
                            type: 'found',
                            status: Bloques.counters(acc, cmp)
                        });
                        break;
                    }
                    if (B[i] > k) {
                        frames.push({
                            draw: snap({ cur: bi, row: { b: bi, i, cls: 'hl' } }),
                            log: `Comparación ${cmp}: ${B[i]} &gt; ${k} (ordenado) ⇒ la clave NO existe.`,
                            type: 'notfound',
                            status: Bloques.counters(acc, cmp)
                        });
                        break;
                    }
                    frames.push({
                        draw: snap({ cur: bi, row: { b: bi, i, cls: 'hl' } }),
                        log: `Comparación ${cmp}: ${B[i]} &lt; ${k} ⇒ siguiente registro del bloque.`,
                        type: 'compare',
                        status: Bloques.counters(acc, cmp)
                    });
                }
                stop = true;
            }
            if (!stop) {
                frames.push({
                    draw: snap({ focus: b - 1 }),
                    log: `k = ${k} es mayor que el último registro almacenado ⇒ NO existe.`,
                    type: 'notfound'
                });
            }
        } else {
            const activeBlocks = Math.ceil(n / m);
            let izq = 0, der = activeBlocks - 1;
            const snapBin = (extra = {}) => {
                const r = new Set(read), rg = [izq, der];
                return () => Bloques.draw(ui.view, blocks, m, state.cfg, n, Object.assign({ read: r, range: rg }, extra));
            };

            frames.push({
                draw: snapBin({ focus: Math.floor((izq + der) / 2) }),
                log: `Operación <strong>${actionLabel} ${k}</strong>: n = ${n} registros ocupando ${activeBlocks} de ${b} bloques (Izq = 1, Der = ${activeBlocks}).`,
                type: 'step',
                formula: 'Med = ⌊(Izq + Der) / 2⌋ sobre bloques; accesos ≤ ⌊log₂ b⌋ + 1'
            });

            while (izq <= der) {
                const med = Math.floor((izq + der) / 2);
                const B = blocks[med].filled;
                acc++; read.add(med);
                const first = B[0], last = B[B.length - 1];
                cmp++;
                if (k < first) {
                    frames.push({
                        draw: snapBin({ cur: med, mid: med, row: { b: med, i: 0, cls: 'hl' } }),
                        log: `Acceso ${acc}: Med = ${med + 1}. ${k} &lt; ${first} (primero) ⇒ Der = ${med}.`,
                        type: 'discard',
                        status: Bloques.counters(acc, cmp)
                    });
                    der = med - 1;
                    continue;
                }
                cmp++;
                if (k > last) {
                    frames.push({
                        draw: snapBin({ cur: med, mid: med, row: { b: med, i: B.length - 1, cls: 'hl' } }),
                        log: `Acceso ${acc}: Med = ${med + 1}. ${k} &gt; ${last} (último) ⇒ Izq = ${med + 2}.`,
                        type: 'discard',
                        status: Bloques.counters(acc, cmp)
                    });
                    izq = med + 1;
                    continue;
                }
                frames.push({
                    draw: snapBin({ cur: med, mid: med }),
                    log: `Acceso ${acc}: Med = ${med + 1}. ${first} ≤ ${k} ≤ ${last} ⇒ búsqueda binaria interna en memoria.`,
                    type: 'compare',
                    status: Bloques.counters(acc, cmp)
                });
                let l = 0, r = B.length - 1;
                while (l <= r) {
                    const md = Math.floor((l + r) / 2);
                    cmp++;
                    const mk = { b: med, i: U.range(r - l + 1, l) };
                    if (B[md] === k) {
                        found = { b: med, i: md };
                        frames.push({
                            draw: snapBin({ cur: med, mid: med, mark: mk, row: { b: med, i: md, cls: 'found' } }),
                            log: `Interna: med = ${md + 1} (${B[md]} = ${k}) ⇒ ENCONTRADA en el Bloque ${med + 1}.`,
                            type: 'found',
                            status: Bloques.counters(acc, cmp)
                        });
                        break;
                    }
                    frames.push({
                        draw: snapBin({ cur: med, mid: med, mark: mk, row: { b: med, i: md, cls: 'hl' } }),
                        log: `Interna: med = ${md + 1} (${B[md]} ${B[md] < k ? '&lt;' : '&gt;'} ${k}) ⇒ ${B[md] < k ? 'izq = med + 1' : 'der = med − 1'}.`,
                        type: 'compare',
                        status: Bloques.counters(acc, cmp)
                    });
                    if (B[md] < k) l = md + 1; else r = md - 1;
                }
                if (!found) {
                    frames.push({
                        draw: snapBin({ cur: med, mid: med }),
                        log: `Intervalo interno vacío ⇒ la clave ${k} NO existe.`,
                        type: 'notfound'
                    });
                }
                break;
            }
            if (!found && izq > der) {
                frames.push({
                    draw: snapBin({ focus: Math.max(0, Math.min(activeBlocks - 1, der)) }),
                    log: `Izq &gt; Der ⇒ la clave ${k} NO existe.`,
                    type: 'notfound'
                });
            }
        }

        const afterKeys = (found && action === 'delete') ? keysBefore.filter(x => x !== k) : keysBefore;
        const blocksAfter = Bloques.buildBlocks(afterKeys, M, m);
        const activeB = Math.max(1, Math.ceil(n / m));
        const lg = Math.floor(Math.log2(activeB)) + 1;
        const mOpt = Math.max(1, Math.round(Math.sqrt(n)));

        const costItems = isBinary ? [
            ['Accesos usados', acc, `Peor caso: ${lg}`],
            ['Comparaciones', cmp, `Internas máx: ${Math.floor(Math.log2(m)) + 1}`],
            ['Bloques ocupados', `${activeB} / ${b}`, `⌊log₂ ${activeB}⌋ + 1 = ${lg}`],
            ['vs. Secuencial', `${activeB} acc.`, 'peor caso']
        ] : [
            ['Accesos usados', acc, `Prom: ${U.fmt((activeB + 1) / 2, 1)} · Máx: ${activeB}`],
            ['Comparaciones', cmp, `Peor caso: ${activeB + m}`],
            ['Bloques ocupados', `${activeB} / ${b}`, `${m} reg/bloque`],
            ['Bloque óptimo √n', mOpt, `√${n} ≈ ${U.fmt(Math.sqrt(n), 2)}`]
        ];

        let deletionApplied = false;
        frames.push({
            draw: () => {
                if (found && action === 'delete') {
                    if (!deletionApplied) {
                        deletionApplied = true;
                        state.keys = afterKeys.slice();
                        state.focusBlock = Math.min(found.b, b - 1);
                    }
                    Bloques.draw(ui.view, blocksAfter, m, state.cfg, afterKeys.length, { focus: state.focusBlock, onFocus: onFocusBlock });
                } else {
                    const focusEnd = found ? found.b : state.focusBlock;
                    Bloques.draw(ui.view, blocks, m, state.cfg, n, Object.assign(
                        { focus: focusEnd, onFocus: onFocusBlock },
                        found ? { cur: found.b, row: { b: found.b, i: found.i, cls: 'found' } } : {}
                    ));
                }
                Bloques.renderCostStrip(ui.out, costItems);
            },
            log: (found && action === 'delete')
                ? `Eliminación ejecutada: ${k} fue removido y los bloques se compactaron (${afterKeys.length}/${M} ocupados).`
                : found
                    ? `Resultado: k = ${k} encontrada en el Bloque ${found.b + 1} con ${acc} acceso(s) y ${cmp} comparación(es).`
                    : `Resultado: k = ${k} no existe; costo ${acc} acceso(s) y ${cmp} comparación(es).`,
            type: found ? 'found' : 'notfound',
            status: (found && action === 'delete')
                ? `<strong>Eliminada (${k}) y bloques reorganizados</strong> · ` + Bloques.counters(acc, cmp)
                : (found ? '<strong>Encontrada</strong> · ' : '<strong>No existe</strong> · ') + Bloques.counters(acc, cmp),
            statusType: found ? 'found' : 'notfound'
        });

        Sim.load(frames, {
            base: () => {
                Bloques.draw(ui.view, blocks, m, state.cfg, n, { focus: state.focusBlock, onFocus: onFocusBlock });
                ui.out.innerHTML = '';
            }
        });
    }

    return {
        run,
        mount({ controls, stage }) {
            state = {
                keys: [],
                focusBlock: 0,
                isInserting: false,
                insertTimer: null,
                cfg: { M: 0, m: 0, b: 0, digits: 0, created: false }
            };

            ui.M = Bloques.numInput(50, { min: 1, width: '78px', placeholder: 'Ej: 50', title: 'Capacidad total de memoria (registros)' });
            ui.m = Bloques.numInput(10, { min: 1, width: '74px', placeholder: 'Ej: 10', title: 'Cantidad de registros por bloque' });
            ui.digits = Bloques.numInput('', { min: 0, width: '70px', placeholder: 'Libre', title: 'Dígitos exactos por clave (vacío = libre)' });
            ui.calcPill = h('span', { class: 'blk-calc-pill' });

            ui.insertInp = Bloques.numInput('', { width: '92px', placeholder: 'Dato' });
            ui.insertInp.disabled = true;
            ui.btnInsert = UI.btn('Agregar', insertOne, 'btn-secondary', 'Insertar dato manualmente en orden');
            ui.btnInsert.disabled = true;
            ui.btnRandom = UI.btn('&#127922; Aleatorio', fillRandom, 'btn-secondary', 'Llenar bloques con datos aleatorios ordenados');
            ui.btnRandom.disabled = true;

            ui.op = UI.select([['search', 'Buscar Dato'], ['delete', 'Eliminar Dato']], 'search', () => Sim.clear());
            ui.k = Bloques.numInput('', { width: '96px', placeholder: 'Ej: 24' });

            ui.M.addEventListener('input', updatePreview);
            ui.m.addEventListener('input', updatePreview);
            ui.k.addEventListener('input', () => Sim.clear());
            ui.insertInp.addEventListener('keydown', e => { if (e.key === 'Enter') insertOne(); });
            ui.k.addEventListener('keydown', e => { if (e.key === 'Enter') run(); });

            const rowConfig = h('div', { class: 'ctrl-row' },
                UI.field('Cantidad de Memoria:', ui.M),
                UI.field('Tamaño de Bloque:', ui.m),
                ui.calcPill,
                UI.field('Dígitos Clave:', ui.digits),
                UI.btn('Crear Estructura', createStructure, 'btn-primary'),
                !isBinary ? UI.btn('m = √M', () => {
                    const M = parseInt(ui.M.value, 10);
                    if (M >= 1) { ui.m.value = Math.max(1, Math.floor(Math.sqrt(M))); updatePreview(); }
                }, 'btn-small', 'Calcular tamaño de bloque óptimo √M') : null
            );

            const rowInsert = h('div', { class: 'ctrl-row' },
                UI.field('Insertar:', ui.insertInp),
                ui.btnInsert,
                ui.btnRandom
            );

            const rowExec = h('div', { class: 'ctrl-row' },
                UI.field('Operación:', ui.op),
                UI.field('Dato:', ui.k),
                UI.btn('Ejecutar', run, 'btn-primary')
            );

            controls.append(rowConfig, rowInsert, h('div', { class: 'ext-divider' }), rowExec);

            ui.view = h('div', { class: 'stage-col' });
            ui.out = h('div', { class: 'stage-col' });
            stage.append(ui.view, ui.out);

            updatePreview();
            drawCurrent();
            Status.set('Defina la <strong>Cantidad de Memoria</strong> y el <strong>Tamaño de Bloque</strong> y pulse <strong>Crear Estructura</strong>.');
        },
        reset() {
            cancelInsertAnim();
            Sim.clear();
            ui.out.innerHTML = '';
            drawCurrent();
            Status.set(state.cfg.created
                ? 'Punteros reiniciados. Ingrese un dato para buscar/eliminar o agregue más registros.'
                : 'Defina la memoria y el tamaño de bloque y pulse <strong>Crear Estructura</strong>.');
        },
        unmount() {
            cancelInsertAnim();
        }
    };
}

App.register('ext-secuencial-bloques', createBlockSearchModule('secuencial'));
App.register('ext-binaria-bloques', createBlockSearchModule('binaria'));

/* =====================================================================
 * 3. TRANSFORMACIÓN DE CLAVES EN BLOQUES (CUBETAS) CON DESBORDAMIENTO
 *    Ventana compacta (máx. 5 bloques visibles + ··· y ⋮ en ranuras).
 * ===================================================================== */
const HashBloques = {
    H: (k, N) => (((k % N) + N) % N) + 1,
    empty(N) { return { b: U.range(N).map(() => ({ main: [], over: [] })), area: [], ovf: U.range(N).map(() => 0) }; },
    clone(s) { return { b: s.b.map(x => ({ main: x.main.slice(), over: x.over.map(o => o.slice()) })), area: s.area.map(a => a.slice()), ovf: s.ovf.slice() }; },
    count(s) { const live = v => v !== null; return U.sum(s.b.map(x => x.main.filter(live).length + x.over.reduce((a, o) => a + o.filter(live).length, 0))) + U.sum(s.area.map(a => a.filter(live).length)); },
    search(s, k, N, R, mode) {
        const d = HashBloques.H(k, N) - 1, path = [];
        if (mode === 'lineal') {
            for (let t = 0; t < N; t++) {
                const c = (d + t) % N; path.push({ kind: 'main', i: c });
                const j = s.b[c].main.indexOf(k);
                if (j >= 0) return { found: true, where: { kind: 'main', i: c, j }, path, acc: path.length, d };
                if (s.b[c].main.length < R) break;
            }
            return { found: false, path, acc: path.length, d };
        }
        path.push({ kind: 'main', i: d });
        let j = s.b[d].main.indexOf(k);
        if (j >= 0) return { found: true, where: { kind: 'main', i: d, j }, path, acc: 1, d };
        if (mode === 'encadenado') {
            for (let o = 0; o < s.b[d].over.length; o++) { path.push({ kind: 'over', i: d, o }); j = s.b[d].over[o].indexOf(k); if (j >= 0) return { found: true, where: { kind: 'over', i: d, o, j }, path, acc: path.length, d }; }
        } else if (s.ovf[d] > 0) {
            for (let a = 0; a < s.area.length; a++) { path.push({ kind: 'area', a }); j = s.area[a].indexOf(k); if (j >= 0) return { found: true, where: { kind: 'area', a, j }, path, acc: path.length, d }; }
        }
        return { found: false, path, acc: path.length, d };
    },
    insert(s, k, N, R, mode) {
        const f = HashBloques.search(s, k, N, R, mode);
        if (f.found) return { ok: false, dup: true, path: f.path, acc: f.acc, d: f.d };
        const d = f.d, path = f.path.slice();
        const putIn = arr => { const hole = arr.indexOf(null); if (hole >= 0) { arr[hole] = k; return hole; } if (arr.length < R) { arr.push(k); return arr.length - 1; } return -1; };
        if (mode === 'lineal') {
            for (let t = 0; t < N; t++) {
                const c = (d + t) % N;
                if (!path.some(p => p.kind === 'main' && p.i === c)) path.push({ kind: 'main', i: c });
                const j = putIn(s.b[c].main);
                if (j >= 0) return { ok: true, where: { kind: 'main', i: c, j }, path, acc: path.length + 1, d, overflow: t > 0 };
            }
            return { ok: false, full: true, path, acc: path.length, d };
        }
        let j = putIn(s.b[d].main);
        if (j >= 0) return { ok: true, where: { kind: 'main', i: d, j }, path, acc: path.length + 1, d };
        if (mode === 'encadenado') {
            for (let o = 0; o < s.b[d].over.length; o++) { j = putIn(s.b[d].over[o]); if (j >= 0) return { ok: true, where: { kind: 'over', i: d, o, j }, path, acc: path.length + 1, d, overflow: true }; }
            s.b[d].over.push([k]);
            return { ok: true, where: { kind: 'over', i: d, o: s.b[d].over.length - 1, j: 0 }, path, acc: path.length + 1, d, overflow: true, newBlock: true };
        }
        s.ovf[d]++;
        const p2 = path.slice();
        for (let a = 0; a < s.area.length; a++) { if (!p2.some(p => p.kind === 'area' && p.a === a)) p2.push({ kind: 'area', a }); j = putIn(s.area[a]); if (j >= 0) return { ok: true, where: { kind: 'area', a, j }, path: p2, acc: p2.length + 1, d, overflow: true }; }
        s.area.push([k]);
        return { ok: true, where: { kind: 'area', a: s.area.length - 1, j: 0 }, path: p2, acc: p2.length + 1, d, overflow: true, newBlock: true };
    },
    remove(s, k, N, R, mode) {
        const f = HashBloques.search(s, k, N, R, mode);
        if (!f.found) return Object.assign({ ok: false }, f);
        const w = f.where;
        const arr = w.kind === 'main' ? s.b[w.i].main : w.kind === 'over' ? s.b[w.i].over[w.o] : s.area[w.a];
        arr[w.j] = null;
        if (w.kind === 'area') s.ovf[f.d] = Math.max(0, s.ovf[f.d] - 1);
        return Object.assign({ ok: true, acc: f.acc + 1 }, f);
    }
};

App.register('ext-hash-bloques', (() => {
    let ui = {}, st = null, focusBucket = 0;
    let cfg = { M: 20, R: 4, N: 5, digits: 0, mode: 'encadenado', created: false };
    const modes = [
        ['encadenado', 'Bloques de desbordamiento encadenados'],
        ['area', 'Área de desbordamiento común'],
        ['lineal', 'Reasignación lineal (siguiente cubeta)']
    ];

    function updatePreview() {
        const M = parseInt(ui.M.value, 10);
        const R = parseInt(ui.R.value, 10);
        if (M > 0 && R > 0) {
            ui.calcPill.innerHTML = `Bloques (N): ⌈${M} / ${R}⌉ = <strong>${Math.ceil(M / R)}</strong>`;
        } else {
            ui.calcPill.innerHTML = 'Bloques (N): <strong>—</strong>';
        }
    }

    function avgAcc(s) {
        const ks = [];
        s.b.forEach(x => {
            x.main.forEach(v => v !== null && ks.push(v));
            x.over.forEach(o => o.forEach(v => v !== null && ks.push(v)));
        });
        s.area.forEach(a => a.forEach(v => v !== null && ks.push(v)));
        return ks.length ? U.sum(ks.map(k => HashBloques.search(s, k, cfg.N, cfg.R, cfg.mode).acc)) / ks.length : 0;
    }

    function renderSlotsCompact(arr, kind, i, oo, cap, isActive, o) {
        const w = o.where;
        const matchSlot = (w && w.kind === kind && (kind === 'area' ? w.a === i : w.i === i && (kind !== 'over' || w.o === oo))) ? w.j : null;
        const maxSlots = isActive ? Bloques.MAX_ACTIVE_ROWS : 2;
        const indices = cap <= (isActive ? Bloques.MAX_ACTIVE_ROWS : 3)
            ? U.range(cap)
            : Bloques.selectVisibleIndices(cap, maxSlots, [matchSlot, 0, Math.max(0, arr.length - 1), cap - 1]);

        const out = [];
        let prev = -1;
        indices.forEach(j => {
            if (prev !== -1 && j - prev > 1) {
                out.push(h('div', { class: 'slot slot-ellipsis', text: `⋮ +${j - prev - 1}` }));
            }
            prev = j;
            const v = arr[j];
            let c = 'slot' + (v === null ? ' del' : v !== undefined ? ' filled' : '');
            if (matchSlot === j) c += ' hl';
            out.push(h('div', { class: c, text: v === undefined ? '–' : v === null ? '×' : v }));
        });
        if (prev < cap - 1) {
            out.push(h('div', { class: 'slot slot-ellipsis', text: `⋮ +${cap - 1 - prev}` }));
        }
        return out;
    }

    function draw(s, o = {}) {
        ui.view.innerHTML = '';
        ui.stats.innerHTML = '';
        if (!cfg.created || !s) {
            ui.view.appendChild(
                h('div', {
                    class: 'blk-empty-state',
                    html: 'Configure la <strong>Cantidad de Memoria</strong>, el <strong>Tamaño de Bloque (R)</strong> y la estrategia de desbordamiento, luego pulse <strong>Crear Estructura</strong>.'
                })
            );
            return;
        }

        const isRead = (kind, i, oo) => (o.path || []).some(p => p.kind === kind && (kind === 'area' ? p.a === i : p.i === i && (kind !== 'over' || p.o === oo)));
        const activeIdx = Number.isInteger(o.d)
            ? o.d
            : (o.where && o.where.kind === 'main' ? o.where.i : focusBucket);

        const prios = [activeIdx];
        if (o.where && o.where.kind !== 'area') prios.push(o.where.i);
        (o.path || []).forEach(p => { if (p.kind === 'main') prios.push(p.i); });
        prios.push(0, cfg.N - 1);
        const visibleBuckets = Bloques.selectVisibleIndices(cfg.N, Bloques.MAX_VISIBLE_BLOCKS, prios);

        if (cfg.N > Bloques.MAX_VISIBLE_BLOCKS) {
            ui.view.appendChild(
                h('div', { class: 'blk-summary-bar' },
                    h('span', { class: 'pill blue', html: `Bloques: <b>${cfg.N}</b> (${cfg.R} reg/bloque)` }),
                    h('span', { class: 'blk-nav-group' },
                        h('button', { type: 'button', class: 'btn-small blk-nav-btn', disabled: activeIdx <= 0, text: '◀', onclick: () => { focusBucket = Math.max(0, activeIdx - 1); draw(s); } }),
                        h('span', { class: 'blk-nav-pos', text: `Enfoque: B${activeIdx + 1}/${cfg.N}` }),
                        h('button', { type: 'button', class: 'btn-small blk-nav-btn', disabled: activeIdx >= cfg.N - 1, text: '▶', onclick: () => { focusBucket = Math.min(cfg.N - 1, activeIdx + 1); draw(s); } })
                    )
                )
            );
        }

        const row = h('div', { class: 'buckets buckets-compact' });
        let lastI = -1;
        visibleBuckets.forEach(i => {
            if (lastI !== -1 && i - lastI > 1) {
                row.appendChild(
                    h('div', { class: 'blk-ellipsis' },
                        h('span', { class: 'blk-ellipsis-dots', html: '&middot;&middot;&middot;' }),
                        h('span', { class: 'blk-ellipsis-count', text: `+${i - lastI - 1} blq` })
                    )
                );
            }
            lastI = i;
            const bk = s.b[i];
            const isActive = i === activeIdx || isRead('main', i);
            const overDom = bk.over.length
                ? (isActive
                    ? h('div', { class: 'overflow-area' }, bk.over.slice(-2).map((ob, idx) => {
                        const oo = bk.over.length > 2 ? bk.over.length - 2 + idx : idx;
                        return [
                            h('div', { class: 'bucket-title' + (isRead('over', i, oo) ? ' blk-read-title' : ''), text: `↓ desb. ${oo + 1}/${bk.over.length}` }),
                            renderSlotsCompact(ob, 'over', i, oo, cfg.R, true, o)
                        ];
                    }))
                    : h('div', { class: 'bucket-title', text: `↓ ${bk.over.length} bloq. desb.` }))
                : null;

            row.appendChild(
                h('div', {
                    class: 'bucket blk-clickable' + (isActive ? ' active' : ' blk-compact'),
                    onclick: () => { focusBucket = i; draw(s); }
                },
                    h('div', { class: 'bucket-title', text: `B${i + 1}${o.d === i ? ' ← H(k)' : ''}` }),
                    renderSlotsCompact(bk.main, 'main', i, null, cfg.R, isActive, o),
                    overDom,
                    cfg.mode === 'area' && s.ovf[i] ? h('div', { class: 'bucket-title', text: `→ ${s.ovf[i]} área` }) : null
                )
            );
        });
        ui.view.appendChild(row);

        if (cfg.mode === 'area') {
            ui.view.appendChild(h('div', { class: 'section-title', text: 'Área de desbordamiento común' }));
            const areaRow = h('div', { class: 'buckets buckets-compact' });
            if (!s.area.length) {
                areaRow.appendChild(h('div', { class: 'muted', text: 'vacía' }));
            } else {
                const aPrios = [];
                if (o.where && o.where.kind === 'area') aPrios.push(o.where.a);
                aPrios.push(0, s.area.length - 1);
                const visA = Bloques.selectVisibleIndices(s.area.length, 4, aPrios);
                let prevA = -1;
                visA.forEach(a => {
                    if (prevA !== -1 && a - prevA > 1) {
                        areaRow.appendChild(h('div', { class: 'blk-ellipsis' }, h('span', { class: 'blk-ellipsis-dots', html: '&middot;&middot;&middot;' })));
                    }
                    prevA = a;
                    areaRow.appendChild(
                        h('div', { class: 'bucket' + (isRead('area', a) ? ' active' : '') },
                            h('div', { class: 'bucket-title', text: `Área ${a + 1}` }),
                            renderSlotsCompact(s.area[a], 'area', a, null, cfg.R, true, o)
                        )
                    );
                });
            }
            ui.view.appendChild(areaRow);
        }

        const n = HashBloques.count(s), cap = cfg.N * cfg.R;
        Bloques.renderCostStrip(ui.stats, [
            ['Función H(k)', `(k mod ${cfg.N}) + 1`, `${cfg.N} bloques × ${cfg.R}`],
            ['Registros', `${n} / ${cap}`, `α = ${U.fmt(n / cap, 3)}`],
            ['Desbordamientos', cfg.mode === 'encadenado' ? U.sum(s.b.map(x => x.over.length)) : cfg.mode === 'area' ? s.area.length : 'Lineal', cfg.mode],
            ['Accesos prom.', n ? U.fmt(avgAcc(s), 2) : '—', 'búsqueda exitosa']
        ]);
    }

    const whereTxt = w => w.kind === 'main' ? `Bloque ${w.i + 1}, pos. ${w.j + 1}` : w.kind === 'over' ? `desbordamiento ${w.o + 1} del Bloque ${w.i + 1}` : `Bloque ${w.a + 1} del área común`;
    const pathTxt = p => p.map(x => x.kind === 'main' ? `B${x.i + 1}` : x.kind === 'over' ? `B${x.i + 1}.D${x.o + 1}` : `A${x.a + 1}`).join(' → ');

    function create() {
        const M = parseInt(ui.M.value, 10);
        const R = parseInt(ui.R.value, 10);
        const digits = parseInt(ui.digits.value, 10) || 0;
        if (!(M >= 1)) return Status.set('Ingrese una <strong>Cantidad de Memoria</strong> mayor a 0.', 'error');
        if (!(R >= 1)) return Status.set('Ingrese un <strong>Tamaño de Bloque (R)</strong> mayor a 0.', 'error');
        if (R > M) return Status.set(`El tamaño de bloque (${R}) no puede superar la memoria (${M}).`, 'error');

        const N = Math.ceil(M / R);
        cfg = { M, R, N, digits, mode: ui.mode.value, created: true };
        st = HashBloques.empty(cfg.N);
        focusBucket = 0;

        Sim.clear();
        Log.clear();
        Formula.set(`N = ⌈${M} / ${R}⌉ = ${N} bloques · H(k) = (k mod ${N}) + 1 · ${R} reg/bloque`);
        draw(st);
        Log.add(`Estructura Hash externa creada: ${N} bloques de ${R} registros.`, 'step');
        Status.set(`Estructura lista (${N} bloques vacíos). Ingrese una clave y pulse <strong>Ejecutar</strong>.`, 'found');
        ui.k.focus();
    }

    function run() {
        if (!cfg.created || !st) {
            return Status.set('Primero configure Memoria y Tamaño de Bloque y pulse <strong>Crear Estructura</strong>.', 'error');
        }
        const check = Bloques.validateKey(ui.k.value, cfg.digits);
        if (!check.ok) return Status.set(check.msg, 'error');

        const k = check.val;
        const kind = ui.op.value;
        const frames = [];
        const before = HashBloques.clone(st);
        const hk = HashBloques.H(k, cfg.N);
        focusBucket = hk - 1;
        const calc = `H(${k}) = (${k} mod ${cfg.N}) + 1 = ${((k % cfg.N) + cfg.N) % cfg.N} + 1 = ${hk}`;

        if (kind === 'insert') {
            const r = HashBloques.insert(st, k, cfg.N, cfg.R, cfg.mode);
            const after = HashBloques.clone(st);
            frames.push({ draw: () => draw(before, { d: hk - 1, path: [{ kind: 'main', i: hk - 1 }] }), log: `Insertar ${k}: ${calc} ⇒ se lee el Bloque ${hk}.`, type: 'step', formula: calc });
            if (r.dup) frames.push({ draw: () => draw(before, { path: r.path, d: hk - 1 }), log: `${k} ya existe (${r.acc} acceso(s)).`, type: 'warn', status: `${k} ya existe.`, statusType: 'warn' });
            else if (r.full) frames.push({ draw: () => draw(before, { path: r.path, d: hk - 1 }), log: `Todos los bloques están llenos: DESBORDAMIENTO sin espacio.`, type: 'error', status: 'Estructura llena.', statusType: 'error' });
            else frames.push({ draw: () => draw(after, { path: r.path, where: r.where, d: hk - 1 }), log: `${r.overflow ? 'Bloque lleno ⇒ DESBORDAMIENTO. ' : ''}${k} en ${whereTxt(r.where)}. Ruta: ${pathTxt(r.path)} ⇒ ${r.acc} acceso(s).`, type: r.overflow ? 'warn' : 'found', status: `Insertado <strong>${k}</strong> · ${r.acc} acceso(s)`, statusType: 'found' });
            ui.k.value = '';
        } else if (kind === 'search') {
            const r = HashBloques.search(st, k, cfg.N, cfg.R, cfg.mode);
            frames.push({ draw: () => draw(before, { d: hk - 1, path: [r.path[0]] }), log: `Buscar ${k}: ${calc} ⇒ se lee el Bloque ${hk}.`, type: 'step', formula: calc });
            frames.push({ draw: () => draw(before, { path: r.path, where: r.where, d: hk - 1 }), log: r.found ? `ENCONTRADA en ${whereTxt(r.where)}. Ruta: ${pathTxt(r.path)} ⇒ ${r.acc} acceso(s).` : `NO existe. Ruta: ${pathTxt(r.path)} ⇒ ${r.acc} acceso(s).`, type: r.found ? 'found' : 'notfound', status: `${r.found ? '<strong>Encontrada</strong>' : '<strong>No existe</strong>'} · ${r.acc} acceso(s)`, statusType: r.found ? 'found' : 'notfound' });
        } else {
            const r = HashBloques.remove(st, k, cfg.N, cfg.R, cfg.mode);
            const after = HashBloques.clone(st);
            frames.push({ draw: () => draw(before, { d: hk - 1, path: [r.path[0]] }), log: `Eliminar ${k}: ${calc}.`, type: 'step', formula: calc });
            frames.push({ draw: () => draw(after, { path: r.path, d: hk - 1 }), log: r.ok ? `Eliminado de ${whereTxt(r.where)} (borrado lógico ×). ${r.acc} acceso(s).` : `${k} no existe; ${r.acc} acceso(s).`, type: r.ok ? 'found' : 'notfound', status: r.ok ? `Eliminado <strong>${k}</strong>` : `${k} no existe`, statusType: r.ok ? 'found' : 'notfound' });
        }

        Sim.load(frames, { clearLog: false, auto: kind === 'insert' });
    }

    return {
        run,
        mount({ controls, stage }) {
            st = null;
            cfg.created = false;
            focusBucket = 0;

            ui.M = Bloques.numInput(20, { min: 1, width: '76px', placeholder: 'Ej: 20' });
            ui.R = Bloques.numInput(4, { min: 1, width: '70px', placeholder: 'Ej: 4' });
            ui.digits = Bloques.numInput('', { min: 0, width: '70px', placeholder: 'Libre' });
            ui.calcPill = h('span', { class: 'blk-calc-pill' });
            ui.mode = UI.select(modes, cfg.mode, () => { if (cfg.created) create(); });

            ui.op = UI.select([['insert', 'Insertar Clave'], ['search', 'Buscar Clave'], ['delete', 'Eliminar Clave']], 'insert', () => Sim.clear());
            ui.k = Bloques.numInput('', { width: '96px', placeholder: 'Clave k' });

            ui.M.addEventListener('input', updatePreview);
            ui.R.addEventListener('input', updatePreview);
            ui.k.addEventListener('input', () => Sim.clear());
            ui.k.addEventListener('keydown', e => { if (e.key === 'Enter') run(); });

            controls.append(
                h('div', { class: 'ctrl-row' },
                    UI.field('Cantidad de Memoria:', ui.M),
                    UI.field('Tamaño de Bloque (R):', ui.R),
                    ui.calcPill,
                    UI.field('Dígitos Clave:', ui.digits),
                    UI.field('Desbordamiento:', ui.mode),
                    UI.btn('Crear Estructura', create, 'btn-primary')
                ),
                h('div', { class: 'ext-divider' }),
                h('div', { class: 'ctrl-row' },
                    UI.field('Operación:', ui.op),
                    UI.field('Dato:', ui.k),
                    UI.btn('Ejecutar', run, 'btn-primary')
                )
            );

            ui.view = h('div', { class: 'stage-col' });
            ui.stats = h('div', { class: 'stage-col' });
            stage.append(ui.view, ui.stats);
            updatePreview();
            draw(null);
            Status.set('Defina <strong>Cantidad de Memoria</strong> y <strong>Tamaño de Bloque (R)</strong> y pulse <strong>Crear Estructura</strong>.');
        },
        reset() {
            Sim.clear();
            if (cfg.created && st) draw(st);
        }
    };
})());

/* =====================================================================
 * 4. ESTRUCTURAS DINÁMICAS POR CUBETAS (expansión y reducción)
 *    Ventaneo compacto cuando crecen las cubetas (··· y ⋮).
 * ===================================================================== */
const Buckets = {
    sizes(n0, mode, maxCap, R) {
        const out = [n0];
        let L = n0;
        while (out[out.length - 1] * R < maxCap) {
            if (mode === 'parcial') { out.push(L + Math.ceil(L / 2)); out.push(2 * L); }
            else out.push(2 * L);
            L = 2 * L;
        }
        return out;
    },
    validate(n0, R, dexp, dred, mode) {
        const errs = [];
        if (!(dexp > 0 && dexp <= 1)) errs.push({ title: 'Densidad de expansión inválida', html: 'Debe estar entre 0% y 100%.' });
        if (!(dred >= 0 && dred < 1)) errs.push({ title: 'Densidad de reducción inválida', html: 'Debe estar entre 0% y 100%.' });
        if (dred >= dexp) errs.push({ title: 'Umbrales contradictorios', html: `La densidad de reducción (${Math.round(dred * 100)}%) debe ser MENOR que la de expansión (${Math.round(dexp * 100)}%).` });
        if (errs.length) return errs;
        const sizes = Buckets.sizes(n0, mode, Math.max(400, n0 * R * 16), R);
        for (let i = 0; i < sizes.length; i++) {
            const n = sizes[i], C = n * R;
            const kExp = Math.ceil(dexp * C - 1e-9);
            if (kExp >= C) {
                errs.push({ title: 'Inconsistencia teórica: la estructura tendría que llenarse al 100%', html: `Con ${n} cubeta(s) × ${R} registro(s) = <b>${C}</b> espacios, alcanzar DO ≥ ${Math.round(dexp * 100)}% exige <b>${kExp}</b> registros (${kExp}/${C} = 100%). Una estructura dinámica NUNCA puede llenarse al 100%: <b>se rechaza el procedimiento</b>.` });
                break;
            }
            if (i + 1 < sizes.length) {
                const C2 = sizes[i + 1] * R;
                if (kExp / C2 <= dred + 1e-12) errs.push({ title: 'Inconsistencia: expansión seguida de reducción inmediata', html: `Al expandir de ${n} a ${sizes[i + 1]} cubetas con ${kExp} registros la densidad queda en ${kExp}/${C2} = ${U.fmt(100 * kExp / C2, 2)}% ≤ ${Math.round(dred * 100)}%.` });
            }
            if (i > 0) {
                const kRed = Math.floor(dred * C + 1e-9);
                const C0 = sizes[i - 1] * R;
                if (kRed / C0 >= dexp - 1e-12) errs.push({ title: 'Inconsistencia: reducción seguida de expansión inmediata', html: `Al reducir de ${n} a ${sizes[i - 1]} cubetas con ${kRed} registros la densidad sería ${kRed}/${C0} = ${U.fmt(100 * kRed / C0, 2)}% ≥ ${Math.round(dexp * 100)}%.` });
            }
            if (errs.length) break;
        }
        return errs;
    }
};

App.register('ext-cubetas', (() => {
    const C = { M: 4, n0: 2, R: 2, dexp: 0.75, dred: 0.25, mexp: 'total', mred: 'total' };
    let st = null, ui = {}, focusBucket = 0;

    const cap = s => s.n * C.R;
    const total = s => U.sum(s.b.map(b => b.main.length + b.over.length));
    const cloneS = s => ({ n: s.n, sizeIdx: s.sizeIdx, b: s.b.map(b => ({ main: b.main.slice(), over: b.over.slice() })), order: s.order.slice() });
    const sizesFor = mode => Buckets.sizes(C.n0, mode, 1e5, C.R);
    const density = s => total(s) / cap(s);
    const hashOf = (k, n) => ((k % n) + n) % n;

    function updatePreview() {
        const M = parseInt(ui.M.value, 10);
        const R = parseInt(ui.R.value, 10);
        if (M > 0 && R > 0) {
            ui.calcPill.innerHTML = `Cubetas iniciales (N₀): ⌈${M} / ${R}⌉ = <strong>${Math.ceil(M / R)}</strong>`;
        } else {
            ui.calcPill.innerHTML = 'Cubetas (N₀): <strong>—</strong>';
        }
    }

    function newStruct(n) { return { n, sizeIdx: 0, b: U.range(n).map(() => ({ main: [], over: [] })), order: [] }; }

    function create() {
        const M = parseInt(ui.M.value, 10);
        const R = parseInt(ui.R.value, 10);
        if (!(M >= 1) || !(R >= 1)) {
            Status.set('Ingrese valores positivos para Memoria Inicial y Tamaño de Bloque.', 'error');
            return false;
        }
        C.M = M; C.R = R; C.n0 = Math.max(1, Math.ceil(M / R));
        C.dexp = Number(ui.dexp.value) / 100;
        C.dred = Number(ui.dred.value) / 100;
        C.mexp = ui.mexp.value;
        C.mred = ui.mred.value;

        Sim.clear();
        Log.clear();
        ui.alerts.innerHTML = '';

        const errs = Buckets.validate(C.n0, C.R, C.dexp, C.dred, C.mexp);
        if (C.mred !== C.mexp) errs.push(...Buckets.validate(C.n0, C.R, C.dexp, C.dred, C.mred).filter(e => !errs.some(x => x.title === e.title)));
        if (errs.length) {
            errs.forEach(e => ui.alerts.appendChild(UI.alert('inconsistency', e.title, e.html)));
            errs.forEach(e => Log.add('INCONSISTENCIA: ' + e.title + ' — ' + e.html.replace(/<[^>]+>/g, ''), 'error'));
            Status.set('<strong>Procedimiento rechazado</strong>: la configuración es teóricamente inconsistente.', 'error');
            st = null;
            ui.view.innerHTML = '';
            ui.run.disabled = true;
            return false;
        }
        ui.run.disabled = false;
        st = newStruct(C.n0);
        focusBucket = 0;
        Formula.set(`N₀ = ⌈${C.M} / ${C.R}⌉ = ${C.n0} cubetas · DO = registros / (cubetas × ${C.R})`);
        ui.alerts.appendChild(UI.alert('ok', 'Configuración consistente', `Expansión al llegar a ${Math.ceil(C.dexp * C.n0 * C.R - 1e-9)} registros (DO ≥ ${Math.round(C.dexp * 100)}%).`));
        draw(st, {});
        Status.set('Estructura vacía creada. Ingrese las claves manualmente una a una.', 'found');
        ui.key.focus();
        return true;
    }

    function place(s, k, log) {
        const a = hashOf(k, s.n), b = s.b[a];
        if (b.main.length < C.R) { b.main.push(k); if (log) log(`h(${k}) = ${k} mod ${s.n} = ${a} → cubeta ${a}, registro ${b.main.length}.`, 'info'); return { a, over: false }; }
        b.over.push(k); if (log) log(`h(${k}) = ${k} mod ${s.n} = ${a} → cubeta ${a} LLENA → COLISIÓN.`, 'discard');
        return { a, over: true };
    }

    function redistribute(s, newN, frames, why) {
        const keys = s.order.slice();
        const ns = newStruct(newN); ns.order = keys.slice(); ns.sizeIdx = s.sizeIdx;
        frames.push({ draw: (x => () => draw(x, { flash: true }))(cloneS(ns)), log: `${why}: ${s.n} → ${newN} cubetas. Redistribución con h(k) = k mod ${newN}.`, type: 'step' });
        keys.forEach(k => {
            const r = place(ns, k, null);
            const snap = cloneS(ns);
            frames.push({ draw: () => draw(snap, { active: r.a, hlKey: k }), log: `  h(${k}) = ${k} mod ${newN} = ${r.a}${r.over ? ' → colisión' : ''}.`, type: r.over ? 'discard' : 'compare' });
        });
        return ns;
    }

    function insert(k, frames) {
        if (st.order.includes(k)) { frames.push({ log: `${k} ya existe; no se inserta.`, type: 'warn', status: `${k} ya existe.`, statusType: 'warn' }); return; }
        const logs = [];
        const r = place(st, k, (m, t) => logs.push([m, t]));
        st.order.push(k);
        const s1 = cloneS(st), d = density(st);
        frames.push({
            draw: () => draw(s1, { active: r.a, hlKey: k }),
            logs: [[`INSERTAR ${k}`, 'step'], ...logs, [`DO = ${total(s1)}/${cap(s1)} = ${U.fmt(d * 100, 2)}% ${d >= C.dexp ? '≥' : '&lt;'} ${Math.round(C.dexp * 100)}%`, d >= C.dexp ? 'warn' : 'info']],
            status: `Insertada <strong>${k}</strong>. DO = ${U.fmt(d * 100, 2)}%`,
            formula: `DO = ${total(s1)} / ${cap(s1)} = ${U.fmt(d * 100, 2)}%`
        });
        let guard = 0;
        while (density(st) >= C.dexp - 1e-12 && guard++ < 6) {
            const sizes = sizesFor(C.mexp);
            let i = sizes.indexOf(st.n);
            if (i < 0) i = sizes.findIndex(x => x > st.n) - 1;
            const newN = sizes[i + 1];
            st = redistribute(st, newN, frames, `EXPANSIÓN ${C.mexp.toUpperCase()} (DO ≥ ${Math.round(C.dexp * 100)}%)`);
            const s2 = cloneS(st), d2 = density(st);
            frames.push({ draw: () => draw(s2, {}), log: `Nueva DO = ${total(s2)}/${cap(s2)} = ${U.fmt(d2 * 100, 2)}%.`, type: 'found', status: `Expansión ${C.mexp}: ${s2.n} cubetas, DO = ${U.fmt(d2 * 100, 2)}%`, statusType: 'found' });
        }
    }

    function remove(k, frames) {
        const a = hashOf(k, st.n), b = st.b[a];
        let where = b.main.indexOf(k), inOver = false;
        if (where < 0) { where = b.over.indexOf(k); inOver = where >= 0; }
        const s0 = cloneS(st);
        frames.push({ draw: () => draw(s0, { active: a, hlKey: k, del: true }), log: `ELIMINAR ${k}: h(${k}) = ${k} mod ${st.n} = ${a}.`, type: 'step' });
        if (where < 0) { frames.push({ log: `${k} no existe.`, type: 'notfound', status: `<strong>${k}</strong> no existe.`, statusType: 'notfound' }); return; }
        if (inOver) b.over.splice(where, 1);
        else {
            b.main.splice(where, 1);
            if (b.over.length) { const up = b.over.shift(); b.main.push(up); frames.push({ log: `Sube ${up} de colisiones a la cubeta ${a}.`, type: 'info' }); }
        }
        st.order = st.order.filter(x => x !== k);
        const s1 = cloneS(st), d = density(st);
        frames.push({ draw: () => draw(s1, { active: a }), log: `DO = ${total(s1)}/${cap(s1)} = ${U.fmt(d * 100, 2)}%`, type: d <= C.dred ? 'warn' : 'info', status: `Eliminada <strong>${k}</strong>. DO = ${U.fmt(d * 100, 2)}%` });
        let guard = 0;
        while (density(st) <= C.dred + 1e-12 && st.n > C.n0 && guard++ < 6) {
            const sizes = sizesFor(C.mred);
            let i = sizes.indexOf(st.n);
            if (i < 0) i = sizes.findIndex(x => x > st.n);
            const newN = Math.max(C.n0, sizes[Math.max(0, i - 1)]);
            if (newN >= st.n) break;
            st = redistribute(st, newN, frames, `REDUCCIÓN ${C.mred.toUpperCase()} (DO ≤ ${Math.round(C.dred * 100)}%)`);
            const s2 = cloneS(st), d2 = density(st);
            frames.push({ draw: () => draw(s2, {}), log: `Nueva DO = ${total(s2)}/${cap(s2)} = ${U.fmt(d2 * 100, 2)}%.`, type: 'found', status: `Reducción ${C.mred}: ${s2.n} cubetas, DO = ${U.fmt(d2 * 100, 2)}%`, statusType: 'found' });
        }
    }

    function run() {
        if (!st) return Status.set('Primero configure la memoria y el tamaño de bloque y pulse <strong>Crear / Validar</strong>.', 'error');
        const check = Bloques.validateKey(ui.key.value, 0);
        if (!check.ok || check.val < 0) return Status.set('Ingrese una clave entera no negativa.', 'error');
        const k = check.val;
        const op = ui.op.value, frames = [], start = cloneS(st);
        (op === 'insert' ? insert : remove)(k, frames);
        ui.key.value = '';
        Sim.load(frames, { base: () => draw(start, {}), clearLog: false, auto: op === 'insert' });
    }

    function draw(s, o) {
        ui.view.innerHTML = '';
        if (!s) {
            ui.view.appendChild(h('div', { class: 'blk-empty-state', html: 'Configure la <strong>Memoria Inicial</strong> y el <strong>Tamaño de Bloque (R)</strong>, luego pulse <strong>Crear / Validar</strong>.' }));
            return;
        }
        const d = density(s);
        const activeIdx = Number.isInteger(o.active) ? o.active : Math.min(focusBucket, s.n - 1);
        const visible = Bloques.selectVisibleIndices(s.n, Bloques.MAX_VISIBLE_BLOCKS, [activeIdx, 0, s.n - 1]);
        const coll = U.sum(s.b.map(b => b.over.length));

        const summary = [
            h('span', { class: 'pill peach', html: `Cubetas: <b>${s.n} × ${C.R} = ${cap(s)}</b>` }),
            h('span', { class: 'pill ok', html: `Registros: <b>${total(s)}</b> (colis.: ${coll})` }),
            h('span', { class: 'pill blue', html: `DO: <b>${U.fmt(d * 100, 1)}%</b>` })
        ];
        if (s.n > Bloques.MAX_VISIBLE_BLOCKS) {
            summary.push(
                h('span', { class: 'blk-nav-group' },
                    h('button', { type: 'button', class: 'btn-small blk-nav-btn', disabled: activeIdx <= 0, text: '◀', onclick: () => { focusBucket = Math.max(0, activeIdx - 1); draw(s, {}); } }),
                    h('span', { class: 'blk-nav-pos', text: `C${activeIdx}/${s.n - 1}` }),
                    h('button', { type: 'button', class: 'btn-small blk-nav-btn', disabled: activeIdx >= s.n - 1, text: '▶', onclick: () => { focusBucket = Math.min(s.n - 1, activeIdx + 1); draw(s, {}); } })
                )
            );
        }

        const bk = h('div', { class: 'buckets buckets-compact' });
        let prevI = -1;
        visible.forEach(i => {
            if (prevI !== -1 && i - prevI > 1) {
                bk.appendChild(
                    h('div', { class: 'blk-ellipsis' },
                        h('span', { class: 'blk-ellipsis-dots', html: '&middot;&middot;&middot;' }),
                        h('span', { class: 'blk-ellipsis-count', text: `+${i - prevI - 1} cub` })
                    )
                );
            }
            prevI = i;
            const b = s.b[i];
            const isAct = i === activeIdx;
            const hlIdx = o.hlKey !== undefined ? b.main.indexOf(o.hlKey) : -1;
            const slotIdxs = C.R <= (isAct ? Bloques.MAX_ACTIVE_ROWS : 3)
                ? U.range(C.R)
                : Bloques.selectVisibleIndices(C.R, isAct ? Bloques.MAX_ACTIVE_ROWS : 2, [hlIdx >= 0 ? hlIdx : null, 0, Math.max(0, b.main.length - 1), C.R - 1]);

            const slotsDom = [];
            let prevS = -1;
            slotIdxs.forEach(j => {
                if (prevS !== -1 && j - prevS > 1) slotsDom.push(h('div', { class: 'slot slot-ellipsis', text: `⋮ +${j - prevS - 1}` }));
                prevS = j;
                const k = b.main[j];
                slotsDom.push(h('div', { class: 'slot' + (k !== undefined ? ' filled' : '') + (k !== undefined && k === o.hlKey ? (o.del ? ' del' : ' hl') : ''), text: k !== undefined ? k : '–' }));
            });
            if (prevS < C.R - 1) slotsDom.push(h('div', { class: 'slot slot-ellipsis', text: `⋮ +${C.R - 1 - prevS}` }));

            bk.appendChild(
                h('div', { class: 'bucket blk-clickable' + (isAct ? ' active' : ' blk-compact'), onclick: () => { focusBucket = i; draw(s, {}); } },
                    h('div', { class: 'bucket-title', text: `Cubeta ${i}` }),
                    slotsDom,
                    b.over.length
                        ? h('div', { class: 'overflow-area' },
                            h('div', { class: 'hint', text: `Colis. (${b.over.length})` }),
                            b.over.slice(-2).map(k => h('div', { class: 'slot' + (k === o.hlKey ? (o.del ? ' del' : ' hl') : ''), text: k })))
                        : null
                )
            );
        });

        const bar = h('div', { class: 'density-bar' },
            h('div', { class: 'density-fill', style: { width: Math.min(100, d * 100) + '%' } }),
            h('div', { class: 'density-mark exp', style: { left: C.dexp * 100 + '%' }, title: 'Expansión' }),
            h('div', { class: 'density-mark red', style: { left: C.dred * 100 + '%' }, title: 'Reducción' })
        );

        ui.view.append(h('div', { class: 'blk-summary-bar' }, summary), bar, bk);
    }

    return {
        run,
        mount({ controls, stage, side }) {
            st = null; focusBucket = 0;
            ui.M = Bloques.numInput(C.M, { min: 1, width: '74px', placeholder: 'Ej: 4' });
            ui.R = Bloques.numInput(C.R, { min: 1, width: '68px', placeholder: 'Ej: 2' });
            ui.calcPill = h('span', { class: 'blk-calc-pill' });
            ui.dexp = UI.num(75, { min: 1, max: 100, width: '64px' });
            ui.dred = UI.num(25, { min: 0, max: 99, width: '64px' });
            ui.mexp = UI.select([['total', 'Total (×2)'], ['parcial', 'Parcial (+50%)']], 'total');
            ui.mred = UI.select([['total', 'Total (÷2)'], ['parcial', 'Parcial']], 'total');
            ui.op = UI.select([['insert', 'Insertar Clave'], ['delete', 'Eliminar Clave']], 'insert', () => Sim.clear());
            ui.key = Bloques.numInput('', { min: 0, width: '96px', placeholder: 'Dato' });
            ui.run = UI.btn('Ejecutar', run, 'btn-primary');
            ui.run.disabled = true;

            ui.M.addEventListener('input', updatePreview);
            ui.R.addEventListener('input', updatePreview);
            ui.key.addEventListener('input', () => Sim.clear());
            ui.key.addEventListener('keydown', e => { if (e.key === 'Enter') run(); });

            controls.append(
                h('div', { class: 'ctrl-row' },
                    UI.field('Memoria Inicial:', ui.M),
                    UI.field('Tamaño de Bloque (R):', ui.R),
                    ui.calcPill,
                    UI.field('DO exp. %:', ui.dexp),
                    UI.field('DO red. %:', ui.dred),
                    UI.field('Expansión:', ui.mexp),
                    UI.field('Reducción:', ui.mred),
                    UI.btn('Crear / Validar', create, 'btn-primary')
                ),
                h('div', { class: 'ext-divider' }),
                h('div', { class: 'ctrl-row' },
                    UI.field('Operación:', ui.op),
                    UI.field('Dato:', ui.key),
                    ui.run,
                    UI.btn('Válida (4/2, 75%/25%)', () => { ui.M.value = 4; ui.R.value = 2; ui.dexp.value = 75; ui.dred.value = 25; updatePreview(); create(); }, 'btn-small'),
                    UI.btn('Inconsistente (4/2, 80%)', () => { ui.M.value = 4; ui.R.value = 2; ui.dexp.value = 80; ui.dred.value = 25; updatePreview(); create(); }, 'btn-small')
                )
            );

            ui.alerts = h('div', { class: 'stage-col' });
            ui.view = h('div', { class: 'stage-col' });
            stage.append(ui.alerts, ui.view);
            side.appendChild(UI.card('Reglas', h('div', { class: 'hint', html: '• DO = (registros en cubetas + colisiones) / (cubetas × R).<br>• Al insertar: si DO ≥ DO<sub>exp</sub> → expansión y redistribución.<br>• Al eliminar: si DO ≤ DO<sub>red</sub> → reducción (nunca menor al tamaño inicial).<br>• Si alcanzar DO<sub>exp</sub> exige llenar el 100% → <b>inconsistencia</b>.' })));

            updatePreview();
            draw(null, {});
            Status.set('Defina <strong>Memoria Inicial</strong> y <strong>Tamaño de Bloque (R)</strong> y pulse <strong>Crear / Validar</strong>.');
        },
        reset() { if (st) draw(st, {}); Sim.clear(); }
    };
})());

/* =====================================================================
 * 5. CÁLCULO DE ACCESOS A DISCO (I/O) CON ESTRUCTURA DE BLOQUES E ÍNDICE
 *    · Configura N, R, B, V, P → calcula bfr, b, bfrᵢ, bᵢ, bₛ y multinivel
 *    · Vista compacta con ventana deslizante (Índice Primario + Bloques de Datos)
 *    · Inserción manual animada uno a uno y simulación de búsqueda/eliminación
 * ===================================================================== */
const IOCalc = {
    compute({ N, R, B, V, P }) {
        const bfr = Math.floor(B / R);
        const b = Math.ceil(N / bfr);
        const Ri = V + P;
        const bfri = Math.floor(B / Ri);
        const bi = Math.ceil(b / bfri);
        const bid = Math.ceil(N / bfri);
        const bs = Math.ceil(N / bfri);
        const lg = x => Math.ceil(U.log2(Math.max(1, x)));
        const ml = first => {
            const lv = [first];
            while (lv[lv.length - 1] > 1) lv.push(Math.ceil(lv[lv.length - 1] / bfri));
            return lv;
        };
        const mlP = ml(bi), mlS = ml(bs);
        return { bfr, b, Ri, bfri, bi, bid, bs, mlP, mlS, lg };
    }
};

App.register('ext-io', (() => {
    let ui = {};
    let state = {
        keys: [],
        focusBlock: 0,
        isInserting: false,
        insertTimer: null,
        activeTab: 'formulas',
        cfg: { N: 0, R: 0, B: 0, V: 0, P: 0, digits: 0, bfr: 0, b: 0, Ri: 0, bfri: 0, bi: 0, bid: 0, bs: 0, mlP: [], mlS: [], created: false }
    };

    function readParams() {
        return {
            N: Math.trunc(Number(ui.N.value)),
            R: Number(ui.R.value),
            B: Number(ui.B.value),
            V: Number(ui.V.value),
            P: Number(ui.P.value),
            digits: parseInt(ui.digits.value, 10) || 0
        };
    }

    function validateParams(p) {
        if (!(p.N > 0 && p.R > 0 && p.B > 0 && p.V > 0 && p.P > 0)) {
            return { ok: false, msg: 'Todos los parámetros (N, R, B, V, P) deben ser mayores a 0.' };
        }
        if (p.R > p.B) {
            return { ok: false, msg: `Registro mayor que el bloque (R = ${p.R} &gt; B = ${p.B}): bfr = 0.` };
        }
        if (p.V + p.P > p.B) {
            return { ok: false, msg: `Entrada de índice mayor que el bloque (V + P = ${p.V + p.P} &gt; B = ${p.B}).` };
        }
        return { ok: true, calc: IOCalc.compute(p) };
    }

    function updatePreview() {
        const p = readParams();
        const v = validateParams(p);
        if (v.ok) {
            const r = v.calc;
            ui.calcPill.innerHTML = `bfr=<strong>${r.bfr}</strong> · b=<strong>${r.b}</strong> blq · bfrᵢ=<strong>${r.bfri}</strong> · bᵢ=<strong>${r.bi}</strong>`;
            renderCalcPanel(p, r);
        } else {
            ui.calcPill.innerHTML = 'Parámetros: <strong>inválidos</strong>';
        }
    }

    function renderCalcPanel(p, r) {
        if (!ui.calcOut) return;
        const { lg } = r;
        const tabView = UI.tabs([
            {
                id: 'formulas',
                label: 'Fórmulas y Factores',
                render(body) {
                    Bloques.renderCostStrip(body, [
                        ['bfr = ⌊B / R⌋', r.bfr, `⌊${p.B} / ${p.R}⌋ reg/blq`],
                        ['Bloques datos (b)', r.b, `⌈${p.N} / ${r.bfr}⌉ bloques`],
                        ['bfrᵢ = ⌊B / (V+P)⌋', r.bfri, `Rᵢ = ${r.Ri} bytes`],
                        ['Índice prim. (bᵢ)', r.bi, `Disperso · Denso: ${r.bid}`],
                        ['Índice sec. (bₛ)', r.bs, `⌈${p.N} / ${r.bfri}⌉ blq`],
                        ['Multinivel (t + 1)', `${r.mlP.length + 1} acc.`, `Niveles: ${r.mlP.join(' → ')}`]
                    ]);
                }
            },
            {
                id: 'tabla',
                label: 'Comparación de Accesos (I/O)',
                render(body) {
                    body.appendChild(
                        UI.table(['Método', 'Fórmula', 'Accesos'], [
                            [{ html: 'Sin índice — secuencial (promedio)', cls: 'left' }, 'b / 2', `<b>${U.fmt(r.b / 2, 1)}</b>`],
                            [{ html: 'Sin índice — secuencial (peor caso)', cls: 'left' }, 'b', `<b>${r.b}</b>`],
                            [{ html: 'Sin índice — binaria (ordenado)', cls: 'left' }, '⌈log₂ b⌉', `⌈log₂ ${r.b}⌉ = <b>${lg(r.b)}</b>`],
                            [{ html: 'Índice primario disperso', cls: 'left' }, '⌈log₂ bᵢ⌉ + 1', `⌈log₂ ${r.bi}⌉ + 1 = <b>${lg(r.bi) + 1}</b>`],
                            [{ html: 'Índice primario denso', cls: 'left' }, '⌈log₂ bᵢ⌉ + 1', `⌈log₂ ${r.bid}⌉ + 1 = <b>${lg(r.bid) + 1}</b>`],
                            [{ html: 'Índice secundario (denso)', cls: 'left' }, '⌈log₂ bₛ⌉ + 1', `⌈log₂ ${r.bs}⌉ + 1 = <b>${lg(r.bs) + 1}</b>`],
                            [{ html: 'Multinivel sobre primario', cls: 'left' }, 't + 1', `${r.mlP.length} + 1 = <b>${r.mlP.length + 1}</b>`],
                            [{ html: 'Multinivel sobre secundario', cls: 'left' }, 't + 1', `${r.mlS.length} + 1 = <b>${r.mlS.length + 1}</b>`]
                        ])
                    );
                }
            }
        ], state.activeTab, id => { state.activeTab = id; });

        ui.calcOut.innerHTML = '';
        ui.calcOut.appendChild(tabView);
    }

    function setInsertLock(locked) {
        state.isInserting = locked;
        $$('#ext-controls button, #ext-controls input, #ext-controls select, #ext-player button').forEach(el => {
            el.disabled = locked;
        });
        if (!locked && !state.cfg.created) {
            ui.insertInp.disabled = true;
            ui.btnInsert.disabled = true;
            ui.btnRandom.disabled = true;
        }
    }

    function cancelInsertAnim() {
        if (state.insertTimer) {
            clearTimeout(state.insertTimer);
            state.insertTimer = null;
        }
        if (state.isInserting) setInsertLock(false);
    }

    function insertDelay() {
        return Math.max(180, Math.min(850, Math.round(Sim.speed() * 0.45)));
    }

    function onFocusBlock(bi) {
        if (state.isInserting) return;
        state.focusBlock = bi;
        drawCurrent();
    }

    function drawCurrent(extra = {}) {
        Bloques.drawVirtual(
            ui.view,
            state.keys,
            state.cfg,
            Object.assign({ focus: state.focusBlock, onFocus: onFocusBlock }, extra)
        );
    }

    function createStructure() {
        cancelInsertAnim();
        const p = readParams();
        const v = validateParams(p);
        if (!v.ok) {
            Status.set(v.msg, 'error');
            return;
        }

        const r = v.calc;
        state.cfg = Object.assign({}, p, r, { created: true });
        state.keys = [];
        state.focusBlock = 0;

        Sim.clear();
        Log.clear();
        ui.insertInp.disabled = false;
        ui.btnInsert.disabled = false;
        ui.btnRandom.disabled = false;

        Formula.set(`bfr = ⌊${p.B}/${p.R}⌋ = <strong>${r.bfr}</strong> · b = ⌈${p.N}/${r.bfr}⌉ = <strong>${r.b} bloques</strong> · bᵢ = <strong>${r.bi}</strong> · Multinivel = <strong>${r.mlP.length + 1} acc.</strong>`);
        drawCurrent();
        renderCalcPanel(p, r);

        Log.add(`Estructura creada: N = ${p.N}, bfr = ${r.bfr} reg/blq ⇒ <strong>${r.b} bloques de datos</strong> y <strong>${r.bi} bloque(s) de índice primario</strong>.`, 'step');
        Status.set(`Estructura lista (${r.b} bloques). Ingrese valores manualmente en <strong>Insertar</strong> o use <strong>Aleatorio</strong>.`, 'found');
        ui.insertInp.focus();
    }

    function insertOne() {
        if (state.isInserting) return;
        if (!state.cfg.created) {
            return Status.set('Primero configure N, R, B, V, P y pulse <strong>Crear Estructura</strong>.', 'warn');
        }
        if (state.keys.length >= state.cfg.N) {
            return Status.set(`Archivo lleno (Overflow): ya existen ${state.keys.length} / ${state.cfg.N} registros.`, 'error');
        }
        const check = Bloques.validateKey(ui.insertInp.value, state.cfg.digits);
        if (!check.ok) return Status.set(check.msg, 'error');

        const val = check.val;
        if (state.keys.includes(val)) {
            return Status.set(`La clave <strong>${val}</strong> ya existe en el archivo.`, 'warn');
        }

        const { N, bfr, b } = state.cfg;
        const keysBefore = state.keys.slice();
        const n = keysBefore.length;
        const occupiedBlocks = Math.ceil(n / bfr);
        const blocksToCheck = Math.min(b, occupiedBlocks + 1);

        const steps = [];
        let insertPos = n;
        let foundPos = false;

        for (let bi = 0; bi < blocksToCheck && !foundPos; bi++) {
            const start = bi * bfr;
            const cap = Math.min(bfr, N - start);
            const filledLen = Math.max(0, Math.min(cap, n - start));

            if (filledLen === 0) {
                insertPos = start;
                steps.push({
                    b: bi,
                    i: 0,
                    msg: `Bloque ${bi + 1} vacío en r${start + 1}. Insertando <strong>${val}</strong> y actualizando índice...`
                });
                foundPos = true;
                break;
            }

            const lastIdx = filledLen - 1;
            const lastVal = keysBefore[start + lastIdx];

            if (filledLen === cap && lastVal < val) {
                steps.push({
                    b: bi,
                    i: lastIdx,
                    msg: `Analizando Bloque ${bi + 1}: último registro (${lastVal}) &lt; ${val}. Avanzando al siguiente bloque...`
                });
                continue;
            }

            for (let i = 0; i < filledLen; i++) {
                const pos = start + i;
                const curVal = keysBefore[pos];
                if (curVal < val) {
                    steps.push({
                        b: bi,
                        i,
                        msg: `Buscando posición ordenada para <strong>${val}</strong>: Bloque ${bi + 1} [r${pos + 1}] = ${curVal} &lt; ${val}...`
                    });
                } else {
                    insertPos = pos;
                    steps.push({
                        b: bi,
                        i,
                        msg: `Bloque ${bi + 1} [r${pos + 1}] = ${curVal} &gt; ${val}. Desplazando registros e insertando <strong>${val}</strong>...`
                    });
                    foundPos = true;
                    break;
                }
            }

            if (!foundPos) {
                insertPos = start + filledLen;
                if (filledLen < cap) {
                    steps.push({
                        b: bi,
                        i: filledLen,
                        msg: `Espacio libre en Bloque ${bi + 1} [r${insertPos + 1}]. Insertando <strong>${val}</strong>...`
                    });
                }
                foundPos = true;
            }
        }

        if (!foundPos) {
            insertPos = n;
            steps.push({
                b: Math.floor(n / bfr),
                i: n % bfr,
                msg: `Espacio libre en Bloque ${Math.floor(n / bfr) + 1} [r${n + 1}]. Insertando <strong>${val}</strong>...`
            });
        }

        Sim.clear();
        ui.insertInp.value = '';
        ui.k.value = val;
        setInsertLock(true);

        const visited = new Set();
        let stepIdx = 0;

        const playStep = () => {
            if (stepIdx < steps.length) {
                const s = steps[stepIdx];
                visited.add(s.b);
                state.focusBlock = s.b;
                Bloques.drawVirtual(ui.view, keysBefore, state.cfg, {
                    cur: s.b,
                    read: new Set(visited),
                    idxCur: s.b < occupiedBlocks ? s.b : null,
                    row: { b: s.b, i: s.i, cls: 'hl', tag: 'Analizando' }
                });
                Status.set(s.msg);
                stepIdx++;
                state.insertTimer = setTimeout(playStep, insertDelay());
                return;
            }

            state.insertTimer = null;
            state.keys.splice(insertPos, 0, val);
            const finalBi = Math.floor(insertPos / bfr);
            const finalIdx = insertPos % bfr;
            const shifted = n - insertPos;
            state.focusBlock = finalBi;

            setInsertLock(false);
            drawCurrent({
                cur: finalBi,
                idxFound: finalBi,
                row: { b: finalBi, i: finalIdx, cls: 'found', tag: 'Insertado' }
            });

            Log.add(
                `Dato <strong>${val}</strong> insertado y ordenado → Bloque ${finalBi + 1}, r${insertPos + 1}${shifted > 0 ? ` (${shifted} desplazado(s))` : ''} · Índice primario actualizado [${state.keys.length}/${N}].`,
                'found'
            );
            Status.set(
                `Dato <strong>${val}</strong> insertado en <strong>Bloque ${finalBi + 1}</strong> (r${insertPos + 1}). Puede insertar más o simular accesos a disco.`,
                'found'
            );
            ui.insertInp.focus();
        };

        playStep();
    }

    function fillRandom() {
        cancelInsertAnim();
        if (!state.cfg.created) {
            return Status.set('Primero cree la estructura indicando N, R, B, V y P.', 'warn');
        }
        const sampleCount = Math.min(state.cfg.N, Math.max(12, Math.min(40, state.cfg.bfr * 6)));
        state.keys = Bloques.randomSortedKeys(sampleCount, state.cfg.digits);
        state.focusBlock = 0;
        if (state.keys.length) {
            ui.k.value = state.keys[Math.floor(Math.random() * state.keys.length)];
        }
        Sim.clear();
        drawCurrent();
        Log.add(`Se cargaron ${state.keys.length} claves ordenadas en los primeros ${Math.ceil(state.keys.length / state.cfg.bfr)} bloque(s) para simular accesos.`, 'info');
        Status.set(`Muestra de <strong>${state.keys.length}</strong> claves generada. Elija método y operación y pulse <strong>Ejecutar</strong>.`);
    }

    function run() {
        cancelInsertAnim();
        if (!state.cfg.created) {
            return Status.set('Primero configure los parámetros y pulse <strong>Crear Estructura</strong>.', 'error');
        }
        if (!state.keys.length) {
            return Status.set('No hay registros ingresados. Inserte datos uno a uno o pulse <strong>Aleatorio</strong>.', 'warn');
        }

        const check = Bloques.validateKey(ui.k.value, state.cfg.digits);
        if (!check.ok) return Status.set(check.msg, 'error');

        const k = check.val;
        const method = ui.method.value; // 'indice-primario' | 'binaria' | 'secuencial'
        const action = ui.op.value;     // 'search' | 'delete'
        const actionLabel = action === 'delete' ? 'Eliminar' : 'Buscar';

        const keysBefore = state.keys.slice();
        const n = keysBefore.length;
        const { bfr, bfri, b, bi: biTeo } = state.cfg;
        const activeBlocks = Math.ceil(n / bfr);
        const frames = [];
        let acc = 0, cmp = 0, found = null;
        const read = new Set(), discard = new Set();

        const snap = (extra = {}) => {
            const r = new Set(read), d = new Set(discard);
            return () => Bloques.drawVirtual(ui.view, keysBefore, state.cfg, Object.assign({ read: r, discard: d }, extra));
        };

        if (method === 'indice-primario') {
            let l = 0, rIdx = activeBlocks - 1, cand = -1;
            const readIdxBlocks = new Set();
            frames.push({
                draw: snap({ focus: 0, idxRange: [0, activeBlocks - 1] }),
                log: `<strong>${actionLabel} ${k}</strong> por <strong>Índice Primario Disperso</strong> (${activeBlocks} bloques ocupados, bfrᵢ = ${bfri}).`,
                type: 'step',
                formula: `Índice primario disperso: ⌈log₂ bᵢ⌉ + 1 accesos (teórico: ${Math.ceil(U.log2(Math.max(1, biTeo))) + 1})`
            });

            while (l <= rIdx) {
                const mid = Math.floor((l + rIdx) / 2);
                const idxBlock = Math.floor(mid / bfri);
                if (!readIdxBlocks.has(idxBlock)) {
                    readIdxBlocks.add(idxBlock);
                    acc++;
                }
                const anchor = keysBefore[mid * bfr];
                cmp++;
                const curRange = [l, rIdx];
                if (anchor <= k) {
                    cand = mid;
                    frames.push({
                        draw: snap({ focus: mid, idxCur: mid, idxRange: curRange }),
                        log: `Índice I${idxBlock + 1} (Acc: ${acc}): ancla B${mid + 1} = ${anchor} ≤ ${k} ⇒ bloque candidato B${mid + 1}; busca a la derecha.`,
                        type: 'compare',
                        status: Bloques.counters(acc, cmp)
                    });
                    l = mid + 1;
                } else {
                    frames.push({
                        draw: snap({ focus: mid, idxCur: mid, idxRange: curRange }),
                        log: `Índice I${idxBlock + 1} (Acc: ${acc}): ancla B${mid + 1} = ${anchor} &gt; ${k} ⇒ descarta mitad derecha del índice.`,
                        type: 'discard',
                        status: Bloques.counters(acc, cmp)
                    });
                    rIdx = mid - 1;
                }
            }

            if (cand === -1) {
                frames.push({
                    draw: snap({ focus: 0 }),
                    log: `k = ${k} es menor que la primera clave ancla (${keysBefore[0]}) ⇒ NO existe.`,
                    type: 'notfound',
                    status: Bloques.counters(acc, cmp)
                });
            } else {
                // Acceso directo al bloque de datos apuntado por el índice
                acc++;
                read.add(cand);
                const start = cand * bfr;
                const len = Math.min(bfr, n - start);
                frames.push({
                    draw: snap({ cur: cand, idxFound: cand }),
                    log: `Acceso ${acc} (Datos): el índice apunta al <strong>Bloque B${cand + 1}</strong>. Se lee a memoria para búsqueda binaria interna.`,
                    type: 'step',
                    status: Bloques.counters(acc, cmp)
                });

                let lo = 0, hi = len - 1;
                while (lo <= hi) {
                    const md = Math.floor((lo + hi) / 2);
                    const curV = keysBefore[start + md];
                    cmp++;
                    const mk = { b: cand, i: U.range(hi - lo + 1, lo) };
                    if (curV === k) {
                        found = { b: cand, i: md };
                        frames.push({
                            draw: snap({ cur: cand, idxFound: cand, mark: mk, row: { b: cand, i: md, cls: 'found' } }),
                            log: `Memoria B${cand + 1} [r${start + md + 1}]: ${curV} = ${k} ⇒ ENCONTRADA con ${acc} acceso(s) totales.`,
                            type: 'found',
                            status: Bloques.counters(acc, cmp)
                        });
                        break;
                    }
                    frames.push({
                        draw: snap({ cur: cand, idxFound: cand, mark: mk, row: { b: cand, i: md, cls: 'hl' } }),
                        log: `Memoria B${cand + 1} [r${start + md + 1}]: ${curV} ${curV < k ? '&lt;' : '&gt;'} ${k}.`,
                        type: 'compare',
                        status: Bloques.counters(acc, cmp)
                    });
                    if (curV < k) lo = md + 1; else hi = md - 1;
                }
                if (!found) {
                    frames.push({
                        draw: snap({ cur: cand, idxFound: cand }),
                        log: `La clave ${k} NO se encontró dentro del bloque B${cand + 1}.`,
                        type: 'notfound',
                        status: Bloques.counters(acc, cmp)
                    });
                }
            }
        } else if (method === 'binaria') {
            let izq = 0, der = activeBlocks - 1;
            const snapBin = (extra = {}) => {
                const r = new Set(read), rg = [izq, der];
                return () => Bloques.drawVirtual(ui.view, keysBefore, state.cfg, Object.assign({ read: r, range: rg }, extra));
            };
            frames.push({
                draw: snapBin({ focus: Math.floor((izq + der) / 2) }),
                log: `<strong>${actionLabel} ${k}</strong> por <strong>Búsqueda Binaria sin índice</strong> (${activeBlocks} bloques ocupados).`,
                type: 'step',
                formula: `Sin índice (binaria): ⌈log₂ b⌉ accesos (teórico: ${Math.ceil(U.log2(Math.max(1, b)))})`
            });

            while (izq <= der) {
                const med = Math.floor((izq + der) / 2);
                const start = med * bfr;
                const len = Math.min(bfr, n - start);
                const first = keysBefore[start], last = keysBefore[start + len - 1];
                acc++; read.add(med); cmp++;
                if (k < first) {
                    frames.push({ draw: snapBin({ cur: med, mid: med, row: { b: med, i: 0, cls: 'hl' } }), log: `Acceso ${acc}: B${med + 1} (${k} &lt; ${first}) ⇒ Der = ${med}.`, type: 'discard', status: Bloques.counters(acc, cmp) });
                    der = med - 1; continue;
                }
                cmp++;
                if (k > last) {
                    frames.push({ draw: snapBin({ cur: med, mid: med, row: { b: med, i: len - 1, cls: 'hl' } }), log: `Acceso ${acc}: B${med + 1} (${k} &gt; ${last}) ⇒ Izq = ${med + 2}.`, type: 'discard', status: Bloques.counters(acc, cmp) });
                    izq = med + 1; continue;
                }
                frames.push({ draw: snapBin({ cur: med, mid: med }), log: `Acceso ${acc}: B${med + 1} (${first} ≤ ${k} ≤ ${last}) ⇒ búsqueda binaria interna.`, type: 'compare', status: Bloques.counters(acc, cmp) });
                let lo = 0, hi = len - 1;
                while (lo <= hi) {
                    const md = Math.floor((lo + hi) / 2);
                    const curV = keysBefore[start + md];
                    cmp++;
                    const mk = { b: med, i: U.range(hi - lo + 1, lo) };
                    if (curV === k) {
                        found = { b: med, i: md };
                        frames.push({ draw: snapBin({ cur: med, mid: med, mark: mk, row: { b: med, i: md, cls: 'found' } }), log: `Memoria B${med + 1}: ${curV} = ${k} ⇒ ENCONTRADA.`, type: 'found', status: Bloques.counters(acc, cmp) });
                        break;
                    }
                    frames.push({ draw: snapBin({ cur: med, mid: med, mark: mk, row: { b: med, i: md, cls: 'hl' } }), log: `Memoria B${med + 1}: ${curV} ${curV < k ? '&lt;' : '&gt;'} ${k}.`, type: 'compare', status: Bloques.counters(acc, cmp) });
                    if (curV < k) lo = md + 1; else hi = md - 1;
                }
                if (!found) frames.push({ draw: snapBin({ cur: med, mid: med }), log: `La clave ${k} NO existe en B${med + 1}.`, type: 'notfound' });
                break;
            }
            if (!found && izq > der) frames.push({ draw: snapBin({ focus: Math.max(0, der) }), log: `Izq &gt; Der ⇒ la clave ${k} NO existe.`, type: 'notfound' });
        } else {
            frames.push({
                draw: snap({ focus: 0 }),
                log: `<strong>${actionLabel} ${k}</strong> por <strong>Búsqueda Secuencial sin índice</strong> (${activeBlocks} bloques ocupados).`,
                type: 'step',
                formula: `Sin índice (secuencial): prom. b/2 = ${U.fmt(b / 2, 1)} · peor caso = ${b} accesos`
            });
            let stop = false;
            for (let bi = 0; bi < activeBlocks && !stop; bi++) {
                const start = bi * bfr;
                const len = Math.min(bfr, n - start);
                const last = keysBefore[start + len - 1];
                acc++; read.add(bi); cmp++;
                if (k > last) {
                    discard.add(bi);
                    frames.push({ draw: snap({ cur: bi, row: { b: bi, i: len - 1, cls: 'hl' } }), log: `Acceso ${acc}: B${bi + 1} (${k} &gt; ${last}) ⇒ siguiente bloque.`, type: 'discard', status: Bloques.counters(acc, cmp) });
                    continue;
                }
                frames.push({ draw: snap({ cur: bi, row: { b: bi, i: len - 1, cls: 'hl' } }), log: `Acceso ${acc}: B${bi + 1} (${k} ≤ ${last}) ⇒ búsqueda secuencial interna.`, type: 'compare', status: Bloques.counters(acc, cmp) });
                for (let i = 0; i < len; i++) {
                    cmp++;
                    const curV = keysBefore[start + i];
                    if (curV === k) {
                        found = { b: bi, i };
                        frames.push({ draw: snap({ cur: bi, row: { b: bi, i, cls: 'found' } }), log: `Memoria B${bi + 1}: ${curV} = ${k} ⇒ ENCONTRADA.`, type: 'found', status: Bloques.counters(acc, cmp) });
                        break;
                    }
                    if (curV > k) {
                        frames.push({ draw: snap({ cur: bi, row: { b: bi, i, cls: 'hl' } }), log: `Memoria B${bi + 1}: ${curV} &gt; ${k} ⇒ NO existe.`, type: 'notfound', status: Bloques.counters(acc, cmp) });
                        break;
                    }
                    frames.push({ draw: snap({ cur: bi, row: { b: bi, i, cls: 'hl' } }), log: `Memoria B${bi + 1}: ${curV} &lt; ${k} ⇒ continúa.`, type: 'compare', status: Bloques.counters(acc, cmp) });
                }
                stop = true;
            }
            if (!stop) frames.push({ draw: snap({ focus: activeBlocks - 1 }), log: `${k} supera al último registro ⇒ NO existe.`, type: 'notfound' });
        }

        const afterKeys = (found && action === 'delete') ? keysBefore.filter(x => x !== k) : keysBefore;
        let deletionApplied = false;

        frames.push({
            draw: () => {
                if (found && action === 'delete') {
                    if (!deletionApplied) {
                        deletionApplied = true;
                        state.keys = afterKeys.slice();
                        state.focusBlock = Math.min(found.b, state.cfg.b - 1);
                    }
                    Bloques.drawVirtual(ui.view, state.keys, state.cfg, { focus: state.focusBlock, onFocus: onFocusBlock });
                } else {
                    const focusEnd = found ? found.b : state.focusBlock;
                    Bloques.drawVirtual(ui.view, keysBefore, state.cfg, Object.assign(
                        { focus: focusEnd, onFocus: onFocusBlock },
                        found ? { cur: found.b, idxFound: method === 'indice-primario' ? found.b : null, row: { b: found.b, i: found.i, cls: 'found' } } : {}
                    ));
                }
            },
            log: (found && action === 'delete')
                ? `Eliminación completada: ${k} removido, bloques compactados e índice primario actualizado (${afterKeys.length}/${state.cfg.N}).`
                : found
                    ? `Finalizado: ${k} hallada en B${found.b + 1} con ${acc} acceso(s) a disco y ${cmp} comparación(es).`
                    : `Finalizado: ${k} no existe (${acc} acceso(s) a disco, ${cmp} comparación(es)).`,
            type: found ? 'found' : 'notfound',
            status: (found && action === 'delete')
                ? `<strong>Eliminada (${k}) y bloques reorganizados</strong> · ` + Bloques.counters(acc, cmp)
                : (found ? '<strong>Encontrada</strong> · ' : '<strong>No existe</strong> · ') + Bloques.counters(acc, cmp),
            statusType: found ? 'found' : 'notfound'
        });

        Sim.load(frames, {
            base: () => Bloques.drawVirtual(ui.view, keysBefore, state.cfg, { focus: state.focusBlock, onFocus: onFocusBlock })
        });
    }

    return {
        run,
        mount({ controls, stage }) {
            App.showPlayer(true);
            state = {
                keys: [],
                focusBlock: 0,
                isInserting: false,
                insertTimer: null,
                activeTab: 'formulas',
                cfg: { N: 0, R: 0, B: 0, V: 0, P: 0, digits: 0, bfr: 0, b: 0, Ri: 0, bfri: 0, bi: 0, bid: 0, bs: 0, mlP: [], mlS: [], created: false }
            };

            ui.N = Bloques.numInput(50, { min: 1, width: '82px', placeholder: 'Ej: 50', title: 'Cantidad total de registros (N)' });
            ui.R = Bloques.numInput(100, { min: 1, width: '70px', title: 'Bytes por registro (R)' });
            ui.B = Bloques.numInput(512, { min: 1, width: '74px', title: 'Bytes por bloque (B)' });
            ui.V = Bloques.numInput(9, { min: 1, width: '58px', title: 'Bytes por clave (V)' });
            ui.P = Bloques.numInput(6, { min: 1, width: '58px', title: 'Bytes por puntero (P)' });
            ui.digits = Bloques.numInput('', { min: 0, width: '66px', placeholder: 'Libre', title: 'Dígitos exactos por clave (vacío = libre)' });
            ui.calcPill = h('span', { class: 'blk-calc-pill' });

            ui.insertInp = Bloques.numInput('', { width: '90px', placeholder: 'Dato' });
            ui.insertInp.disabled = true;
            ui.btnInsert = UI.btn('Agregar', insertOne, 'btn-secondary', 'Insertar dato manualmente en orden');
            ui.btnInsert.disabled = true;
            ui.btnRandom = UI.btn('&#127922; Aleatorio', fillRandom, 'btn-secondary', 'Insertar muestra aleatoria ordenada');
            ui.btnRandom.disabled = true;

            ui.method = UI.select([
                ['indice-primario', 'Índice Primario Disperso'],
                ['binaria', 'Sin índice (Binaria)'],
                ['secuencial', 'Sin índice (Secuencial)']
            ], 'indice-primario', () => Sim.clear());
            ui.op = UI.select([['search', 'Buscar Dato'], ['delete', 'Eliminar Dato']], 'search', () => Sim.clear());
            ui.k = Bloques.numInput('', { width: '90px', placeholder: 'Clave k' });

            [ui.N, ui.R, ui.B, ui.V, ui.P].forEach(el => el.addEventListener('input', updatePreview));
            ui.k.addEventListener('input', () => Sim.clear());
            ui.insertInp.addEventListener('keydown', e => { if (e.key === 'Enter') insertOne(); });
            ui.k.addEventListener('keydown', e => { if (e.key === 'Enter') run(); });

            const rowConfig = h('div', { class: 'ctrl-row' },
                UI.field('N (reg):', ui.N),
                UI.field('R (B/reg):', ui.R),
                UI.field('B (B/blq):', ui.B),
                UI.field('V (clave):', ui.V),
                UI.field('P (punt.):', ui.P),
                ui.calcPill,
                UI.btn('Crear Estructura', createStructure, 'btn-primary'),
                UI.btn('Preset clase (30.000)', () => {
                    ui.N.value = 30000; ui.R.value = 100; ui.B.value = 1024; ui.V.value = 9; ui.P.value = 6;
                    updatePreview();
                    createStructure();
                }, 'btn-small')
            );

            const rowInsert = h('div', { class: 'ctrl-row' },
                UI.field('Dígitos Clave:', ui.digits),
                UI.field('Insertar:', ui.insertInp),
                ui.btnInsert,
                ui.btnRandom
            );

            const rowExec = h('div', { class: 'ctrl-row' },
                UI.field('Método:', ui.method),
                UI.field('Operación:', ui.op),
                UI.field('Dato:', ui.k),
                UI.btn('Ejecutar', run, 'btn-primary')
            );

            controls.append(rowConfig, rowInsert, h('div', { class: 'ext-divider' }), rowExec);

            ui.view = h('div', { class: 'stage-col' });
            ui.calcOut = h('div', { class: 'stage-col' });
            stage.append(ui.view, ui.calcOut);

            updatePreview();
            drawCurrent();
            Status.set('Defina los parámetros de disco (<strong>N, R, B, V, P</strong>) y pulse <strong>Crear Estructura</strong> para ingresar datos.');
        },
        reset() {
            cancelInsertAnim();
            Sim.clear();
            drawCurrent();
            Status.set(state.cfg.created
                ? 'Punteros reiniciados. Ingrese un dato o simule una búsqueda.'
                : 'Defina los parámetros y pulse <strong>Crear Estructura</strong>.');
        },
        unmount() {
            cancelInsertAnim();
        }
    };
})());