// ==========================================
// 1. Lógica para la barra lateral y vistas
// ==========================================
document.querySelectorAll(".accordion").forEach(acc => {
    acc.addEventListener("click", function () {
        this.classList.toggle("active");
        const panel = this.nextElementSibling;
        if (panel && panel.classList.contains("panel")) {
            panel.style.display = panel.style.display === "block" ? "none" : "block";
        }
    });
});

function showView(viewId) {
    document.querySelectorAll('.view').forEach(view => view.classList.remove('active'));
    const target = document.getElementById(viewId) || document.getElementById(viewId + '-view');
    if (target) target.classList.add('active');
}

// ==========================================
// 2. Base de Datos Local de Algoritmos
// ==========================================
const algorithmsData = {
    secuencial: { titulo: "Búsqueda Secuencial (Lineal)", badge: "Búsqueda Secuencial", tiempo: "O(n)", espacio: "O(1)", descripcion: "Examina secuencialmente cada elemento del arreglo." },
    binaria: { titulo: "Búsqueda Binaria", badge: "Búsqueda Binaria", tiempo: "O(log n)", espacio: "O(1)", descripcion: "Requiere que la colección esté previamente ordenada." },
    'hash-modulo': { titulo: "Función Hash por Módulo", badge: "Hash Módulo", tiempo: "O(1) [Promedio]", espacio: "O(N)", descripcion: "Calcula el índice mediante la fórmula h(k) = k mod N." },
    'hash-cuadrado': { titulo: "Función Hash por Cuadrado (Centro)", badge: "Hash Cuadrado", tiempo: "O(1) [Promedio]", espacio: "O(N)", descripcion: "Eleva la clave al cuadrado k^2 y extrae los dígitos centrales." },
    'hash-plegamiento': { titulo: "Función Hash por Plegamiento", badge: "Hash Plegamiento", tiempo: "O(1) [Promedio]", espacio: "O(N)", descripcion: "Divide la clave en partes, las suma y aplica módulo N." },
    'hash-truncamiento': { titulo: "Función Hash por Truncamiento", badge: "Hash Truncamiento", tiempo: "O(1) [Promedio]", espacio: "O(N)", descripcion: "Extrae dígitos en posiciones específicas y aplica módulo N." },
    'arbol-digital': { titulo: "Búsqueda en Árboles Digitales", badge: "Árbol Digital", tiempo: "O(K)", espacio: "O(N*K)", descripcion: "Utiliza la representación digital de las claves para ramificar la búsqueda." },
    'trie-residuos': { titulo: "Trie (Por Residuos)", badge: "Trie", tiempo: "O(L)", espacio: "O(N*L)", descripcion: "Estructura de búsqueda basada en la descomposición de la clave en sus prefijos/residuos lógicos." },
    'trie-multiples': { titulo: "Trie de Residuos Múltiples", badge: "Trie Múltiple", tiempo: "O(L/k)", espacio: "O(N*L/k)", descripcion: "Optimización del Trie que evalúa múltiples caracteres simultáneamente por nivel." },
    'huffman': { titulo: "Árbol de Huffman", badge: "Huffman", tiempo: "O(N log N)", espacio: "O(N)", descripcion: "Árbol binario óptimo utilizado para codificación y descompresión de datos." },
    // ---- Búsquedas externas y Grafos: se montan en #ext-view (ver nucleo.js) ----
    'ext-secuencial-bloques': { titulo: "Búsqueda Secuencial por Bloques", badge: "Accesos a disco · bloques de m registros", tiempo: "O(b + m) · b accesos", espacio: "O(1) en memoria", descripcion: "Archivo ordenado dividido en b = ⌈n/m⌉ bloques. Se lee un bloque a la vez (1 acceso a disco) y se compara la clave con su último registro: si es mayor se pasa al siguiente bloque; si no, se busca secuencialmente dentro del bloque en memoria.", notas: ["Accesos peor caso: b; promedio (b + 1)/2", "Comparaciones peor caso: b + m", "Tamaño de bloque óptimo m = √n"], modulo: "Búsquedas externas" },
    'ext-binaria-bloques': { titulo: "Búsqueda Binaria por Bloques", badge: "Med = ⌊(Izq + Der)/2⌋ sobre bloques", tiempo: "O(log₂ b) accesos", espacio: "O(1) en memoria", descripcion: "Búsqueda binaria sobre los números de bloque: se lee el bloque Med (1 acceso) y se compara la clave con su primer y último registro para descartar la mitad de los bloques. Si la clave queda dentro del rango, se hace búsqueda binaria interna en memoria.", notas: ["Accesos peor caso: ⌊log₂ b⌋ + 1", "Requiere archivo ordenado"], modulo: "Búsquedas externas" },
    'ext-hash-bloques': { titulo: "Transformación de Claves en Bloques (Desbordamiento)", badge: "H(k) = (k mod N) + 1 · cubetas de R", tiempo: "O(1) prom. · O(n) peor", espacio: "O(N·R + desbordamiento)", descripcion: "La función hash da el número de cubeta (bloque de disco con R registros). Si la cubeta está llena se produce desbordamiento: bloques de desbordamiento encadenados, área de desbordamiento común o reasignación lineal a la siguiente cubeta. Cada bloque leído cuenta un acceso a disco.", notas: ["α = n / (N·R)", "Borrado lógico (×) para no romper cadenas"], modulo: "Búsquedas externas" },
    'ext-cubetas': { titulo: "Estructuras Dinámicas por Cubetas", badge: "Expansión / Reducción", tiempo: "O(1) prom. · O(n) al redistribuir", espacio: "O(N·R)", descripcion: "Cubetas con R registros. Densidad de ocupación DO = registros ocupados / (cubetas × R), incluyendo las colisiones. Si DO ≥ umbral de expansión se expande (total o parcial); si al eliminar DO ≤ umbral de reducción se reduce. Una estructura dinámica nunca puede llenarse al 100%.", notas: ["Expansión total: N → 2N", "Expansión parcial: N → N + N/2 (ej. 2→3→4→6→8)", "Las colisiones cuentan en la densidad"], modulo: "Búsquedas externas" },
    'ext-io': { titulo: "Calculadora de Accesos a Disco (I/O)", badge: "bfr · b · bᵢ · bₛ", tiempo: "O(1)", espacio: "O(1)", descripcion: "Calcula factor de bloqueo, bloques de datos y de índice, y compara los accesos a disco: sin índice (secuencial / binaria), índice primario, secundario y multinivel.", notas: ["bfr = ⌊B / R⌋", "b = ⌈N / bfr⌉", "bfrᵢ = ⌊B / (V+P)⌋"], modulo: "Búsquedas externas" },
    'g-operaciones': { titulo: "Operaciones entre Grafos", badge: "∪ · ∩ · + · ⊕ · fusión", tiempo: "O(|S| + |A|)", espacio: "O(|S| + |A|)", descripcion: "Unión, intersección, suma, suma de anillo (diferencia simétrica de aristas), inserción/eliminación de vértices y aristas, fusión de vértices y contracción de aristas.", notas: [], modulo: "Grafos" },
    'g-productos': { titulo: "Productos de Grafos", badge: "□ · ⊗ · G₁[G₂]", tiempo: "O((n₁n₂)²)", espacio: "O(n₁n₂ + m)", descripcion: "Cartesiano, tensorial y composición. El resultado se dibuja como una sola estructura con vértices (u, v) en cuadrícula.", notas: ["|A(G₁□G₂)| = n₁m₂ + n₂m₁", "|A(G₁⊗G₂)| = 2m₁m₂", "|A(G₁[G₂])| = n₁m₂ + n₂²m₁", "Columnas = G₁, filas = G₂ (formato del taller)"], modulo: "Grafos" },
    'g-centro': { titulo: "Distancia, Excentricidad, Centro, Radio, Diámetro, Mediana", badge: "Matriz de distancias", tiempo: "O(n³)", espacio: "O(n²)", descripcion: "Con la matriz de distancias mínimas calcula la distancia total de cada vértice, la excentricidad e(v), centro/bicentro, radio, diámetro y mediana.", notas: ["Radio = mín e(v)", "Diámetro = máx e(v)", "Mediana = mín Σ d(v,u)"], modulo: "Grafos" },
    'g-expansion': { titulo: "Árbol de Expansión (Prim · Kruskal · Máxima)", badge: "T = (S_T, A_T) · T̄", tiempo: "Prim O(n²) · Kruskal O(m log m)", espacio: "O(n + m)", descripcion: "Construye el árbol de expansión mínimo (o máximo) y muestra simultáneamente T con sus ramas (rango n − 1) y su complemento T̄ con sus cuerdas (nulidad m − n + 1). Calcula la distancia entre árboles y el árbol de expansión central.", notas: ["d(T₁,T₂) = |A_T₁ − A_T₂|"], modulo: "Grafos" },
    'g-ordinal': { titulo: "Función Ordinal (Orden Topológico)", badge: "Etiquetado f(u) < f(v)", tiempo: "O(n + m)", espacio: "O(n)", descripcion: "Etiqueta vértice a vértice con un contador (inicia en 0, 1 o a): primero un vértice sin predecesores y luego aquellos cuyos predecesores ya estén etiquetados (empates: izquierda a derecha, arriba hacia abajo). Si existe un ciclo dirigido el grafo no admite función ordinal.", notas: ["Solo aplica a grafos dirigidos sin ciclos (DAG)", "Toda arista (u → v) satisface f(u) < f(v)", "Permite enviar el grafo etiquetado directamente a Bellman"], modulo: "Grafos" },
    'g-bellman': { titulo: "Algoritmo de Bellman", badge: "λⱼ = mín{λᵢ + d(i, j)}", tiempo: "O(n + m)", espacio: "O(n)", descripcion: "Calcula caminos óptimos en grafos dirigidos acíclicos fijando λ(origen) = 0 y evaluando λⱼ = mín{λᵢ + d(i, j)} (o máx) en orden ordinal. Reconstruye en reversa todas las rutas óptimas entre origen y destino.", notas: ["Solo grafos dirigidos sin ciclos (DAG)", "Bellman y Dijkstra coinciden en el camino mínimo"], modulo: "Grafos" },
    'g-dijkstra': { titulo: "Dijkstra (etiquetas [d, n])", badge: "Temporal · Permanente · Rechazada", tiempo: "O(n²)", espacio: "O(n)", descripcion: "Sin matrices, con etiquetas [d, n] (distancia, vértice predecesor). La etiqueta inicial [0, −] es temporal; en cada iteración la temporal de menor valor se vuelve permanente y desde ella se etiquetan los vecinos. Si un vértice tiene dos temporales se deja la menor y la otra se rechaza (punteada). Reporta todas las rutas de costo mínimo.", notas: ["Pesos no negativos", "Admite ciclos dirigidos (puede avanzar y retroceder)"], modulo: "Grafos" },
    'g-cortes': { titulo: "Circuitos Fundamentales y Conjuntos de Corte", badge: "Cuerdas · Ramas", tiempo: "O(2^(m−n+1)) todos", espacio: "O(m)", descripcion: "A partir de T: todos los circuitos, circuitos fundamentales (1 cuerda + ramas), todos los conjuntos de corte, cortes fundamentales (1 rama + cuerdas), conectividad de vértices/aristas y separabilidad.", notas: ["#circuitos fund. = nulidad", "#cortes fund. = rango"], modulo: "Grafos" },
    'g-matrices': { titulo: "Matrices y Estructura de Adyacencia", badge: "7 matrices + camino", tiempo: "O(n·m) – O(n³)", espacio: "O(n² + nm)", descripcion: "Incidencia, adyacencia de vértices, adyacencia de aristas, circuitos, circuitos fundamentales, conjuntos de corte, cortes fundamentales, matriz camino y lista de adyacencia, con relaciones entre matrices.", notas: ["Dirigido: +1 sale, −1 entra, 0 no incide"], modulo: "Grafos" },
    'g-coloreado': { titulo: "Coloreado, X(G), X′(G) y Polinomio Cromático", badge: "Backtracking exacto", tiempo: "O(kⁿ) exacto", espacio: "O(n)", descripcion: "Coloreado óptimo de vértices y aristas, número e índice cromático, particionamiento cromático y polinomio cromático por detección del tipo o deleción-contracción.", notas: ["X(G) ≤ Δ(G) + 1", "Δ ≤ X′(G) ≤ Δ + 1 (Vizing)"], modulo: "Grafos" },
    'g-indep': { titulo: "Conjuntos Independientes y Dominantes", badge: "Vista con pestañas", tiempo: "O(2ⁿ · n²)", espacio: "O(2ⁿ)", descripcion: "Enumera TODOS los conjuntos independientes de vértices y de aristas y todos los conjuntos dominantes del grafo, con filtros (máximos, maximales, mínimos, minimales, conexos, totales, independientes).", notas: ["α(G): número de independencia", "γ(G): número de dominación"], modulo: "Grafos" },
    'g-buscador-conjuntos': { titulo: "Buscador de Conjuntos con Selectores", badge: "Filtros combinados Y / O", tiempo: "O(2ⁿ · n)", espacio: "O(2ⁿ)", descripcion: "Permite combinar múltiples selectores (Máximo, Maximal, Mínimo, Minimal, Independiente, Dominante, Conexo, Total, Perfecto y Tamaño) para hallar exactamente los conjuntos que cumplen todas las condiciones simultáneamente, además de evaluar cualquier conjunto elegido manualmente.", notas: ["Todo independiente máximo es también maximal", "Todo dominante mínimo es también minimal", "Use Sí / No para excluir propiedades (ej. Maximal = Sí y Máximo = No)"], modulo: "Grafos" },
    'g-matching': { titulo: "Pareamientos (Matching)", badge: "Caminos M-aumentados", tiempo: "O(n·m) aumentos", espacio: "O(n + m)", descripcion: "Valida que G sea simple. Busca caminos M-alternados y M-aumentados y los invierte paso a paso. Clasifica el pareamiento en máximo, maximal, perfecto y óptimo.", notas: ["Teorema de Berge: M es máximo ⇔ no existe camino M-aumentado"], modulo: "Grafos" },
    'g-envolventes': { titulo: "Envolventes (Cubrimientos)", badge: "τ(G) · ρ(G) · Gallai", tiempo: "O(2ⁿ) exacto", espacio: "O(n)", descripcion: "Cubrimiento mínimo de vértices τ(G) y de aristas ρ(G), verificando los teoremas de Gallai α + τ = |S| y α′ + ρ = |S|.", notas: [], modulo: "Grafos" }
};

// ==========================================
// 3. Estado Global de la Simulación
// ==========================================
let currentAlgo = 'binaria';
let arrayData = [];
let hashTableSize = 10;
let hashTableData = new Array(hashTableSize).fill(null);
const treeAlgorithms = ['arbol-digital', 'trie-residuos', 'trie-multiples', 'huffman'];

let simState = {
    started: false, finished: false, target: null, stepCount: 0, autoTimer: null,
    left: 0, right: 9, mid: null, subPhase: 'calc_mid', currentIndex: 0,
    hashIndex: null, originalHash: null, probeCount: 0, collision: false,
    insertedIndex: null, discardedIndices: new Set(), inspectingIndex: null, foundIndex: null,
    isInserting: false 
};

// ==========================================
// 4. Carga de Algoritmo en el Workspace
// ==========================================
function loadAlgorithm(algoId) {
    if (typeof cerrarModuloExtendido === 'function') cerrarModuloExtendido();
    showView('algorithm-view');
    const data = algorithmsData[algoId];
    if (!data) return;

    // Búsquedas externas y Grafos tienen su propia vista (#ext-view, nucleo.js)
    if (typeof isModuloExtendido === 'function' && isModuloExtendido(algoId)) {
        stopAutoSimulation();
        abrirModuloExtendido(algoId, data);
        return;
    }

    currentAlgo = algoId;
    const isTree = treeAlgorithms.includes(algoId);
    const isHash = algoId.startsWith('hash');

    document.getElementById('current-algorithm-title').textContent = data.titulo;
    document.getElementById('algo-badge').textContent = data.badge;
    document.getElementById('time-complexity').textContent = data.tiempo;
    document.getElementById('space-complexity').textContent = data.espacio;
    document.getElementById('algorithm-description').textContent = data.descripcion;

    const opSelect = document.getElementById('operation-action');
    const colStrategyContainer = document.getElementById('collision-strategy-container');
    const arraySizeContainer = document.getElementById('array-size-container');
    const arrayInsertContainer = document.getElementById('array-insert-container');
    const keySizeContainer = document.getElementById('key-size-container');
    const formulaBox = document.getElementById('formula-box');
    const targetInput = document.getElementById('target-value');
    const insertInput = document.getElementById('array-insert-input');
    const btnRandom = document.getElementById('btn-random');
    const sizeLabel = document.getElementById('size-label');

    if (targetInput) { targetInput.type = isTree ? 'text' : 'number'; targetInput.value = ''; }
    if (insertInput) { insertInput.type = isTree ? 'text' : 'number'; insertInput.value = ''; }

    const arrayWrapper = document.getElementById('array-wrapper');
    const treeWrapper = document.getElementById('tree-wrapper');

    if (isHash) {
        opSelect.innerHTML = '<option value="insert">Insertar Clave</option><option value="search">Buscar Clave</option><option value="delete">Eliminar Clave</option>';
        opSelect.value = 'insert';
        colStrategyContainer.style.display = 'flex';
        arraySizeContainer.style.display = 'flex'; sizeLabel.textContent = 'Tamaño Estructura:';
        if (keySizeContainer) keySizeContainer.style.display = 'flex'; 
        arrayInsertContainer.style.display = 'none';
        btnRandom.style.display = 'none';
        formulaBox.style.display = 'flex';
        arrayWrapper.style.display = 'flex'; treeWrapper.style.display = 'none';
        
        const exprElement = document.getElementById('formula-expression');
        if (exprElement) {
            if (algoId === 'hash-modulo') exprElement.innerHTML = `h(k) = k mod ${hashTableSize}`;
            else if (algoId === 'hash-cuadrado') exprElement.innerHTML = `h(k) = centro(k<sup>2</sup>)`;
            else if (algoId === 'hash-plegamiento') exprElement.innerHTML = `h(k) = suma_partes(k) mod ${hashTableSize}`;
            else if (algoId === 'hash-truncamiento') exprElement.innerHTML = `h(k) = truncar(k) mod ${hashTableSize}`;
        }
    } else {
        opSelect.innerHTML = '<option value="search">Buscar Dato</option><option value="delete">Eliminar Dato</option>';
        opSelect.value = 'search';
        colStrategyContainer.style.display = 'none';
        formulaBox.style.display = 'none';
        arrayInsertContainer.style.display = 'flex';
        
        if (isTree) {
            arraySizeContainer.style.display = 'none';
            if (keySizeContainer) keySizeContainer.style.display = 'none'; 
            btnRandom.style.display = 'none';
            arrayWrapper.style.display = 'none'; treeWrapper.style.display = 'flex';
        } else {
            arraySizeContainer.style.display = 'flex'; sizeLabel.textContent = 'Tamaño Estructura:';
            if (keySizeContainer) keySizeContainer.style.display = 'flex'; 
            btnRandom.style.display = 'inline-flex';
            arrayWrapper.style.display = 'flex'; treeWrapper.style.display = 'none';
        }
    }

    arrayData = [];
    hashTableData = new Array(hashTableSize).fill(null);
    clearLogs();
    resetSimulation();
    addLog(`Algoritmo cargado: <strong>${data.titulo}</strong>.`, 'info');
}

// ==========================================
// 5. Renderizado Visual Lineal
// ==========================================
function renderArrayVisualizer() {
    const container = document.getElementById('array-visualizer');
    if (!container) return;
    container.innerHTML = '';

    const isHash = currentAlgo.startsWith('hash');
    const dataArr = isHash ? hashTableData : arrayData;
    const n = dataArr.length;

    let indicesToShow = new Set();
    if (n <= 12) {
        for (let i = 0; i < n; i++) indicesToShow.add(i);
    } else {
        for (let i = 0; i < 3; i++) indicesToShow.add(i);
        for (let i = n - 3; i < n; i++) indicesToShow.add(i);
        let activeIdxs = [];
        if (currentAlgo === 'binaria' && simState.started) activeIdxs.push(simState.left, simState.mid, simState.right);
        else if (currentAlgo === 'secuencial' && simState.started) activeIdxs.push(simState.currentIndex);
        else if (isHash && simState.started) activeIdxs.push(simState.hashIndex, simState.insertedIndex, simState.foundIndex);
        if (simState.inspectingIndex !== null) activeIdxs.push(simState.inspectingIndex);
        activeIdxs.forEach(idx => {
            if (idx !== null && idx >= 0 && idx < n) {
                indicesToShow.add(idx - 1); indicesToShow.add(idx); indicesToShow.add(idx + 1);
            }
        });
        indicesToShow = new Set(Array.from(indicesToShow).filter(i => i >= 0 && i < n));
    }

    const sortedIndices = Array.from(indicesToShow).sort((a, b) => a - b);
    let lastIdx = -1;

    sortedIndices.forEach(idx => {
        if (idx - lastIdx > 1 && lastIdx !== -1) {
            const ellipsis = document.createElement('div');
            ellipsis.className = 'array-ellipsis'; ellipsis.innerHTML = '&middot;&middot;&middot;';
            container.appendChild(ellipsis);
        }
        lastIdx = idx;

        const val = dataArr[idx];
        const cell = document.createElement('div');
        cell.className = 'array-cell';
        cell.id = `cell-${idx}`;

        const isEmpty = val === null || val === undefined;
        const isInspecting = simState.inspectingIndex === idx;
        const isFound = simState.foundIndex === idx;
        const isInserted = simState.insertedIndex === idx;
        const isCollision = isHash ? (simState.collision && simState.inspectingIndex === idx) : false;
        const isDiscarded = !isHash && simState.discardedIndices.has(idx);
        const inActiveRange = currentAlgo === 'binaria' && simState.started && !simState.finished 
                              && idx >= simState.left && idx <= simState.right;

        if (isEmpty) cell.classList.add('cell-empty');
        if (isDiscarded) cell.classList.add('cell-discarded');
        if (inActiveRange && !isInspecting && !isFound && !isEmpty) cell.classList.add('cell-active');
        if (isInspecting && !isCollision) cell.classList.add('cell-inspecting');
        if (isFound || (isHash && isInserted)) cell.classList.add('cell-found');
        if (isCollision) cell.classList.add('cell-collision');

        const badges = [];
        if (isHash) {
            if (isCollision) badges.push({ type: 'collision', label: `Colisión (${idx})` });
            else if (isFound) badges.push({ type: 'mid', label: `Hallado (${idx})` });
            else if (isInserted) badges.push({ type: 'mid', label: `Insertado (${idx})` });
            else if (isInspecting) badges.push({ type: 'single', label: `Hash (${idx})` });
        } else {
            if (currentAlgo === 'binaria' && simState.started && !simState.finished) {
                if (simState.left === idx) badges.push({ type: 'left', label: `Izq (${idx})` });
                if (simState.mid === idx) badges.push({ type: 'mid', label: `Med (${idx})` });
                if (simState.right === idx) badges.push({ type: 'right', label: `Der (${idx})` });
            } else if (currentAlgo === 'secuencial' && simState.started && !simState.finished) {
                if (simState.currentIndex === idx) badges.push({ type: 'single', label: `Pos (${idx})` });
            }
            if (simState.isInserting && simState.inspectingIndex === idx) badges.push({ type: 'single', label: `Analizando` });
        }

        if (badges.length > 0) {
            const badgeGroup = document.createElement('div');
            badgeGroup.className = 'pointer-badge-group';
            badges.forEach(b => {
                const badge = document.createElement('span');
                badge.className = `pointer-badge badge-${b.type}`;
                badge.textContent = b.label;
                badgeGroup.appendChild(badge);
            });
            cell.appendChild(badgeGroup);
        }

        const indexSpan = document.createElement('span');
        indexSpan.className = 'cell-index';
        indexSpan.textContent = `[${idx}]`;
        cell.appendChild(indexSpan);

        const valueSpan = document.createElement('span');
        valueSpan.className = 'cell-value';
        valueSpan.textContent = isEmpty ? '-' : val;
        cell.appendChild(valueSpan);

        if (isInspecting || isFound || (isHash && isInserted) || isCollision) {
            const bottomIndicator = document.createElement('div');
            bottomIndicator.className = 'cell-bottom-indicator';
            if (isFound || (isHash && isInserted)) bottomIndicator.classList.add('indicator-found');
            
            const arrowGlyph = document.createElement('span');
            arrowGlyph.className = 'indicator-arrow';
            arrowGlyph.innerHTML = '&#9650;'; 
            
            const pill = document.createElement('span');
            pill.className = 'indicator-pill';
            
            if (isHash) {
                if (isCollision) pill.innerHTML = `<strong>Colisión</strong> Posición [${idx}] = ${val}`;
                else if (isFound) pill.innerHTML = `<strong>¡Encontrado!</strong> [${idx}] = ${val}`;
                else if (isInserted) pill.innerHTML = `<strong>¡Insertado!</strong> h(k) -> [${idx}]`;
                else pill.innerHTML = `Calculado: <strong>[${idx}]</strong>`;
            } else {
                if (isFound) pill.innerHTML = `<strong>¡Encontrado!</strong> arr[${idx}] = ${val}`;
                else pill.innerHTML = `Pos: <strong>${idx}</strong> | Val: <strong>${isEmpty ? '-' : val}</strong>`;
            }
            
            bottomIndicator.appendChild(arrowGlyph);
            bottomIndicator.appendChild(pill);
            cell.appendChild(bottomIndicator);
        }
        container.appendChild(cell);
    });
}

// ==========================================
// 6. Controlador Principal de Simulación
// ==========================================
function stepSimulation() {
    const inputElement = document.getElementById('target-value');
    if (!inputElement) return;

    if (simState.finished) {
        stopAutoSimulation();
        simState.started = false;
        simState.finished = false;
        simState.stepCount = 0;
        simState.hashIndex = null;
        simState.originalHash = null;
        simState.probeCount = 0;
        simState.collision = false;
        simState.insertedIndex = null;
        simState.inspectingIndex = null;
        simState.foundIndex = null;
        simState.discardedIndices.clear();
    }

    if (!simState.started) {
        let rawVal = inputElement.value.trim();
        const isTree = treeAlgorithms.includes(currentAlgo);
        
        if (rawVal === '') {
            setStatusBanner("Por favor ingresa un dato en el campo de operación.", "notfound");
            return;
        }

        let targetVal = rawVal;
        
        if (!isTree) {
            targetVal = parseInt(rawVal, 10);
            if (isNaN(targetVal)) {
                setStatusBanner("El valor ingresado debe ser numérico.", "notfound");
                return;
            }
            
            const keySizeInput = document.getElementById('key-size-input');
            const expectedDigits = keySizeInput && !isNaN(parseInt(keySizeInput.value, 10)) ? parseInt(keySizeInput.value, 10) : 0;
            
            if (expectedDigits > 0 && Math.abs(targetVal).toString().length !== expectedDigits) {
                setStatusBanner(`La clave a procesar debe tener exactamente <strong>${expectedDigits}</strong> dígitos según la configuración.`, "notfound");
                return;
            }
        }

        initSimulationState(targetVal);

        if (currentAlgo === 'hash-modulo') stepHashModulo();
        else if (currentAlgo === 'hash-cuadrado') stepHashCuadrado();
        else if (currentAlgo === 'hash-plegamiento') stepHashPlegamiento();
        else if (currentAlgo === 'hash-truncamiento') stepHashTruncamiento();
        else if (isTree) stepTreeSearch(); 
        else renderArrayVisualizer();
        
        return;
    }

    if (currentAlgo === 'binaria') stepBinarySearch();
    else if (currentAlgo === 'secuencial') stepSequentialSearch();
    else if (currentAlgo === 'hash-modulo') stepHashModulo();
    else if (currentAlgo === 'hash-cuadrado') stepHashCuadrado();
    else if (currentAlgo === 'hash-plegamiento') stepHashPlegamiento();
    else if (currentAlgo === 'hash-truncamiento') stepHashTruncamiento();
    else if (treeAlgorithms.includes(currentAlgo)) stepTreeSearch();

    if (!treeAlgorithms.includes(currentAlgo)) renderArrayVisualizer();
}

function initSimulationState(targetVal) {
    simState.started = true;
    simState.finished = false;
    simState.target = targetVal;
    simState.stepCount = 0;
    simState.discardedIndices.clear();
    simState.foundIndex = null;
    simState.insertedIndex = null;
    simState.collision = false;
    simState.inspectingIndex = null;

    const opSelect = document.getElementById('operation-action');
    const actionText = opSelect && opSelect.value === 'delete' ? 'Eliminar' : 'Buscar';

    if (currentAlgo === 'binaria') {
        simState.left = 0; simState.right = arrayData.length - 1; simState.mid = null; simState.subPhase = 'calc_mid';
        setStatusBanner(`Iniciando Búsqueda Binaria para la operación <strong>${actionText}</strong> (${targetVal}).`);
        addLog(`Operación ${actionText} iniciada: objetivo <strong>${targetVal}</strong>.`, 'step');
    } else if (currentAlgo === 'secuencial') {
        simState.currentIndex = 0;
        setStatusBanner(`Iniciando Búsqueda Secuencial para la operación <strong>${actionText}</strong>.`);
        addLog(`Operación ${actionText} iniciada: objetivo <strong>${targetVal}</strong>.`, 'step');
    } else if (treeAlgorithms.includes(currentAlgo)) {
        simState.currentIndex = 0;
        setStatusBanner(`Preparando estructura jerárquica para la operación: <strong>${actionText}</strong>.`);
    } else if (currentAlgo.startsWith('hash')) { 
        simState.hashIndex = null;
        simState.subPhase = 'calc_hash';
        const hashActTxt = opSelect && opSelect.value === 'insert' ? 'Insertar' : actionText;
        setStatusBanner(`Iniciando operación Hash (<strong>${hashActTxt}</strong>) para la clave <strong>${targetVal}</strong>.`);
        addLog(`Operación Hash solicitada para: Clave k = ${targetVal}.`, 'step');
    }
}

// ==========================================
// 7. Funciones de Interfaz y Auxiliares
// ==========================================
function setControlsDisabled(disabled) {
    const controls = document.querySelectorAll('.sim-controls button, .sim-controls input, .sim-controls select');
    controls.forEach(ctrl => ctrl.disabled = disabled);
}

function createEmptyArray() {
    if (simState.isInserting) return;
    const sizeInput = document.getElementById('array-size-input');
    const size = parseInt(sizeInput.value, 10);
    
    if (isNaN(size) || size <= 0) {
        setStatusBanner("Por favor ingresa un tamaño numérico mayor a 0.", "notfound");
        return;
    }

    if (currentAlgo.startsWith('hash')) {
        hashTableSize = size;
        hashTableData = new Array(hashTableSize).fill(null);
        resetSimulation();
        addLog(`Se inicializó la estructura Hash con ${size} posiciones vacías.`, 'info');
    } else {
        arrayData = new Array(size).fill(null);
        resetSimulation();
        addLog(`Se reservó estructura lineal de ${size} posiciones vacías.`, 'info');
    }
}

function insertSingleData() {
    if (simState.isInserting) return;
    const inputElement = document.getElementById('array-insert-input');
    let rawVal = inputElement.value.trim();

    if (rawVal === '') {
        setStatusBanner("Ingresa un valor para insertar.", "notfound");
        return;
    }

    if (treeAlgorithms.includes(currentAlgo)) {
        if (typeof insertIntoTree === "function") { insertIntoTree(rawVal); inputElement.value = ''; }
        return;
    }

    if (arrayData.length === 0) {
        setStatusBanner("Primero crea la estructura indicando el tamaño.", "notfound");
        return;
    }

    let val = parseInt(rawVal, 10);
    if (isNaN(val)) {
        setStatusBanner("Ingresa un valor numérico para Búsqueda Interna.", "notfound");
        return;
    }

    const keySizeInput = document.getElementById('key-size-input');
    const expectedDigits = keySizeInput && !isNaN(parseInt(keySizeInput.value, 10)) ? parseInt(keySizeInput.value, 10) : 0;
    
    if (expectedDigits > 0 && Math.abs(val).toString().length !== expectedDigits) {
        setStatusBanner(`La clave ingresada debe tener exactamente <strong>${expectedDigits}</strong> dígitos según la configuración.`, "notfound");
        return;
    }

    const firstEmptyIdx = arrayData.indexOf(null);
    if (firstEmptyIdx === -1) {
        setStatusBanner("La estructura ya está llena (Overflow).", "notfound");
        return;
    }

    inputElement.value = '';
    const targetInput = document.getElementById('target-value');
    if (targetInput) targetInput.value = val;

    simState.isInserting = true;
    setControlsDisabled(true);

    let currIdx = 0;
    simState.inspectingIndex = currIdx;
    renderArrayVisualizer();
    setStatusBanner(`Buscando posición ordenada para ${val}...`);

    const insertInterval = setInterval(() => {
        if (currIdx < firstEmptyIdx && arrayData[currIdx] !== null && arrayData[currIdx] < val) {
            currIdx++;
            simState.inspectingIndex = currIdx;
            renderArrayVisualizer();
        } else {
            clearInterval(insertInterval);
            for (let i = firstEmptyIdx; i > currIdx; i--) {
                arrayData[i] = arrayData[i - 1];
            }
            arrayData[currIdx] = val;
            finishInsertion(val, currIdx, "insertado y ordenado");
        }
    }, 500);
}

function finishInsertion(val, idx, msg) {
    simState.isInserting = false;
    simState.inspectingIndex = null;
    setControlsDisabled(false);
    resetSimulation();
    setStatusBanner(`Dato ${val} ${msg}. Listo para continuar.`, "found");
    addLog(`Dato ${val} asignado a la posición [${idx}].`, 'info');
}

function generateRandomArray() {
    if (simState.isInserting) return;
    stopAutoSimulation();
    
    const keySizeInput = document.getElementById('key-size-input');
    const expectedDigits = keySizeInput && !isNaN(parseInt(keySizeInput.value, 10)) ? parseInt(keySizeInput.value, 10) : 2;
    
    const min = expectedDigits === 1 ? 0 : Math.pow(10, expectedDigits - 1);
    const max = Math.pow(10, expectedDigits) - 1;
    const maxPossible = max - min + 1;
    
    let numElements = 25;
    if (numElements > maxPossible) numElements = maxPossible;

    const set = new Set();
    while (set.size < numElements) {
        set.add(Math.floor(Math.random() * maxPossible) + min);
    }
    
    arrayData = Array.from(set).sort((a, b) => a - b);
    
    const input = document.getElementById('target-value');
    if (input) input.value = arrayData[Math.floor(Math.random() * arrayData.length)];
    resetSimulation();
    addLog(`Nuevo arreglo generado: [${arrayData.length} elementos de ${expectedDigits} dígitos].`, 'info');
}

function toggleAutoSimulation() {
    if (simState.isInserting) return;
    if (simState.autoTimer) stopAutoSimulation();
    else {
        if (simState.finished) resetSimulation();
        startAutoSimulation();
    }
}

function startAutoSimulation() {
    const autoText = document.getElementById('auto-text');
    const autoIcon = document.getElementById('auto-icon');
    if (autoText) autoText.textContent = "Pausar";
    if (autoIcon) autoIcon.innerHTML = "&#10074;&#10074;";

    stepSimulation(); 
    simState.autoTimer = setInterval(() => {
        if (simState.finished) stopAutoSimulation();
        else stepSimulation();
    }, 950);
}

function stopAutoSimulation() {
    if (simState.autoTimer) {
        clearInterval(simState.autoTimer);
        simState.autoTimer = null;
    }
    const autoText = document.getElementById('auto-text');
    const autoIcon = document.getElementById('auto-icon');
    if (autoText) autoText.textContent = "Automático";
    if (autoIcon) autoIcon.innerHTML = "&#9658;&#9658;";
}

function resetSimulation() {
    stopAutoSimulation();
    simState.started = false; simState.finished = false; simState.target = null;
    simState.stepCount = 0; simState.left = 0; 
    
    let lastFilled = -1;
    for(let i = arrayData.length - 1; i >= 0; i--) {
        if(arrayData[i] !== null) { lastFilled = i; break; }
    }
    simState.right = lastFilled >= 0 ? lastFilled : (arrayData.length > 0 ? arrayData.length - 1 : 0);
    
    simState.mid = null; simState.currentIndex = 0; simState.hashIndex = null;
    simState.originalHash = null; simState.probeCount = 0; simState.collision = false;
    simState.insertedIndex = null; simState.discardedIndices.clear();
    simState.inspectingIndex = null; simState.foundIndex = null;

    if (currentAlgo.startsWith('hash')) {
        setStatusBanner(`Seleccione la <strong>Operación</strong>, ingrese la clave y presione <strong>Siguiente Paso</strong>.`);
    } else if (treeAlgorithms.includes(currentAlgo)) {
        if (typeof resetTreeState === "function") resetTreeState();
        setStatusBanner(`Ingrese una palabra y presione <strong>Siguiente Paso</strong>.`);
    } else {
        setStatusBanner(`Ingrese un valor a procesar y presione <strong>Siguiente Paso</strong> o <strong>Automático</strong>.`);
    }
    
    if (!treeAlgorithms.includes(currentAlgo)) {
        renderArrayVisualizer();
    }
}

function setStatusBanner(message, statusType = '') {
    const banner = document.getElementById('sim-status-banner');
    if (!banner) return;
    banner.className = 'sim-status-banner';
    if (statusType === 'found') banner.classList.add('status-found');
    if (statusType === 'notfound') banner.classList.add('status-notfound');
    banner.innerHTML = message;
}

function addLog(message, type = 'info') {
    const logContainer = document.getElementById('execution-logs');
    if (!logContainer) return;
    const li = document.createElement('li');
    li.className = `log-${type}`;
    const prefix = document.createElement('span');
    prefix.className = 'log-prefix';
    prefix.textContent = '> ';
    const textSpan = document.createElement('span');
    textSpan.innerHTML = message;

    li.appendChild(prefix);
    li.appendChild(textSpan);
    logContainer.appendChild(li);
    logContainer.scrollTop = logContainer.scrollHeight;
}

function clearLogs() {
    const logContainer = document.getElementById('execution-logs');
    if (logContainer) {
        logContainer.innerHTML = '';
        addLog("Registro de ejecución limpio.", "info");
    }
}

document.addEventListener('DOMContentLoaded', () => {
    const input = document.getElementById('target-value');
    if (input) input.value = ""; 
    renderArrayVisualizer();
});
