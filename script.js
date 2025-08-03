const canvas = document.getElementById('layoutCanvas');
const ctx = canvas.getContext('2d');
canvas.width = window.innerWidth;
canvas.height = window.innerHeight;

// Usa solo window.*
window.gridSize = 60;
window.gridCols = 23;
window.gridRows = 23;

const objectTypes = {
    flag:    {size: 1, color: "#f8bbd0"},
    city:    {size: 2, color: "#ce93d8"},
    building:{size: 3, color: "#81d4fa"},
    hq:      {size: 3, color: "#a5d6a7"},
    node:    {size: 3, color: "hsla(290, 78%, 48%, 1.00)"},
    obstacle:{size: 1, color: "#ffe082"}
};

let selectedType = null;
let entities = [];
let draggingEntity = null;
let dragOffset = {col: 0, row: 0};
let isDragging = false;

// Variable global para saber sobre qué objeto está el mouse
let hoveredEntityId = null;

// --- Dibujo de rombo ---
function drawCellDiamond(col, row, size, color, borderColor="#ad1457", alpha=1) {
    const {x, y} = cellToScreen(col, row);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.moveTo(x, y - size * window.gridSize / 2);
    ctx.lineTo(x + size * window.gridSize / 2, y);
    ctx.lineTo(x, y + size * window.gridSize / 2);
    ctx.lineTo(x - size * window.gridSize / 2, y);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
}

// --- Dibuja la cuadrícula diamante ---
function drawDiamondGrid() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Fondo sólido según el tema
    ctx.fillStyle = window.gridBgGradient ? window.gridBgGradient[0] : "#fff0f6";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Dibuja la cuadrícula centrada
    const halfCols = Math.floor(window.gridCols / 2);
    const halfRows = Math.floor(window.gridRows / 2);
    for (let col = -halfCols; col <= halfCols; col++) {
        for (let row = -halfRows; row <= halfRows; row++) {
            drawCellDiamond(col, row, 1, "rgba(255,255,255,0)", window.gridLineColor, 1);
        }
    }

    // Emoji heart in the center
    const {x, y} = cellToScreen(0, 0);
    ctx.font = "32px Segoe UI Emoji, Arial";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("❤️", x, y);
}

// --- Conversión de coordenadas ---
function cellToScreen(col, row) {
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    return {
        x: cx + (col - row) * window.gridSize / 2,
        y: cy + (col + row) * window.gridSize / 2
    };
}
function getGridCell(x, y) {
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    let dx = x - cx;
    let dy = y - cy;
    let col = Math.round((dx / (window.gridSize / 2) + dy / (window.gridSize / 2)) / 2);
    let row = Math.round((dy / (window.gridSize / 2) - dx / (window.gridSize / 2)) / 2);
    return {col, row};
}

// --- Dibuja los objetos ---
function drawEntities() {
    const typeBorders = {
        flag: "#ad1457",
        city: "#1976d2",
        building: "#388e3c",
        hq: "#003366",
        node: "#8e24aa",
        obstacle: "#e64a19"
    };
    window.entityLabels = [];
    // Primero dibuja todos los objetos y guarda la posición del botón X si corresponde
    entities.forEach(obj => {
        const {col, row, type, selected, id, name, fillColor, borderColor} = obj;
        const {size, color} = objectTypes[type];
        const typeBorderColor = typeBorders[type] || "#ad1457";

        // Usa los colores personalizados si existen
        const fill = fillColor || color;
        const border = borderColor || typeBorderColor;

        // Dibuja todos los diamantes SIN borde
        for (let dx = 0; dx < size; dx++) {
            for (let dy = 0; dy < size; dy++) {
                drawCellDiamond(col + dx, row + dy, 1, fill, "rgba(0,0,0,0)", 1);
            }
        }

        // Dibuja el borde exterior como un solo polígono
        drawObjectOutline(col, row, size, border, 3);

        // Si está seleccionado, dibuja el borde real con sombra amarilla
        if (selected) {
            ctx.save();
            ctx.shadowColor = "#0af10aff";
            ctx.shadowBlur = 12; // Puedes ajustar el valor para más/menos resplandor
            drawObjectOutline(col, row, size, border, 4);
            ctx.restore();
        } else {
            // Dibuja el borde real sin sombra
            drawObjectOutline(col, row, size, border, 3);
        }

        // Etiqueta editable en el centro del bloque
        const {x, y} = cellToScreen(col + (size-1)/2, row + (size-1)/2);
        ctx.save();
        ctx.font = "bold 13px Segoe UI, Arial";
        ctx.fillStyle = "#ad1457";
        ctx.textAlign = "center";
        ctx.fillText(name || (type.charAt(0).toUpperCase() + type.slice(1)), x, y + 5);
        ctx.restore();

        // Guarda la posición para edición de nombre
        window.entityLabels.push({x, y, id});

        // Guarda la posición del botón eliminar para este objeto
        const {x: bx, y: by} = cellToScreen(col + size - 1, row);
        obj._deleteBtn = {x: bx + 12, y: by - 12, r: 13};
    });

    // Luego dibuja el botón X solo para el objeto sobre el que está el mouse (hover) o seleccionado
    entities.forEach(obj => {
        if (obj.id === hoveredEntityId || obj.selected) {
            const btn = obj._deleteBtn;
            ctx.save();
            ctx.beginPath();
            ctx.arc(btn.x, btn.y, btn.r, 0, 2 * Math.PI);
            ctx.globalAlpha = 1;
            ctx.shadowColor = "#fff";
            ctx.shadowBlur = 2;
            ctx.fillStyle = "#f06292";
            ctx.fill();
            ctx.font = "bold 17px Arial";
            ctx.fillStyle = "#fff";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText("✕", btn.x, btn.y);
            ctx.restore();
        }
    });
}

// Dibuja el contorno exterior de un objeto cuadrado de tamaño size
function drawObjectOutline(col, row, size, color, width = 3) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();

    // Esquinas del polígono exterior (en sentido horario)
    // Arriba
    let p = cellToScreen(col, row);
    ctx.moveTo(p.x, p.y - window.gridSize / 2);

    // Lado superior derecho
    p = cellToScreen(col + size - 1, row);
    ctx.lineTo(p.x + window.gridSize / 2, p.y);

    // Lado derecho abajo
    p = cellToScreen(col + size - 1, row + size - 1);
    ctx.lineTo(p.x, p.y + window.gridSize / 2);

    // Lado inferior izquierdo
    p = cellToScreen(col, row + size - 1);
    ctx.lineTo(p.x - window.gridSize / 2, p.y);

    // Cierra el polígono
    p = cellToScreen(col, row);
    ctx.lineTo(p.x, p.y - window.gridSize / 2);

    ctx.stroke();
    ctx.restore();
}

// --- Redibuja todo ---
function drawAll() {
    drawDiamondGrid();
    drawEntities();
    updateObjectsList();
}

// --- Zoom con la rueda del mouse ---
let zoomGridSize = gridSize;
canvas.addEventListener('wheel', function(e) {
    if (canvas.matches(':hover')) {
        e.preventDefault();
        if (e.deltaY < 0) {
            zoomGridSize = Math.min(zoomGridSize * 1.1, 200);
        } else {
            zoomGridSize = Math.max(zoomGridSize / 1.1, 20);
        }
        zoomGridSize = Math.round(zoomGridSize); // <--- Redondea aquí
        window.gridSize = zoomGridSize;
        drawAll();
        zoomSlider.value = window.gridSize;
        zoomValue.textContent = window.gridSize;
    }
}, { passive: false });

// --- Agrega barra de zoom en la sección de objetos ---
const exportImgBtn = document.getElementById('exportImgBtn');
const zoomContainer = document.createElement('div');
zoomContainer.style.marginTop = "12px";
zoomContainer.style.display = "flex";
zoomContainer.style.flexDirection = "column"; // Cambia a columna
zoomContainer.style.alignItems = "center";
zoomContainer.style.gap = "4px";

const zoomLabel = document.createElement('label');
zoomLabel.textContent = "Zoom:";
zoomLabel.style.fontWeight = "bold";
zoomLabel.style.fontSize = "14px";
zoomContainer.appendChild(zoomLabel);

const zoomSlider = document.createElement('input');
zoomSlider.type = "range";
zoomSlider.min = 20;
zoomSlider.max = 200;
zoomSlider.value = window.gridSize;
zoomSlider.step = 1;
zoomSlider.style.width = "120px";
zoomSlider.style.accentColor = "#e75480"; // Rosa fuerte
zoomSlider.style.margin = "0";
zoomContainer.appendChild(zoomSlider);

const zoomValue = document.createElement('span');
zoomValue.textContent = window.gridSize;
zoomValue.style.width = "32px";
zoomValue.style.display = "block";
zoomValue.style.textAlign = "center";
zoomValue.style.marginTop = "2px";
zoomContainer.appendChild(zoomValue);

exportImgBtn.parentNode.insertBefore(zoomContainer, exportImgBtn.nextSibling);

zoomSlider.oninput = function() {
    zoomValue.textContent = this.value;
    window.gridSize = Number(this.value);
    zoomGridSize = window.gridSize;
    drawAll();
};

canvas.addEventListener('wheel', function() {
    zoomSlider.value = window.gridSize;
    zoomValue.textContent = window.gridSize;
});

// --- Sección para manipular gridCols y gridRows ---
// Línea separadora moderna
const hr = document.createElement('hr');
hr.style.width = "90%";
hr.style.margin = "14px auto 10px auto";
hr.style.border = "none";
hr.style.height = "2px";
hr.style.background = "linear-gradient(90deg, #f8bbd0 0%, #f06292 100%)";
zoomContainer.appendChild(hr);

// Contenedor moderno
const gridControls = document.createElement('div');
gridControls.style.display = "flex";
gridControls.style.flexDirection = "row";
gridControls.style.justifyContent = "center";
gridControls.style.gap = "24px";
gridControls.style.marginBottom = "8px";

// Estilo para los labels e inputs
const labelStyle = `
    font-size: 14px;
    color: #ad1457;
    font-weight: bold;
    letter-spacing: 0.5px;
    margin-bottom: 4px;
    display: block;
`;
const inputStyle = `
    width: 60px;
    padding: 6px 8px;
    border: 1.5px solid #f06292;
    border-radius: 8px;
    font-size: 15px;
    color: #ad1457;
    background: #fff0f6;
    outline: none;
    transition: border-color 0.2s;
    box-shadow: 0 1px 4px 0 #f8bbd055;
`;
const inputFocusStyle = `
    border-color: #d81b60;
    background: #fff;
`;

// Grid Cols
const gridColsGroup = document.createElement('div');
gridColsGroup.style.display = "flex";
gridColsGroup.style.flexDirection = "column";
gridColsGroup.style.alignItems = "center";

const gridColsLabel = document.createElement('label');
gridColsLabel.textContent = "Columns";
gridColsLabel.style = labelStyle;

const gridColsInput = document.createElement('input');
gridColsInput.type = "number";
gridColsInput.min = 5;
gridColsInput.max = 99;
gridColsInput.value = window.gridCols;
gridColsInput.style = inputStyle;
gridColsInput.onfocus = function() { this.style = inputStyle + inputFocusStyle; };
gridColsInput.onblur = function() { this.style = inputStyle; };
gridColsInput.oninput = function() {
    let val = Math.round(Number(this.value));
    if (val < 5) val = 5;
    if (val > 99) val = 99;
    window.gridCols = val;
    drawAll();
};
gridColsGroup.appendChild(gridColsLabel);
gridColsGroup.appendChild(gridColsInput);

// Grid Rows
const gridRowsGroup = document.createElement('div');
gridRowsGroup.style.display = "flex";
gridRowsGroup.style.flexDirection = "column";
gridRowsGroup.style.alignItems = "center";

const gridRowsLabel = document.createElement('label');
gridRowsLabel.textContent = "Rows";
gridRowsLabel.style = labelStyle;

const gridRowsInput = document.createElement('input');
gridRowsInput.type = "number";
gridRowsInput.min = 5;
gridRowsInput.max = 99;
gridRowsInput.value = window.gridRows;
gridRowsInput.style = inputStyle;
gridRowsInput.onfocus = function() { this.style = inputStyle + inputFocusStyle; };
gridRowsInput.onblur = function() { this.style = inputStyle; };
gridRowsInput.oninput = function() {
    let val = Math.round(Number(this.value));
    if (val < 5) val = 5;
    if (val > 99) val = 99;
    window.gridRows = val;
    drawAll();
};
gridRowsGroup.appendChild(gridRowsLabel);
gridRowsGroup.appendChild(gridRowsInput);

// Agrega los grupos al contenedor principal
gridControls.appendChild(gridColsGroup);
gridControls.appendChild(gridRowsGroup);

zoomContainer.appendChild(gridControls);

// --- Botón Exportar JSON ---
document.getElementById('exportJsonBtn').onclick = () => {
    const data = JSON.stringify(entities, null, 2);
    const blob = new Blob([data], {type: "application/json"});
    const date = new Date();
    const name = `map_${date.getFullYear()}-${(date.getMonth()+1).toString().padStart(2,"0")}-${date.getDate().toString().padStart(2,"0")}_${date.getHours().toString().padStart(2,"0")}${date.getMinutes().toString().padStart(2,"0")}${date.getSeconds().toString().padStart(2,"0")}.json`;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
};

// --- Botón Importar JSON ---
document.getElementById('importJsonBtn').onclick = () => {
    document.getElementById('importJsonInput').value = "";
    document.getElementById('importJsonInput').click();
};
document.getElementById('importJsonInput').onchange = e => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = evt => {
        try {
            const data = JSON.parse(evt.target.result);
            if (Array.isArray(data)) {
                entities = data;
                drawAll();
            } else {
                alert("The file does not contain a list of objects.");
            }
        } catch (err) {
            alert("Invalid JSON file");
        }
    };
    reader.readAsText(file);
};

// --- Botón Exportar Imagen ---
document.getElementById('exportImgBtn').onclick = () => {
    const date = new Date();
    const name = `grid_${date.getFullYear()}-${(date.getMonth()+1).toString().padStart(2,"0")}-${date.getDate().toString().padStart(2,"0")}_${date.getHours().toString().padStart(2,"0")}${date.getMinutes().toString().padStart(2,"0")}${date.getSeconds().toString().padStart(2,"0")}.png`;
    const link = document.createElement('a');
    link.download = name;
    link.href = canvas.toDataURL('image/png');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
};

// --- Toolbar: selecciona el tipo de objeto a agregar ---
document.querySelectorAll('#toolbar button[data-type]').forEach(btn => {
    btn.addEventListener('click', () => {
        selectedType = btn.getAttribute('data-type');
        document.querySelectorAll('#toolbar button[data-type]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
    });
});

// --- Mover, eliminar y seleccionar objetos ---
canvas.addEventListener('mousedown', function(e) {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const {col, row} = getGridCell(x, y);

    // Primero: eliminar si se hace clic en el botón de eliminar
    for (const obj of entities) {
        if (obj._deleteBtn) {
            const dx = x - obj._deleteBtn.x;
            const dy = y - obj._deleteBtn.y;
            if (dx*dx + dy*dy < obj._deleteBtn.r*obj._deleteBtn.r) {
                entities = entities.filter(o => o.id !== obj.id);
                drawAll();
                return;
            }
        }
    }

    // Selección y movimiento (esto debe ir ANTES que la edición de nombre)
    let found = false;
    for (let i = entities.length - 1; i >= 0; i--) {
        const o = entities[i];
        const {size} = objectTypes[o.type];
        for (let dx = 0; dx < size; dx++) {
            for (let dy = 0; dy < size; dy++) {
                if (col === o.col + dx && row === o.row + dy) {
                    entities.forEach(ent => ent.selected = false);
                    o.selected = true;
                    // Mueve el objeto seleccionado al principio de la lista
                    entities.splice(i, 1);
                    entities.unshift(o);
                    draggingEntity = o;
                    dragOffset.col = col - o.col;
                    dragOffset.row = row - o.row;
                    isDragging = true;
                    // --- Actualiza los selectores de color ---
                    document.getElementById('fillColorPicker').value = o.fillColor || objectTypes[o.type].color;
                    document.getElementById('borderColorPicker').value = o.borderColor || "#ad1457";
                    window.selectedFillColor = document.getElementById('fillColorPicker').value;
                    window.selectedBorderColor = document.getElementById('borderColorPicker').value;
                    drawAll();
                    found = true;
                    break;
                }
            }
            if (found) break;
        }
        if (found) break;
    }

    // Detectar clic en el nombre del objeto (centro del bloque) DESPUÉS de seleccionar
    if (window.entityLabels) {
        for (const label of window.entityLabels) {
            const dx = x - label.x;
            const dy = y - (label.y + 5);
            if (Math.abs(dx) < 40 && Math.abs(dy) < 12) {
                showNameInput(label.id, label.x, label.y + 5);
                return;
            }
        }
    }

    // Si no hay objeto, intenta agregar uno nuevo
    if (!found && selectedType) {
        const size = objectTypes[selectedType].size;
        if (
            col >= -Math.floor(gridCols/2) && col + size - 1 <= Math.floor(gridCols/2) &&
            row >= -Math.floor(gridRows/2) && row + size - 1 <= Math.floor(gridRows/2) &&
            !isCellOccupied(col, row, size)
        ) {
            entities.forEach(ent => ent.selected = false);
            entities.unshift({
                col,
                row,
                type: selectedType,
                selected: true,
                id: Date.now() + Math.random(),
                name: (selectedType === "city" ? "City" : ""),
                fillColor: objectTypes[selectedType].color,
                borderColor: undefined
            });
            drawAll();
        }
    }

    // Si no se seleccionó ni movió ningún objeto y tampoco se agregó uno nuevo,
    // verifica si el clic fue fuera de la cuadrícula y deselecciona todo
    if (!found && !selectedType) {
        // Calcula los límites de la cuadrícula en pantalla
        const cx = canvas.width / 2;
        const cy = canvas.height / 2;
        const minX = cx - window.gridSize * window.gridCols / 2;
        const maxX = cx + window.gridSize * window.gridCols / 2;
        const minY = cy - window.gridSize * window.gridRows / 2;
        const maxY = cy + window.gridSize * window.gridRows / 2;
        if (e.clientX < minX || e.clientX > maxX || e.clientY < minY || e.clientY > maxY) {
            entities.forEach(ent => ent.selected = false);
            drawAll();
        }
    }
});

canvas.addEventListener('mousemove', function(e) {
    if (draggingEntity && isDragging) {
        const rect = canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        const {col, row} = getGridCell(x, y);
        const size = objectTypes[draggingEntity.type].size;
        const newCol = col - dragOffset.col;
        const newRow = row - dragOffset.row;
        if (
            newCol >= -Math.floor(gridCols/2) && newCol + size - 1 <= Math.floor(gridCols/2) &&
            newRow >= -Math.floor(gridRows/2) && newRow + size - 1 <= Math.floor(gridRows/2) &&
            !isCellOccupied(newCol, newRow, size, draggingEntity)
        ) {
            draggingEntity.col = newCol;
            draggingEntity.row = newRow;
            drawAll();
        }
    }
});

canvas.addEventListener('mouseup', function() {
    draggingEntity = null;
    isDragging = false;
});

// --- Verifica si una celda está ocupada ---
function isCellOccupied(col, row, size, ignoreEntity = null) {
    for (let dx = 0; dx < size; dx++) {
        for (let dy = 0; dy < size; dy++) {
            const c = col + dx;
            const r = row + dy;
            if (entities.some(o => {
                if (o === ignoreEntity) return false;
                const osize = objectTypes[o.type].size;
                for (let odx = 0; odx < osize; odx++) {
                    for (let ody = 0; ody < osize; ody++) {
                        if (c === o.col + odx && r === o.row + ody) return true;
                    }
                }
                return false;
            })) return true;
        }
    }
    return false;
}

// --- Lista de objetos y sincronización ---
const toggleBtn = document.getElementById('toggleObjectsBtn');
const objectsPanel = document.getElementById('objectsListPanel');

// Buscador (ahora solo se agrega cuando se despliega la lista)
let searchInput = null;
let searchTerm = "";

toggleBtn.onclick = () => {
    if (objectsPanel.style.display === "none" || objectsPanel.style.display === "") {
        objectsPanel.style.display = "block";
        toggleBtn.textContent = "Hide objects ▲";
        // Agrega el buscador si no existe
        if (!searchInput) {
            searchInput = document.createElement('input');
            searchInput.type = "text";
            searchInput.placeholder = "Search object...";
            searchInput.style.width = "98%";
            searchInput.style.margin = "4px 0 8px 0";
            searchInput.style.padding = "4px";
            searchInput.style.border = "1px solid #ce93d8";
            searchInput.style.borderRadius = "6px";
            searchInput.style.fontSize = "14px";
            objectsPanel.insertBefore(searchInput, objectsPanel.firstChild);
            searchInput.oninput = () => {
                searchTerm = searchInput.value.trim().toLowerCase();
                updateObjectsList();
            };
        }
        updateObjectsList();
    } else {
        objectsPanel.style.display = "none";
        toggleBtn.textContent = "Show objects ▼";
        // Oculta el buscador
        if (searchInput) {
            objectsPanel.removeChild(searchInput);
            searchInput = null;
            searchTerm = "";
        }
    }
};

// --- Input flotante para editar nombre desde el objeto ---
function showNameInput(id, x, y) {
    let input = document.createElement('input');
    input.type = "text";
    input.value = entities.find(e => e.id === id).name || "";
    input.style.position = "absolute";
    input.style.left = (x + canvas.getBoundingClientRect().left - 40) + "px";
    input.style.top = (y + canvas.getBoundingClientRect().top - 10) + "px";
    input.style.width = "80px";
    input.style.fontSize = "13px";
    input.style.zIndex = 1000;
    input.style.border = "1px solid #f06292";
    input.style.borderRadius = "6px";
    input.style.padding = "2px 6px";
    document.body.appendChild(input);
    input.focus();
    input.onblur = () => {
        entities.find(e => e.id === id).name = input.value;
        drawAll();
        document.body.removeChild(input);
    };
    input.onkeydown = e => {
        if (e.key === "Enter") input.blur();
    };
}

// --- Actualiza la lista de objetos, mostrando el seleccionado primero ---
function updateObjectsList() {
    const list = document.getElementById('objectsList');
    list.innerHTML = "";
    let filtered = entities;
    if (searchTerm) {
        filtered = entities.filter(ent =>
            (ent.name || (ent.type.charAt(0).toUpperCase() + ent.type.slice(1))).toLowerCase().includes(searchTerm) ||
            (ent.note || "").toLowerCase().includes(searchTerm) ||
            ent.type.toLowerCase().includes(searchTerm)
        );
    }
    filtered.forEach(ent => {
        const li = document.createElement('li');
        li.style.marginBottom = "10px";
        li.style.padding = "4px 0";
        li.style.borderBottom = "1px solid #f8bbd0";
        if (ent.selected) {
            li.style.background = "#ffe066";
            li.style.borderLeft = "4px solid #f59e42";
        }
        // Input para renombrar
        const input = document.createElement('input');
        input.type = "text";
        input.value = ent.name || (ent.type.charAt(0).toUpperCase() + ent.type.slice(1));
        input.className = "object-name-input";
        input.style.width = "90%";
        input.style.marginBottom = "4px";
        input.oninput = () => {
            ent.name = input.value;
            drawEntities();
        };
        li.appendChild(input);

        // Recuadro para notas
        const note = document.createElement('textarea');
        note.className = "object-note";
        note.value = ent.note || "";
        note.placeholder = "Add note...";
        note.style.width = "90%";
        note.style.minHeight = "28px";
        note.style.marginBottom = "4px";
        note.style.resize = "vertical";
        note.oninput = () => {
            ent.note = note.value;
        };
        li.appendChild(note);

        // Selección bidireccional
        li.onclick = (e) => {
            // Solo selecciona si NO se hace clic en un input o textarea
            if (e.target.tagName !== "INPUT" && e.target.tagName !== "TEXTAREA") {
                entities.forEach(o => o.selected = false);
                ent.selected = true;
                // Mueve el objeto seleccionado al principio de la lista
                const idx = entities.indexOf(ent);
                if (idx > 0) {
                    entities.splice(idx, 1);
                    entities.unshift(ent);
                }
                drawAll();
                li.scrollIntoView({block: "nearest"});
            }
            e.stopPropagation();
        };

        list.appendChild(li);
    });
}

drawAll();

// --- Mousemove para detectar hover sobre objetos ---
canvas.addEventListener('mousemove', function(e) {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    let found = false;
    for (const obj of entities) {
        const btn = obj._deleteBtn;
        if (btn) {
            const dx = x - btn.x;
            const dy = y - btn.y;
            if (dx*dx + dy*dy < btn.r*btn.r) {
                hoveredEntityId = obj.id;
                found = true;
                drawAll();
                break;
            }
        }
        // También detecta si el mouse está sobre cualquier parte del objeto
        const {col, row, type} = obj;
        const {size} = objectTypes[type];
        for (let dx = 0; dx < size; dx++) {
            for (let dy = 0; dy < size; dy++) {
                const cell = cellToScreen(col + dx, row + dy);
                if (Math.abs(x - cell.x) < window.gridSize/2 && Math.abs(y - cell.y) < window.gridSize/2) {
                    hoveredEntityId = obj.id;
                    found = true;
                    drawAll();
                    break;
                }
            }
            if (found) break;
        }
        if (found) break;
    }
    if (!found && hoveredEntityId !== null) {
        hoveredEntityId = null;
        drawAll();
    }
});

// --- Mouseout para quitar el hover ---
canvas.addEventListener('mouseleave', function() {
    if (hoveredEntityId !== null) {
        hoveredEntityId = null;
        drawAll();
    }
});

window.selectedFillColor = "#f8bbd0";
window.selectedBorderColor = "#ad1457";

document.getElementById('fillColorPicker').oninput = function() {
    window.selectedFillColor = this.value;
    // Cambia el color de todos los seleccionados
    let changed = false;
    entities.forEach(e => {
        if (e.selected) {
            e.fillColor = this.value;
            changed = true;
        }
    });
    if (changed) drawAll();
};
document.getElementById('borderColorPicker').oninput = function() {
    window.selectedBorderColor = this.value;
    // Cambia el color de borde de todos los seleccionados
    let changed = false;
    entities.forEach(e => {
        if (e.selected) {
            e.borderColor = this.value;
            changed = true;
        }
    });
    if (changed) drawAll();
};

const toolbarPanel = document.getElementById('toolbarPanel');

// Agrega la imagen al inicio del panel
const img = document.createElement('img');
img.src = "assets/tbd.png";
img.alt = "Main image";
img.style.width = "120px";
img.style.borderRadius = "16px";
img.style.display = "block";
img.style.margin = "18px auto 12px auto";
img.style.boxShadow = "0 4px 24px #ad145755";
toolbarPanel.prepend(img);

// Línea divisoria
const hrMass = document.createElement('hr');
hrMass.style.width = "90%";
hrMass.style.margin = "14px auto 10px auto";
hrMass.style.border = "none";
hrMass.style.height = "2px";
hrMass.style.background = "linear-gradient(90deg, #f8bbd0 0%, #f06292 100%)";
toolbarPanel.appendChild(hrMass);

// Contenedor de selección masiva
const massSelectDiv = document.createElement('div');
massSelectDiv.style.display = "flex";
massSelectDiv.style.flexDirection = "column";
massSelectDiv.style.alignItems = "center";
massSelectDiv.style.margin = "8px 0 0 0";

// Label
const massLabel = document.createElement('label');
massLabel.textContent = "Select all of type:";
massLabel.style.fontWeight = "bold";
massLabel.style.fontSize = "14px";
massLabel.style.color = "#ad1457";
massLabel.style.marginBottom = "6px";
massSelectDiv.appendChild(massLabel);

// Selector de tipo
const massTypeSelect = document.createElement('select');
Object.keys(objectTypes).forEach(type => {
    const opt = document.createElement('option');
    opt.value = type;
    opt.textContent = type.charAt(0).toUpperCase() + type.slice(1);
    massTypeSelect.appendChild(opt);
});
massTypeSelect.style.marginBottom = "6px";
massTypeSelect.style.fontSize = "15px";
massTypeSelect.style.borderRadius = "6px";
massTypeSelect.style.border = "1.5px solid #f06292";
massTypeSelect.style.color = "#ad1457";
massTypeSelect.style.background = "#fff0f6";
massTypeSelect.style.padding = "4px 8px";
massSelectDiv.appendChild(massTypeSelect);

// Botón seleccionar todos
const massBtn = document.createElement('button');
massBtn.textContent = "Select all";
massBtn.style.background = "#f06292";
massBtn.style.color = "#fff";
massBtn.style.border = "none";
massBtn.style.borderRadius = "6px";
massBtn.style.padding = "6px 14px";
massBtn.style.fontWeight = "bold";
massBtn.style.cursor = "pointer";
massBtn.style.marginBottom = "2px";
massBtn.onmouseenter = () => massBtn.style.background = "#ad1457";
massBtn.onmouseleave = () => massBtn.style.background = "#f06292";
massSelectDiv.appendChild(massBtn);

toolbarPanel.appendChild(massSelectDiv);

// Lógica de selección masiva
massBtn.onclick = function() {
    const type = massTypeSelect.value;
    // ¿Ya están todos los de ese tipo seleccionados?
    const allSelected = entities.filter(e => e.type === type).every(e => e.selected) && entities.some(e => e.type === type);
    if (allSelected) {
        // Deselecciona todos
        entities.forEach(e => e.selected = false);
    } else {
        // Selecciona todos los de ese tipo, deselecciona los demás
        entities.forEach(e => {
            e.selected = (e.type === type);
        });
        // Actualiza los selectores de color al del primer objeto seleccionado
        const first = entities.find(e => e.selected);
        if (first) {
            document.getElementById('fillColorPicker').value = first.fillColor || objectTypes[first.type].color;
            document.getElementById('borderColorPicker').value = first.borderColor || "#ad1457";
            window.selectedFillColor = document.getElementById('fillColorPicker').value;
            window.selectedBorderColor = document.getElementById('borderColorPicker').value;
        }
    }
    drawAll();
};

// Línea divisoria para temas
const hrTheme = document.createElement('hr');
hrTheme.style.width = "90%";
hrTheme.style.margin = "14px auto 10px auto";
hrTheme.style.border = "none";
hrTheme.style.height = "2px";
hrTheme.style.background = "linear-gradient(90deg, #f8bbd0 0%, #f06292 100%)";
toolbarPanel.appendChild(hrTheme);

// Contenedor de temas
const themeDiv = document.createElement('div');
themeDiv.style.display = "flex";
themeDiv.style.flexDirection = "column";
themeDiv.style.alignItems = "center";
themeDiv.style.margin = "8px 0 0 0";

// Label
const themeLabel = document.createElement('label');
themeLabel.textContent = "Color themes:";
themeLabel.style.fontWeight = "bold";
themeLabel.style.fontSize = "14px";
themeLabel.style.color = "#ad1457";
themeLabel.style.marginBottom = "6px";
themeDiv.appendChild(themeLabel);

// --- Temas con degradado ---
const themes = [
    {
        name: "Vibrant Pink",
        gridBgGradient: ["#ffe3ed", "#ffd6e0"],
        gridLine: "#ff4f91",
        pageBg: "#ffd6e0",
        panelBg: "#fff0fa",
        panelText: "#e1006f"
    },
    {
        name: "Violet & Coral",
        gridBgGradient: ["#f3e5ff", "#ff7e7e"],
        gridLine: "#b620e0",
        pageBg: "#ff7e7e",
        panelBg: "#f3e5ff",
        panelText: "#b620e0"
    },
    {
        name: "Turquoise & Fuchsia",
        gridBgGradient: ["#e0faff", "#ffb3e6"],
        gridLine: "#00bcd4",
        pageBg: "#ffb3e6",
        panelBg: "#e0faff",
        panelText: "#e1006f"
    },
    {
        name: "Chic Black",
        gridBgGradient: ["#222", "#ff4f91"],
        gridLine: "#ff4f91",
        pageBg: "#111",
        panelBg: "#222",
        panelText: "#ffb3e6"
    }
];

// --- Variables globales ---
window.gridBgGradient = themes[0].gridBgGradient;
window.gridLineColor = themes[0].gridLine;
window.pageBgColor = themes[0].pageBg;
window.panelBgColor = themes[0].panelBg;
window.panelTextColor = themes[0].panelText;

// --- Aplica el tema seleccionado ---
function applyTheme(idx) {
    const t = themes[idx];
    window.gridBgGradient = t.gridBgGradient;
    window.gridLineColor = t.gridLine;
    window.pageBgColor = t.pageBg;
    window.panelBgColor = t.panelBg;
    window.panelTextColor = t.panelText;
    document.body.style.background = window.pageBgColor;
    document.getElementById('toolbarPanel').style.background = window.panelBgColor;
    document.getElementById('toolbarPanel').style.color = window.panelTextColor;
    document.getElementById('objectsPanel').style.background = window.panelBgColor;
    document.getElementById('objectsPanel').style.color = window.panelTextColor;
    drawAll();
}

// --- Selector de temas ---
const themeSelect = document.createElement('select');
themes.forEach((t, i) => {
    const opt = document.createElement('option');
    opt.value = i;
    opt.textContent = t.name;
    themeSelect.appendChild(opt);
});
themeSelect.style.marginBottom = "6px";
themeSelect.style.fontSize = "15px";
themeSelect.style.borderRadius = "6px";
themeSelect.style.border = "1.5px solid #f06292";
themeSelect.style.color = "#ad1457";
themeSelect.style.background = "#fff0f6";
themeSelect.style.padding = "4px 8px";
themeDiv.appendChild(themeSelect);
toolbarPanel.appendChild(themeDiv);

themeSelect.onchange = function() {
    applyTheme(this.value);
};
applyTheme(0);

// --- Dibuja la cuadrícula con degradado ---
function drawDiamondGrid() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Fondo sólido según el tema
    ctx.fillStyle = window.gridBgGradient ? window.gridBgGradient[0] : "#fff0f6";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Dibuja la cuadrícula centrada
    const halfCols = Math.floor(window.gridCols / 2);
    const halfRows = Math.floor(window.gridRows / 2);
    for (let col = -halfCols; col <= halfCols; col++) {
        for (let row = -halfRows; row <= halfRows; row++) {
            drawCellDiamond(col, row, 1, "rgba(255,255,255,0)", window.gridLineColor, 1);
        }
    }

    // Emoji heart in the center
    const {x, y} = cellToScreen(0, 0);
    ctx.font = "32px Segoe UI Emoji, Arial";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("❤️", x, y);
}
toolbarPanel.style.top = "18px";
toolbarPanel.style.left = "18px";
toolbarPanel.style.zIndex = "10";
canvas.style.zIndex = "1";

const fondoImg = new Image();
fondoImg.src = "assets/fondo.png";
fondoImg.onload = function() {
    drawAll();
};

document.getElementById('exportJsonBtn').disabled = false;
document.getElementById('importJsonBtn').disabled = false;
document.getElementById('exportImgBtn').disabled = false;
document.getElementById('toggleObjectsBtn').disabled = false;
document.getElementById('exportJsonBtn').style.display = "block";
document.getElementById('importJsonBtn').style.display = "block";
document.getElementById('exportImgBtn').style.display = "block";
document.getElementById('toggleObjectsBtn').style.display = "block";

// Cambia los textos de los labels, botones y placeholders a inglés
// Ejemplo para los controles de la cuadrícula:
gridColsLabel.textContent = "Columns";
gridRowsLabel.textContent = "Rows";

// Línea divisoria moderna
hr.style.background = "linear-gradient(90deg, #f8bbd0 0%, #f06292 100%)";

// Botón Exportar JSON
document.getElementById('exportJsonBtn').textContent = "Export JSON";

// Botón Importar JSON
document.getElementById('importJsonBtn').textContent = "Import JSON";

// Botón Exportar Imagen
document.getElementById('exportImgBtn').textContent = "Export Image";

// Botón mostrar/ocultar objetos
document.getElementById('toggleObjectsBtn').textContent = "Show/Hide objects";

// Panel de objetos
if (document.getElementById('objectsPanel')) {
    document.getElementById('objectsPanel').querySelector('label').textContent = "Objects";
}

// Panel de selección masiva
massLabel.textContent = "Select all of type:";
massBtn.textContent = "Select all";

// Panel de temas
themeLabel.textContent = "Color themes:";

// Buscador de objetos
if (searchInput) {
    searchInput.placeholder = "Search object...";
}

// Panel de notas
if (note) {
    note.placeholder = "Add note...";
}

// Mensajes de alerta
// En la función de importación de JSON:
alert("The file does not contain a list of objects.");
alert("Invalid JSON file");