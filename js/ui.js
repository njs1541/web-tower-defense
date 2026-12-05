const gameBoard = document.getElementById("game-board");
const roundDisplay = document.getElementById("round");
const hpDisplay = document.getElementById("hp");
const goldDisplay = document.getElementById("gold");
const monsterCountDisplay = document.getElementById("monster-count");
const towerPanel = document.querySelector("#info-panel div");

/**
 * [v0.53.7] 지휘관 썸네일 (워크플로 P2-2)
 * 작게 표시하는 곳(로비 목록, 소환 카드, 10+1 결과, 인게임 카드)은 assets/thumbs/<id>.webp(짧은 변 240px)를 쓴다.
 * 썸네일은 scratch/make_thumbs.mjs로 만든다. 없으면 onCharThumbError가 원화로 한 번 대체한다.
 */
function getCharacterThumbSrc(charBase) {
    return charBase && charBase.id ? `assets/thumbs/${charBase.id}.webp` : '';
}

/**
 * 썸네일 로드 실패 처리: 원화(data-full)로 한 번 바꾸고, 그것도 실패하면 finalAction을 따른다.
 * @param {HTMLImageElement} img
 * @param {'hide'|'emoji'|'none'} finalAction - emoji는 data-emoji 문자로 부모 내용을 바꾼다
 */
function onCharThumbError(img, finalAction) {
    if (img.dataset.full && !img.dataset.triedFull) {
        img.dataset.triedFull = '1';
        img.src = img.dataset.full;
        return;
    }
    img.onerror = null;
    if (finalAction === 'hide') img.style.display = 'none';
    else if (finalAction === 'emoji' && img.parentElement) img.parentElement.textContent = img.dataset.emoji || '👑';
}

/**
 * [v0.55.0] 지휘관 고유 효과 한 줄 HTML (로비 카드, 인게임 카드, 소환 결과 공용). 없으면 빈 문자열.
 */
function getSignatureHtmlLine(charId, style = '') {
    const sig = getCommanderSignature(charId);
    if (!sig) return '';
    return `<div class="signature-line" style="${style}" title="고유 효과: 관장 타워에 적용">${sig.icon} <strong>${sig.name}</strong>: ${sig.text}</div>`;
}

function render() {
    // [v0.53.8] 첫 판 튜토리얼 단계 진행 확인 (tutorial.js)
    updateTutorial();

    // 타워 건설 모드 여부 확인
    const isBuildMode = interactionMode === 'build' && selectedTower;

    for (const cell of board) {
        const dom = getDomCell(cell.x, cell.y);
        if (!dom) continue;

        dom.className = "cell";

        // 현재 셀에 배치된 강림 히어로 식별 (60FPS 모션 유지를 위한 스마트 DOM 보존)
        // (v0.41.0: 구형 대장 필드 유닛 분기 제거, 히어로 유닛만 렌더링)
        let activeUnitCharId = null;
        let activeUnitIsLeader = false; // 1번 슬롯(대장) 히어로일 경우 왕관 표시용
        let activeUnitFacing = 'right';
        let activeUnitAttacking = false;

        if (typeof deployedHeroes !== 'undefined') {
            for (const [hId, hData] of Object.entries(deployedHeroes)) {
                if (hData && hData.x === cell.x && hData.y === cell.y) {
                    activeUnitCharId = hId;
                    activeUnitIsLeader = (typeof USER_DATA !== 'undefined' && USER_DATA.characterDeck && USER_DATA.characterDeck[0] === hId);
                    activeUnitFacing = hData.facing || 'right';
                    activeUnitAttacking = (typeof hData.attackAnimUntil === 'number' && Date.now() < hData.attackAnimUntil);
                    break;
                }
            }
        }

        const existingModUnit = dom.querySelector(".modular-char-unit");
        if (!activeUnitCharId) {
            dom.innerText = ""; // 유닛이 없는 일반 타일은 내부 텍스트 초기화
        } else if (existingModUnit && existingModUnit.getAttribute("data-char-id") !== activeUnitCharId) {
            dom.innerText = ""; // 다른 지휘관으로 교체된 경우 초기화
        }

        // 시작점 및 골인점 마킹
        if (cell.isStart) {
            dom.classList.add("start-tile");
            dom.innerText = "🚩";
        } else if (cell.isGoal) {
            dom.classList.add("goal-tile");
            dom.innerText = "🏰";
        }

        // 경로 및 기반 상태
        if (cell.path && !cell.buildable && !cell.isStart && !cell.isGoal) {
            dom.classList.add("path");
        }

        // [v0.45.0] 장애물 지형 표시 (경로 위에 있어도 지형 색이 보이도록 path 이후 적용)
        if (cell.terrain) {
            dom.classList.add("obstacle", `obstacle-${cell.terrain}`);
            if (!dom.title) {
                const tInfo = (typeof OBSTACLE_TYPES !== 'undefined') ? OBSTACLE_TYPES[cell.terrain] : null;
                if (tInfo) dom.title = `${tInfo.emoji} ${tInfo.name}: ${tInfo.desc}`;
            }
        }
        if (cell.buildable) {
            dom.classList.add("buildable");
            // 타워 건설 모드일 때 대장/히어로가 없는 순수 빈 기반만 '설치 가능'으로 맥동 하이라이트
            if (isBuildMode && !cell.tower) {
                let occupiedByUnit = false;
                if (typeof deployedHeroes !== 'undefined') {
                    for (const h of Object.values(deployedHeroes)) {
                        if (h && h.x === cell.x && h.y === cell.y) {
                            occupiedByUnit = true;
                            break;
                        }
                    }
                }
                if (!occupiedByUnit) {
                    dom.classList.add("tower-placeable");
                }
            }
        }

        // 타워 설치 상태
        if (cell.tower) {
            dom.classList.add(cell.tower);
            const emblem = (typeof TOWER_EMBLEMS !== 'undefined' && TOWER_EMBLEMS[cell.tower]) ? TOWER_EMBLEMS[cell.tower] : "🏰";
            dom.innerText = emblem;
        }

        // v0.39.0 3x3 지휘 오라 필드 착색
        if (typeof deployedHeroes !== 'undefined') {
            for (const [hId, hData] of Object.entries(deployedHeroes)) {
                if (hData && Math.abs(cell.x - hData.x) <= 1 && Math.abs(cell.y - hData.y) <= 1) {
                    dom.classList.add("hero-aura-tile");
                    break;
                }
            }
        }

        // v0.40.0 모듈러 캐릭터(Rig & Parts) 필드 렌더링 (UR/U 강림 히어로)
        if (activeUnitCharId) {
            dom.classList.add("has-hero");

            const currentUnitEl = dom.querySelector(".modular-char-unit");
            if (currentUnitEl && currentUnitEl.getAttribute("data-char-id") === activeUnitCharId) {
                // 이미 렌더링된 모듈러 캐릭터가 있으면 애니메이션이 끊기지 않도록 방향/공격 상태만 업데이트
                currentUnitEl.classList.toggle("facing-left", activeUnitFacing === 'left');
                currentUnitEl.classList.toggle("facing-right", activeUnitFacing !== 'left');
                currentUnitEl.classList.toggle("is-attacking", !!activeUnitAttacking);
            } else if (typeof buildModularCharacterHtml === 'function') {
                dom.innerHTML = buildModularCharacterHtml(activeUnitCharId, {
                    mode: 'field',
                    facing: activeUnitFacing,
                    isLeader: activeUnitIsLeader,
                    isAttacking: activeUnitAttacking,
                    cellX: cell.x // 픽셀 히어로가 보드 가장자리에서 잘리지 않게 안쪽으로 미는 데 쓴다(v0.55.95)
                });
            }
        }

        // 히어로 유닛 강림/이동 모드 시 비어있는 기반(벽) 하이라이트 (다른 히어로 점유 타일 제외)
        if (typeof heroDeployingCharId !== 'undefined' && heroDeployingCharId && cell.buildable && !cell.tower && !cell.isStart && !cell.isGoal) {
            let occupied = false;
            if (typeof deployedHeroes !== 'undefined') {
                for (const [oId, h] of Object.entries(deployedHeroes)) {
                    if (h && h.x === cell.x && h.y === cell.y && oId !== heroDeployingCharId) {
                        occupied = true;
                        break;
                    }
                }
            }
            if (!occupied) {
                dom.classList.add("hero-targetable");
            }
        }

        if (selectedBoardTower && selectedBoardTower.x === cell.x && selectedBoardTower.y === cell.y) {
            dom.classList.add("selected-tower");
        }
    }

    // 오직 사용자가 직접 타워를 클릭하여 선택했을 때만 활성 사거리 표시
    if (selectedBoardTower && selectedBoardTower.tower && typeof highlightRange === 'function') {
        const stats = (typeof getGameTowerStats === 'function') ? getGameTowerStats(selectedBoardTower) : null;
        if (stats) {
            highlightRange(selectedBoardTower.x, selectedBoardTower.y, stats.range, "range-active");
        }
    }

    roundDisplay.innerText = round;
    hpDisplay.innerText = playerHP;
    goldDisplay.innerText = gold;

    const mpDisplay = document.getElementById("mp-count");
    if (mpDisplay) {
        mpDisplay.innerText = Math.floor(mp || 0);
    }
    const mpMaxDisplay = document.getElementById("mp-max");
    if (mpMaxDisplay) {
        mpMaxDisplay.innerText = maxMp || 100;
    }

    // 몬스터 수 표시 갱신
    const aliveCount = enemies.filter(e => e.alive).length;
    monsterCountDisplay.innerText = `${aliveCount} / ${totalEnemies}`;

    // 인게임 스펠 버튼 상태 갱신
    if (typeof renderInGameSpells === 'function') {
        renderInGameSpells();
    }
}

/**
 * [v0.44.0 New] 다음 웨이브 구성 예고 UI 갱신
 */
function updateWavePreviewUI() {
    const el = document.getElementById("wave-preview");
    if (!el) return;
    const plan = (typeof nextWavePlan !== 'undefined') ? nextWavePlan : null;
    if (!plan) {
        el.innerHTML = "-";
        return;
    }
    const isBoss = plan.round % 10 === 0;
    const hasFlying = plan.types.some(t => (ENEMY_TYPES[t] || {}).moveType === 'flying');
    const hasCrawler = plan.types.includes('crawler');
    const warnings = [];
    if (isBoss) warnings.push('<span style="color:#dc2626; font-weight:bold;">👑 보스전</span>');
    if (hasFlying) warnings.push('<span style="color:#7c3aed;">🦇 공중 주의 (근접/폭탄 타격 불가)</span>');
    if (hasCrawler) warnings.push('<span style="color:#ea580c;">🦂 기반 철거</span>');
    el.innerHTML = `<strong>${plan.round}R</strong> ${getWavePlanSummary(plan)}${warnings.length ? '<br>' + warnings.join(' · ') : ''}`;
}

/**
 * 배속 및 일시정지 버튼 UI 갱신
 */
function updateSpeedUI() {
    const btnPause = document.getElementById("btn-pause");
    const btnSpeed1 = document.getElementById("btn-speed-1");
    const btnSpeed2 = document.getElementById("btn-speed-2");

    // [v0.55.18] 픽셀 이펙트(.pixel-fx) 애니메이션 일시정지 연동
    document.body.classList.toggle("game-paused", !!isPaused);

    if (btnPause) {
        if (isPaused) {
            btnPause.classList.add("active");
            btnPause.innerText = "▶ 재개";
        } else {
            btnPause.classList.remove("active");
            btnPause.innerText = "⏸️ 일시정지";
        }
    }

    if (btnSpeed1) {
        btnSpeed1.classList.toggle("active", !isPaused && gameSpeed === 1);
    }
    if (btnSpeed2) {
        btnSpeed2.classList.toggle("active", !isPaused && gameSpeed === 2);
    }
}

// 스페이스바(일시정지 토글) 단축키
document.addEventListener("keydown", (e) => {
    // 인풋 태그 입력 중이거나 게임 화면이 아닐 때는 무시
    if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;
    const gameScreen = document.getElementById("game-screen");
    if (!gameScreen || gameScreen.style.display === "none") return;

    if (e.code === "Space") {
        e.preventDefault();
        togglePause();
    }
});

function updateButtonVisuals() {
    // 기반 건설 버튼 시각화 및 실시간 비용 표기
    const btnUnlock = document.getElementById("btn-unlock");
    if (btnUnlock) {
        const cost = (typeof getBaseBuildCost === 'function') ? getBaseBuildCost() : 1;
        const freeCount = (typeof freeBases !== 'undefined') ? freeBases : 0;
        btnUnlock.innerText = freeCount > 0
            ? `🏗️ 기반 건설 (무료 ${freeCount}개 남음)`
            : `🏗️ 기반 건설 (${cost} TP)`;
        btnUnlock.title = `기반(벽)을 건설합니다. 5개 건설할 때마다 비용이 1G 증가하며 환불할 수 없습니다. (현재 건설된 기반: ${builtBaseCount || 0}개)`;

        if (interactionMode === 'base' || interactionMode === 'unlock') {
            btnUnlock.classList.add("selected");
        } else {
            btnUnlock.classList.remove("selected");
        }
    }

    // 타워 버튼 시각화
    const container = document.getElementById("tower-controls");
    if (!container) return;

    const buttons = Array.from(container.getElementsByTagName("button"));
    buttons.forEach(btn => {
        const tId = btn.dataset.towerId;
        if (interactionMode === 'build' && tId && tId === selectedTower) {
            btn.classList.add("selected");
        } else {
            btn.classList.remove("selected");
        }
    });
}

function updateTowerButtons() {
    const container = document.getElementById("tower-controls");
    if (!container) return;

    container.innerHTML = ""; // 버튼 초기화

    // 출전 지휘관 카드들에 등록/관장된 타워 목록(라이선스) 조회 (v0.25.1 New)
    const authorizedTowers = (typeof getAuthorizedTowerTypes === 'function')
        ? getAuthorizedTowerTypes()
        : ['ranged'];

    if (authorizedTowers.length === 0) {
        container.innerHTML = `<div style="font-size: 11px; color: #ef4444; padding: 6px; text-align: center; border: 1px dashed #fca5a5; border-radius: 6px;">출전한 지휘관이 관장하는 타워가 없습니다.<br>(지휘관 덱을 편성해주세요)</div>`;
        return;
    }

    authorizedTowers.forEach(towerId => {
        const stats = TOWER_DATA[towerId];
        if (!stats) return;

        // v0.36.0 고정 타워 스톡 정보 조회
        const remaining = (commanderTowerRemaining && typeof commanderTowerRemaining[towerId] === 'number')
            ? commanderTowerRemaining[towerId]
            : 0;
        const total = (commanderTowerStocks && typeof commanderTowerStocks[towerId] === 'number')
            ? commanderTowerStocks[towerId]
            : 0;

        const isOutOfStock = remaining <= 0;

        const btn = document.createElement("button");
        btn.dataset.towerId = towerId; // 식별자
        btn.className = `btn-tower-select ${isOutOfStock ? 'out-of-stock' : ''}`;
        btn.style.display = "flex";
        btn.style.alignItems = "center";
        btn.style.justifyContent = "space-between";
        btn.style.width = "100%";
        btn.style.marginBottom = "4px";
        btn.style.opacity = isOutOfStock ? "0.55" : "1.0";
        if (isOutOfStock) {
            btn.style.filter = "grayscale(50%)";
        }

        // 속성 크리스탈 미니 뱃지 (v0.28.0 New)
        const shardThumb = stats.shardImage
            ? `<img src="${stats.shardImage}" style="width: 18px; height: 18px; border-radius: 4px; object-fit: cover; margin-right: 6px; border: 1px solid rgba(0,0,0,0.15);">`
            : '';

        // 스톡 뱃지 스타일
        const stockBadgeStyle = isOutOfStock
            ? "background: #ef4444; color: #fff; padding: 2px 6px; border-radius: 10px; font-weight: bold; font-size: 10px;"
            : "background: rgba(59, 130, 246, 0.2); color: #60a5fa; border: 1px solid rgba(59, 130, 246, 0.4); padding: 2px 6px; border-radius: 10px; font-weight: bold; font-size: 10px;";

        btn.innerHTML = `
            <span style="display: flex; align-items: center;">${shardThumb}<strong>${stats.name}</strong></span>
            <span class="tower-stock-pill" style="${stockBadgeStyle}" title="남은 설치 가능 수량 / 총 스톡">${remaining}/${total} 스톡</span>
        `;

        // 이벤트 바인딩
        btn.onclick = (e) => {
            e.stopPropagation(); // 상위 요소 클릭 방지
            if (isOutOfStock) {
                if (typeof showFloatingDamage === 'function') {
                    showFloatingDamage(10, 10, "⚠️ 설치 가능 스톡이 없습니다!", "#ef4444");
                }
                return;
            }
            selectTower(towerId);
        };

        container.appendChild(btn);
    });

    updateButtonVisuals();
    updateInGameCommandersBar();
}

/**
 * 인게임 출전 지휘관 상주 바 UI 갱신 (v0.28.0 New)
 */
function updateInGameCommandersBar() {
    const bar = document.getElementById("in-game-commanders-bar");
    if (!bar || typeof USER_DATA === 'undefined' || typeof CHARACTER_DATA === 'undefined') return;

    const deckIds = USER_DATA.characterDeck || [];
    if (deckIds.length === 0) {
        bar.innerHTML = `<div style="font-size: 11.5px; color: #94a3b8; text-align: center; padding: 16px 8px; border: 1px dashed #cbd5e1; border-radius: 8px;">출전 중인 지휘관이 없습니다.<br>(로비에서 덱을 편성해주세요)</div>`;
        return;
    }

    bar.innerHTML = "";

    // 1. 인게임 활성 시너지 요약 배너 (v0.34.0 New)
    const synergyData = (typeof calculateDeckSynergies === 'function') ? calculateDeckSynergies() : { activeSynergies: [] };
    const synBox = document.createElement("div");
    synBox.className = "ingame-synergies-summary-box";

    if (synergyData.activeSynergies && synergyData.activeSynergies.length > 0) {
        let synListHtml = "";
        synergyData.activeSynergies.forEach(syn => {
            synListHtml += `
                <div class="ingame-synergy-pill" style="background:${syn.bg}; border-color:${syn.border}; color:${syn.color};" title="${syn.title}: ${syn.desc}">
                    <span style="font-weight: 800;">${syn.name}</span>
                    <span style="font-size: 10px; opacity: 0.9;">${syn.title}</span>
                </div>
            `;
        });
        synBox.innerHTML = `
            <div class="ingame-synergy-title">✨ 덱 시너지 효과 (${synergyData.activeSynergies.length})</div>
            <div class="ingame-synergy-pills">${synListHtml}</div>
        `;
    } else {
        synBox.innerHTML = `
            <div class="ingame-synergy-title" style="color: #94a3b8; font-size: 11px;">✨ 덱 시너지 (동일 속성 2인 이상 시 발동)</div>
            <div style="font-size: 10.5px; color: #94a3b8; margin-top: 2px;">현재 활성화된 시너지 조합이 없습니다.</div>
        `;
    }
    bar.appendChild(synBox);

    // 2. 출전 지휘관 카드 렌더링
    deckIds.forEach((charId, idx) => {
        const charBase = CHARACTER_DATA[charId];
        if (!charBase) return;

        const isLeader = (idx === 0);
        const gradeInfo = CARD_GRADES[charBase.grade] || { name: charBase.grade, color: "#3b82f6", border: "#3b82f6" };
        const card = document.createElement("div");
        card.className = `ingame-commander-card ${isLeader ? 'is-leader' : ''} grade-${charBase.grade || 'C'}`;
        card.style.borderColor = isLeader ? "#f59e0b" : (gradeInfo.border || gradeInfo.color);

        // 관장 타워 요약 텍스트
        const capParts = [];
        if (charBase.levelCaps) {
            for (const [tType, capVal] of Object.entries(charBase.levelCaps)) {
                const tName = (typeof TOWER_DATA !== 'undefined' && TOWER_DATA[tType]) ? TOWER_DATA[tType].name.replace(" 타워", "") : tType;
                capParts.push(`${tName}+${capVal}강`);
            }
        }
        const capsText = capParts.length > 0 ? capParts.join(", ") : "기본";

        // 원소 & 역할군 태그 마크업 (v0.34.0 New)
        let tagsHtml = "";
        if (typeof SYNERGY_DATA !== 'undefined') {
            const elemInfo = charBase.element ? SYNERGY_DATA.elements[charBase.element] : null;
            const roleInfo = charBase.role ? SYNERGY_DATA.roles[charBase.role] : null;
            if (elemInfo) {
                tagsHtml += `<span class="ingame-tag-pill" style="background:${elemInfo.bg}; color:${elemInfo.color}; border:1px solid ${elemInfo.border};">${elemInfo.symbol}${elemInfo.name}</span>`;
            }
            if (roleInfo) {
                tagsHtml += `<span class="ingame-tag-pill" style="background:${roleInfo.bg}; color:${roleInfo.color}; border:1px solid ${roleInfo.border};">${roleInfo.symbol}${roleInfo.name}</span>`;
            }
        }

        // 대장(1번 슬롯) 오버클럭 보너스 마크업
        // (v0.41.0: C~SR 구형 대장 필드 강림 버튼 제거. 전장 강림은 UR/U 히어로 전용 컨트롤만 사용)
        let leaderBonusHtml = "";
        if (isLeader) {
            const leaderInfo = (typeof getLeaderCommanderInfo === 'function') ? getLeaderCommanderInfo() : null;
            if (leaderInfo && leaderInfo.bonusDesc) {
                leaderBonusHtml = `
                    <div class="ingame-leader-bonus-tag">
                        <span>${leaderInfo.bonusDesc}</span>
                    </div>
                `;
            }
        }

        // v0.39.0 UR/U 지휘관 전장 직접 강림 컨트롤 및 오라 마크업
        let heroControlHtml = "";
        if (charBase.grade === 'UR' || charBase.grade === 'U') {
            const auraSpec = (typeof getHeroAuraSpec === 'function') ? getHeroAuraSpec(charId) : null;
            const heroData = (typeof deployedHeroes !== 'undefined') ? deployedHeroes[charId] : null;
            const isSelecting = (typeof heroDeployingCharId !== 'undefined' && heroDeployingCharId === charId);

            let auraHtml = "";
            if (auraSpec) {
                auraHtml = `
                    <div class="ingame-hero-aura-tag" title="${auraSpec.name}: ${auraSpec.desc}">
                        <span>✨ 3x3 지휘 오라: ${auraSpec.desc}</span>
                    </div>
                `;
            }

            let actionBtnHtml = "";
            if (!heroData) {
                actionBtnHtml = `
                    <button class="btn-hero-card-action ${isSelecting ? 'active' : ''}" onclick="event.stopPropagation(); toggleHeroDeployMode('${charId}');">
                        ${isSelecting ? '⚡ 강림 타일 선택 중...' : '⚡ 전장 직접 강림'}
                    </button>
                `;
            } else if (heroData.cooldownSec > 0) {
                actionBtnHtml = `
                    <div class="ingame-hero-cooldown-notice">
                        ⏳ 전술 이동 쿨다운 (${heroData.cooldownSec}초)
                    </div>
                `;
            } else {
                actionBtnHtml = `
                    <button class="btn-hero-card-action relocate ${isSelecting ? 'active' : ''}" onclick="event.stopPropagation(); toggleHeroDeployMode('${charId}');">
                        ${isSelecting ? '🔄 이동 타일 선택 중...' : '🔄 전술 재배치 (15s)'}
                    </button>
                `;
            }

            heroControlHtml = `
                ${auraHtml}
                ${actionBtnHtml}
            `;
        }

        card.innerHTML = `
            <div class="ingame-card-header">
                <span class="ingame-card-role-badge ${isLeader ? 'leader' : ''}">
                    ${isLeader ? '👑 대장' : '⚔️ 지휘관'}
                </span>
                <span class="ingame-card-grade-badge" style="background:${gradeInfo.bg || '#eff6ff'}; color:${gradeInfo.color}; border:1px solid ${gradeInfo.border};">
                    ${gradeInfo.name} (${charBase.grade})
                </span>
            </div>

            <div class="ingame-card-body" onclick="interactWithCommanderInGame('${charId}')" title="클릭하여 지휘관 대사 감상">
                <div class="ingame-card-avatar-box">
                    <img src="${getCharacterThumbSrc(charBase)}" data-full="${charBase.image || ''}" alt="${charBase.name}" class="ingame-card-avatar" style="border-color:${isLeader ? '#f59e0b' : gradeInfo.color};" onerror="onCharThumbError(this, 'hide')">
                    ${isLeader ? '<span class="ingame-card-crown-float">👑</span>' : ''}
                </div>
                <div class="ingame-card-info">
                    <div class="ingame-card-name">${charBase.name}</div>
                    <div class="ingame-card-tags-line" style="display:flex; gap:4px; margin: 3px 0 4px 0;">
                        ${tagsHtml}
                    </div>
                    <div class="ingame-card-tower-spec">🛡️ 관장: <strong>${capsText}</strong></div>
                    ${getSignatureHtmlLine(charBase.id, 'font-size: 10px; color: #7c3aed; margin-top: 2px; line-height: 1.35;')}
                </div>
            </div>

            ${leaderBonusHtml}
            ${heroControlHtml}
        `;

        bar.appendChild(card);
    });
}

/**
 * 인게임 지휘관 카드 클릭 시 대사 플로팅 인터랙션
 */
function interactWithCommanderInGame(charId) {
    if (typeof CHARACTER_DATA === 'undefined') return;
    const charBase = CHARACTER_DATA[charId];
    if (!charBase) return;

    const quotes = charBase.quotes || [charBase.desc || "출격 준비 완료!"];
    const q = quotes[Math.floor(Math.random() * quotes.length)];
    const gradeInfo = (typeof CARD_GRADES !== 'undefined' && CARD_GRADES[charBase.grade]) ? CARD_GRADES[charBase.grade] : { color: "#f59e0b" };

    if (typeof showFloatingDamage === 'function') {
        showFloatingDamage(10, 10, `💬 ${charBase.name}: "${q}"`, gradeInfo.color || "#f59e0b");
    }
}

/**
 * ============================================================
 * v0.38.0 종합 전투 현황판(Battle Report) 모달 표시 및 렌더링
 * ============================================================
 */
function showBattleReport(isVictory = false) {
    const modal = document.getElementById("battle-report-modal");
    if (!modal) return;

    // 1. 승리 / 패배 배지
    const badge = document.getElementById("report-outcome-badge");
    if (badge) {
        badge.className = `report-badge ${isVictory ? 'victory' : 'defeat'}`;
        badge.innerText = isVictory ? "🏆 STAGE CLEAR (VICTORY)" : "💀 DEFENSE FAILED (DEFEAT)";
    }

    // 2. 종합 지표 (진행 라운드, 처치 수, 유효 데미지)
    const roundEl = document.getElementById("report-round-val");
    if (roundEl) roundEl.innerText = `${round} Round`;

    const killsEl = document.getElementById("report-kills-val");
    const totalKills = (typeof battleStats !== 'undefined') ? (battleStats.totalKills || 0) : 0;
    if (killsEl) killsEl.innerText = `${totalKills} 마리`;

    const dmgEl = document.getElementById("report-total-dmg-val");
    const totalDmg = (typeof battleStats !== 'undefined') ? Math.round(battleStats.totalDamage || 0) : 0;
    if (dmgEl) dmgEl.innerText = `${totalDmg.toLocaleString()} DMG`;

    // 3. MVP 지휘관 산출 (타워 관장 딜량 & 강림 지휘관 직접 요격 딜량 통합 비교)
    let mvpCharId = (typeof USER_DATA !== 'undefined' && USER_DATA.characterDeck) ? USER_DATA.characterDeck[0] : null;
    let mvpBase = (mvpCharId && typeof CHARACTER_DATA !== 'undefined') ? CHARACTER_DATA[mvpCharId] : null;
    let bestContributionDmg = -1;

    // 3-1. [v0.44.0] 지휘관별 총 기여 피해 = 관장 타워/스펠 기여(ownerTowerDamage) + 강림 직접 요격(commanders)
    if (typeof battleStats !== 'undefined') {
        const contribution = {};
        for (const [cId, d] of Object.entries(battleStats.ownerTowerDamage || {})) {
            contribution[cId] = (contribution[cId] || 0) + d;
        }
        for (const [cId, d] of Object.entries(battleStats.commanders || {})) {
            if (typeof d === 'number') contribution[cId] = (contribution[cId] || 0) + d;
        }
        for (const [cId, total] of Object.entries(contribution)) {
            if (total > bestContributionDmg && CHARACTER_DATA[cId]) {
                bestContributionDmg = total;
                mvpCharId = cId;
                mvpBase = CHARACTER_DATA[cId];
            }
        }
    }

    if (mvpBase) {
        const mvpImg = document.getElementById("report-mvp-img");
        if (mvpImg) {
            mvpImg.src = mvpBase.image || "assets/char_liana.jpg";
            mvpImg.style.display = "block";
        }
        const mvpName = document.getElementById("report-mvp-name");
        if (mvpName) mvpName.innerText = `${mvpBase.title || ''} ${mvpBase.name}`;

        const mvpQuote = document.getElementById("report-mvp-quote");
        if (mvpQuote) {
            const quotes = mvpBase.quotes || [mvpBase.desc];
            mvpQuote.innerText = `"${quotes[0]}"`;
        }
    }

    // 4. 타워 및 강림 지휘관 딜량 지분율 리스트 렌더링
    const towersList = document.getElementById("report-towers-list");
    if (towersList) {
        towersList.innerHTML = "";
        const towerStatsObj = (typeof battleStats !== 'undefined' && battleStats.towers) ? battleStats.towers : {};
        const cmdStatsObj = (typeof battleStats !== 'undefined' && battleStats.commanders) ? battleStats.commanders : {};

        const combinedEntries = [];
        for (const [tKey, d] of Object.entries(towerStatsObj)) {
            if (d && d.damage > 0) {
                const tInfo = (typeof TOWER_DATA !== 'undefined' && TOWER_DATA[tKey]) ? TOWER_DATA[tKey] : { name: tKey, color: "#3b82f6" };
                const emblem = (typeof TOWER_EMBLEMS !== 'undefined' && TOWER_EMBLEMS[tKey]) || '🏰';
                combinedEntries.push({
                    name: tInfo.name,
                    emblem: emblem,
                    color: tInfo.color || "#3b82f6",
                    damage: d.damage,
                    kills: d.kills || 0,
                    isHero: false
                });
            }
        }
        for (const [cId, cDmg] of Object.entries(cmdStatsObj)) {
            if (cDmg > 0) {
                const cInfo = (typeof CHARACTER_DATA !== 'undefined' && CHARACTER_DATA[cId]) ? CHARACTER_DATA[cId] : { name: cId, avatar: '⚡', grade: 'UR' };
                combinedEntries.push({
                    name: `${cInfo.name} (강림 요격)`,
                    emblem: cInfo.avatar || '⚡',
                    color: cInfo.grade === 'U' ? "#c084fc" : "#f43f5e",
                    damage: cDmg,
                    kills: null,
                    isHero: true
                });
            }
        }

        if (combinedEntries.length === 0) {
            towersList.innerHTML = `<div style="text-align: center; color: #94a3b8; font-size: 12px; padding: 10px;">전투에 참여한 타워 및 지휘관 기록이 없습니다.</div>`;
        } else {
            // 딜량 높은 순으로 정렬
            combinedEntries.sort((a, b) => b.damage - a.damage);

            combinedEntries.forEach(item => {
                const pct = totalDmg > 0 ? Math.round((item.damage / totalDmg) * 100) : 0;
                const killText = item.isHero ? `⚡ 결전 요격` : `<strong>${item.kills}</strong> Kills`;

                const row = document.createElement("div");
                row.className = "report-tower-row";
                row.innerHTML = `
                    <div class="report-tower-info">
                        <span style="font-size: 16px;">${item.emblem}</span>
                        <span style="color:${item.color}">${item.name}</span>
                    </div>
                    <div class="report-progress-bar-wrap">
                        <div class="report-progress-fill" style="width: ${pct}%; background: ${item.color};"></div>
                    </div>
                    <div class="report-tower-stats">
                        <strong>${Math.round(item.damage).toLocaleString()}</strong> DMG (${pct}%) / ${killText}
                    </div>
                `;
                towersList.appendChild(row);
            });
        }
    }

    // 5. 전술 피드백 한 줄 팁
    const tipEl = document.getElementById("report-tactical-tip");
    if (tipEl) {
        const wasted = (typeof battleStats !== 'undefined') ? Math.round(battleStats.wastedOverkillDamage || 0) : 0;
        if (wasted > 20) {
            tipEl.innerHTML = `💡 <strong>전술 피드백</strong>: 오버킬로 인해 <strong>${wasted} DMG</strong>의 딜 누수가 발생했습니다. 타워를 분산 배치해 화망을 넓혀보세요!`;
        } else if (!isVictory) {
            tipEl.innerHTML = `💡 <strong>전술 피드백</strong>: 몬스터가 90도 회전할 때 감속되므로, 킬존 사거리 안에 <strong>'U턴 코너'</strong>를 2개 이상 구축해보세요!`;
        } else {
            tipEl.innerHTML = `💡 <strong>전술 피드백</strong>: 완벽한 화망 구축이었습니다! 다음 챕터에서도 지휘관의 시너지와 코너 킬존을 활용해보세요.`;
        }
    }

    modal.classList.add("active");
}

/**
 * 전투 결과 현황판 닫기
 */
function closeBattleReport() {
    const modal = document.getElementById("battle-report-modal");
    if (modal) {
        modal.classList.remove("active");
    }
    location.reload();
}

/**
 * v0.55.95 전장 픽셀 히어로의 CSS 애니메이션을 지휘관마다 한 번 만든다.
 * 프레임마다 시간이 달라 steps()를 못 쓰므로, 누적 시간 비율로 키프레임을 찍고 step-end로 각 칸을 유지한다.
 * 대기: idle x idleLoops 다음 turn 한 번(반복). 공격: attack을 360ms(attackAnimUntil)에 맞춰 줄여 한 번.
 */
const PIXEL_HERO_ATTACK_MS = 360;
function ensurePixelHeroStyle(charId, spec) {
    const styleId = `pxh-style-${charId}`;
    if (document.getElementById(styleId)) return;
    const keyframes = (name, seq, totalMs) => {
        const sum = seq.reduce((s, f) => s + f[1], 0);
        let t = 0;
        const stops = seq.map(([frame, ms]) => {
            const stop = `${(t / sum * 100).toFixed(4)}% { background-position: ${-frame * spec.size}px 0; }`;
            t += ms;
            return stop;
        });
        stops.push(`100% { background-position: ${-seq[seq.length - 1][0] * spec.size}px 0; }`);
        return { css: `@keyframes ${name} { ${stops.join(' ')} }`, ms: totalMs || sum };
    };
    const idleSeq = [];
    for (let i = 0; i < (spec.idleLoops || 1); i++) idleSeq.push(...spec.idle);
    if (spec.turn) idleSeq.push(...spec.turn);
    const idle = keyframes(`pxh-${charId}-idle`, idleSeq);
    const attack = keyframes(`pxh-${charId}-attack`, spec.attack, PIXEL_HERO_ATTACK_MS);
    const style = document.createElement('style');
    style.id = styleId;
    style.textContent = `${idle.css}
${attack.css}
.px-${charId} { animation: pxh-${charId}-idle ${idle.ms}ms step-end infinite; }
.modular-char-unit.is-attacking .px-${charId} { animation: pxh-${charId}-attack ${attack.ms}ms step-end 1 forwards; }`;
    document.head.appendChild(style);
}

/**
 * ============================================================================
 * v0.40.0 100인+ 확장 대응 모듈러 캐릭터(Rig & Parts) 아바타 렌더러
 * - 인게임 전장(field) 및 로비 보좌관 쇼케이스(showcase) 공용
 * ============================================================================
 */
function buildModularCharacterHtml(charId, options = {}) {
    const cBase = (typeof CHARACTER_DATA !== 'undefined' && CHARACTER_DATA[charId]) ? CHARACTER_DATA[charId] : { name: '지휘관', grade: 'C' };
    const spec = (typeof getCharacterModularSpec === 'function') ? getCharacterModularSpec(charId) : {
        rigType: "standard", hairColor: "#fde047", eyeColor: "#2563eb",
        primaryColor: "#eff6ff", secondaryColor: "#f59e0b",
        backPart: "cape", headGear: "tiara", weaponType: "sword", weaponColor: "#f59e0b"
    };

    const mode = options.mode || 'field'; // 'field' | 'showcase'
    const facing = options.facing === 'left' ? 'facing-left' : 'facing-right';
    const isLeader = !!options.isLeader;
    const isAttacking = !!options.isAttacking;
    const grade = cBase.grade || 'C';

    // 1. 등 파츠(Back Part) SVG 조각 생성
    let backSvg = "";
    if (spec.backPart === "wings") {
        backSvg = `
            <g class="mod-wing-l">
                <path d="M18,22 C6,12 2,20 6,28 C9,33 15,30 19,27 Z" fill="#ffffff" stroke="${spec.secondaryColor}" stroke-width="1.2"/>
            </g>
            <g class="mod-wing-r">
                <path d="M22,22 C34,12 38,20 34,28 C31,33 25,30 21,27 Z" fill="#ffffff" stroke="${spec.secondaryColor}" stroke-width="1.2"/>
            </g>
        `;
    } else if (spec.backPart === "cosmic_ring") {
        backSvg = `
            <g class="mod-cosmic-ring">
                <circle cx="20" cy="21" r="14" fill="none" stroke="${spec.secondaryColor}" stroke-width="1.5" stroke-dasharray="4 3"/>
                <circle cx="20" cy="7" r="2.2" fill="#fde047"/>
                <circle cx="34" cy="21" r="1.8" fill="#38bdf8"/>
                <circle cx="6" cy="21" r="1.8" fill="#f43f5e"/>
            </g>
        `;
    } else if (spec.backPart === "cape") {
        backSvg = `
            <path class="mod-cape" d="M13,20 L8,35 L20,33 L32,35 L27,20 Z" fill="${spec.secondaryColor}" opacity="0.9"/>
        `;
    } else if (spec.backPart === "ribbon") {
        backSvg = `
            <g class="mod-ribbon">
                <path d="M15,23 L8,29 L12,33 L18,26 Z" fill="${spec.secondaryColor}"/>
                <path d="M25,23 L32,29 L28,33 L22,26 Z" fill="${spec.secondaryColor}"/>
            </g>
        `;
    }

    // 2. 헤드기어(HeadGear) SVG 조각 생성
    let headGearSvg = "";
    if (spec.headGear === "halo") {
        headGearSvg = `<ellipse class="mod-halo" cx="20" cy="4.5" rx="7.5" ry="2.2" fill="none" stroke="#fde047" stroke-width="1.8"/>`;
    } else if (spec.headGear === "witch_hat") {
        headGearSvg = `
            <path d="M9,11 Q20,8 31,11 L26,9 L21,2 L15,9 Z" fill="${spec.secondaryColor}" stroke="#1e1b4b" stroke-width="1"/>
        `;
    } else if (spec.headGear === "beret") {
        headGearSvg = `
            <ellipse cx="21" cy="8.5" rx="8" ry="3.2" fill="${spec.primaryColor}" stroke="${spec.secondaryColor}" stroke-width="1.2"/>
            <circle cx="20" cy="6.5" r="1.3" fill="#fde047"/>
        `;
    } else if (spec.headGear === "knight_crest") {
        headGearSvg = `
            <path d="M15,9 L20,4 L25,9 L23,10 L17,10 Z" fill="#fde047" stroke="#b45309" stroke-width="0.9"/>
        `;
    } else if (spec.headGear === "goggles") {
        headGearSvg = `
            <rect x="13" y="8" width="6" height="3.5" rx="1.5" fill="#38bdf8" stroke="#78350f" stroke-width="1"/>
            <rect x="21" y="8" width="6" height="3.5" rx="1.5" fill="#38bdf8" stroke="#78350f" stroke-width="1"/>
        `;
    } else if (spec.headGear === "tiara") {
        headGearSvg = `
            <path d="M15,9.5 L18,6.5 L20,8.5 L22,6.5 L25,9.5 Z" fill="#fde047"/>
        `;
    }

    // 3. 무기 파츠(Weapon Part) SVG 조각 생성
    let weaponSvg = "";
    if (spec.weaponType === "sword") {
        weaponSvg = `
            <g class="mod-weapon-group wtype-sword">
                <line x1="28" y1="26" x2="37" y2="11" stroke="#e2e8f0" stroke-width="2.6" stroke-linecap="round"/>
                <line x1="28" y1="26" x2="37" y2="11" stroke="${spec.weaponColor}" stroke-width="1.2" stroke-linecap="round"/>
                <line x1="25" y1="23" x2="31" y2="27" stroke="#fde047" stroke-width="2" stroke-linecap="round"/>
                <path class="mod-attack-fx" d="M30,8 Q42,18 31,31" fill="none" stroke="${spec.weaponColor}" stroke-width="2.2" stroke-linecap="round"/>
            </g>
        `;
    } else if (spec.weaponType === "bow") {
        weaponSvg = `
            <g class="mod-weapon-group wtype-bow">
                <path d="M29,13 Q37,22 29,31" fill="none" stroke="${spec.weaponColor}" stroke-width="2.2" stroke-linecap="round"/>
                <line x1="29" y1="13" x2="29" y2="31" stroke="#f8fafc" stroke-width="0.9"/>
                <line class="mod-attack-fx" x1="27" y1="22" x2="39" y2="22" stroke="#fde047" stroke-width="2" stroke-linecap="round"/>
            </g>
        `;
    } else if (spec.weaponType === "gun" || spec.weaponType === "cannon") {
        const strokeW = spec.weaponType === "cannon" ? 4.2 : 2.6;
        weaponSvg = `
            <g class="mod-weapon-group wtype-gun">
                <line x1="26" y1="24" x2="38" y2="21" stroke="#334155" stroke-width="${strokeW}" stroke-linecap="round"/>
                <line x1="27" y1="24" x2="36" y2="21.5" stroke="${spec.weaponColor}" stroke-width="1.3"/>
                <circle class="mod-attack-fx" cx="38.5" cy="20.5" r="3.5" fill="#fde047"/>
            </g>
        `;
    } else if (spec.weaponType === "orb") {
        weaponSvg = `
            <g class="mod-weapon-group wtype-orb">
                <circle cx="32" cy="19" r="4" fill="${spec.weaponColor}" stroke="#ffffff" stroke-width="1.2"/>
                <circle class="mod-attack-fx" cx="32" cy="19" r="7" fill="none" stroke="#fde047" stroke-width="1.8" stroke-dasharray="3 2"/>
            </g>
        `;
    } else {
        // staff 기본
        weaponSvg = `
            <g class="mod-weapon-group wtype-staff">
                <line x1="29" y1="33" x2="33" y2="11" stroke="#b45309" stroke-width="2.2" stroke-linecap="round"/>
                <circle cx="33.5" cy="10.5" r="3.2" fill="${spec.weaponColor}" stroke="#fde047" stroke-width="1.2"/>
                <circle class="mod-attack-fx" cx="33.5" cy="10.5" r="6.5" fill="none" stroke="${spec.weaponColor}" stroke-width="1.8"/>
            </g>
        `;
    }

    const titleText = mode === 'field'
        ? `${isLeader ? '👑 대장 ' : '⚡ '}${cBase.name} (클릭 시 이동 모드)`
        : `${cBase.name} 전투 아바타 (클릭 시 모션 시연)`;

    // [v0.55.95 시험] 전장 픽셀 히어로: PIXEL_HERO_SPRITES에 있으면 48px 도트 시트로 그린다.
    // 루트 클래스(modular-char-unit, facing-*, is-attacking)와 data-char-id는 기존과 같아서 DOM 보존·시선·공격 모션 코드가 그대로 동작한다.
    const pixelSpec = PIXEL_HERO_SPRITES[charId];
    if (pixelSpec && mode === 'field') {
        ensurePixelHeroStyle(charId, pixelSpec);
        // 스프라이트가 칸보다 넓어 맨 왼쪽·오른쪽 열에서는 보드(overflow: hidden)에 잘린다. 넘치는 만큼 안쪽으로 민다
        const overhang = Math.ceil((pixelSpec.size - 30) / 2);
        const edgeShift = options.cellX === 0 ? overhang : (options.cellX === boardSize - 1 ? -overhang : 0);
        return `
            <div class="modular-char-unit pixel-hero mode-${mode} grade-${grade} ${facing} ${isAttacking ? 'is-attacking' : ''}"
                 data-char-id="${charId}"
                 title="${titleText}"
                 style="--mod-primary:${spec.primaryColor}; --mod-secondary:${spec.secondaryColor}; --mod-weapon:${spec.weaponColor}; --px-edge-shift:${edgeShift}px;">
                <div class="mod-ground-aura"></div>
                ${isLeader ? '<span class="mod-leader-crown">👑</span>' : ''}
                <div class="px-sprite px-${charId}" style="background-image:url('${pixelSpec.sheet}'); width:${pixelSpec.size}px; height:${pixelSpec.size}px; background-size:${pixelSpec.size * pixelSpec.frames}px ${pixelSpec.size}px;"></div>
            </div>
        `;
    }

    // [v0.40.1 New] AI 생성 2.5~3등신 SD 스프라이트 & 분리 파츠 하이브리드 렌더링 (인간족 U등급 루미나 등)
    if (spec.modularParts && (spec.modularParts.baseBody || spec.modularParts.frontCore) && !spec.sdIdleSprite) {
        const mp = spec.modularParts;
        const useBase = !!mp.baseBody && (spec.useBaseBody !== false);
        const coreSrc = useBase ? mp.baseBody : (mp.frontCore || mp.baseBody);

        // 12. 날개/망토 (좌우 대칭 2장 모드 또는 단일 1장 모드)
        let wingsHtml = '';
        if (mp.wingsCape) {
            if (spec.mirrorWings) {
                wingsHtml = `
                    <div class="mod-part-layer part-wings-left"><img src="${mp.wingsCape}" class="wing-flip-img" alt="좌측 날개"></div>
                    <img src="${mp.wingsCape}" class="mod-part-layer part-wings-right" alt="우측 날개">
                `;
            } else {
                wingsHtml = `<img src="${mp.wingsCape}" class="mod-part-layer part-wings" alt="날개/망토">`;
            }
        }

        // 15. 속옷 / 11. 하의 / 10. 상의 / 05·08. 표정 / 09. 머리장식 (04.체형소체 위에 다층 레이어로 입힘)
        const underwearHtml   = (useBase && mp.underwear)   ? `<img src="${mp.underwear}" class="mod-part-layer part-underwear" alt="속옷">` : '';
        const bottomSkirtHtml = (useBase && mp.bottomSkirt) ? `<img src="${mp.bottomSkirt}" class="mod-part-layer part-bottom" alt="하의">` : '';
        const topDressHtml    = (useBase && mp.topDress)    ? `<img src="${mp.topDress}" class="mod-part-layer part-top" alt="상의">` : '';
        
        let exprCustomStyle = '';
        if (mp.exprScale || mp.exprOffsetY || mp.exprOffsetX || mp.exprClipRx) {
            const sc = mp.exprScale || 1.0;
            const ox = mp.exprOffsetX || '0%';
            const oy = mp.exprOffsetY || '0%';
            const rx = mp.exprClipRx || '44%';
            const ry = mp.exprClipRy || '40%';
            exprCustomStyle = `style="width: calc(31% * ${sc}); height: calc(25.5% * ${sc}); left: calc(34.5% + ${ox}); top: calc(11% + ${oy}); clip-path: ellipse(${rx} ${ry} at 50% 48%);"`;
        }
        const exprNeutralHtml = (useBase && mp.exprNeutral) ? `<img src="${mp.exprNeutral}" class="mod-part-layer part-expr expr-neutral" ${exprCustomStyle} alt="기본표정">` : '';
        const exprSeriousHtml = (useBase && mp.exprSerious) ? `<img src="${mp.exprSerious}" class="mod-part-layer part-expr expr-serious" ${exprCustomStyle} alt="공격표정">` : '';
        const haloHtml        = mp.headgear                 ? `<img src="${mp.headgear}" class="mod-part-layer part-halo" alt="헤일로/머리장식">` : '';

        // 13. 주무기 & 14. 보조무기
        const mainWHtml = mp.mainWeapon ? `<img src="${mp.mainWeapon}" class="mod-part-layer part-main-weapon" alt="주무기">` : '';
        const subWHtml  = (mp.subWeapon || mp.orb) ? `<img src="${mp.subWeapon || mp.orb}" class="mod-part-layer mod-sd-floating-orb" alt="보조무기/구체">` : '';

        return `
            <div class="modular-char-unit has-sd-sprite mode-${mode} grade-${grade} rig-${spec.rigType} ${facing} ${isAttacking ? 'is-attacking' : ''}"
                 data-char-id="${charId}"
                 title="${titleText}"
                 style="--mod-primary:${spec.primaryColor}; --mod-secondary:${spec.secondaryColor}; --mod-weapon:${spec.weaponColor};">
                <div class="mod-ground-aura"></div>
                ${isLeader ? '<span class="mod-leader-crown">👑</span>' : ''}
                <div class="mod-sd-sprite-wrap">
                    ${wingsHtml}
                    <div class="mod-body-sync-group">
                        <img src="${coreSrc}" class="mod-part-layer part-core" alt="${cBase.name} 체형소체">
                        ${underwearHtml}
                        ${bottomSkirtHtml}
                        ${topDressHtml}
                        ${exprNeutralHtml}
                        ${exprSeriousHtml}
                        ${haloHtml}
                    </div>
                    ${mainWHtml}
                    ${subWHtml}
                </div>
            </div>
        `;
    }
    if (spec.sdIdleSprite && spec.sdAttackSprite) {
        const orbPartHtml = (spec.modularParts && spec.modularParts.orb)
            ? `<img src="${spec.modularParts.orb}" class="mod-sd-floating-orb" alt="성간 구체">`
            : '';
        return `
            <div class="modular-char-unit has-sd-sprite mode-${mode} grade-${grade} rig-${spec.rigType} ${facing} ${isAttacking ? 'is-attacking' : ''}"
                 data-char-id="${charId}"
                 title="${titleText}"
                 style="--mod-primary:${spec.primaryColor}; --mod-secondary:${spec.secondaryColor}; --mod-weapon:${spec.weaponColor};">
                <div class="mod-ground-aura"></div>
                ${isLeader ? '<span class="mod-leader-crown">👑</span>' : ''}
                <div class="mod-sd-sprite-wrap">
                    <img src="${spec.sdIdleSprite}" class="mod-sd-img sd-idle" alt="${cBase.name} 대기">
                    <img src="${spec.sdAttackSprite}" class="mod-sd-img sd-attack" alt="${cBase.name} 공격">
                    ${orbPartHtml}
                </div>
            </div>
        `;
    }

    return `
        <div class="modular-char-unit mode-${mode} grade-${grade} rig-${spec.rigType} ${facing} ${isAttacking ? 'is-attacking' : ''}"
             data-char-id="${charId}"
             title="${titleText}"
             style="--mod-primary:${spec.primaryColor}; --mod-secondary:${spec.secondaryColor}; --mod-weapon:${spec.weaponColor};">
            <div class="mod-ground-aura"></div>
            ${isLeader ? '<span class="mod-leader-crown">👑</span>' : ''}
            <svg class="mod-char-svg" viewBox="0 0 40 40" xmlns="http://www.w3.org/2000/svg">
                <!-- 1. 등 파츠 (날개/망토/성간 링) -->
                ${backSvg}

                <!-- 2. 뒷머리 -->
                <g class="mod-upper-body">
                    <path d="M12,15 C10,22 11,29 14,31 L26,31 C29,29 30,22 28,15 Z" fill="${spec.hairColor}"/>

                    <!-- 3. 몸통 & 의상 (갑주/드레스) -->
                    <path d="M14,22 L11,34 L29,34 L26,22 Z" fill="${spec.primaryColor}" stroke="${spec.secondaryColor}" stroke-width="1.3" stroke-linejoin="round"/>
                    <path d="M17,22 L20,33 L23,22 Z" fill="${spec.secondaryColor}"/>
                    <!-- 다리/부츠 -->
                    <line x1="17" y1="34" x2="17" y2="38" stroke="#1e293b" stroke-width="2.4" stroke-linecap="round"/>
                    <line x1="23" y1="34" x2="23" y2="38" stroke="#1e293b" stroke-width="2.4" stroke-linecap="round"/>

                    <!-- 4. 얼굴 & 앞머리 & 눈동자 -->
                    <g class="mod-head-group">
                        <circle cx="20" cy="15.5" r="6.8" fill="#ffedd5" stroke="#fdba74" stroke-width="0.8"/>
                        <!-- 앞머리/옆머리 -->
                        <path d="M12.5,15 C12.5,9 27.5,9 27.5,15 C26,12 23,12.5 20,13.5 C17,12.5 14,12 12.5,15 Z" fill="${spec.hairColor}"/>
                        <!-- 눈동자 (우측 응시 기준, 좌측은 SVG 반전으로 처리) -->
                        <ellipse cx="18.2" cy="16.2" rx="1.2" ry="1.6" fill="${spec.eyeColor}"/>
                        <ellipse cx="22.8" cy="16.2" rx="1.2" ry="1.6" fill="${spec.eyeColor}"/>
                        <circle cx="18.5" cy="15.6" r="0.5" fill="#ffffff"/>
                        <circle cx="23.1" cy="15.6" r="0.5" fill="#ffffff"/>
                        <!-- 볼터치 -->
                        <ellipse cx="16.2" cy="17.8" rx="1.1" ry="0.6" fill="#fda4af" opacity="0.75"/>
                        <ellipse cx="24.2" cy="17.8" rx="1.1" ry="0.6" fill="#fda4af" opacity="0.75"/>
                        <!-- 헤드기어 -->
                        ${headGearSvg}
                    </g>

                    <!-- 5. 오른손 & 무기 파츠 -->
                    ${weaponSvg}
                </g>
            </svg>
        </div>
    `;
}

