const STORE_KEY = 'drink-flag-gallery-v2';
const LEGACY_STORE_KEY = 'drink-flag-gallery-v1';
const MAX_DECORATIONS = 8;
const MAX_DRAWINGS = 100;
const FLAG_PATTERNS = ['solid', 'stripes', 'dots', 'waves'];
const DECORATIONS = [
    { type: 'sparkle', name: 'きらきら' },
    { type: 'star', name: '星' },
    { type: 'flower', name: '花' },
    { type: 'leaf', name: '葉っぱ' },
    { type: 'heart', name: 'ハート' },
    { type: 'drop', name: 'しずく' },
    { type: 'bubble', name: '泡' },
    { type: 'wave', name: '波' }
];
const SVG_NS = 'http://www.w3.org/2000/svg';

const form = document.getElementById('drinkForm');
const drinkInput = document.getElementById('drinkInput');
const generateButton = document.getElementById('generateButton');
const loading = document.getElementById('loading');
const status = document.getElementById('status');
const flagStage = document.getElementById('flagStage');
const flagEmpty = document.getElementById('flagEmpty');
const decorPicker = document.getElementById('decorPicker');
const addedDecorations = document.getElementById('addedDecorations');
const saveForm = document.getElementById('saveForm');
const flagNameInput = document.getElementById('flagNameInput');
const saveDrinkName = document.getElementById('saveDrinkName');
const savedGallery = document.getElementById('savedGallery');
const drawModeButton = document.getElementById('drawModeButton');
const toolColor = document.getElementById('toolColor');
const brushSize = document.getElementById('brushSize');
const undoDrawingButton = document.getElementById('undoDrawingButton');
const clearDrawingButton = document.getElementById('clearDrawingButton');

let currentDesign = null;
let currentDrink = '';
let currentDecorations = [];
let currentDrawings = [];
let drawMode = false;
let activeStroke = null;
let activeStickerDrag = null;
let savedFlags = loadSavedFlags();

form.addEventListener('submit', generateFlag);
saveForm.addEventListener('submit', saveFlag);
flagNameInput.addEventListener('input', () => flagNameInput.setCustomValidity(''));
drawModeButton.addEventListener('click', () => toggleDrawMode());
undoDrawingButton.addEventListener('click', undoDrawing);
clearDrawingButton.addEventListener('click', clearDrawings);
renderDecorationPicker();
renderSavedFlags();
setDecorationEnabled(false);

function loadSavedFlags() {
    try {
        const stored = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
        if (Array.isArray(stored)) return stored.filter(isValidSavedFlag).map(addDefaultSavedName);

        const legacy = JSON.parse(localStorage.getItem(LEGACY_STORE_KEY) || '[]');
        if (!Array.isArray(legacy)) return [];
        const migrated = legacy
            .filter(item => item && typeof item.id === 'string'
                && typeof item.drink === 'string' && isValidDesign(item.design))
            .map(item => ({
                id: item.id,
                name: typeof item.name === 'string' && item.name.trim() ? item.name.trim() : `${item.drink}のフラッグ`,
                drink: item.drink,
                design: {
                    baseColor: item.design.baseColor,
                    patternColor: item.design.patternColor,
                    pattern: item.design.pattern
                },
                decorations: [],
                drawings: [],
                savedAt: item.savedAt || new Date().toISOString()
            }));
        if (migrated.length) localStorage.setItem(STORE_KEY, JSON.stringify(migrated));
        return migrated;
    } catch (error) {
        console.warn('Could not load saved flags:', error);
        return [];
    }
}

function isValidSavedFlag(item) {
    return Boolean(item && typeof item.id === 'string' && typeof item.drink === 'string'
        && (item.name === undefined || typeof item.name === 'string')
        && isValidDesign(item.design)
        && Array.isArray(item.decorations) && item.decorations.length <= MAX_DECORATIONS
        && item.decorations.every(isValidDecoration)
        && Array.isArray(item.drawings) && item.drawings.length <= MAX_DRAWINGS
        && item.drawings.every(isValidDrawing));
}

function addDefaultSavedName(item) {
    return {
        ...item,
        name: typeof item.name === 'string' && item.name.trim() ? item.name.trim() : `${item.drink}のフラッグ`
    };
}

function isValidDesign(design) {
    return Boolean(design && typeof design === 'object'
        && /^#[0-9a-fA-F]{6}$/.test(design.baseColor)
        && /^#[0-9a-fA-F]{6}$/.test(design.patternColor)
        && FLAG_PATTERNS.includes(design.pattern));
}

function isValidDecoration(decoration) {
    return Boolean(decoration && DECORATIONS.some(item => item.type === decoration.type)
        && /^#[0-9a-fA-F]{6}$/.test(decoration.color)
        && Number.isFinite(decoration.x) && Number.isFinite(decoration.y));
}

function isValidDrawing(drawing) {
    return Boolean(drawing && typeof drawing.d === 'string' && drawing.d.length <= 20000
        && /^#[0-9a-fA-F]{6}$/.test(drawing.color)
        && Number.isFinite(drawing.width) && drawing.width >= 1 && drawing.width <= 24);
}

function renderDecorationPicker() {
    DECORATIONS.forEach(decoration => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'decor-choice';
        button.disabled = true;
        button.setAttribute('aria-label', `${decoration.name}シールを追加`);
        button.title = `${decoration.name}シールを追加`;
        button.appendChild(createStickerIcon(decoration.type));
        button.addEventListener('click', () => addDecoration(decoration.type));
        decorPicker.appendChild(button);
    });
}

async function generateFlag(event) {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const drink = drinkInput.value.trim();
    if (!drink) return;

    setGenerating(true);
    status.textContent = '';
    try {
        const response = await fetch('/api/flag', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ drink })
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'フラッグを作れませんでした。');
        const generatedDesign = result.design || (typeof result.json === 'string' ? JSON.parse(result.json) : null);
        if (!isValidDesign(generatedDesign)) throw new Error('デザインの形式が正しくありません。もう一度お試しください。');

        currentDrink = drink;
        currentDesign = {
            baseColor: generatedDesign.baseColor,
            patternColor: generatedDesign.patternColor,
            pattern: generatedDesign.pattern
        };
        currentDecorations = [];
        currentDrawings = [];
        drawMode = false;
        updateDrawModeButton();
        renderCurrentFlag();
        flagNameInput.value = '';
        saveDrinkName.textContent = currentDrink;
        saveForm.hidden = false;
        renderDecorations();
        status.textContent = '旗ができました。ペンで描いたり、シールを動かして飾ってみよう。';
    } catch (error) {
        console.error('Flag generation error:', error);
        status.textContent = error.message || 'フラッグを作れませんでした。もう一度お試しください。';
    } finally {
        setGenerating(false);
    }
}

function setGenerating(isGenerating) {
    drinkInput.disabled = isGenerating;
    generateButton.disabled = isGenerating;
    loading.hidden = !isGenerating;
}

function setDecorationEnabled(enabled) {
    decorPicker.querySelectorAll('button').forEach(button => {
        button.disabled = !enabled || currentDecorations.length >= MAX_DECORATIONS;
    });
    drawModeButton.disabled = !enabled;
    toolColor.disabled = !enabled;
    brushSize.disabled = !enabled;
    undoDrawingButton.disabled = !enabled || currentDrawings.length === 0;
    clearDrawingButton.disabled = !enabled || currentDrawings.length === 0;
}

function addDecoration(type) {
    if (!currentDesign || currentDecorations.length >= MAX_DECORATIONS) return;
    const index = currentDecorations.length;
    currentDecorations.push({
        type,
        color: toolColor.value,
        x: 94 + (index % 4) * 42,
        y: 92 + Math.floor(index / 4) * 48
    });
    renderCurrentFlag();
    renderDecorations();
}

function removeDecoration(index) {
    currentDecorations.splice(index, 1);
    renderCurrentFlag();
    renderDecorations();
}

function renderDecorations() {
    document.getElementById('decorCount').textContent = `${currentDecorations.length} / ${MAX_DECORATIONS}`;
    addedDecorations.replaceChildren();
    if (currentDecorations.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'empty-decor';
        empty.textContent = 'シールはまだありません';
        addedDecorations.appendChild(empty);
        return;
    }
    currentDecorations.forEach((decoration, index) => {
        const chip = document.createElement('span');
        chip.className = 'decor-chip';
        chip.appendChild(createStickerIcon(decoration.type));
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'remove-decor';
        remove.textContent = '×';
        const name = DECORATIONS.find(item => item.type === decoration.type).name;
        remove.setAttribute('aria-label', `${name}シールを削除`);
        remove.addEventListener('click', () => removeDecoration(index));
        chip.appendChild(remove);
        addedDecorations.appendChild(chip);
    });
    setDecorationEnabled(true);
}

function renderCurrentFlag() {
    if (!currentDesign) return;
    flagEmpty.hidden = true;
    flagStage.querySelector('svg')?.remove();
    flagStage.appendChild(createFlagSvg(currentDesign, currentDecorations, currentDrawings, true));
    setDecorationEnabled(true);
}

function createFlagSvg(design, decorations, drawings, editable = false, hanging = false) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    const clipId = `flag-clip-${Math.random().toString(36).slice(2)}`;
    svg.setAttribute('viewBox', '0 0 320 300');
    svg.setAttribute('class', `flag-svg${editable && drawMode ? ' draw-mode' : ''}`);
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', '下向き三角の旗');

    const defs = svgEl(SVG_NS, 'defs', {}, svg);
    const clipPath = svgEl(SVG_NS, 'clipPath', { id: clipId }, defs);
    const flagPath = 'M 34 25 L 278 25 L 156 275 Z';
    svgEl(SVG_NS, 'path', { d: flagPath }, clipPath);

    if (!hanging) {
        svgEl(SVG_NS, 'line', { x1: 28, y1: 15, x2: 28, y2: 286, class: 'flag-pole' }, svg);
        svgEl(SVG_NS, 'circle', { cx: 28, cy: 14, r: 6, class: 'pole-top' }, svg);
    }
    svgEl(SVG_NS, 'path', { d: flagPath, fill: design.baseColor, class: 'flag-body' }, svg);

    const patternGroup = svgEl(SVG_NS, 'g', { 'clip-path': `url(#${clipId})` }, svg);
    drawPattern(SVG_NS, patternGroup, design);
    svgEl(SVG_NS, 'path', { d: flagPath, fill: 'none', stroke: design.patternColor, 'stroke-width': 3, class: 'flag-outline' }, svg);

    const content = svgEl(SVG_NS, 'g', { 'clip-path': `url(#${clipId})` }, svg);
    const drawingGroup = svgEl(SVG_NS, 'g', { class: 'user-drawings' }, content);
    drawings.forEach(drawing => {
        svgEl(SVG_NS, 'path', {
            d: drawing.d,
            fill: 'none',
            stroke: drawing.color,
            'stroke-width': drawing.width,
            'stroke-linecap': 'round',
            'stroke-linejoin': 'round'
        }, drawingGroup);
    });

    const stickerGroup = svgEl(SVG_NS, 'g', { class: 'flag-stickers' }, content);
    decorations.slice(0, MAX_DECORATIONS).forEach((decoration, index) => {
        const name = DECORATIONS.find(item => item.type === decoration.type).name;
        const sticker = svgEl(SVG_NS, 'g', {
            class: `flag-sticker${editable ? ' draggable-sticker' : ''}`,
            transform: `translate(${decoration.x} ${decoration.y})`,
            tabindex: editable ? 0 : null,
            role: editable ? 'button' : null,
            'aria-label': editable ? `${name}シール。ドラッグして移動` : null
        }, stickerGroup);
        const graphic = svgEl(SVG_NS, 'g', { transform: 'translate(-14 -14) scale(.7)' }, sticker);
        drawStickerShape(SVG_NS, graphic, decoration.type, decoration.color);
        if (editable) {
            sticker.addEventListener('pointerdown', event => startStickerDrag(event, index, svg, sticker));
            sticker.addEventListener('keydown', event => moveStickerByKeyboard(event, index));
        }
    });

    if (editable) addDrawingEvents(svg, drawingGroup);
    return svg;
}

function drawPattern(svgNS, group, design) {
    if (design.pattern === 'stripes') {
        for (let x = -100; x < 340; x += 38) {
            svgEl(svgNS, 'line', { x1: x, y1: 0, x2: x + 150, y2: 300, stroke: design.patternColor, 'stroke-width': 13, opacity: .34 }, group);
        }
    } else if (design.pattern === 'dots') {
        for (let y = 35; y < 280; y += 30) {
            for (let x = 40; x < 280; x += 32) {
                svgEl(svgNS, 'circle', { cx: x, cy: y, r: 4, fill: design.patternColor, opacity: .55 }, group);
            }
        }
    } else if (design.pattern === 'waves') {
        for (let y = 35; y < 290; y += 35) {
            svgEl(svgNS, 'path', { d: `M 20 ${y} Q 65 ${y - 16} 110 ${y} T 200 ${y} T 290 ${y}`, fill: 'none', stroke: design.patternColor, 'stroke-width': 7, opacity: .42 }, group);
        }
    }
}

function toggleDrawMode(forceValue) {
    drawMode = typeof forceValue === 'boolean' ? forceValue : !drawMode;
    updateDrawModeButton();
    if (currentDesign) renderCurrentFlag();
}

function updateDrawModeButton() {
    drawModeButton.setAttribute('aria-pressed', String(drawMode));
    drawModeButton.classList.toggle('selected', drawMode);
    drawModeButton.textContent = drawMode ? '描画中 · ペンをしまう' : 'ペンで描く';
}

function pointFromEvent(svg, event) {
    const point = svg.createSVGPoint();
    point.x = event.clientX;
    point.y = event.clientY;
    return point.matrixTransform(svg.getScreenCTM().inverse());
}

function addDrawingEvents(svg, drawingGroup) {
    svg.addEventListener('pointerdown', event => {
        if (!drawMode || event.target.closest('.draggable-sticker')) return;
        const point = pointFromEvent(svg, event);
        const d = `M ${point.x} ${point.y}`;
        activeStroke = {
            path: svgEl(SVG_NS, 'path', {
                d,
                fill: 'none',
                stroke: toolColor.value,
                'stroke-width': Number(brushSize.value),
                'stroke-linecap': 'round',
                'stroke-linejoin': 'round'
            }, drawingGroup),
            drawing: { d, color: toolColor.value, width: Number(brushSize.value) },
            pointerId: event.pointerId
        };
        svg.setPointerCapture(event.pointerId);
        event.preventDefault();
    });
    svg.addEventListener('pointermove', event => {
        if (activeStroke && activeStroke.pointerId === event.pointerId) {
            const point = pointFromEvent(svg, event);
            activeStroke.drawing.d += ` L ${point.x} ${point.y}`;
            activeStroke.path.setAttribute('d', activeStroke.drawing.d);
            return;
        }
        if (activeStickerDrag && activeStickerDrag.pointerId === event.pointerId) {
            const point = constrainToFlag(pointFromEvent(svg, event));
            const decoration = currentDecorations[activeStickerDrag.index];
            decoration.x = point.x;
            decoration.y = point.y;
            activeStickerDrag.element.setAttribute('transform', `translate(${point.x} ${point.y})`);
        }
    });
    const finishPointer = event => {
        if (activeStroke && activeStroke.pointerId === event.pointerId) {
            if (activeStroke.drawing.d.includes(' L ')) {
                currentDrawings.push(activeStroke.drawing);
                if (currentDrawings.length > MAX_DRAWINGS) currentDrawings.shift();
            }
            activeStroke = null;
            renderCurrentFlag();
        }
        if (activeStickerDrag && activeStickerDrag.pointerId === event.pointerId) activeStickerDrag = null;
    };
    svg.addEventListener('pointerup', finishPointer);
    svg.addEventListener('pointercancel', finishPointer);
}

function startStickerDrag(event, index, svg, element) {
    if (drawMode) return;
    event.preventDefault();
    event.stopPropagation();
    activeStickerDrag = { index, element, pointerId: event.pointerId };
    svg.setPointerCapture(event.pointerId);
}

function constrainToFlag(point) {
    const center = { x: 156, y: 112 };
    if (pointInTriangle(point, { x: 34, y: 25 }, { x: 278, y: 25 }, { x: 156, y: 275 })) return point;
    let low = 0;
    let high = 1;
    for (let step = 0; step < 16; step++) {
        const mid = (low + high) / 2;
        const candidate = {
            x: center.x + (point.x - center.x) * mid,
            y: center.y + (point.y - center.y) * mid
        };
        if (pointInTriangle(candidate, { x: 34, y: 25 }, { x: 278, y: 25 }, { x: 156, y: 275 })) low = mid;
        else high = mid;
    }
    return { x: center.x + (point.x - center.x) * low, y: center.y + (point.y - center.y) * low };
}

function pointInTriangle(point, a, b, c) {
    const sign = (p1, p2, p3) => (p1.x - p3.x) * (p2.y - p3.y) - (p2.x - p3.x) * (p1.y - p3.y);
    const d1 = sign(point, a, b);
    const d2 = sign(point, b, c);
    const d3 = sign(point, c, a);
    const hasNegative = d1 < 0 || d2 < 0 || d3 < 0;
    const hasPositive = d1 > 0 || d2 > 0 || d3 > 0;
    return !(hasNegative && hasPositive);
}

function moveStickerByKeyboard(event, index) {
    const offsets = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, -5], ArrowDown: [0, 5] };
    if (!offsets[event.key]) return;
    event.preventDefault();
    const decoration = currentDecorations[index];
    const next = constrainToFlag({
        x: decoration.x + offsets[event.key][0],
        y: decoration.y + offsets[event.key][1]
    });
    decoration.x = next.x;
    decoration.y = next.y;
    renderCurrentFlag();
    flagStage.querySelectorAll('.draggable-sticker')[index]?.focus();
}

function undoDrawing() {
    currentDrawings.pop();
    renderCurrentFlag();
}

function clearDrawings() {
    currentDrawings = [];
    renderCurrentFlag();
}

function createStickerIcon(type) {
    const icon = document.createElementNS(SVG_NS, 'svg');
    icon.setAttribute('viewBox', '0 0 40 40');
    icon.setAttribute('class', 'sticker-icon');
    icon.setAttribute('aria-hidden', 'true');
    drawStickerShape(SVG_NS, icon, type, '#cf8e68');
    return icon;
}

function drawStickerShape(svgNS, parent, type, color) {
    const path = (d, fill = color, stroke = '#fffdf6', width = 1.7) =>
        svgEl(svgNS, 'path', { d, fill, stroke, 'stroke-width': width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, parent);
    const circle = (cx, cy, r, fill = color, stroke = '#fffdf6') =>
        svgEl(svgNS, 'circle', { cx, cy, r, fill, stroke, 'stroke-width': 1.5 }, parent);

    if (type === 'star') path('M20 2 L24.8 14.2 L38 15.1 L27.8 23.8 L31 37 L20 29.8 L9 37 L12.2 23.8 L2 15.1 L15.2 14.2 Z');
    else if (type === 'sparkle') {
        path('M20 1 C22 13 27 18 39 20 C27 22 22 27 20 39 C18 27 13 22 1 20 C13 18 18 13 20 1 Z');
        path('M32 3 C33 8 35 10 39 11 C35 12 33 14 32 19 C31 14 29 12 25 11 C29 10 31 8 32 3 Z', '#e7be70', 'none');
    } else if (type === 'flower') {
        [[20, 8], [31, 16], [27, 29], [13, 29], [9, 16]].forEach(([x, y]) => circle(x, y, 6));
        circle(20, 20, 6, '#edc86f');
    } else if (type === 'leaf') {
        path('M5 34 C5 13 17 4 36 5 C35 24 24 36 5 34 Z');
        path('M7 33 C16 23 24 15 34 7', 'none', '#fffdf6', 2);
    } else if (type === 'heart') path('M20 36 C16 32 3 23 3 13 C3 3 16 2 20 12 C24 2 37 3 37 13 C37 23 24 32 20 36 Z');
    else if (type === 'drop') path('M20 3 C16 11 7 20 7 27 A13 13 0 0 0 33 27 C33 20 24 11 20 3 Z');
    else if (type === 'bubble') {
        circle(13, 15, 8, 'none', color);
        circle(28, 12, 5, 'none', color);
        circle(25, 29, 8, 'none', color);
    } else if (type === 'wave') {
        path('M3 14 C9 8 15 8 21 14 S33 20 39 14', 'none', color, 4);
        path('M3 27 C9 21 15 21 21 27 S33 33 39 27', 'none', '#84a9aa', 4);
    }
}

function svgEl(namespace, name, attributes, parent) {
    const element = document.createElementNS(namespace, name);
    Object.entries(attributes).forEach(([key, value]) => {
        if (value !== null && value !== undefined) element.setAttribute(key, String(value));
    });
    parent.appendChild(element);
    return element;
}

function saveFlag(event) {
    event.preventDefault();
    if (!currentDesign) return;
    flagNameInput.setCustomValidity(flagNameInput.value.trim() ? '' : '旗の名前を入力してください。');
    if (!flagNameInput.reportValidity()) return;
    const item = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name: flagNameInput.value.trim(),
        drink: currentDrink,
        design: { ...currentDesign },
        decorations: currentDecorations.map(decoration => ({ ...decoration })),
        drawings: currentDrawings.map(drawing => ({ ...drawing })),
        savedAt: new Date().toISOString()
    };
    savedFlags.push(item);
    try {
        localStorage.setItem(STORE_KEY, JSON.stringify(savedFlags));
    } catch (error) {
        savedFlags.pop();
        console.error('Could not save flag:', error);
        status.textContent = '保存できませんでした。ブラウザーの保存容量を確認してください。';
        return;
    }
    flagNameInput.value = '';
    renderSavedFlags();
    status.textContent = '旗を保存しました。';
    savedGallery.scrollTo({ left: savedGallery.scrollWidth, behavior: 'smooth' });
}

function renderSavedFlags() {
    savedGallery.replaceChildren();
    document.getElementById('galleryCount').textContent = String(savedFlags.length);
    document.getElementById('galleryEmpty').hidden = savedFlags.length > 0;
    savedGallery.hidden = savedFlags.length === 0;

    if (!savedFlags.length) return;
    const garland = document.createElement('div');
    garland.className = 'garland-track';
    savedFlags.forEach(item => {
        const card = document.createElement('article');
        card.className = 'saved-card';
        const imageWrap = document.createElement('div');
        imageWrap.className = 'saved-flag-art';
        imageWrap.appendChild(createFlagSvg(item.design, item.decorations, item.drawings, false, true));
        const copy = document.createElement('div');
        copy.className = 'saved-card-copy';
        const details = document.createElement('div');
        details.className = 'saved-card-details';
        const name = document.createElement('h3');
        name.className = 'saved-card-name';
        name.textContent = item.name || `${item.drink}のフラッグ`;
        const drink = document.createElement('p');
        drink.className = 'saved-card-drink';
        const drinkLabel = document.createElement('span');
        drinkLabel.textContent = 'DRINK';
        const drinkName = document.createElement('span');
        drinkName.textContent = item.drink;
        drink.append(drinkLabel, drinkName);
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'delete-saved';
        remove.textContent = '削除';
        remove.setAttribute('aria-label', `「${item.name || item.drink + 'のフラッグ'}」を削除`);
        remove.addEventListener('click', () => deleteSavedFlag(item.id));
        details.append(name, drink);
        copy.append(details, remove);
        card.append(imageWrap, copy);
        garland.appendChild(card);
    });
    savedGallery.appendChild(garland);
}

function deleteSavedFlag(id) {
    const previousFlags = savedFlags;
    savedFlags = savedFlags.filter(item => item.id !== id);
    try {
        localStorage.setItem(STORE_KEY, JSON.stringify(savedFlags));
    } catch (error) {
        savedFlags = previousFlags;
        status.textContent = '削除を保存できませんでした。もう一度お試しください。';
        return;
    }
    renderSavedFlags();
    status.textContent = '保存した旗を削除しました。';
}
