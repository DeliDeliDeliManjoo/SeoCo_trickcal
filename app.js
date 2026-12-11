(() => {
  const BOOTHS = window.BOOTHS_DATA || [];
  const SUPER_ADMIN_HASH = "4c96e3be21af17793d8f16d89f7722cd18486be158c42780c9c35984a718876e";
  const ADMIN_EMAILS = Array.isArray(window.ADMIN_EMAILS) ? window.ADMIN_EMAILS : [];
  const STORAGE_KEY = "trickcal_seco_dec_v1";

  let fbAuth = null;
  let fbDb = null;
  let fbEnabled = false;
  let unsubscribePending = null;
  let unsubscribeAdmins = null;

  async function sha256Hex(str) {
    if (!window.crypto || !window.crypto.subtle) return "";
    const data = new TextEncoder().encode(str.trim().toLowerCase());
    const buf = await window.crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }

  function isStaticAdminEmail(email) {
    return !!email && ADMIN_EMAILS.includes(email);
  }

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
      fav: false,
      hideVisited: false,
      sat: false,
      sun: false
    },
    selectedId: null,
    user: loadUserState(),
    approvedBooths: {}, // Firestore에서 불러온 관리자 승인 데이터
    congestion: {}, // Firestore에서 불러온 실시간 현장 혼잡도
    congestionCooldowns: {}, // 부스별 제보 쿨타임 (ms)
    pendingRequests: [], // 관리자 전용 대기 목록
    extraAdmins: [], // Firestore admins 컬렉션에서 불러온 추가 관리자 목록
    adminUser: null,
    isSuperAdmin: false,
    xUser: null, // { uid, handle }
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
    countZoneD: document.getElementById("countZoneD"),
    countFiltered: document.getElementById("countFiltered"),
    visitedCount: document.getElementById("visitedCount"),
    favCount: document.getElementById("favCount"),
    cartBtn: document.getElementById("cartBtn"),
    cartCount: document.getElementById("cartCount"),
    cartTotalMini: document.getElementById("cartTotalMini"),
    xLoginBtn: document.getElementById("xLoginBtn"),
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
    detailDayBadge: document.getElementById("detailDayBadge"),
    detailCongestionStatus: document.getElementById("detailCongestionStatus"),
    congestionBtnGroup: document.getElementById("congestionBtnGroup"),
    detailName: document.getElementById("detailName"),
    detailBoothNameText: document.getElementById("detailBoothNameText"),
    detailArtist: document.getElementById("detailArtist"),
    detailSns: document.getElementById("detailSns"),
    quickSearchRow: document.getElementById("quickSearchRow"),
    detailGoodsList: document.getElementById("detailGoodsList"),
    toggleEditBtn: document.getElementById("toggleEditBtn"),
    editFormBlock: document.getElementById("editFormBlock"),
    editBoothNameInput: document.getElementById("editBoothNameInput"),
    editArtistInput: document.getElementById("editArtistInput"),
    editSnsInput: document.getElementById("editSnsInput"),
    editGoodsRows: document.getElementById("editGoodsRows"),
    addGoodsRowBtn: document.getElementById("addGoodsRowBtn"),
    editFormTitle: document.getElementById("editFormTitle"),
    editFormNotice: document.getElementById("editFormNotice"),
    verifyXAuthorBtn: document.getElementById("verifyXAuthorBtn"),
    editNoteField: document.getElementById("editNoteField"),
    editNoteInput: document.getElementById("editNoteInput"),
    saveEditBtn: document.getElementById("saveEditBtn"),
    editSavedMsg: document.getElementById("editSavedMsg"),
    cartModal: document.getElementById("cartModal"),
    cartModalSub: document.getElementById("cartModalSub"),
    cartItemsList: document.getElementById("cartItemsList"),
    clearCartBtn: document.getElementById("clearCartBtn"),
    closeCartModalBtn: document.getElementById("closeCartModalBtn"),
    imageModal: document.getElementById("imageModal"),
    imageModalImg: document.getElementById("imageModalImg"),
    imageModalCaption: document.getElementById("imageModalCaption"),
    closeImageModalBtn: document.getElementById("closeImageModalBtn"),
    adminLoginBtn: document.getElementById("adminLoginBtn"),
    adminInboxBtn: document.getElementById("adminInboxBtn"),
    adminLogoutBtn: document.getElementById("adminLogoutBtn"),
    pendingBadge: document.getElementById("pendingBadge"),
    adminModal: document.getElementById("adminModal"),
    adminAccountLabel: document.getElementById("adminAccountLabel"),
    adminManageBox: document.getElementById("adminManageBox"),
    newAdminEmailInput: document.getElementById("newAdminEmailInput"),
    addAdminBtn: document.getElementById("addAdminBtn"),
    adminEmailChips: document.getElementById("adminEmailChips"),
    adminRequestsList: document.getElementById("adminRequestsList"),
    backupDataBtn: document.getElementById("backupDataBtn"),
    closeAdminModalBtn: document.getElementById("closeAdminModalBtn"),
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
          cart: Array.isArray(parsed.cart) ? parsed.cart : [],
          xHandle: parsed.xHandle || ""
        };
      }
    } catch (_) {}
    return { favorites: {}, visited: {}, memos: {}, cart: [], xHandle: "" };
  }

  function normalizeGoodsItem(g) {
    if (typeof g === "string") {
      return { name: g, price: null, stock: null, imageUrl: "" };
    }
    if (g && typeof g === "object") {
      const num = g.price !== undefined && g.price !== null && g.price !== "" ? Number(g.price) : null;
      const stockNum = g.stock !== undefined && g.stock !== null && g.stock !== "" ? Math.floor(Number(g.stock)) : null;
      return {
        name: String(g.name || "").trim(),
        price: Number.isFinite(num) && num >= 0 ? num : null,
        stock: Number.isFinite(stockNum) && stockNum >= 0 ? stockNum : null,
        imageUrl: String(g.imageUrl || "").trim()
      };
    }
    return null;
  }

  function normalizeGoodsList(rawGoods) {
    const arr = Array.isArray(rawGoods)
      ? rawGoods
      : (typeof rawGoods === "string" && rawGoods ? [rawGoods] : []);
    return arr.map(normalizeGoodsItem).filter((item) => item && item.name);
  }

  function getBoothInfo(booth) {
    const approved = state.approvedBooths[booth.id] || {};
    const rawGoods = Array.isArray(approved.goods) ? approved.goods : booth.goods;
    return {
      ...booth,
      name: approved.name !== undefined && approved.name !== "" ? approved.name : booth.name,
      artist: approved.artist !== undefined ? approved.artist : (booth.artist || ""),
      sns: approved.sns !== undefined ? approved.sns : (booth.sns || ""),
      days: approved.days || booth.days || "양일",
      authorUids: Array.isArray(approved.authorUids) ? approved.authorUids : [],
      goods: normalizeGoodsList(rawGoods)
    };
  }

  function getDayBadgeClass(days) {
    if (days === "토요일") return "is-sat";
    if (days === "일요일") return "is-sun";
    return "is-both";
  }

  const CONGESTION_META = {
    smooth: { label: "여유", cls: "is-smooth", color: "#22c55e" },
    normal: { label: "보통", cls: "is-normal", color: "#f59e0b" },
    busy: { label: "혼잡", cls: "is-busy", color: "#ef4444" },
    very_busy: { label: "매우 혼잡", cls: "is-very-busy", color: "#991b1b" }
  };

  function formatRelativeTime(ts) {
    if (!ts) return "방금 전";
    const ms = typeof ts.toMillis === "function" ? ts.toMillis() : Number(ts);
    if (!Number.isFinite(ms) || ms <= 0) return "방금 전";
    const diffMin = Math.max(0, Math.floor((Date.now() - ms) / 60000));
    if (diffMin < 1) return "방금 전";
    if (diffMin < 60) return `${diffMin}분 전`;
    const diffHour = Math.floor(diffMin / 60);
    if (diffHour < 24) return `${diffHour}시간 전`;
    return `${Math.floor(diffHour / 24)}일 전`;
  }

  function getBoothCongestion(boothId) {
    const raw = state.congestion[boothId];
    if (!raw || !CONGESTION_META[raw.level]) return null;
    return {
      level: raw.level,
      ...CONGESTION_META[raw.level],
      timeText: formatRelativeTime(raw.updatedAt)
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
      const inGoods = info.goods.some((g) => g.name.toLowerCase().includes(q));
      const inMemo = (state.user.memos[info.id] || "").toLowerCase().includes(q);
      if (!inCode && !inName && !inArtist && !inGoods && !inMemo) return false;
    }
    if (state.filters.fav && !state.user.favorites[info.id]) return false;
    if (state.filters.hideVisited && state.user.visited[info.id]) return false;
    if (state.filters.sat && !state.filters.sun) {
      if (info.days !== "양일" && info.days !== "토요일") return false;
    } else if (state.filters.sun && !state.filters.sat) {
      if (info.days !== "양일" && info.days !== "일요일") return false;
    }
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
    if (el.countZoneD) el.countZoneD.textContent = filtered.filter((b) => b.zone === "D").length;
    el.countFiltered.textContent = filtered.length;
    updateCartSummary();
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
    const zone = state.view === "B" ? "B" : (state.view === "D" ? "D" : "C");
    const svg = el.boothMapSvg;
    svg.innerHTML = "";
    state.boothPositions = {};

    const filteredSet = new Set(getFilteredBooths().map((b) => b.id));

    if (zone === "C") {
      renderZoneC(svg, filteredSet);
    } else if (zone === "B") {
      renderZoneB(svg, filteredSet);
    } else {
      renderZoneD(svg, filteredSet);
    }
  }

  function renderZoneC(svg, filteredSet) {
    const cellW = 26;
    const cellH = 15;
    const pairGap = 5;
    const aisleGap = 22;
    const padX = 44;
    const padTop = 36;
    const padBottom = 42;
    const maxNum = 48;

    // 각 열의 X 좌표 계산
    const colX = {};
    let curX = padX;
    const groupBoxes = [];
    ZONE_C_GROUPS.forEach((group, gIdx) => {
      const gStart = curX;
      group.forEach((colName, cIdx) => {
        colX[colName] = curX;
        curX += cellW;
        if (cIdx < group.length - 1) curX += pairGap;
      });
      groupBoxes.push({ x: gStart - 3, w: curX - gStart + 4.5 });
      if (gIdx < ZONE_C_GROUPS.length - 1) curX += aisleGap;
    });

    const totalW = curX + padX + 58; // 본부석 공간 여유
    const totalH = padTop + maxNum * cellH + padBottom;
    state.mapSize = { width: totalW, height: totalH };
    svg.setAttribute("width", totalW);
    svg.setAttribute("height", totalH);
    svg.setAttribute("viewBox", `0 0 ${totalW} ${totalH}`);

    // 흰색 배치도 바탕판
    svg.appendChild(
      createSvgEl("rect", {
        x: 6,
        y: 6,
        width: totalW - 12,
        height: totalH - 12,
        class: "svg-floor-bg"
      })
    );

    // 열 블록 배경 (통로 구분용)
    const stripLayer = createSvgEl("g");
    groupBoxes.forEach((box) => {
      stripLayer.appendChild(
        createSvgEl("rect", {
          x: box.x,
          y: padTop - 4,
          width: box.w,
          height: maxNum * cellH + 6.5,
          class: "svg-block-strip"
        })
      );
    });
    svg.appendChild(stripLayer);

    // 배경 워터마크
    const title = createSvgEl("text", {
      x: totalW / 2 - 20,
      y: totalH / 2,
      "text-anchor": "middle",
      class: "svg-zone-title"
    });
    title.textContent = "청년부스 (C구역)";
    svg.appendChild(title);

    // 좌측 번호 눈금 (1, 10, 20, 30, 40, 48)
    const bgLayer = createSvgEl("g");
    [1, 10, 20, 30, 40, 48].forEach((num) => {
      const y = padTop + (maxNum - num) * cellH + cellH / 2;
      const tick = createSvgEl("text", {
        x: padX - 10,
        y: y + 3,
        "text-anchor": "end",
        class: "svg-num-tick"
      });
      tick.textContent = String(num).padStart(2, "0");
      bgLayer.appendChild(tick);
    });

    // 기본 격자 부스 그리기 (1~48)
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
      // 상단 + 하단 열 라벨 (줌인 시에도 위치 파악 용이)
      const topLabel = createSvgEl("text", {
        x: x + (cellW - 1.5) / 2,
        y: padTop - 12,
        "text-anchor": "middle",
        class: "svg-line-label"
      });
      topLabel.textContent = colName;
      bgLayer.appendChild(topLabel);

      const bottomLabel = createSvgEl("text", {
        x: x + (cellW - 1.5) / 2,
        y: padTop + maxNum * cellH + 18,
        "text-anchor": "middle",
        class: "svg-line-label"
      });
      bottomLabel.textContent = colName;
      bgLayer.appendChild(bottomLabel);
    });

    // 우측 하단 본부석 표시
    const hqX = curX + 10;
    const hqY = padTop + (maxNum - 6) * cellH;
    bgLayer.appendChild(
      createSvgEl("rect", {
        x: hqX,
        y: hqY,
        width: 38,
        height: 6 * cellH,
        class: "svg-hq-box"
      })
    );
    const hqText = createSvgEl("text", {
      x: hqX + 19,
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
    const cellW = 15;
    const cellH = 24;
    const pairGap = 5;
    const padLeft = 48;
    const padRight = 48;
    const padTop = 34;
    const padBottom = 30;
    const maxNum = 96;

    // 각 행의 Y 좌표 계산
    const rowY = {};
    let curY = padTop;
    const groupBoxes = [];
    let centerAisleY = 0;

    ZONE_B_GROUPS.forEach((group, idx) => {
      const gStart = curY;
      group.rows.forEach((rowName, rIdx) => {
        rowY[rowName] = curY;
        curY += cellH;
        if (rIdx < group.rows.length - 1) curY += pairGap;
      });
      groupBoxes.push({ y: gStart - 3, h: curY - gStart + 4.5 });
      if (idx === 2) {
        centerAisleY = curY + group.gapAfter / 2;
      }
      curY += group.gapAfter;
    });

    const totalW = padLeft + maxNum * cellW + padRight;
    const totalH = curY + padBottom;
    state.mapSize = { width: totalW, height: totalH };
    svg.setAttribute("width", totalW);
    svg.setAttribute("height", totalH);
    svg.setAttribute("viewBox", `0 0 ${totalW} ${totalH}`);

    // 흰색 배치도 바탕판
    svg.appendChild(
      createSvgEl("rect", {
        x: 6,
        y: 6,
        width: totalW - 12,
        height: totalH - 12,
        class: "svg-floor-bg"
      })
    );

    // 행 블록 배경 (통로 구분용)
    const stripLayer = createSvgEl("g");
    groupBoxes.forEach((box) => {
      stripLayer.appendChild(
        createSvgEl("rect", {
          x: padLeft - 4,
          y: box.y,
          width: maxNum * cellW + 6.5,
          height: box.h,
          class: "svg-block-strip"
        })
      );
    });
    svg.appendChild(stripLayer);

    // 중앙 통로 라벨
    if (centerAisleY) {
      const aisleText = createSvgEl("text", {
        x: totalW / 2,
        y: centerAisleY + 4,
        "text-anchor": "middle",
        class: "svg-aisle-label"
      });
      aisleText.textContent = "중 앙  통 로";
      svg.appendChild(aisleText);
    }

    // 배경 워터마크
    const title = createSvgEl("text", {
      x: totalW / 2,
      y: totalH / 2 - 40,
      "text-anchor": "middle",
      class: "svg-zone-title"
    });
    title.textContent = "전문부스 (B구역)";
    svg.appendChild(title);

    // 상단 번호 눈금 (1, 10, 20, ..., 90, 96)
    const bgLayer = createSvgEl("g");
    [1, 10, 20, 30, 40, 50, 60, 70, 80, 90, 96].forEach((num) => {
      const x = padLeft + (num - 1) * cellW + cellW / 2;
      const tick = createSvgEl("text", {
        x,
        y: padTop - 12,
        "text-anchor": "middle",
        class: "svg-num-tick"
      });
      tick.textContent = String(num).padStart(2, "0");
      bgLayer.appendChild(tick);
    });

    // 기본 격자 부스 그리기 (1~96)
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
      // 좌측 + 우측 행 라벨
      const leftLabel = createSvgEl("text", {
        x: padLeft - 10,
        y: y + (cellH - 1.5) / 2 + 4,
        "text-anchor": "end",
        class: "svg-line-label"
      });
      leftLabel.textContent = rowName;
      bgLayer.appendChild(leftLabel);

      const rightLabel = createSvgEl("text", {
        x: padLeft + maxNum * cellW + 10,
        y: y + (cellH - 1.5) / 2 + 4,
        "text-anchor": "start",
        class: "svg-line-label"
      });
      rightLabel.textContent = rowName;
      bgLayer.appendChild(rightLabel);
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

  function renderZoneD(svg, filteredSet) {
    // 업로드된 성덕부스(D구역) 배치도 기준:
    // 상단 쌍: DA05~DA01 / DA06~DA10, 중앙 통로, 하단 쌍: DB05~DB01 / DB06~DB10
    const cellW = 110;
    const cellH = 44;
    const colGap = 4;
    const pairGap = 4;
    const aisleGap = 44;
    const padX = 48;
    const padY = 40;

    const rowsDef = [
      { line: "DA", nums: [5, 4, 3, 2, 1], y: padY },
      { line: "DA", nums: [6, 7, 8, 9, 10], y: padY + cellH + pairGap },
      { line: "DB", nums: [5, 4, 3, 2, 1], y: padY + cellH * 2 + pairGap + aisleGap },
      { line: "DB", nums: [6, 7, 8, 9, 10], y: padY + cellH * 3 + pairGap * 2 + aisleGap }
    ];

    const gridW = 5 * cellW + 4 * colGap;
    const totalW = padX * 2 + gridW;
    const totalH = padY * 2 + cellH * 4 + pairGap * 2 + aisleGap;
    state.mapSize = { width: totalW, height: totalH };
    svg.setAttribute("width", totalW);
    svg.setAttribute("height", totalH);
    svg.setAttribute("viewBox", `0 0 ${totalW} ${totalH}`);

    svg.appendChild(
      createSvgEl("rect", {
        x: 6,
        y: 6,
        width: totalW - 12,
        height: totalH - 12,
        class: "svg-floor-bg"
      })
    );

    const title = createSvgEl("text", {
      x: totalW / 2,
      y: padY + cellH * 2 + pairGap + aisleGap / 2 + 10,
      "text-anchor": "middle",
      class: "svg-zone-title"
    });
    title.textContent = "성덕부스 (D구역)";
    svg.appendChild(title);

    const bgLayer = createSvgEl("g");
    const cellPos = {}; // "DA_6" -> { x, y }
    rowsDef.forEach((r) => {
      r.nums.forEach((num, idx) => {
        const x = padX + idx * (cellW + colGap);
        const y = r.y;
        cellPos[`${r.line}_${num}`] = { x, y };
        bgLayer.appendChild(
          createSvgEl("rect", {
            x,
            y,
            width: cellW,
            height: cellH,
            rx: 4,
            class: "svg-bg-cell"
          })
        );
        const lbl = createSvgEl("text", {
          x: x + cellW / 2,
          y: y + cellH / 2,
          "text-anchor": "middle",
          "dominant-baseline": "central",
          class: "svg-num-tick"
        });
        lbl.textContent = `${r.line}${String(num).padStart(2, "0")}`;
        bgLayer.appendChild(lbl);
      });
    });
    svg.appendChild(bgLayer);

    const boothLayer = createSvgEl("g");
    BOOTHS.filter((b) => b.zone === "D").forEach((booth) => {
      const firstNum = booth.numbers[0];
      const pos = cellPos[`${booth.line}_${firstNum}`];
      if (!pos) return;
      state.boothPositions[booth.id] = {
        zone: "D",
        cx: pos.x + cellW / 2,
        cy: pos.y + cellH / 2
      };
      const g = buildBoothSvgGroup(booth, pos.x, pos.y, cellW, cellH, filteredSet.has(booth.id));
      boothLayer.appendChild(g);
    });
    svg.appendChild(boothLayer);
  }

  function buildBoothSvgGroup(booth, x, y, w, h, isVisible) {
    const info = getBoothInfo(booth);
    const classes = ["booth-group"];
    if (state.user.favorites[booth.id]) classes.push("is-fav");
    if (state.user.visited[booth.id]) classes.push("is-visited");
    if (state.selectedId === booth.id) classes.push("is-selected");
    if (!isVisible) classes.push("is-dimmed");

    const g = createSvgEl("g", {
      class: classes.join(" "),
      "data-booth-id": booth.id
    });

    const cong = getBoothCongestion(booth.id);
    const titleEl = createSvgEl("title");
    titleEl.textContent = `[${info.displayCode}] ${info.name}${cong ? ` (${cong.label} · ${cong.timeText})` : ""}`;
    g.appendChild(titleEl);

    const rect = createSvgEl("rect", {
      x,
      y,
      width: w,
      height: h,
      class: "booth-rect"
    });
    g.appendChild(rect);

    if (cong) {
      g.appendChild(
        createSvgEl("circle", {
          cx: x + w - 5,
          cy: y + 5,
          r: 3.8,
          fill: cong.color,
          class: "svg-congestion-dot"
        })
      );
    }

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
              .map((g) => {
                const priceTxt = g.price !== null ? ` (${g.price.toLocaleString("ko-KR")}원)` : "";
                return `<span class="goods-pill">${escapeHtml(g.name + priceTxt)}</span>`;
              })
              .join("")
          : `<span style="color: var(--text-muted)">굿즈 정보 미등록</span>`;

      const cong = getBoothCongestion(info.id);
      const congBadge = cong
        ? `<span class="congestion-badge ${cong.cls}">${cong.label} · ${escapeHtml(cong.timeText)}</span>`
        : "";

      card.innerHTML = `
        <div class="booth-card-top">
          <div class="card-badges">
            <span class="zone-badge">${info.zone}구역</span>
            <span class="code-badge">${escapeHtml(info.displayCode)}</span>
            <span class="day-badge ${getDayBadgeClass(info.days)}">${escapeHtml(info.days)}</span>
            ${congBadge}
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

  // ================= 장바구니 / 제품 편집기 / X 인증 헬퍼 =================
  function formatPrice(price) {
    if (price === null || price === undefined || price === "") return "가격 미정";
    const num = Number(price);
    if (!Number.isFinite(num) || num < 0) return "가격 미정";
    return `${num.toLocaleString("ko-KR")} 원`;
  }

  function isVerifiedAuthorForBooth(booth) {
    if (!state.xUser || !booth) return false;
    const uids = Array.isArray(booth.authorUids) ? booth.authorUids : [];
    return uids.includes(state.xUser.uid);
  }

  function openImageModal(src, caption) {
    if (!src || !el.imageModal) return;
    el.imageModalImg.src = src;
    el.imageModalCaption.textContent = caption || "";
    el.imageModal.classList.remove("hidden");
  }

  function updateCartSummary() {
    const cart = Array.isArray(state.user.cart) ? state.user.cart : [];
    const totalQty = cart.reduce((sum, item) => sum + (Number(item.qty) || 1), 0);
    const totalPrice = cart.reduce((sum, item) => {
      const p = Number(item.price);
      return sum + (Number.isFinite(p) && p > 0 ? p * (Number(item.qty) || 1) : 0);
    }, 0);
    if (el.cartCount) el.cartCount.textContent = String(totalQty);
    if (el.cartTotalMini) {
      el.cartTotalMini.textContent = totalPrice > 0 ? `${totalPrice.toLocaleString("ko-KR")}원` : "0원";
    }
    if (el.cartModalSub) {
      el.cartModalSub.textContent = `총 ${totalQty}개 · ${totalPrice.toLocaleString("ko-KR")}원`;
    }
  }

  function addToCart(booth, item) {
    if (!Array.isArray(state.user.cart)) state.user.cart = [];
    const existing = state.user.cart.find(
      (c) => c.boothId === booth.id && c.name === item.name
    );
    if (existing) {
      existing.qty = (Number(existing.qty) || 1) + 1;
      if (item.price !== null && item.price !== undefined) existing.price = item.price;
      if (item.imageUrl) existing.imageUrl = item.imageUrl;
    } else {
      state.user.cart.push({
        boothId: booth.id,
        boothCode: booth.displayCode,
        boothName: booth.name,
        name: item.name,
        price: item.price !== undefined ? item.price : null,
        imageUrl: item.imageUrl || "",
        qty: 1
      });
    }
    saveUserState();
    updateCartSummary();
  }

  function renderCartModal() {
    if (!el.cartItemsList) return;
    const cart = Array.isArray(state.user.cart) ? state.user.cart : [];
    updateCartSummary();
    el.cartItemsList.innerHTML = "";

    if (cart.length === 0) {
      el.cartItemsList.innerHTML = `<div class="empty-goods">장바구니가 비어 있습니다. 부스 상세에서 '+ 담기'를 눌러 제품을 추가해 보세요!</div>`;
      return;
    }

    cart.forEach((item, idx) => {
      const row = document.createElement("div");
      row.className = "cart-item";
      const unitPriceText = formatPrice(item.price);
      const qty = Number(item.qty) || 1;
      const lineTotal =
        item.price !== null && item.price !== undefined && Number.isFinite(Number(item.price))
          ? ` (합계 ${(Number(item.price) * qty).toLocaleString("ko-KR")}원)`
          : "";

      row.innerHTML = `
        <div class="cart-item-info">
          <div class="cart-item-booth">[${escapeHtml(item.boothCode || "")}] ${escapeHtml(item.boothName || "")}</div>
          <div class="cart-item-name">${escapeHtml(item.name)}</div>
          <div class="cart-item-price">${escapeHtml(unitPriceText)}${escapeHtml(lineTotal)}</div>
        </div>
        <div class="cart-qty-controls">
          <button type="button" class="cart-dec-btn">-</button>
          <span>${qty}</span>
          <button type="button" class="cart-inc-btn">+</button>
        </div>
      `;

      row.querySelector(".cart-dec-btn").addEventListener("click", () => {
        if (qty <= 1) {
          state.user.cart.splice(idx, 1);
        } else {
          state.user.cart[idx].qty = qty - 1;
        }
        saveUserState();
        renderCartModal();
      });

      row.querySelector(".cart-inc-btn").addEventListener("click", () => {
        state.user.cart[idx].qty = qty + 1;
        saveUserState();
        renderCartModal();
      });

      el.cartItemsList.appendChild(row);
    });
  }

  function compressImageFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("이미지를 읽을 수 없습니다."));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("올바른 이미지 파일이 아닙니다."));
        img.onload = () => {
          const maxDim = 480;
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            if (width >= height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL("image/jpeg", 0.78));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function addGoodsEditorRow(item = { name: "", price: null, stock: null, imageUrl: "" }) {
    if (!el.editGoodsRows) return;
    const row = document.createElement("div");
    row.className = "edit-goods-row";
    const priceVal =
      item.price !== null && item.price !== undefined && Number.isFinite(Number(item.price))
        ? String(item.price)
        : "";
    const stockVal =
      item.stock !== null && item.stock !== undefined && Number.isFinite(Number(item.stock))
        ? String(item.stock)
        : "";
    row.innerHTML = `
      <div class="edit-goods-row-top">
        <input type="text" class="edit-goods-name" placeholder="제품명 (예: 아크릴 키링)" value="${escapeHtml(item.name || "")}" />
        <input type="number" class="edit-goods-price" placeholder="가격(원)" min="0" step="100" value="${escapeHtml(priceVal)}" />
        <input type="number" class="edit-goods-stock" placeholder="잔고" min="0" step="1" value="${escapeHtml(stockVal)}" />
        <button type="button" class="remove-goods-btn" title="삭제">✕</button>
      </div>
      <div class="edit-goods-row-bottom">
        <input type="text" class="edit-goods-img-url" placeholder="이미지 URL 또는 오른쪽 사진 업로드" value="${escapeHtml(item.imageUrl || "")}" />
        <label class="upload-img-label">📷 사진<input type="file" accept="image/*" /></label>
      </div>
    `;

    const fileInput = row.querySelector('input[type="file"]');
    const urlInput = row.querySelector(".edit-goods-img-url");
    fileInput.addEventListener("change", async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        const dataUrl = await compressImageFile(file);
        urlInput.value = dataUrl;
      } catch (err) {
        alert(err.message);
      }
    });

    row.querySelector(".remove-goods-btn").addEventListener("click", () => {
      row.remove();
    });

    el.editGoodsRows.appendChild(row);
  }

  function renderGoodsEditorRows(goodsList) {
    if (!el.editGoodsRows) return;
    el.editGoodsRows.innerHTML = "";
    const list = Array.isArray(goodsList) ? goodsList : [];
    if (list.length === 0) {
      addGoodsEditorRow();
    } else {
      list.forEach((item) => addGoodsEditorRow(normalizeGoodsItem(item)));
    }
  }

  function collectGoodsFromEditor() {
    if (!el.editGoodsRows) return [];
    const rows = el.editGoodsRows.querySelectorAll(".edit-goods-row");
    const result = [];
    rows.forEach((row) => {
      const name = row.querySelector(".edit-goods-name").value.trim();
      if (!name) return;
      const rawPrice = row.querySelector(".edit-goods-price").value.trim();
      const parsedPrice = rawPrice === "" ? null : Math.max(0, Math.floor(Number(rawPrice)));
      const price = parsedPrice !== null && Number.isFinite(parsedPrice) ? parsedPrice : null;
      const rawStock = row.querySelector(".edit-goods-stock").value.trim();
      const parsedStock = rawStock === "" ? null : Math.max(0, Math.floor(Number(rawStock)));
      const stock = parsedStock !== null && Number.isFinite(parsedStock) ? parsedStock : null;
      const imageUrl = row.querySelector(".edit-goods-img-url").value.trim();
      result.push({ name, price, stock, imageUrl });
    });
    return result;
  }

  function generateRandomString(len = 48) {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~";
    const arr = new Uint8Array(len);
    crypto.getRandomValues(arr);
    return Array.from(arr, (b) => chars[b % chars.length]).join("");
  }

  async function sha256Base64Url(plain) {
    const data = new TextEncoder().encode(plain);
    const hash = await crypto.subtle.digest("SHA-256", data);
    const bytes = new Uint8Array(hash);
    let binary = "";
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function getXAuthConfig() {
    const cfg = window.X_AUTH_CONFIG || {};
    return {
      clientId: String(cfg.clientId || "").trim(),
      workerUrl: String(cfg.workerUrl || "").trim().replace(/\/+$/, "")
    };
  }

  function updateXUi() {
    if (!el.xLoginBtn) return;
    if (state.xUser) {
      el.xLoginBtn.textContent = `@${state.xUser.handle || "작가"} (로그아웃)`;
      el.xLoginBtn.classList.add("is-logged-in");
    } else {
      el.xLoginBtn.textContent = "𝕏 작가 로그인";
      el.xLoginBtn.classList.remove("is-logged-in");
    }
  }

  // ================= 상세 패널 =================
  function selectBooth(boothId) {
    state.selectedId = boothId;
    const rawBooth = BOOTHS.find((b) => b.id === boothId);
    if (!rawBooth) return;
    const booth = getBoothInfo(rawBooth);

    const zoneLabelMap = { C: "청년부스 (C)", B: "전문부스 (B)", D: "성덕부스 (D)" };
    el.detailZoneBadge.textContent = zoneLabelMap[booth.zone] || `${booth.zone}구역`;
    el.detailCode.textContent = booth.displayCode;
    if (el.detailDayBadge) {
      el.detailDayBadge.textContent = booth.days || "양일";
      el.detailDayBadge.className = `day-badge ${getDayBadgeClass(booth.days)}`;
    }

    const cong = getBoothCongestion(booth.id);
    if (el.detailCongestionStatus) {
      el.detailCongestionStatus.textContent = cong
        ? `현재: ${cong.label} (${cong.timeText})`
        : "아직 제보 없음";
    }
    if (el.congestionBtnGroup) {
      el.congestionBtnGroup.querySelectorAll(".congestion-btn").forEach((btn) => {
        btn.classList.toggle("active", !!(cong && btn.dataset.level === cong.level));
      });
    }
    el.detailName.textContent = booth.name;
    el.detailBoothNameText.textContent = booth.name;

    // 작가 이름
    if (booth.artist) {
      el.detailArtist.textContent = booth.artist;
      el.detailArtist.classList.remove("is-empty");
    } else {
      el.detailArtist.textContent = "미등록";
      el.detailArtist.classList.add("is-empty");
    }

    // 작가 SNS 주소 (쉼표/줄바꿈으로 여러 개 등록 시 각각 클릭 링크로 표시)
    el.detailSns.innerHTML = "";
    if (booth.sns) {
      el.detailSns.classList.remove("is-empty");
      const urls = booth.sns
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      urls.forEach((rawUrl) => {
        const a = document.createElement("a");
        a.href = rawUrl.startsWith("http") ? rawUrl : `https://${rawUrl}`;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.className = "sns-link";
        a.textContent = rawUrl;
        el.detailSns.appendChild(a);
      });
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

    // 파는 굿즈 목록 (좌: 이미지 박스 + 제품명 (잔고: N) / 우: 가격 + 장바구니 담기 버튼)
    el.detailGoodsList.innerHTML = "";
    if (booth.goods.length === 0) {
      el.detailGoodsList.innerHTML = `<li class="empty-goods">아직 등록된 굿즈가 없습니다. '정보 수정 제보'로 알려주세요!</li>`;
    } else {
      booth.goods.forEach((g) => {
        const li = document.createElement("li");
        li.className = "goods-item";

        const left = document.createElement("div");
        left.className = "goods-item-left";

        if (g.imageUrl) {
          const img = document.createElement("img");
          img.className = "goods-thumb";
          img.src = g.imageUrl;
          img.alt = g.name;
          img.title = "클릭하여 이미지 확대";
          img.loading = "lazy";
          img.addEventListener("click", () => openImageModal(g.imageUrl, g.name));
          left.appendChild(img);
        } else {
          const placeholder = document.createElement("div");
          placeholder.className = "goods-thumb-empty";
          placeholder.setAttribute("aria-hidden", "true");
          left.appendChild(placeholder);
        }

        const infoDiv = document.createElement("div");
        infoDiv.className = "goods-info";
        const stockHtml =
          g.stock !== null && g.stock !== undefined
            ? `<span class="goods-stock${g.stock === 0 ? " is-soldout" : ""}">(잔고: ${g.stock})</span>`
            : "";
        infoDiv.innerHTML = `<span class="goods-item-name">${escapeHtml(g.name)}</span>${stockHtml}`;
        left.appendChild(infoDiv);

        const right = document.createElement("div");
        right.className = "goods-item-right";

        const priceSpan = document.createElement("span");
        priceSpan.className = g.price === null || g.price === undefined ? "goods-price is-unset" : "goods-price";
        priceSpan.textContent = formatPrice(g.price);
        right.appendChild(priceSpan);

        const addBtn = document.createElement("button");
        addBtn.type = "button";
        addBtn.className = "add-cart-btn";
        addBtn.title = "장바구니에 담기";
        addBtn.setAttribute("aria-label", `${g.name} 장바구니에 담기`);
        addBtn.textContent = "+";
        addBtn.addEventListener("click", () => {
          addToCart(booth, g);
          addBtn.textContent = "✔";
          addBtn.classList.add("is-added");
          setTimeout(() => {
            addBtn.textContent = "+";
            addBtn.classList.remove("is-added");
          }, 900);
        });
        right.appendChild(addBtn);

        li.appendChild(left);
        li.appendChild(right);
        el.detailGoodsList.appendChild(li);
      });
    }

    // 수정 제보 / 작가 자율 수정 폼 채우기 (기본 닫힘)
    const isAuthor = isVerifiedAuthorForBooth(booth);
    const canEditStock = isAuthor || !!state.adminUser;
    el.editFormBlock.classList.add("hidden");
    el.editBoothNameInput.value = booth.name;
    el.editArtistInput.value = booth.artist;
    el.editSnsInput.value = booth.sns;
    renderGoodsEditorRows(booth.goods);
    el.editGoodsRows.classList.toggle("hide-stock", !canEditStock);
    const editGoodsLabel = document.getElementById("editGoodsLabel");
    if (editGoodsLabel) {
      editGoodsLabel.textContent = canEditStock
        ? "판매 제품 (이름 · 가격 · 잔고 · 이미지)"
        : "판매 제품 (이름 · 가격 · 이미지)";
    }
    if (el.editNoteInput) el.editNoteInput.value = "";
    el.editSavedMsg.textContent = "";

    el.toggleEditBtn.textContent = isAuthor ? "작가 직접 수정" : "정보 수정 제보";
    if (el.editFormTitle) {
      el.editFormTitle.textContent = isAuthor ? "작가 자율 수정 (즉시 반영)" : "정보 수정 제보하기";
    }
    if (el.editFormNotice) {
      el.editFormNotice.textContent = isAuthor
        ? "X 작가 인증이 완료된 부스입니다. 저장 시 관리자 승인 없이 즉시 지도에 반영됩니다."
        : "제보하신 내용은 관리자 확인 및 승인 후 지도에 반영됩니다. (부스 작가님은 X 로그인 후 즉시 수정 가능)";
    }
    if (el.saveEditBtn) {
      el.saveEditBtn.textContent = isAuthor ? "즉시 저장하기" : "승인 요청 보내기";
    }
    if (el.editNoteField) {
      el.editNoteField.classList.toggle("hidden", isAuthor);
    }
    if (el.verifyXAuthorBtn) {
      el.verifyXAuthorBtn.classList.toggle("hidden", !state.xUser || isAuthor || !booth.sns);
    }

    // 메모
    el.detailMemoInput.value = state.user.memos[booth.id] || "";
    el.memoSavedMsg.textContent = "";

    el.detailPanel.classList.remove("hidden");
    if (state.view !== "list") {
      updateSelectedBoothOnMap();
    }
  }

  function updateSelectedBoothOnMap() {
    el.boothMapSvg.querySelectorAll(".booth-group.is-selected").forEach((node) => {
      node.classList.remove("is-selected");
    });
    if (!state.selectedId) return;
    const target = el.boothMapSvg.querySelector(
      `.booth-group[data-booth-id="${CSS.escape(state.selectedId)}"]`
    );
    if (target) {
      target.classList.add("is-selected");
      if (target.parentNode) target.parentNode.appendChild(target);
    }
  }

  function closeDetail() {
    state.selectedId = null;
    el.detailPanel.classList.add("hidden");
    if (state.view !== "list") {
      updateSelectedBoothOnMap();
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
    const targetScale = booth.zone === "B" ? 1.85 : booth.zone === "D" ? 1.45 : 1.7;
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

    if (el.congestionBtnGroup) {
      el.congestionBtnGroup.addEventListener("click", async (e) => {
        const btn = e.target.closest(".congestion-btn");
        if (!btn || !state.selectedId) return;
        if (!fbEnabled || !fbDb) {
          alert("실시간 혼잡도 기능은 Firebase 연결이 필요합니다.");
          return;
        }
        const level = btn.dataset.level;
        const boothId = state.selectedId;
        const now = Date.now();
        const lastAt = state.congestionCooldowns[boothId] || 0;
        if (now - lastAt < 60000) {
          const remain = Math.ceil((60000 - (now - lastAt)) / 1000);
          alert(`도배 방지를 위해 ${remain}초 후 다시 제보할 수 있습니다.`);
          return;
        }
        state.congestionCooldowns[boothId] = now;
        try {
          const rawBooth = BOOTHS.find((b) => b.id === boothId);
          const info = rawBooth ? getBoothInfo(rawBooth) : null;
          const isAuthor = info ? isVerifiedAuthorForBooth(info) : false;
          await fbDb.collection("booth_congestion").doc(boothId).set({
            level,
            updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
            reporterType: isAuthor ? "author" : "visitor"
          });
        } catch (err) {
          delete state.congestionCooldowns[boothId];
          alert("혼잡도 제보 실패: " + err.message);
        }
      });
    }

    if (el.addGoodsRowBtn) {
      el.addGoodsRowBtn.addEventListener("click", () => addGoodsEditorRow());
    }

    if (el.verifyXAuthorBtn) {
      el.verifyXAuthorBtn.addEventListener("click", async () => {
        if (!state.selectedId) return;
        const { workerUrl } = getXAuthConfig();
        if (!workerUrl) {
          alert("data/firebase-config.js의 X_AUTH_CONFIG.workerUrl을 먼저 설정해 주세요.");
          return;
        }
        if (!fbEnabled || !fbAuth || !fbAuth.currentUser || !state.xUser) {
          alert("먼저 상단의 '𝕏 작가 로그인'을 해주세요.");
          return;
        }

        el.verifyXAuthorBtn.disabled = true;
        el.verifyXAuthorBtn.textContent = "자동 인증 중...";
        try {
          const idToken = await fbAuth.currentUser.getIdToken();
          const res = await fetch(`${workerUrl}/verify-booth`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${idToken}`
            },
            body: JSON.stringify({ boothId: state.selectedId })
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || "인증 실패");
          alert(data.message || "X 작가 인증이 완료되었습니다!");
          selectBooth(state.selectedId);
        } catch (err) {
          alert("X 작가 인증 실패: " + (err.message || err));
        } finally {
          el.verifyXAuthorBtn.disabled = false;
          el.verifyXAuthorBtn.textContent = "X 작가 인증하기";
        }
      });
    }

    el.saveEditBtn.addEventListener("click", async () => {
      if (!state.selectedId) return;
      if (!fbEnabled || !fbDb) {
        alert("관리자 승인 기능을 사용하려면 data/firebase-config.js에 Firebase 설정을 먼저 입력해야 합니다.");
        return;
      }

      const rawBooth = BOOTHS.find((b) => b.id === state.selectedId);
      if (!rawBooth) return;
      const currentBooth = getBoothInfo(rawBooth);
      const isAuthor = isVerifiedAuthorForBooth(currentBooth);

      const name = el.editBoothNameInput.value.trim();
      const artist = el.editArtistInput.value.trim();
      const sns = el.editSnsInput.value.trim();
      const goods = collectGoodsFromEditor();
      const note = el.editNoteInput ? el.editNoteInput.value.trim() : "";

      if (!name && !artist && !sns && goods.length === 0) {
        alert("부스 이름, 작가 이름, SNS, 판매 제품 중 최소 한 가지는 입력해 주세요.");
        return;
      }

      el.saveEditBtn.disabled = true;
      try {
        if (isAuthor) {
          await fbDb.collection("approved_booths").doc(rawBooth.id).set(
            {
              name: name || rawBooth.name,
              artist,
              sns,
              goods,
              authorUids: currentBooth.authorUids && currentBooth.authorUids.length
                ? currentBooth.authorUids
                : [state.xUser.uid],
              updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
              updatedBy: `@${state.xUser.handle || state.xUser.uid}`
            },
            { merge: true }
          );
          el.editSavedMsg.textContent = "즉시 반영되었습니다!";
        } else {
          await fbDb.collection("edit_requests").add({
            boothId: rawBooth.id,
            boothCode: rawBooth.displayCode,
            boothName: name || rawBooth.name,
            artist,
            sns,
            goods,
            note,
            status: "pending",
            createdAt: firebase.firestore.FieldValue.serverTimestamp()
          });
          el.editSavedMsg.textContent = "제보가 접수되었습니다! 관리자 승인 후 반영됩니다.";
        }
        setTimeout(() => {
          el.editFormBlock.classList.add("hidden");
          el.editSavedMsg.textContent = "";
        }, 2000);
      } catch (err) {
        alert("저장 중 오류가 발생했습니다: " + err.message);
      } finally {
        el.saveEditBtn.disabled = false;
      }
    });

    if (el.xLoginBtn) {
      el.xLoginBtn.addEventListener("click", async () => {
        if (!fbEnabled || !fbAuth) {
          alert("Firebase 설정이 필요합니다.");
          return;
        }
        if (state.xUser) {
          if (confirm(`현재 @${state.xUser.handle || "작가"} 계정으로 로그인되어 있습니다. 로그아웃할까요?`)) {
            state.user.loginRole = "";
            state.user.xHandle = "";
            saveUserState();
            await fbAuth.signOut();
          }
          return;
        }
        const { clientId, workerUrl } = getXAuthConfig();
        if (!clientId || !workerUrl) {
          alert("X OAuth 2.0 연동을 위해 data/firebase-config.js에 workerUrl을 입력해 주세요.");
          return;
        }
        try {
          const codeVerifier = generateRandomString(64);
          const codeChallenge = await sha256Base64Url(codeVerifier);
          const oauthState = generateRandomString(24);
          const redirectUri = `${window.location.origin}${window.location.pathname}`;

          sessionStorage.setItem("x_oauth_verifier", codeVerifier);
          sessionStorage.setItem("x_oauth_state", oauthState);
          sessionStorage.setItem("x_oauth_redirect", redirectUri);

          const authUrl = new URL("https://twitter.com/i/oauth2/authorize");
          authUrl.searchParams.set("response_type", "code");
          authUrl.searchParams.set("client_id", clientId);
          authUrl.searchParams.set("redirect_uri", redirectUri);
          authUrl.searchParams.set("scope", "users.read tweet.read");
          authUrl.searchParams.set("state", oauthState);
          authUrl.searchParams.set("code_challenge", codeChallenge);
          authUrl.searchParams.set("code_challenge_method", "S256");

          window.location.href = authUrl.toString();
        } catch (err) {
          alert("X 로그인 시작 실패: " + err.message);
        }
      });
    }

    if (el.cartBtn) {
      el.cartBtn.addEventListener("click", () => {
        renderCartModal();
        el.cartModal.classList.remove("hidden");
      });
    }
    if (el.closeCartModalBtn) {
      el.closeCartModalBtn.addEventListener("click", () => {
        el.cartModal.classList.add("hidden");
      });
    }
    if (el.clearCartBtn) {
      el.clearCartBtn.addEventListener("click", () => {
        if (!state.user.cart || state.user.cart.length === 0) return;
        if (confirm("장바구니를 모두 비울까요?")) {
          state.user.cart = [];
          saveUserState();
          renderCartModal();
        }
      });
    }
    if (el.cartModal) {
      el.cartModal.addEventListener("click", (e) => {
        if (e.target === el.cartModal) el.cartModal.classList.add("hidden");
      });
    }

    if (el.closeImageModalBtn) {
      el.closeImageModalBtn.addEventListener("click", () => {
        el.imageModal.classList.add("hidden");
      });
    }
    if (el.imageModal) {
      el.imageModal.addEventListener("click", (e) => {
        if (e.target === el.imageModal) el.imageModal.classList.add("hidden");
      });
    }

    el.adminLoginBtn.addEventListener("click", async () => {
      if (!fbEnabled || !fbAuth) {
        alert("data/firebase-config.js에 Firebase 설정을 입력한 뒤 사용할 수 있습니다.");
        return;
      }
      try {
        state.user.loginRole = "admin";
        saveUserState();
        const provider = new firebase.auth.GoogleAuthProvider();
        provider.setCustomParameters({ prompt: "select_account" });
        await fbAuth.signInWithPopup(provider);
      } catch (err) {
        alert("로그인 실패: " + err.message);
      }
    });

    el.adminLogoutBtn.addEventListener("click", async () => {
      state.user.loginRole = "";
      saveUserState();
      if (fbAuth) await fbAuth.signOut();
    });

    el.adminInboxBtn.addEventListener("click", () => {
      renderAdminRequests();
      el.adminModal.classList.remove("hidden");
    });

    el.closeAdminModalBtn.addEventListener("click", () => {
      el.adminModal.classList.add("hidden");
    });

    el.backupDataBtn.addEventListener("click", downloadBackupJson);

    el.addAdminBtn.addEventListener("click", addExtraAdmin);

    el.adminModal.addEventListener("click", (e) => {
      if (e.target === el.adminModal) el.adminModal.classList.add("hidden");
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

  async function handleXRedirectCallback() {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    const returnedState = params.get("state");
    const errParam = params.get("error");

    if (errParam) {
      window.history.replaceState({}, document.title, window.location.pathname);
      alert("X 로그인이 취소되었거나 실패했습니다: " + errParam);
      return;
    }
    if (!code || !returnedState) return;

    const savedState = sessionStorage.getItem("x_oauth_state");
    const codeVerifier = sessionStorage.getItem("x_oauth_verifier");
    const redirectUri = sessionStorage.getItem("x_oauth_redirect") || `${window.location.origin}${window.location.pathname}`;
    sessionStorage.removeItem("x_oauth_state");
    sessionStorage.removeItem("x_oauth_verifier");
    sessionStorage.removeItem("x_oauth_redirect");
    window.history.replaceState({}, document.title, window.location.pathname);

    if (!savedState || savedState !== returnedState || !codeVerifier) {
      alert("보안 검증(state)에 실패했습니다. 다시 로그인해 주세요.");
      return;
    }

    const { workerUrl } = getXAuthConfig();
    if (!workerUrl) return;

    try {
      const res = await fetch(`${workerUrl}/auth/x`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, codeVerifier, redirectUri })
      });
      const data = await res.json();
      if (!res.ok || !data.customToken) {
        throw new Error(data.error || "X 로그인 인증에 실패했습니다.");
      }
      state.user.loginRole = "author";
      state.user.xHandle = data.xHandle || "";
      saveUserState();
      await fbAuth.signInWithCustomToken(data.customToken);
    } catch (err) {
      alert("X 로그인 처리 실패: " + (err.message || err));
    }
  }

  // ================= Firebase 초기화 & 관리자 승인 =================
  function initFirebase() {
    const cfg = window.FIREBASE_CONFIG;
    if (!cfg || !cfg.apiKey || typeof firebase === "undefined") {
      return;
    }

    try {
      if (!firebase.apps.length) {
        firebase.initializeApp(cfg);
      }
      if (cfg.measurementId && typeof firebase.analytics === "function") {
        firebase.analytics();
      }
      fbAuth = firebase.auth();
      fbDb = firebase.firestore();
      fbEnabled = true;

      // X OAuth 2.0 리디렉션 콜백 처리
      handleXRedirectCallback();

      // 승인된 부스 정보 실시간 구독 (모든 사용자에게 표시)
      fbDb.collection("approved_booths").onSnapshot((snap) => {
        const next = {};
        snap.forEach((doc) => {
          next[doc.id] = doc.data();
        });
        state.approvedBooths = next;
        refreshAll();
        if (state.selectedId) selectBooth(state.selectedId);
      });

      // 실시간 현장 혼잡도 구독 (모든 사용자에게 표시)
      fbDb.collection("booth_congestion").onSnapshot((snap) => {
        const next = {};
        snap.forEach((doc) => {
          next[doc.id] = doc.data();
        });
        state.congestion = next;
        refreshAll();
        if (state.selectedId) selectBooth(state.selectedId);
      });

      // 인증 상태 감시 (X 작가 로그인 + Google 관리자 로그인 분리 처리)
      fbAuth.onAuthStateChanged(async (user) => {
        if (!user) {
          state.adminUser = null;
          state.isSuperAdmin = false;
          state.xUser = null;
          updateAdminUi();
          updateXUi();
          if (state.selectedId) selectBooth(state.selectedId);
          return;
        }

        if (user.uid.startsWith("x:") || state.user.loginRole === "author") {
          let claimHandle = "";
          try {
            const tokenRes = await user.getIdTokenResult();
            claimHandle = (tokenRes && tokenRes.claims && tokenRes.claims.xHandle) || "";
          } catch (_) {}
          const handle = claimHandle || state.user.xHandle || user.displayName || "작가";
          state.xUser = { uid: user.uid, handle, email: user.email || "" };
          state.adminUser = null;
          state.isSuperAdmin = false;
          updateXUi();
          updateAdminUi();
          if (state.selectedId) selectBooth(state.selectedId);
          return;
        }

        state.xUser = null;
        updateXUi();

        const emailHash = await sha256Hex(user.email || "");
        const isSuper = emailHash === SUPER_ADMIN_HASH;
        let allowed = isSuper || isStaticAdminEmail(user.email);
        if (!allowed && fbDb) {
          try {
            const doc = await fbDb.collection("admins").doc(user.email).get();
            allowed = doc.exists;
          } catch (_) {
            allowed = false;
          }
        }
        if (!allowed) {
          alert("관리자 권한이 없는 계정입니다.");
          await fbAuth.signOut();
          return;
        }
        state.adminUser = user;
        state.isSuperAdmin = isSuper;
        updateAdminUi();
      });
    } catch (err) {
      console.warn("Firebase 초기화 실패:", err);
    }
  }

  function updateAdminUi() {
    const isAdmin = !!state.adminUser;
    const isSuper = !!state.isSuperAdmin;
    el.adminLoginBtn.classList.toggle("hidden", isAdmin);
    el.adminInboxBtn.classList.toggle("hidden", !isAdmin);
    el.adminLogoutBtn.classList.toggle("hidden", !isAdmin);
    el.adminManageBox.classList.toggle("hidden", !isSuper);

    if (unsubscribePending) {
      unsubscribePending();
      unsubscribePending = null;
    }
    if (unsubscribeAdmins) {
      unsubscribeAdmins();
      unsubscribeAdmins = null;
    }

    if (isAdmin && fbDb) {
      el.adminAccountLabel.textContent = `관리자: ${state.adminUser.email}`;
      unsubscribePending = fbDb
        .collection("edit_requests")
        .where("status", "==", "pending")
        .onSnapshot((snap) => {
          const list = [];
          snap.forEach((doc) => {
            list.push({ reqId: doc.id, ...doc.data() });
          });
          state.pendingRequests = list;
          el.pendingBadge.textContent = String(list.length);
          if (!el.adminModal.classList.contains("hidden")) {
            renderAdminRequests();
          }
        });

      if (isSuper) {
        unsubscribeAdmins = fbDb.collection("admins").onSnapshot((snap) => {
          const emails = [];
          snap.forEach((doc) => emails.push(doc.id));
          state.extraAdmins = emails;
          renderAdminChips();
        });
      }
    } else {
      state.pendingRequests = [];
      state.extraAdmins = [];
      el.pendingBadge.textContent = "0";
      el.adminModal.classList.add("hidden");
    }
  }

  function renderAdminChips() {
    const container = el.adminEmailChips;
    container.innerHTML = "";
    const superEmail = state.adminUser ? state.adminUser.email : "";
    const allExtras = state.extraAdmins.filter((e) => e !== superEmail);
    if (allExtras.length === 0) {
      container.innerHTML = `<span style="font-size:12px;color:var(--text-muted)">추가된 관리자가 없습니다.</span>`;
      return;
    }
    allExtras.forEach((email) => {
      const chip = document.createElement("span");
      chip.className = "admin-chip";
      chip.innerHTML = `${escapeHtml(email)} <button type="button" title="삭제">✕</button>`;
      chip.querySelector("button").addEventListener("click", () => removeExtraAdmin(email));
      container.appendChild(chip);
    });
  }

  async function addExtraAdmin() {
    if (!fbDb || !state.adminUser || !state.isSuperAdmin) return;
    const email = el.newAdminEmailInput.value.trim().toLowerCase();
    if (!email || !email.includes("@")) {
      alert("올바른 Gmail 주소를 입력해 주세요.");
      return;
    }
    try {
      await fbDb.collection("admins").doc(email).set({
        addedBy: state.adminUser.email,
        addedAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      el.newAdminEmailInput.value = "";
    } catch (err) {
      alert("관리자 추가 실패: " + err.message);
    }
  }

  async function removeExtraAdmin(email) {
    if (!fbDb || !state.adminUser || !state.isSuperAdmin) return;
    try {
      await fbDb.collection("admins").doc(email).delete();
    } catch (err) {
      alert("관리자 삭제 실패: " + err.message);
    }
  }

  function renderAdminRequests() {
    const container = el.adminRequestsList;
    container.innerHTML = "";
    if (state.pendingRequests.length === 0) {
      container.innerHTML = `<div class="empty-goods">대기 중인 수정 제보가 없습니다.</div>`;
      return;
    }

    state.pendingRequests.forEach((req) => {
      const card = document.createElement("div");
      card.className = "req-card";

      if (req.requestType === "author_verify") {
        const cleanHandle = String(req.xHandle || "").replace(/^@/, "");
        const handleLink = cleanHandle
          ? `<a class="sns-link" style="display:inline" href="https://x.com/${encodeURIComponent(cleanHandle)}" target="_blank" rel="noopener noreferrer">@${escapeHtml(cleanHandle)} ↗</a>`
          : "(핸들 미확인)";
        card.innerHTML = `
          <div class="req-card-head">
            <span class="req-booth-title">[${escapeHtml(req.boothCode || req.boothId)}] ${escapeHtml(req.boothName || "")}</span>
            <span class="req-meta" style="background:#0f172a;color:#fff;padding:2px 8px;border-radius:999px">𝕏 작가 인증 신청</span>
          </div>
          <div class="req-diff">
            <div><strong>신청 X 아이디:</strong> ${handleLink}</div>
            <div><strong>신청 Google 계정:</strong> ${escapeHtml(req.authorEmail || "(미확인)")}</div>
            <div><strong>부스 등록 SNS:</strong> ${escapeHtml(req.sns || "(미등록)")}</div>
            <div><strong>승인 시 권한:</strong> 이후 관리자 승인 없이 해당 부스 즉시 수정 가능</div>
          </div>
          <div class="req-actions">
            <button type="button" class="btn-reject">반려</button>
            <button type="button" class="btn-approve">작가 인증 승인</button>
          </div>
        `;
      } else {
        const normalizedGoods = normalizeGoodsList(req.goods);
        const goodsText =
          normalizedGoods.length > 0
            ? normalizedGoods
                .map((g) => {
                  const stockPart = g.stock !== null && g.stock !== undefined ? ` (잔고: ${g.stock})` : "";
                  const pricePart = g.price !== null && g.price !== undefined ? ` ${formatPrice(g.price)}` : "";
                  return `${g.name}${stockPart}${pricePart}`;
                })
                .join(", ")
            : "(없음)";
        const noteText = req.note ? `<div><strong>제보 메모:</strong> ${escapeHtml(req.note)}</div>` : "";
        card.innerHTML = `
          <div class="req-card-head">
            <span class="req-booth-title">[${escapeHtml(req.boothCode || req.boothId)}] ${escapeHtml(req.boothName || "")}</span>
            <span class="req-meta">대기중</span>
          </div>
          <div class="req-diff">
            <div><strong>부스 이름:</strong> ${escapeHtml(req.boothName || "(변경 없음)")}</div>
            <div><strong>작가 이름:</strong> ${escapeHtml(req.artist || "(없음)")}</div>
            <div><strong>SNS:</strong> ${escapeHtml(req.sns || "(없음)")}</div>
            <div><strong>파는 굿즈:</strong> ${escapeHtml(goodsText)}</div>
            ${noteText}
          </div>
          <div class="req-actions">
            <button type="button" class="btn-reject">반려</button>
            <button type="button" class="btn-approve">승인 및 반영</button>
          </div>
        `;
      }

      card.querySelector(".btn-approve").addEventListener("click", () => approveRequest(req));
      card.querySelector(".btn-reject").addEventListener("click", () => rejectRequest(req.reqId));
      container.appendChild(card);
    });
  }

  async function approveRequest(req) {
    if (!fbDb || !state.adminUser) return;
    try {
      const batch = fbDb.batch();
      const boothRef = fbDb.collection("approved_booths").doc(req.boothId);
      if (req.requestType === "author_verify") {
        if (!req.authorUid) {
          alert("작가 UID 정보가 없어 승인할 수 없습니다.");
          return;
        }
        batch.set(
          boothRef,
          {
            authorUids: firebase.firestore.FieldValue.arrayUnion(req.authorUid),
            updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
            approvedBy: state.adminUser.email
          },
          { merge: true }
        );
      } else {
        batch.set(
          boothRef,
          {
            name: req.boothName || "",
            artist: req.artist || "",
            sns: req.sns || "",
            goods: Array.isArray(req.goods) ? req.goods : [],
            updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
            approvedBy: state.adminUser.email
          },
          { merge: true }
        );
      }
      const reqRef = fbDb.collection("edit_requests").doc(req.reqId);
      batch.update(reqRef, {
        status: "approved",
        reviewedAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      await batch.commit();
    } catch (err) {
      alert("승인 처리 실패: " + err.message);
    }
  }

  async function rejectRequest(reqId) {
    if (!fbDb || !state.adminUser) return;
    try {
      await fbDb.collection("edit_requests").doc(reqId).update({
        status: "rejected",
        reviewedAt: firebase.firestore.FieldValue.serverTimestamp()
      });
    } catch (err) {
      alert("반려 처리 실패: " + err.message);
    }
  }

  function downloadBackupJson() {
    const mergedBooths = BOOTHS.map((b) => getBoothInfo(b));
    const payload = {
      exportedAt: new Date().toISOString(),
      totalBooths: mergedBooths.length,
      booths: mergedBooths,
      pendingRequests: state.pendingRequests
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const dateStr = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `seco-trickcal-backup-${dateStr}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  // 초기화
  function init() {
    bindEvents();
    setupPanAndZoom();
    initFirebase();
    updateStats();
    switchView("C", true);
  }

  init();
})();
