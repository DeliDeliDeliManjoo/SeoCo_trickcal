(() => {
  const BOOTHS = window.BOOTHS_DATA || [];
  const STORAGE_KEY = "trickcal_seco_dec_v1";

  // 구역별 레이아웃 정의 (업로드된 배치도 기준)
  const ZONE_C_GROUPS = [
    ["CA"],
    ["CB", "CC"],
    ["CD", "CE"],
    ["CF", "CG"],
    ["CH", "CI"],
    ["CJ", "CK"],
    ["CL", "CM"],
    ["CN", "CO"],
    ["CP", "CQ"],
    ["CR", "CS"],
    ["CT", "CU"],
    ["CV", "CW"],
    ["CX"]
  ];

  const ZONE_B_GROUPS = [
    { rows: ["BM", "BL"], gapAfter: 18 },
    { rows: ["BK", "BJ"], gapAfter: 18 },
    { rows: ["BI", "BH"], gapAfter: 38 }, // 중앙 큰 통로
    { rows: ["BG", "BF"], gapAfter: 18 },
    { rows: ["BE", "BD"], gapAfter: 18 },
    { rows: ["BC", "BB"], gapAfter: 18 },
    { rows: ["BA"], gapAfter: 0 }
  ];

  // 상태 관리
  const state = {
    view: "C", // "C" | "B" | "list"
    search: "",
    filters: {
      hasGoods: false,
      fav: false,
      hideVisited: false
    },
    selectedId: null,
    user: loadUserState(),
    transform: { x: 0, y: 0, scale: 1 },
    mapSize: { width: 1000, height: 800 },
    boothPositions: {} // id -> { zone, cx, cy }
  };

  // DOM 요소
  const el = {
    searchInput: document.getElementById("searchInput"),
    clearSearchBtn: document.getElementById("clearSearchBtn"),
    tabBtns: document.querySelectorAll(".tab-btn"),
    filterChips: document.querySelectorAll(".chip"),
    countZoneC: document.getElementById("countZoneC"),
    countZoneB: document.getElementById("countZoneB"),
    countFiltered: document.getElementById("countFiltered"),
    visitedCount: document.getElementById("visitedCount"),
    favCount: document.getElementById("favCount"),
    mapSection: document.getElementById("mapSection"),
    listSection: document.getElementById("listSection"),
    boothListContainer: document.getElementById("boothListContainer"),
    mapViewport: document.getElementById("mapViewport"),
    mapCanvas: document.getElementById("mapCanvas"),
    boothMapSvg: document.getElementById("boothMapSvg"),
    zoomInBtn: document.getElementById("zoomInBtn"),
    zoomOutBtn: document.getElementById("zoomOutBtn"),
    zoomResetBtn: document.getElementById("zoomResetBtn"),
    zoomLabel: document.getElementById("zoomLabel"),
    detailPanel: document.getElementById("detailPanel"),
    detailZoneBadge: document.getElementById("detailZoneBadge"),
    detailCode: document.getElementById("detailCode"),
    detailName: document.getElementById("detailName"),
    detailBoothNameText: document.getElementById("detailBoothNameText"),
    detailArtist: document.getElementById("detailArtist"),
    detailSns: document.getElementById("detailSns"),
    quickSearchRow: document.getElementById("quickSearchRow"),
    detailGoodsList: document.getElementById("detailGoodsList"),
    toggleEditBtn: document.getElementById("toggleEditBtn"),
    editFormBlock: document.getElementById("editFormBlock"),
    editArtistInput: document.getElementById("editArtistInput"),
    editSnsInput: document.getElementById("editSnsInput"),
    editGoodsInput: document.getElementById("editGoodsInput"),
    saveEditBtn: document.getElementById("saveEditBtn"),
    editSavedMsg: document.getElementById("editSavedMsg"),
    detailMemoInput: document.getElementById("detailMemoInput"),
    saveMemoBtn: document.getElementById("saveMemoBtn"),
    memoSavedMsg: document.getElementById("memoSavedMsg"),
    toggleFavBtn: document.getElementById("toggleFavBtn"),
    toggleVisitedBtn: document.getElementById("toggleVisitedBtn"),
    focusMapBtn: document.getElementById("focusMapBtn"),
    closeDetailBtn: document.getElementById("closeDetailBtn")
  };

  function loadUserState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          favorites: parsed.favorites || {},
          visited: parsed.visited || {},
          memos: parsed.memos || {},
          customInfo: parsed.customInfo || {}
        };
      }
    } catch (_) {}
    return { favorites: {}, visited: {}, memos: {}, customInfo: {} };
  }

  function getBoothInfo(booth) {
    const custom = state.user.customInfo[booth.id] || {};
    return {
      ...booth,
      artist: custom.artist !== undefined ? custom.artist : (booth.artist || ""),
      sns: custom.sns !== undefined ? custom.sns : (booth.sns || ""),
      goods: Array.isArray(custom.goods) ? custom.goods : (booth.goods || [])
    };
  }

  function saveUserState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.user));
    } catch (_) {}
  }

  // 필터링 로직
  function matchesFilter(booth) {
    const info = getBoothInfo(booth);
    const q = state.search.trim().toLowerCase();
    if (q) {
      const inCode = info.displayCode.toLowerCase().includes(q) || info.id.toLowerCase().includes(q);
      const inName = info.name.toLowerCase().includes(q);
      const inArtist = info.artist.toLowerCase().includes(q);
      const inGoods = info.goods.some((g) => g.toLowerCase().includes(q));
      const inMemo = (state.user.memos[info.id] || "").toLowerCase().includes(q);
      if (!inCode && !inName && !inArtist && !inGoods && !inMemo) return false;
    }
    if (state.filters.hasGoods && info.goods.length === 0) return false;
    if (state.filters.fav && !state.user.favorites[info.id]) return false;
    if (state.filters.hideVisited && state.user.visited[info.id]) return false;
    return true;
  }

  function getFilteredBooths() {
    return BOOTHS.filter(matchesFilter);
  }

  // 상단 통계 업데이트
  function updateStats() {
    const visitedTotal = BOOTHS.filter((b) => state.user.visited[b.id]).length;
    el.visitedCount.textContent = `${visitedTotal} / ${BOOTHS.length}`;

    const favTotal = BOOTHS.filter((b) => state.user.favorites[b.id]).length;
    el.favCount.textContent = `${favTotal}`;

    const filtered = getFilteredBooths();
    el.countZoneC.textContent = filtered.filter((b) => b.zone === "C").length;
    el.countZoneB.textContent = filtered.filter((b) => b.zone === "B").length;
    el.countFiltered.textContent = filtered.length;
  }

  // ================= SVG 지도 렌더링 =================
  function createSvgEl(tag, attrs = {}) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(attrs)) {
      node.setAttribute(k, v);
    }
    return node;
  }

  function renderMap() {
    const zone = state.view === "B" ? "B" : "C";
    const svg = el.boothMapSvg;
    svg.innerHTML = "";
    state.boothPositions = {};

    const filteredSet = new Set(getFilteredBooths().map((b) => b.id));

    if (zone === "C") {
      renderZoneC(svg, filteredSet);
    } else {
      renderZoneB(svg, filteredSet);
    }
  }

  function renderZoneC(svg, filteredSet) {
    const cellW = 24;
    const cellH = 14;
    const pairGap = 5;
    const aisleGap = 20;
    const padX = 28;
    const padTop = 24;
    const padBottom = 42;
    const maxNum = 48;

    // 각 열의 X 좌표 계산
    const colX = {};
    let curX = padX;
    ZONE_C_GROUPS.forEach((group, gIdx) => {
      group.forEach((colName, cIdx) => {
        colX[colName] = curX;
        curX += cellW;
        if (cIdx < group.length - 1) curX += pairGap;
      });
      if (gIdx < ZONE_C_GROUPS.length - 1) curX += aisleGap;
    });

    const totalW = curX + padX + 54; // 본부석 공간 여유
    const totalH = padTop + maxNum * cellH + padBottom;
    state.mapSize = { width: totalW, height: totalH };
    svg.setAttribute("width", totalW);
    svg.setAttribute("height", totalH);
    svg.setAttribute("viewBox", `0 0 ${totalW} ${totalH}`);

    // 배경 워터마크
    const title = createSvgEl("text", {
      x: totalW / 2 - 20,
      y: totalH / 2,
      "text-anchor": "middle",
      class: "svg-zone-title"
    });
    title.textContent = "청년부스 (C구역)";
    svg.appendChild(title);

    // 기본 격자 부스 그리기 (1~48)
    const bgLayer = createSvgEl("g");
    Object.entries(colX).forEach(([colName, x]) => {
      for (let num = 1; num <= maxNum; num++) {
        const y = padTop + (maxNum - num) * cellH;
        bgLayer.appendChild(
          createSvgEl("rect", {
            x,
            y,
            width: cellW - 1.5,
            height: cellH - 1.5,
            rx: 1.5,
            class: "svg-bg-cell"
          })
        );
      }
      // 하단 열 라벨
      const label = createSvgEl("text", {
        x: x + (cellW - 1.5) / 2,
        y: padTop + maxNum * cellH + 16,
        "text-anchor": "middle",
        class: "svg-line-label"
      });
      label.textContent = colName;
      bgLayer.appendChild(label);
    });

    // 우측 하단 본부석 표시
    const hqX = curX + 8;
    const hqY = padTop + (maxNum - 6) * cellH;
    bgLayer.appendChild(
      createSvgEl("rect", {
        x: hqX,
        y: hqY,
        width: 34,
        height: 6 * cellH,
        class: "svg-hq-box"
      })
    );
    const hqText = createSvgEl("text", {
      x: hqX + 17,
      y: hqY + 3 * cellH,
      class: "svg-hq-text"
    });
    hqText.textContent = "본부석";
    bgLayer.appendChild(hqText);
    svg.appendChild(bgLayer);

    // 트릭컬 부스 오버레이
    const boothLayer = createSvgEl("g");
    BOOTHS.filter((b) => b.zone === "C").forEach((booth) => {
      const x = colX[booth.line];
      if (x === undefined) return;
      const minNum = Math.min(...booth.numbers);
      const maxBoothNum = Math.max(...booth.numbers);
      const yTop = padTop + (maxNum - maxBoothNum) * cellH;
      const h = (maxBoothNum - minNum + 1) * cellH - 1.5;
      const w = cellW - 1.5;

      state.boothPositions[booth.id] = {
        zone: "C",
        cx: x + w / 2,
        cy: yTop + h / 2
      };

      const g = buildBoothSvgGroup(booth, x, yTop, w, h, filteredSet.has(booth.id));
      boothLayer.appendChild(g);
    });
    svg.appendChild(boothLayer);
  }

  function renderZoneB(svg, filteredSet) {
    const cellW = 14;
    const cellH = 22;
    const pairGap = 4;
    const padLeft = 44;
    const padRight = 24;
    const padTop = 24;
    const padBottom = 28;
    const maxNum = 96;

    // 각 행의 Y 좌표 계산
    const rowY = {};
    let curY = padTop;
    ZONE_B_GROUPS.forEach((group) => {
      group.rows.forEach((rowName, rIdx) => {
        rowY[rowName] = curY;
        curY += cellH;
        if (rIdx < group.rows.length - 1) curY += pairGap;
      });
      curY += group.gapAfter;
    });

    const totalW = padLeft + maxNum * cellW + padRight;
    const totalH = curY + padBottom;
    state.mapSize = { width: totalW, height: totalH };
    svg.setAttribute("width", totalW);
    svg.setAttribute("height", totalH);
    svg.setAttribute("viewBox", `0 0 ${totalW} ${totalH}`);

    // 배경 워터마크
    const title = createSvgEl("text", {
      x: totalW / 2,
      y: totalH / 2,
      "text-anchor": "middle",
      class: "svg-zone-title"
    });
    title.textContent = "지류부스 (B구역)";
    svg.appendChild(title);

    // 기본 격자 부스 그리기 (1~96)
    const bgLayer = createSvgEl("g");
    Object.entries(rowY).forEach(([rowName, y]) => {
      for (let num = 1; num <= maxNum; num++) {
        const x = padLeft + (num - 1) * cellW;
        bgLayer.appendChild(
          createSvgEl("rect", {
            x,
            y,
            width: cellW - 1.5,
            height: cellH - 1.5,
            rx: 1.5,
            class: "svg-bg-cell"
          })
        );
      }
      // 좌측 행 라벨
      const label = createSvgEl("text", {
        x: padLeft - 10,
        y: y + (cellH - 1.5) / 2 + 4,
        "text-anchor": "end",
        class: "svg-line-label"
      });
      label.textContent = rowName;
      bgLayer.appendChild(label);
    });
    svg.appendChild(bgLayer);

    // 트릭컬 부스 오버레이
    const boothLayer = createSvgEl("g");
    BOOTHS.filter((b) => b.zone === "B").forEach((booth) => {
      const y = rowY[booth.line];
      if (y === undefined) return;
      const minNum = Math.min(...booth.numbers);
      const maxBoothNum = Math.max(...booth.numbers);
      const xLeft = padLeft + (minNum - 1) * cellW;
      const w = (maxBoothNum - minNum + 1) * cellW - 1.5;
      const h = cellH - 1.5;

      state.boothPositions[booth.id] = {
        zone: "B",
        cx: xLeft + w / 2,
        cy: y + h / 2
      };

      const g = buildBoothSvgGroup(booth, xLeft, y, w, h, filteredSet.has(booth.id));
      boothLayer.appendChild(g);
    });
    svg.appendChild(boothLayer);
  }

  function buildBoothSvgGroup(booth, x, y, w, h, isVisible) {
    const info = getBoothInfo(booth);
    const classes = ["booth-group"];
    if (info.goods.length > 0) classes.push("has-goods");
    if (state.user.favorites[booth.id]) classes.push("is-fav");
    if (state.user.visited[booth.id]) classes.push("is-visited");
    if (state.selectedId === booth.id) classes.push("is-selected");
    if (!isVisible) classes.push("is-dimmed");

    const g = createSvgEl("g", {
      class: classes.join(" "),
      "data-booth-id": booth.id
    });

    const rect = createSvgEl("rect", {
      x,
      y,
      width: w,
      height: h,
      class: "booth-rect"
    });
    g.appendChild(rect);

    const shortLabel =
      booth.numbers.length > 1
        ? `${booth.numbers[0]}-${booth.numbers[booth.numbers.length - 1]}`
        : `${booth.numbers[0]}`;

    const text = createSvgEl("text", {
      x: x + w / 2,
      y: y + h / 2,
      class: "booth-label"
    });
    text.textContent = shortLabel;
    g.appendChild(text);

    g.addEventListener("click", (e) => {
      e.stopPropagation();
      selectBooth(booth.id);
    });

    return g;
  }

  // ================= 목록 뷰 렌더링 =================
  function renderList() {
    const filtered = getFilteredBooths();
    const container = el.boothListContainer;
    container.innerHTML = "";

    if (filtered.length === 0) {
      container.innerHTML = `<div class="empty-goods">조건에 맞는 부스가 없습니다.</div>`;
      return;
    }

    filtered.forEach((booth) => {
      const info = getBoothInfo(booth);
      const card = document.createElement("div");
      card.className = "booth-card" + (state.user.visited[info.id] ? " is-visited" : "");
      const favIcon = state.user.favorites[info.id] ? "★" : "";
      const visIcon = state.user.visited[info.id] ? "✔" : "";

      const artistLine = info.artist ? `<div style="font-size:12px;color:var(--text-muted);font-weight:600;">작가: ${escapeHtml(info.artist)}</div>` : "";
      const goodsHtml =
        info.goods.length > 0
          ? info.goods
              .map((g) => `<span class="goods-pill">${escapeHtml(g)}</span>`)
              .join("")
          : `<span style="color: var(--text-muted)">굿즈 정보 미등록</span>`;

      card.innerHTML = `
        <div class="booth-card-top">
          <div class="card-badges">
            <span class="zone-badge">${info.zone}구역</span>
            <span class="code-badge">${escapeHtml(info.displayCode)}</span>
          </div>
          <div class="card-status-icons">${favIcon} ${visIcon}</div>
        </div>
        <h3 class="booth-card-name">${escapeHtml(info.name)}</h3>
        ${artistLine}
        <div class="booth-card-goods">${goodsHtml}</div>
      `;

      card.addEventListener("click", () => selectBooth(info.id));
      container.appendChild(card);
    });
  }

  // ================= 상세 패널 =================
  function selectBooth(boothId) {
    state.selectedId = boothId;
    const rawBooth = BOOTHS.find((b) => b.id === boothId);
    if (!rawBooth) return;
    const booth = getBoothInfo(rawBooth);

    el.detailZoneBadge.textContent = booth.zone === "C" ? "청년부스 (C)" : "지류부스 (B)";
    el.detailCode.textContent = booth.displayCode;
    el.detailName.textContent = booth.name;
    el.detailBoothNameText.textContent = booth.name;

    // 작가 이름
    if (booth.artist) {
      el.detailArtist.textContent = booth.artist;
      el.detailArtist.classList.remove("is-empty");
    } else {
      el.detailArtist.textContent = "미등록 (직접 입력 가능)";
      el.detailArtist.classList.add("is-empty");
    }

    // 작가 SNS 주소
    el.detailSns.innerHTML = "";
    if (booth.sns) {
      el.detailSns.classList.remove("is-empty");
      const a = document.createElement("a");
      a.href = booth.sns.startsWith("http") ? booth.sns : `https://${booth.sns}`;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.className = "sns-link";
      a.textContent = booth.sns;
      el.detailSns.appendChild(a);
    } else {
      el.detailSns.textContent = "미등록";
      el.detailSns.classList.add("is-empty");
    }

    // 빠른 검색 링크 (X / 구글)
    const xQuery = encodeURIComponent(`${booth.name} 서코 OR 트릭컬`);
    const gQuery = encodeURIComponent(`"${booth.name}" 트릭컬 서코`);
    el.quickSearchRow.innerHTML = `
      <a class="quick-search-link" href="https://x.com/search?q=${xQuery}&f=live" target="_blank" rel="noopener noreferrer">X(트위터)에서 인포 찾기 ↗</a>
      <a class="quick-search-link" href="https://www.google.com/search?q=${gQuery}" target="_blank" rel="noopener noreferrer">구글 검색 ↗</a>
    `;

    // 버튼 상태
    const isFav = !!state.user.favorites[booth.id];
    const isVis = !!state.user.visited[booth.id];
    el.toggleFavBtn.classList.toggle("active", isFav);
    el.toggleFavBtn.textContent = isFav ? "★ 찜함" : "☆ 찜하기";
    el.toggleVisitedBtn.classList.toggle("active", isVis);
    el.toggleVisitedBtn.textContent = isVis ? "✔ 방문 완료" : "✔ 방문 체크";

    // 파는 굿즈 목록
    el.detailGoodsList.innerHTML = "";
    if (booth.goods.length === 0) {
      el.detailGoodsList.innerHTML = `<li class="empty-goods">아직 굿즈 정보가 등록되지 않았습니다. '정보 수정'을 눌러 직접 입력할 수 있습니다.</li>`;
    } else {
      booth.goods.forEach((g) => {
        const li = document.createElement("li");
        li.className = "goods-item";
        li.innerHTML = `<span class="goods-item-name">${escapeHtml(g)}</span>`;
        el.detailGoodsList.appendChild(li);
      });
    }

    // 수정 폼 채우기 (기본 닫힘)
    el.editFormBlock.classList.add("hidden");
    el.editArtistInput.value = booth.artist;
    el.editSnsInput.value = booth.sns;
    el.editGoodsInput.value = booth.goods.join(", ");
    el.editSavedMsg.textContent = "";

    // 메모
    el.detailMemoInput.value = state.user.memos[booth.id] || "";
    el.memoSavedMsg.textContent = "";

    el.detailPanel.classList.remove("hidden");
    if (state.view !== "list") {
      renderMap();
    }
  }

  function closeDetail() {
    state.selectedId = null;
    el.detailPanel.classList.add("hidden");
    if (state.view !== "list") {
      renderMap();
    }
  }

  // ================= 줌 & 팬 컨트롤 =================
  function applyTransform() {
    const { x, y, scale } = state.transform;
    el.mapCanvas.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
    el.zoomLabel.textContent = `${Math.round(scale * 100)}%`;
  }

  function fitMapToViewport() {
    const vw = el.mapViewport.clientWidth;
    const vh = el.mapViewport.clientHeight;
    if (!vw || !vh) return;
    const { width, height } = state.mapSize;
    const scale = Math.min(vw / width, vh / height) * 0.94;
    const clampedScale = Math.max(0.35, Math.min(scale, 2.5));
    state.transform = {
      scale: clampedScale,
      x: (vw - width * clampedScale) / 2,
      y: (vh - height * clampedScale) / 2
    };
    applyTransform();
  }

  function focusBoothOnMap(boothId) {
    const booth = BOOTHS.find((b) => b.id === boothId);
    if (!booth) return;

    if (state.view !== booth.zone) {
      switchView(booth.zone, false);
    }

    const pos = state.boothPositions[boothId];
    if (!pos) return;
    const vw = el.mapViewport.clientWidth;
    const vh = el.mapViewport.clientHeight;
    const targetScale = booth.zone === "B" ? 1.85 : 1.7;
    state.transform = {
      scale: targetScale,
      x: vw / 2 - pos.cx * targetScale,
      y: vh / 2 - pos.cy * targetScale
    };
    applyTransform();
  }

  function zoomAt(factor, clientX, clientY) {
    const rect = el.mapViewport.getBoundingClientRect();
    const px = (clientX ?? rect.left + rect.width / 2) - rect.left;
    const py = (clientY ?? rect.top + rect.height / 2) - rect.top;

    const oldScale = state.transform.scale;
    const newScale = Math.max(0.3, Math.min(5, oldScale * factor));
    const ratio = newScale / oldScale;

    state.transform = {
      scale: newScale,
      x: px - (px - state.transform.x) * ratio,
      y: py - (py - state.transform.y) * ratio
    };
    applyTransform();
  }

  function setupPanAndZoom() {
    let isDragging = false;
    let startX = 0;
    let startY = 0;
    let originX = 0;
    let originY = 0;
    let lastPinchDist = null;

    el.mapViewport.addEventListener("wheel", (e) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.15 : 0.87;
      zoomAt(factor, e.clientX, e.clientY);
    }, { passive: false });

    el.mapViewport.addEventListener("mousedown", (e) => {
      if (e.button !== 0) return;
      isDragging = true;
      startX = e.clientX;
      startY = e.clientY;
      originX = state.transform.x;
      originY = state.transform.y;
    });

    window.addEventListener("mousemove", (e) => {
      if (!isDragging) return;
      state.transform.x = originX + (e.clientX - startX);
      state.transform.y = originY + (e.clientY - startY);
      applyTransform();
    });

    window.addEventListener("mouseup", () => {
      isDragging = false;
    });

    // 터치 드래그 & 핀치 줌
    el.mapViewport.addEventListener("touchstart", (e) => {
      if (e.touches.length === 1) {
        isDragging = true;
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
        originX = state.transform.x;
        originY = state.transform.y;
        lastPinchDist = null;
      } else if (e.touches.length === 2) {
        isDragging = false;
        lastPinchDist = getTouchDist(e.touches);
      }
    }, { passive: true });

    el.mapViewport.addEventListener("touchmove", (e) => {
      if (e.touches.length === 1 && isDragging) {
        state.transform.x = originX + (e.touches[0].clientX - startX);
        state.transform.y = originY + (e.touches[0].clientY - startY);
        applyTransform();
      } else if (e.touches.length === 2 && lastPinchDist) {
        e.preventDefault();
        const newDist = getTouchDist(e.touches);
        const cx = (e.touches[0].clientX + e.touches[1].clientX) / 2;
        const cy = (e.touches[0].clientY + e.touches[1].clientY) / 2;
        zoomAt(newDist / lastPinchDist, cx, cy);
        lastPinchDist = newDist;
      }
    }, { passive: false });

    el.mapViewport.addEventListener("touchend", () => {
      isDragging = false;
      lastPinchDist = null;
    });
  }

  function getTouchDist(touches) {
    const dx = touches[0].clientX - touches[1].clientX;
    const dy = touches[0].clientY - touches[1].clientY;
    return Math.hypot(dx, dy);
  }

  // ================= 뷰 전환 & 이벤트 바인딩 =================
  function switchView(nextView, autoFit = true) {
    state.view = nextView;
    el.tabBtns.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.view === nextView);
    });

    if (nextView === "list") {
      el.mapSection.classList.add("hidden");
      el.listSection.classList.remove("hidden");
      renderList();
    } else {
      el.listSection.classList.add("hidden");
      el.mapSection.classList.remove("hidden");
      renderMap();
      if (autoFit) {
        requestAnimationFrame(fitMapToViewport);
      }
    }
  }

  function refreshAll() {
    updateStats();
    if (state.view === "list") {
      renderList();
    } else {
      renderMap();
    }
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function bindEvents() {
    el.tabBtns.forEach((btn) => {
      btn.addEventListener("click", () => switchView(btn.dataset.view, true));
    });

    el.filterChips.forEach((chip) => {
      chip.addEventListener("click", () => {
        const key = chip.dataset.filter;
        state.filters[key] = !state.filters[key];
        chip.classList.toggle("active", state.filters[key]);
        refreshAll();
      });
    });

    el.searchInput.addEventListener("input", () => {
      state.search = el.searchInput.value;
      el.clearSearchBtn.classList.toggle("hidden", !state.search);
      refreshAll();
    });

    el.clearSearchBtn.addEventListener("click", () => {
      el.searchInput.value = "";
      state.search = "";
      el.clearSearchBtn.classList.add("hidden");
      refreshAll();
    });

    el.zoomInBtn.addEventListener("click", () => zoomAt(1.25));
    el.zoomOutBtn.addEventListener("click", () => zoomAt(0.8));
    el.zoomResetBtn.addEventListener("click", fitMapToViewport);

    el.closeDetailBtn.addEventListener("click", closeDetail);

    el.toggleFavBtn.addEventListener("click", () => {
      if (!state.selectedId) return;
      state.user.favorites[state.selectedId] = !state.user.favorites[state.selectedId];
      saveUserState();
      selectBooth(state.selectedId);
      refreshAll();
    });

    el.toggleVisitedBtn.addEventListener("click", () => {
      if (!state.selectedId) return;
      state.user.visited[state.selectedId] = !state.user.visited[state.selectedId];
      saveUserState();
      selectBooth(state.selectedId);
      refreshAll();
    });

    el.focusMapBtn.addEventListener("click", () => {
      if (state.selectedId) focusBoothOnMap(state.selectedId);
    });

    el.toggleEditBtn.addEventListener("click", () => {
      el.editFormBlock.classList.toggle("hidden");
    });

    el.saveEditBtn.addEventListener("click", () => {
      if (!state.selectedId) return;
      const artist = el.editArtistInput.value.trim();
      const sns = el.editSnsInput.value.trim();
      const goods = el.editGoodsInput.value
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter(Boolean);

      state.user.customInfo[state.selectedId] = { artist, sns, goods };
      saveUserState();
      selectBooth(state.selectedId);
      refreshAll();
      el.editSavedMsg.textContent = "저장되었습니다!";
      setTimeout(() => {
        if (el.editSavedMsg) el.editSavedMsg.textContent = "";
      }, 2000);
    });

    el.saveMemoBtn.addEventListener("click", () => {
      if (!state.selectedId) return;
      state.user.memos[state.selectedId] = el.detailMemoInput.value.trim();
      saveUserState();
      el.memoSavedMsg.textContent = "저장되었습니다!";
      setTimeout(() => {
        if (el.memoSavedMsg) el.memoSavedMsg.textContent = "";
      }, 2000);
    });

    window.addEventListener("resize", () => {
      if (state.view !== "list") fitMapToViewport();
    });
  }

  // 초기화
  function init() {
    bindEvents();
    setupPanAndZoom();
    updateStats();
    switchView("C", true);
  }

  init();
})();
