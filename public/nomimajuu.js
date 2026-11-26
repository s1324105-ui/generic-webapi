const drinks = [
    {
        id: 'coffee', name: 'コーヒー', note: 'ほろにが、ひと息', icon: '☕', pale: '#f2e9df',
        species: '炎猫ルゥ', nickname: 'ルゥ', element: 'FLAME', elementJa: 'ほのお', color: '#db8b56', light: '#f5c87a', dark: '#a85445',
        description: 'ほのおをまとう、ひだまり好きの子。\nきみのそばで勇気をくれるよ。', quote: '「いっしょに、ひと休み！」'
    },
    {
        id: 'tea', name: 'お茶', note: 'すっきり、やさしい', icon: '🍵', pale: '#e9efe2',
        species: '木もれび梟トト', nickname: 'トト', element: 'GROVE', elementJa: 'こもれび', color: '#8ca87a', light: '#c3d697', dark: '#58755c',
        description: '葉っぱの羽をもつ、物知りな子。\n森の小さな秘密を教えてくれるよ。', quote: '「森の風がきもちいいね」'
    },
    {
        id: 'soda', name: 'ソーダ', note: 'しゅわっと、爽快', icon: '🥤', pale: '#e7eff0',
        species: 'ぱちぱち竜ラムネ', nickname: 'ラムネ', element: 'SPARK', elementJa: 'かみなり', color: '#75a9ae', light: '#b1e2d9', dark: '#587ba0',
        description: 'しっぽから泡がはじける、元気な子。\nいっしょに遊ぶのが大好き。', quote: '「しゅわしゅわ冒険だ！」'
    },
    {
        id: 'milk', name: 'ミルク', note: 'まろやか、ほっとする', icon: '🥛', pale: '#f2efdf',
        species: '月羊ミル', nickname: 'ミル', element: 'MOON', elementJa: 'おつきさま', color: '#d6cda5', light: '#fff0be', dark: '#a9a07e',
        description: 'お月さまの光でふわふわ育つ子。\nそっと寄りそうのが得意だよ。', quote: '「ここで、いっしょにねよ？」'
    },
    {
        id: 'juice', name: 'フルーツジュース', note: 'あまずっぱい、元気', icon: '🍊', pale: '#f5e9dc',
        species: '柑橘狐ポン', nickname: 'ポン', element: 'CITRUS', elementJa: 'たいよう', color: '#e99b59', light: '#ffd782', dark: '#cb704f',
        description: 'しっぽに果実の香りをためた子。\n明るい気分をわけてくれるよ。', quote: '「きょうもいい日にしよう！」'
    }
];

const defaultState = {
    energy: 78,
    mood: 74,
    fullness: 62,
    bond: 12,
    xp: 0,
    level: 1,
    actions: 0,
    counts: { feed: 0, play: 0, train: 0, rest: 0 },
    recentActions: [],
    consecutiveFeeds: 0,
    consecutivePlayTrain: 0,
    dead: false,
    deadReason: '',
    createdAt: null,
    lastActionAt: null,
    lastTickAt: null,
    worldTimeMs: null
};

const DAY_DURATION_MS = 15 * 1000;
const IDLE_LIMIT_MS = 10 * 1000;
const WORLD_SPEED = 24 * 60 * 60 * 1000 / DAY_DURATION_MS;

let selectedDrink = null;
let generatedBeast = null;
let isGeneratingBeast = false;
let gameState = loadGame();
let toastTimer;

const drinkGrid = document.getElementById('drinkGrid');
const previewPanel = document.getElementById('previewPanel');
const meetButton = document.getElementById('meetButton');
const nameInput = document.getElementById('beastName');
const themeInput = document.getElementById('beastTheme');
const conditionsInput = document.getElementById('beastConditions');
const generationStatus = document.getElementById('generationStatus');

function loadGame() {
    try {
        const saved = JSON.parse(localStorage.getItem('nomimajuu-save'));
        if (saved && drinks.some(drink => drink.id === saved.type) && Number.isFinite(saved.level)) {
            const now = Date.now();
            const createdAt = Number.isFinite(saved.createdAt) ? saved.createdAt : now;
            const recentActions = Array.isArray(saved.recentActions) ? saved.recentActions.slice(-8) : [];
            const trailingPlayTrain = recentActions.slice().reverse().findIndex(action => action !== 'play' && action !== 'train');
            return {
                ...defaultState,
                ...saved,
                createdAt,
                // Give older saves a fresh inactivity window when this rule is introduced.
                lastActionAt: Number.isFinite(saved.lastActionAt) ? saved.lastActionAt : now,
                consecutiveFeeds: Number.isFinite(saved.consecutiveFeeds) ? Math.max(0, saved.consecutiveFeeds) : 0,
                consecutivePlayTrain: Number.isFinite(saved.consecutivePlayTrain)
                    ? Math.max(0, saved.consecutivePlayTrain)
                    : trailingPlayTrain === -1 ? recentActions.length : trailingPlayTrain,
                worldTimeMs: Number.isFinite(saved.worldTimeMs) ? saved.worldTimeMs : createdAt,
                lastTickAt: Number.isFinite(saved.lastTickAt) ? saved.lastTickAt : now,
                recentActions,
                counts: { ...defaultState.counts, ...saved.counts }
            };
        }
    } catch (_) {
        // Ignore a damaged or unavailable save and start a fresh journal.
    }
    return null;
}

function saveGame() {
    try {
        localStorage.setItem('nomimajuu-save', JSON.stringify(gameState));
    } catch (_) {
        // The game remains playable when browser storage is disabled.
    }
}

function renderDrinkOptions() {
    drinkGrid.innerHTML = drinks.map(drink => `
        <button class="drink-option" type="button" aria-pressed="false" data-drink="${drink.id}" style="--drink-pale:${drink.pale}">
            <span class="drink-icon" aria-hidden="true">${drink.icon}</span>
            <span class="drink-copy"><b>${drink.name}</b><small>${drink.note}</small></span>
        </button>
    `).join('');

    drinkGrid.addEventListener('click', event => {
        const option = event.target.closest('[data-drink]');
        if (!option) return;
        selectedDrink = drinks.find(drink => drink.id === option.dataset.drink);
        themeInput.value = selectedDrink.name;
        updateSelection();
    });

    drinkGrid.addEventListener('keydown', event => {
        if (!['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'].includes(event.key)) return;
        const options = [...drinkGrid.querySelectorAll('[data-drink]')];
        const current = options.indexOf(document.activeElement);
        const offset = ['ArrowRight', 'ArrowDown'].includes(event.key) ? 1 : -1;
        options[(current + offset + options.length) % options.length].focus();
        event.preventDefault();
    });
}

function updateSelection() {
    drinkGrid.querySelectorAll('[data-drink]').forEach(option => {
        const isSelected = option.dataset.drink === selectedDrink.id;
        option.classList.toggle('selected', isSelected);
        option.setAttribute('aria-pressed', String(isSelected));
    });

    generatedBeast = null;
    nameInput.value = '';
    document.getElementById('nameField').hidden = true;
    generationStatus.hidden = true;
    generationStatus.textContent = '';
    document.getElementById('previewEyebrow').textContent = `${selectedDrink.element} FAMILIAR`;
    document.getElementById('previewArt').innerHTML = creatureArt(selectedDrink);
    document.getElementById('previewTitle').textContent = selectedDrink.species;
    document.getElementById('previewDescription').innerHTML = selectedDrink.description.replace('\n', '<br>');
    document.getElementById('previewFootnote').textContent = `${selectedDrink.name}をテーマに、きみだけの相棒をつくるよ`;
    updateMeetButton();
}

function updateMeetButton() {
    const hasTheme = Boolean(themeInput.value.trim());
    meetButton.disabled = isGeneratingBeast || (!generatedBeast && !hasTheme);
    meetButton.firstChild.textContent = isGeneratingBeast
        ? '魔獣をつくっているよ… '
        : generatedBeast ? 'この子と友だちになる ' : hasTheme ? '魔獣をつくる ' : 'テーマを入力してね ';
}

function clearGeneratedBeast() {
    generatedBeast = null;
    nameInput.value = '';
    document.getElementById('nameField').hidden = true;
    generationStatus.hidden = true;
    generationStatus.textContent = '';
    if (selectedDrink) {
        document.getElementById('previewEyebrow').textContent = `${selectedDrink.element} FAMILIAR`;
        document.getElementById('previewArt').innerHTML = creatureArt(selectedDrink);
        document.getElementById('previewTitle').textContent = selectedDrink.species;
        document.getElementById('previewDescription').innerHTML = selectedDrink.description.replace('\n', '<br>');
        document.getElementById('previewFootnote').textContent = `${selectedDrink.name}をテーマに、きみだけの相棒をつくるよ`;
    } else {
        document.getElementById('previewEyebrow').textContent = 'A LITTLE MYSTERY';
        document.getElementById('previewArt').innerHTML = '<div class="orb"><span>?</span></div>';
        document.getElementById('previewTitle').textContent = 'まだ見ぬ相棒';
        document.getElementById('previewDescription').textContent = 'テーマを入力すると、\nきみだけの魔獣が現れるよ。';
        document.getElementById('previewFootnote').textContent = 'テーマと条件に合わせて魔獣をつくるよ';
    }
    updateMeetButton();
}

function showGeneratedBeast(beast) {
    const baseDrink = drinks.find(drink => drink.id === beast.type);
    document.getElementById('previewEyebrow').textContent = `${beast.element} FAMILIAR`;
    document.getElementById('previewArt').innerHTML = creatureArt({ ...baseDrink, ...beast });
    document.getElementById('previewTitle').textContent = beast.species;
    document.getElementById('previewDescription').textContent = beast.description;
    document.getElementById('nameField').hidden = false;
    nameInput.value = beast.nickname;
    document.getElementById('previewFootnote').textContent = 'きみのテーマから生まれた、世界にひとりの相棒だよ';
    updateMeetButton();
}

function creatureArt(drink) {
    return `<div class="creature-3d creature-${drink.id}" style="--creature-color:${drink.color};--creature-light:${drink.light};--creature-dark:${drink.dark}" aria-hidden="true">
        <div class="creature-tail"></div>
        <div class="creature-ear ear-left"></div><div class="creature-ear ear-right"></div>
        <div class="creature-body"><div class="creature-belly"></div>
            <div class="creature-face"><i class="creature-eye eye-left"></i><i class="creature-eye eye-right"></i>
                <i class="creature-cheek cheek-left"></i><i class="creature-cheek cheek-right"></i>
                <i class="creature-muzzle"><b></b></i>
            </div>
        </div>
        <div class="creature-crest"></div><div class="creature-shine"></div>
        <div class="creature-shadow"></div>
    </div>`;
}

async function generateBeast() {
    const theme = themeInput.value.trim();
    if (!theme || isGeneratingBeast) return;

    isGeneratingBeast = true;
    themeInput.disabled = true;
    conditionsInput.disabled = true;
    drinkGrid.querySelectorAll('button').forEach(button => { button.disabled = true; });
    generationStatus.hidden = false;
    generationStatus.textContent = 'テーマと条件から、相棒を考えているよ…';
    updateMeetButton();
    try {
        const response = await fetch('/api/nomimajuu', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ theme, conditions: conditionsInput.value.trim() })
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || '魔獣をつくれませんでした。');
        if (!result.beast || !drinks.some(drink => drink.id === result.beast.type)) {
            throw new Error('魔獣データの形式が正しくありません。もう一度試してね。');
        }
        generatedBeast = result.beast;
        generationStatus.hidden = true;
        generationStatus.textContent = '';
        showGeneratedBeast(generatedBeast);
    } catch (error) {
        generationStatus.textContent = error.message || '魔獣をつくれませんでした。もう一度試してね。';
    } finally {
        isGeneratingBeast = false;
        themeInput.disabled = false;
        conditionsInput.disabled = false;
        drinkGrid.querySelectorAll('button').forEach(button => { button.disabled = false; });
        updateMeetButton();
    }
}

function meetBeast() {
    if (!generatedBeast) {
        generateBeast();
        return;
    }
    const now = Date.now();
    gameState = {
        ...defaultState,
        type: generatedBeast.type,
        beast: generatedBeast,
        theme: themeInput.value.trim(),
        name: nameInput.value.trim().slice(0, 12) || generatedBeast.nickname,
        createdAt: now,
        lastActionAt: now,
        lastTickAt: now,
        worldTimeMs: now,
        counts: { ...defaultState.counts }
    };
    saveGame();
    showGame();
    showToast('出会いの魔法がひかった！ これからよろしくね。');
}

function showGame() {
    document.getElementById('welcomeScreen').hidden = true;
    document.getElementById('gameScreen').hidden = false;
    document.getElementById('switchBeast').hidden = false;
    advanceGameTime();
    saveGame();
    renderGame();
}

function showWelcome() {
    selectedDrink = null;
    generatedBeast = null;
    isGeneratingBeast = false;
    nameInput.value = '';
    themeInput.value = '';
    conditionsInput.value = '';
    document.getElementById('welcomeScreen').hidden = false;
    document.getElementById('gameScreen').hidden = true;
    document.getElementById('switchBeast').hidden = true;
    document.getElementById('previewEyebrow').textContent = 'A LITTLE MYSTERY';
    document.getElementById('previewArt').innerHTML = '<div class="orb"><span>?</span></div>';
    document.getElementById('previewTitle').textContent = 'まだ見ぬ相棒';
    document.getElementById('previewDescription').textContent = 'テーマを入力すると、\nきみだけの魔獣が現れるよ。';
    document.getElementById('nameField').hidden = true;
    document.getElementById('previewFootnote').textContent = 'テーマと条件に合わせて魔獣をつくるよ';
    generationStatus.hidden = true;
    generationStatus.textContent = '';
    updateMeetButton();
    drinkGrid.querySelectorAll('[data-drink]').forEach(option => {
        option.classList.remove('selected');
        option.setAttribute('aria-pressed', 'false');
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function renderGame() {
    const baseDrink = drinks.find(item => item.id === gameState.type);
    const drink = { ...baseDrink, ...(gameState.beast || {}) };
    document.getElementById('beastCard').classList.toggle('is-dead', gameState.dead);
    document.getElementById('beastElement').textContent = `${drink.element} · ${drink.elementJa}`;
    document.getElementById('gameArt').innerHTML = creatureArt(drink);
    document.getElementById('beastSpecies').textContent = drink.species;
    document.getElementById('beastNameDisplay').textContent = gameState.name;
    document.getElementById('levelLabel').textContent = `LV. ${gameState.level}`;
    document.getElementById('beastStage').textContent = gameState.level >= 5 ? 'おとな' : gameState.level >= 3 ? 'せいちょう中' : 'ちびっこ';
    document.getElementById('beastQuote').textContent = gameState.actions === 0 ? '「はじめまして！」' : drink.quote;
    document.getElementById('feedActionLabel').textContent = `${gameState.theme || baseDrink.name}の魔法`;

    const xpNeeded = 100;
    document.getElementById('xpLabel').textContent = `${gameState.xp} / ${xpNeeded}`;
    document.getElementById('xpFill').style.width = `${Math.min(100, gameState.xp / xpNeeded * 100)}%`;
    document.getElementById('bondLabel').textContent = `${gameState.bond}%`;
    document.getElementById('bondDots').innerHTML = Array.from({ length: 5 }, (_, index) => `<i class="${gameState.bond >= (index + 1) * 20 ? 'on' : ''}"></i>`).join('');

    renderStatuses();
    renderClock();
    document.getElementById('actionCount').textContent = gameState.actions;

    const memoryText = gameState.actions === 0
        ? 'はじめての一日。どんな相棒になっていくかな？'
        : `ごはん ${gameState.counts.feed}回 · あそび ${gameState.counts.play}回 · とっくん ${gameState.counts.train}回`;
    document.getElementById('memoryText').textContent = memoryText;

    document.querySelectorAll('[data-action="play"], [data-action="train"]').forEach(button => {
        const tired = gameState.energy < 10 || gameState.dead;
        button.disabled = tired;
        button.title = tired ? '元気がたりないみたい。ひるねしてね。' : '';
        button.style.opacity = tired ? '.52' : '';
        button.style.cursor = tired ? 'not-allowed' : '';
    });
    document.querySelectorAll('[data-action="feed"], [data-action="rest"]').forEach(button => {
        button.disabled = gameState.dead;
    });
    document.getElementById('deathScreen').hidden = !gameState.dead;
    const deathCopy = {
        idle: {
            title: '10秒間お世話がなく、溶けて消えちゃった…',
            message: '10秒間お世話がなくて、相棒は溶けて消えてしまいました。'
        },
        repeatedFeed: {
            title: 'ごはんが5回続いて、溶けて消えちゃった…',
            message: 'ごはんを5回続けて食べて、相棒は溶けて消えてしまいました。'
        },
        repeatedPlayTrain: {
            title: 'あそび・特訓が3回続いて、溶けて消えちゃった…',
            message: 'あそびや特訓を3回続けて、相棒は溶けて消えてしまいました。'
        }
    }[gameState.deadReason];
    document.getElementById('deathTitle').textContent = deathCopy?.title || 'お世話がうまくできず、消えてしまった…';
    document.getElementById('deathMessage').textContent = deathCopy?.message || '相棒は森の奥へ消えてしまいました。';
}

function renderStatuses() {
    if (!gameState) return;
    const consecutiveFeeds = Math.min(5, gameState.consecutiveFeeds || 0);
    const statuses = [
        { icon: '✦', name: 'げんき', value: gameState.energy, color: '#78a072', pale: '#e8efe3' },
        { icon: '☀', name: 'ごきげん', value: gameState.mood, color: '#d2a85c', pale: '#f4edda' },
        { icon: '♥', name: 'おなか', value: gameState.fullness, color: '#cf8d70', pale: '#f4e8e1' },
        { icon: '♨', name: '連続ごはん', value: consecutiveFeeds * 20, number: `${consecutiveFeeds}/5`, color: '#8290a4', pale: '#e9edf1' }
    ];
    document.getElementById('statusList').innerHTML = statuses.map(status => `
        <div class="status-row" style="--status-color:${status.color};--status-pale:${status.pale}">
            <span class="status-label"><i class="status-icon">${status.icon}</i>${status.name}</span>
            <span class="status-track"><i style="width:${status.value}%"></i></span>
            <span class="status-number">${status.number || Math.round(status.value)}</span>
        </div>
    `).join('');
    document.getElementById('moodBadge').textContent = gameState.mood >= 70
        ? 'ごきげん' : gameState.mood >= 35 ? 'ふつう' : 'ちょっぴりおつかれ';
    const remainingIdleSeconds = Math.max(0, Math.ceil((gameState.lastActionAt + IDLE_LIMIT_MS - Date.now()) / 1000));
    document.getElementById('memoryTitle').textContent = consecutiveFeeds > 0
        ? `同じごはん ${consecutiveFeeds}/5回`
        : `お世話まであと ${remainingIdleSeconds}秒`;
}

function renderClock() {
    if (!gameState) return;
    const worldTime = new Date(gameState.worldTimeMs || gameState.createdAt || Date.now());
    const day = Math.floor((worldTime.getTime() - (gameState.createdAt || worldTime.getTime())) / 86400000) + 1;
    const formatted = new Intl.DateTimeFormat('ja-JP', {
        month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false
    }).format(worldTime);
    document.getElementById('journalDay').textContent = `DAY ${String(day).padStart(2, '0')}`;
    document.getElementById('worldClock').textContent = formatted;
}

function clamp(value) { return Math.max(0, Math.min(100, value)); }

function advanceGameTime(now = Date.now()) {
    if (!gameState || gameState.dead) return false;
    const previousTick = Number.isFinite(gameState.lastTickAt) ? gameState.lastTickAt : now;
    const elapsedRealMs = Math.max(0, now - previousTick);
    const elapsedWorldMs = elapsedRealMs * WORLD_SPEED;
    gameState.lastTickAt = now;
    gameState.worldTimeMs = (Number.isFinite(gameState.worldTimeMs) ? gameState.worldTimeMs : now) + elapsedWorldMs;

    const elapsedDays = elapsedRealMs / DAY_DURATION_MS;
    if (elapsedDays > 0) {
        gameState.fullness = clamp(gameState.fullness - 12 * elapsedDays);
        gameState.energy = clamp(gameState.energy - 8 * elapsedDays);
        gameState.mood = clamp(gameState.mood - 8 * elapsedDays);
    }

    if (now - gameState.lastActionAt >= IDLE_LIMIT_MS) {
        gameState.dead = true;
        gameState.deadReason = 'idle';
    }
    return gameState.dead;
}

function takeAction(action) {
    if (!gameState || gameState.dead) return;
    if (advanceGameTime()) {
        saveGame();
        renderGame();
        showToast('10秒間お世話がなくて、相棒は溶けて消えちゃった…');
        return;
    }
    const baseDrink = drinks.find(item => item.id === gameState.type);
    const drink = { ...baseDrink, ...(gameState.beast || {}) };
    const theme = gameState.theme || baseDrink.name;
    const changes = {
        feed: { fullness: 29, energy: 5, mood: 5, bond: 3, xp: 8, message: `${theme}の魔法をうけとって、おなかいっぱい！` },
        play: { fullness: -8, energy: -16, mood: 19, bond: 9, xp: 14, message: '夢中で遊んだよ。ふたりの距離がちぢまった！' },
        train: { fullness: -12, energy: -22, mood: -4, bond: 2, xp: 25, message: 'がんばってとっくん！ 経験値がたくさんたまったよ。' },
        rest: { fullness: -4, energy: 30, mood: 8, bond: 1, xp: 5, message: 'すやすやおひるね。元気がもどってきたよ。' }
    };
    const change = changes[action];
    if (!change) return;
    if ((action === 'play' || action === 'train') && gameState.energy < 10) {
        showToast('ちょっぴりおつかれみたい。まずはひるねしよう。');
        return;
    }

    gameState.fullness = clamp(gameState.fullness + change.fullness);
    gameState.energy = clamp(gameState.energy + change.energy);
    gameState.mood = clamp(gameState.mood + change.mood);
    gameState.bond = clamp(gameState.bond + change.bond);
    gameState.xp += change.xp;
    gameState.actions += 1;
    gameState.counts[action] += 1;
    gameState.recentActions = [...(gameState.recentActions || []), action].slice(-8);
    gameState.lastActionAt = Date.now();
    gameState.consecutiveFeeds = action === 'feed' ? (gameState.consecutiveFeeds || 0) + 1 : 0;
    gameState.consecutivePlayTrain = action === 'play' || action === 'train'
        ? (gameState.consecutivePlayTrain || 0) + 1
        : 0;

    let message = change.message;
    while (gameState.xp >= 100) {
        gameState.xp -= 100;
        gameState.level += 1;
        if (gameState.level === 5) {
            message = `${drink.species}が大きく成長！ おとなの姿になったよ。`;
        } else {
            message = `${drink.species}がレベルアップ！ いっしょに成長中。`;
        }
    }

    if (gameState.consecutiveFeeds >= 5) {
        gameState.dead = true;
        gameState.deadReason = 'repeatedFeed';
    } else if (gameState.consecutivePlayTrain >= 3) {
        gameState.dead = true;
        gameState.deadReason = 'repeatedPlayTrain';
    }

    saveGame();
    renderGame();
    const deathMessages = {
        repeatedFeed: 'ごはんが5回続いて、相棒は溶けて消えちゃった…',
        repeatedPlayTrain: 'あそびや特訓が3回続いて、相棒は溶けて消えちゃった…'
    };
    showToast(gameState.dead ? deathMessages[gameState.deadReason] || '相棒は溶けて消えちゃった…' : message);
}

function showToast(message) {
    const toast = document.getElementById('toast');
    toast.textContent = message;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toast.textContent = ''; }, 3400);
}

renderDrinkOptions();
themeInput.addEventListener('input', () => {
    selectedDrink = null;
    drinkGrid.querySelectorAll('[data-drink]').forEach(option => {
        option.classList.remove('selected');
        option.setAttribute('aria-pressed', 'false');
    });
    clearGeneratedBeast();
});
conditionsInput.addEventListener('input', () => {
    if (generatedBeast) clearGeneratedBeast();
});
nameInput.addEventListener('input', updateMeetButton);
meetButton.addEventListener('click', meetBeast);
document.getElementById('switchBeast').addEventListener('click', showWelcome);
document.querySelector('.action-grid').addEventListener('click', event => {
    const button = event.target.closest('[data-action]');
    if (button && !button.disabled) takeAction(button.dataset.action);
});
document.getElementById('rebirthButton').addEventListener('click', showWelcome);

let lastSavedAt = Date.now();

function syncGameTime(forceSave = false) {
    if (!gameState || gameState.dead) return;
    const died = advanceGameTime();
    renderClock();
    renderStatuses();
    const now = Date.now();
    if (forceSave || now - lastSavedAt >= 15000 || died) {
        saveGame();
        lastSavedAt = now;
    }
    if (died) {
        renderGame();
        showToast(gameState.deadReason === 'idle'
            ? '10秒間お世話がなくて、相棒は溶けて消えちゃった…'
            : '相棒は溶けて消えちゃった…');
    }
}

// タブの切り替え、ページを閉じる操作、BFCacheからの復帰時にも経過時間を保存する。
document.addEventListener('visibilitychange', () => syncGameTime(true));
window.addEventListener('pagehide', () => syncGameTime(true));
window.addEventListener('pageshow', () => syncGameTime(true));

if (gameState) showGame();
window.setInterval(syncGameTime, 1000);
