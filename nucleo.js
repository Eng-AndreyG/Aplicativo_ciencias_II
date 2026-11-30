/* =====================================================================
 * nucleo.js — Núcleo de los módulos extendidos (Búsquedas Externas y Grafos)
 *   Se monta en su propia vista (#ext-view) para NO interferir con la
 *   vista #algorithm-view y la lógica de app.js / busquedas.js / hash.js /
 *   arboles.js. app.js delega aquí cuando el tema pertenece a estos módulos.
 *   · Utilidades DOM/SVG y matemáticas
 *   · Registro de ejecución, banner de estado y fórmula (IDs ext-*)
 *   · Reproductor de simulación (Siguiente Paso / Automático / Reiniciar)
 *   · Registro de implementaciones (App.register) y apertura de temas
 * ===================================================================== */
'use strict';

/* ---------------------------------------------------------------------
 * 1. Utilidades DOM
 * ------------------------------------------------------------------- */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const SVGNS = 'http://www.w3.org/2000/svg';

/** Crea un elemento HTML. props: class, style, html, text, on<Evento>, y atributos. */
function h(tag, props, ...children) {
    const el = document.createElement(tag);
    applyProps(el, props);
    appendChildren(el, children);
    return el;
}
/** Crea un elemento SVG. */
function sv(tag, props, ...children) {
    const el = document.createElementNS(SVGNS, tag);
    applyProps(el, props, true);
    appendChildren(el, children);
    return el;
}
function applyProps(el, props, isSvg) {
    if (!props) return;
    for (const [k, v] of Object.entries(props)) {
        if (v === undefined || v === null || v === false) continue;
        if (k === 'class') el.setAttribute('class', v);
        else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
        else if (k === 'html') el.innerHTML = v;
        else if (k === 'text') el.textContent = v;
        else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
        else if (!isSvg && (k === 'value' || k === 'checked' || k === 'selected' || k === 'disabled')) el[k] = v;
        else el.setAttribute(k, v === true ? '' : v);
    }
}
function appendChildren(el, children) {
    for (const c of children.flat(Infinity)) {
        if (c === null || c === undefined || c === false) continue;
        el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
    }
}
function esc(s) {
    return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

/* ---------------------------------------------------------------------
 * 2. Utilidades matemáticas y de notación
 * ------------------------------------------------------------------- */
const U = {
    INF: Infinity,
    range: (n, start = 0) => Array.from({ length: n }, (_, i) => i + start),
    sum: arr => arr.reduce((a, b) => a + b, 0),
    clamp: (x, a, b) => Math.max(a, Math.min(b, x)),
    /** Formatea números mostrando ∞. */
    fmt(x, dec = 4) {
        if (x === Infinity) return '∞';
        if (x === -Infinity) return '−∞';
        if (typeof x !== 'number') return String(x);
        return Number.isInteger(x) ? String(x) : String(+x.toFixed(dec));
    },
    /** Binario con ancho fijo. */
    bin: (n, w = 0) => n.toString(2).padStart(w, '0'),
    /** Parsea lista de números "1, 2 3;4". */
    parseNums(str) {
        return String(str).split(/[\s,;]+/).filter(Boolean).map(Number).filter(x => !Number.isNaN(x));
    },
    parseTokens: str => String(str).split(/[\s,;]+/).filter(Boolean),
    /** Todas las combinaciones de k elementos de arr. */
    combinations(arr, k) {
        const res = [], cur = [];
        (function rec(start) {
            if (cur.length === k) { res.push(cur.slice()); return; }
            for (let i = start; i <= arr.length - (k - cur.length); i++) { cur.push(arr[i]); rec(i + 1); cur.pop(); }
        })(0);
        return res;
    },
    /** Número de bits encendidos. */
    popcount(x) { let c = 0; while (x) { x &= x - 1; c++; } return c; },
    /** Índices de bits encendidos de una máscara. */
    maskToIdx(mask, n) { const r = []; for (let i = 0; i < n; i++) if (mask & (1 << i)) r.push(i); return r; },
    /** Superíndices y subíndices Unicode. */
    sup(n) { const m = '⁰¹²³⁴⁵⁶⁷⁸⁹'; return String(n).split('').map(c => (c >= '0' && c <= '9') ? m[c] : (c === '-' ? '⁻' : c)).join(''); },
    sub(n) { const m = '₀₁₂₃₄₅₆₇₈₉'; return String(n).split('').map(c => (c >= '0' && c <= '9') ? m[c] : c).join(''); },
    /** Barra superior (notación de pesos repetidos): nivel 1 → 2̄, nivel 2 → 2̿ */
    overline(str, level = 1) {
        if (level <= 0) return String(str);
        const mark = level === 1 ? '̄' : '̿';
        let s = String(str).split('').map(c => c + mark).join('');
        if (level > 2) s += U.sup(level);
        return s;
    },
    setKey: arr => arr.slice().sort().join(','),
    gcd: (a, b) => (b ? U.gcd(b, a % b) : Math.abs(a)),
    log2: x => Math.log(x) / Math.LN2,
    /** Conjunto en notación { a, b, c } */
    setStr: arr => '{ ' + arr.join(', ') + ' }',
    deepClone: o => JSON.parse(JSON.stringify(o)),
};

/* ---------------------------------------------------------------------
 * 3. Componentes de interfaz reutilizables
 * ------------------------------------------------------------------- */
const UI = {
    btn(text, onClick, cls = 'btn-secondary', title) {
        return h('button', { class: cls, onclick: onClick, title, html: text });
    },
    field(label, control, extraCls = '') {
        return h('label', { class: 'input-wrapper ' + extraCls }, h('span', { class: 'input-label', html: label }), control);
    },
    num(value, opts = {}) {
        return h('input', { type: 'number', class: 'input-data', value, min: opts.min, max: opts.max, step: opts.step, style: opts.width ? { width: opts.width } : null, title: opts.title });
    },
    text(value, opts = {}) {
        return h('input', { type: 'text', class: 'input-data', value, placeholder: opts.placeholder || '', style: { width: opts.width || '220px' } });
    },
    select(options, value, onChange) {
        const s = h('select', { class: 'input-select' },
            options.map(o => {
                const [v, t] = Array.isArray(o) ? o : [o, o];
                return h('option', { value: v, selected: String(v) === String(value) }, t);
            }));
        if (onChange) s.addEventListener('change', () => onChange(s.value));
        return s;
    },
    check(label, checked, onChange) {
        const c = h('input', { type: 'checkbox', checked });
        if (onChange) c.addEventListener('change', () => onChange(c.checked));
        return h('label', { class: 'check-wrapper' }, c, h('span', { html: label }));
    },
    sep: () => h('span', { class: 'ctrl-sep' }),
    /** Caja de alerta. type: info | warn | error | ok | inconsistency */
    alert(type, title, html) {
        const icons = { info: 'i', warn: '!', error: '✖', ok: '✔', inconsistency: '✖' };
        return h('div', { class: 'alert alert-' + type },
            h('div', { class: 'alert-icon', text: icons[type] || 'i' }),
            h('div', { class: 'alert-body' }, h('strong', { html: title }), h('div', { html: html || '' })));
    },
    /** Tabla genérica. rows: array de arrays (celdas: string | {html, cls}) */
    table(headers, rows, opts = {}) {
        const t = h('table', { class: 'data-table ' + (opts.cls || '') });
        if (headers) t.appendChild(h('thead', null, h('tr', null, headers.map(x => h('th', { html: String(x) })))));
        const tb = h('tbody');
        rows.forEach((r, i) => {
            const tr = h('tr', { class: opts.rowCls ? opts.rowCls(i) : null });
            r.forEach(c => {
                if (c && typeof c === 'object' && !(c instanceof Node)) tr.appendChild(h('td', { class: c.cls, html: String(c.html), title: c.title, colspan: c.colspan }));
                else if (c instanceof Node) tr.appendChild(h('td', null, c));
                else tr.appendChild(h('td', { html: c === undefined ? '' : String(c) }));
            });
            tb.appendChild(tr);
        });
        t.appendChild(tb);
        return opts.wrap === false ? t : h('div', { class: 'table-wrap' }, t);
    },
    /** Matriz con encabezados de fila y columna. cellCls(i,j) → clase CSS opcional. */
    matrix(M, rowLabels, colLabels, opts = {}) {
        const fmt = opts.fmt || (x => U.fmt(x));
        const t = h('table', { class: 'matrix-table ' + (opts.cls || '') });
        t.appendChild(h('thead', null, h('tr', null, h('th', { class: 'corner', html: opts.corner || '' }), colLabels.map((c, j) => h('th', { html: String(c), class: opts.colCls ? opts.colCls(j) : null })))));
        const tb = h('tbody');
        M.forEach((row, i) => {
            tb.appendChild(h('tr', null, h('th', { html: String(rowLabels[i]), class: opts.rowCls ? opts.rowCls(i) : null }),
                row.map((x, j) => h('td', { class: opts.cellCls ? opts.cellCls(i, j, x) : null, html: fmt(x, i, j), title: opts.title ? opts.title(i, j, x) : null }))));
        });
        t.appendChild(tb);
        return h('div', { class: 'table-wrap' }, opts.caption ? h('div', { class: 'matrix-caption', html: opts.caption }) : null, t);
    },
    /** Pestañas. tabs: [{id, label, render(container)}] */
    tabs(tabs, active, onChange) {
        const wrap = h('div', { class: 'tabs' });
        const bar = h('div', { class: 'tab-bar' });
        const body = h('div', { class: 'tab-body' });
        const show = id => {
            $$('.tab-btn', bar).forEach(b => b.classList.toggle('active', b.dataset.id === id));
            body.innerHTML = '';
            const tab = tabs.find(t => t.id === id);
            if (tab) tab.render(body);
            if (onChange) onChange(id);
        };
        tabs.forEach(t => bar.appendChild(h('button', { class: 'tab-btn', 'data-id': t.id, html: t.label, onclick: () => show(t.id) })));
        wrap.append(bar, body);
        wrap.show = show;
        setTimeout(() => show(active || tabs[0].id), 0);
        return wrap;
    },
    card(title, ...content) {
        return h('div', { class: 'card' }, title ? h('div', { class: 'card-title', html: title }) : null, ...content);
    },
    kv(pairs) {
        return h('div', { class: 'kv-grid' }, pairs.map(([k, v]) => [h('span', { class: 'kv-k', html: k }), h('span', { class: 'kv-v', html: String(v) })]));
    },
    chips(items, onClick, activeIdx) {
        return h('div', { class: 'chip-list' }, items.map((it, i) =>
            h('button', { class: 'chip' + (i === activeIdx ? ' active' : ''), html: it, onclick: e => { $$('.chip', e.target.parentNode).forEach(c => c.classList.remove('active')); e.currentTarget.classList.add('active'); onClick && onClick(i); } })));
    },
};

/* ---------------------------------------------------------------------
 * 4. Registro de ejecución, estado y fórmula
 * ------------------------------------------------------------------- */
const Log = {
    count: 0,
    clear() { $('#ext-logs').innerHTML = ''; Log.count = 0; },
    /** type: info | step | compare | discard | found | notfound | warn | error */
    add(msg, type = 'info') {
        const ul = $('#ext-logs');
        Log.count++;
        ul.appendChild(h('li', { class: 'log-' + type }, h('span', { class: 'log-prefix', text: String(Log.count).padStart(2, '0') + ' ›' }), h('span', { html: msg })));
        ul.scrollTop = ul.scrollHeight;
    },
};
const Status = {
    /** type: '' | found | notfound | warn | error */
    set(html, type = '') {
        const b = $('#ext-status');
        b.className = 'sim-status-banner' + (type ? ' status-' + type : '');
        b.innerHTML = html;
    },
};
const Formula = {
    set(html) { $('#ext-formula-box').style.display = 'flex'; $('#ext-formula').innerHTML = html; },
    hide() { $('#ext-formula-box').style.display = 'none'; },
};

/* ---------------------------------------------------------------------
 * 5. Reproductor de simulación
 *    Un algoritmo calcula su traza COMPLETA sobre los datos actuales y la
 *    entrega como lista de "frames" {log, type, status, statusType, formula, draw}.
 *    El reproductor solo la recorre: los resultados nunca están quemados.
 * ------------------------------------------------------------------- */
const Sim = {
    frames: [], idx: -1, timer: null, base: null, onDone: null,
    speed() { return 2100 - Number($('#ext-speed').value); },
    /** Carga una traza. opts.base: dibuja el estado inicial; opts.auto: inicia automático. */
    load(frames, opts = {}) {
        Sim.stop();
        Sim.frames = frames || [];
        Sim.idx = -1;
        Sim.base = opts.base || null;
        Sim.onDone = opts.onDone || null;
        if (opts.clearLog !== false) Log.clear();
        if (Sim.base) Sim.base();
        Sim.updateCounter();
        if (opts.auto) Sim.toggleAuto();
        else if (opts.firstStep !== false && Sim.frames.length) Sim.next();
    },
    hasNext() { return Sim.idx < Sim.frames.length - 1; },
    next() {
        if (!Sim.frames.length) {
            const impl = App.impl();
            if (impl && impl.run) { impl.run(); return; }
            Status.set('No hay una simulación cargada para este tema. Use los controles del módulo.', 'warn');
            return;
        }
        if (!Sim.hasNext()) { Sim.stop(); Status.set('La simulación ha terminado. Pulse <strong>Reiniciar</strong> para verla de nuevo.', ''); return; }
        Sim.idx++;
        Sim.apply(Sim.frames[Sim.idx]);
        Sim.updateCounter();
        if (!Sim.hasNext()) { Sim.stop(); if (Sim.onDone) Sim.onDone(); }
    },
    apply(f) {
        if (!f) return;
        if (f.draw) {
            try { f.draw(); } catch (e) { console.error(e); Log.add('Error de dibujo: ' + esc(e.message), 'error'); }
        }
        if (f.log) Log.add(f.log, f.type || 'info');
        if (f.logs) f.logs.forEach(([m, t]) => Log.add(m, t || 'info'));
        if (f.status) Status.set(f.status, f.statusType || '');
        if (f.formula) Formula.set(f.formula);
    },
    toggleAuto() {
        if (Sim.timer) { Sim.stop(); return; }
        if (!Sim.frames.length) { Sim.next(); if (!Sim.frames.length) return; }
        if (!Sim.hasNext()) { Sim.rewind(); }
        $('#ext-auto-text').textContent = 'Pausar';
        $('#ext-auto-icon').innerHTML = '&#10074;&#10074;';
        $('#ext-btn-auto').classList.add('running');
        const tick = () => {
            if (!Sim.hasNext()) { Sim.stop(); return; }
            Sim.next();
            Sim.timer = setTimeout(tick, Sim.speed());
        };
        Sim.timer = setTimeout(tick, 50);
    },
    stop() {
        if (Sim.timer) clearTimeout(Sim.timer);
        Sim.timer = null;
        const t = $('#ext-auto-text');
        if (t) { t.textContent = 'Automático'; $('#ext-auto-icon').innerHTML = '&#9658;&#9658;'; $('#ext-btn-auto').classList.remove('running'); }
    },
    rewind() {
        Sim.stop();
        Sim.idx = -1;
        Log.clear();
        if (Sim.base) Sim.base();
        Sim.updateCounter();
    },
    reset() {
        const impl = App.impl();
        if (Sim.frames.length) { Sim.rewind(); Status.set('Simulación reiniciada. Pulse <strong>Siguiente Paso</strong> o <strong>Automático</strong>.'); }
        else if (impl && impl.reset) impl.reset();
        else App.open(App.currentId, App.currentData);
    },
    clear() { Sim.stop(); Sim.frames = []; Sim.idx = -1; Sim.base = null; Sim.updateCounter(); },
    updateCounter() {
        const c = $('#ext-step-counter');
        if (c) c.textContent = `Paso ${Math.max(0, Sim.idx + 1)} / ${Sim.frames.length}`;
    },
};

/* ---------------------------------------------------------------------
 * 6. Registro de temas extendidos y montaje en #ext-view
 *    Los metadatos (título, badge, complejidades, descripción) se leen de
 *    algorithmsData en app.js, igual que los temas de búsqueda/hash/árboles.
 * ------------------------------------------------------------------- */
const App = {
    impls: {},
    currentId: null,
    currentData: null,
    /** Registra la implementación de un tema: {mount(ctx), run?(), reset?(), unmount?()} */
    register(id, impl) { App.impls[id] = impl; },
    impl(id = App.currentId) { return App.impls[id]; },
    has(id) { return !!App.impls[id]; },
    unmountCurrent() {
        const prev = App.impl();
        if (prev && prev.unmount) { try { prev.unmount(); } catch (e) { console.error(e); } }
        Sim.clear();
        App.currentId = null;
    },
    /** Abre un tema en #ext-view. data = entrada de algorithmsData (app.js). */
    open(id, data) {
        App.unmountCurrent();
        App.currentId = id;
        App.currentData = data = data || {};
        $$('.view').forEach(v => v.classList.remove('active'));
        $('#ext-view').classList.add('active');
        $('#ext-title').textContent = data.titulo || id;
        $('#ext-module-chip').textContent = data.modulo || '';
        $('#ext-badge').textContent = data.badge || '';
        $('#ext-time').textContent = data.tiempo || '—';
        $('#ext-space').textContent = data.espacio || '—';
        $('#ext-desc').textContent = data.descripcion || '';
        $('#ext-notes').innerHTML = (data.notas || []).map(n => `<li>${esc(n)}</li>`).join('');
        $('#ext-side').innerHTML = '';
        $('#ext-controls').innerHTML = '';
        $('#ext-stage').innerHTML = '';
        $('#ext-stage').className = 'stage';
        Formula.hide();
        Log.clear();
        App.showPlayer(true);
        Status.set('Configure los datos y pulse <strong>Siguiente Paso</strong> o <strong>Automático</strong>.');
        const impl = App.impls[id];
        if (!impl) {
            $('#ext-stage').appendChild(UI.alert('warn', 'Tema sin implementación', 'Este tema aún no tiene un módulo JavaScript cargado.'));
            return;
        }
        try {
            impl.mount({ controls: $('#ext-controls'), stage: $('#ext-stage'), side: $('#ext-side'), meta: data });
        } catch (e) {
            console.error(e);
            $('#ext-stage').appendChild(UI.alert('error', 'Error al montar el tema', esc(e.stack || e.message)));
        }
        const main = $('.main-content'); if (main) main.scrollTop = 0;
    },
    /** Muestra u oculta el reproductor (los temas puramente de cálculo lo ocultan). */
    showPlayer(show) { $('#ext-player').style.display = show ? 'flex' : 'none'; },
};

/* Puentes usados por app.js (loadAlgorithm) y por el botón «Volver» de #ext-view. */
function isModuloExtendido(id) { return App.has(id); }
function abrirModuloExtendido(id, data) { App.open(id, data); }
function cerrarModuloExtendido() { if (App.currentId) App.unmountCurrent(); }

document.addEventListener('DOMContentLoaded', () => {
    $('#ext-btn-step').addEventListener('click', () => Sim.next());
    $('#ext-btn-auto').addEventListener('click', () => Sim.toggleAuto());
    $('#ext-btn-reset').addEventListener('click', () => Sim.reset());
    $('#ext-btn-clear-logs').addEventListener('click', () => Log.clear());
});
