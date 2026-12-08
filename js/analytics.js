/**
 * MoneyWise 3D — Three.js 3D Visualizations & Chart.js Comparative Graphs
 * Lazy-loaded on section activation; supports interactive drag-rotate, wheel zoom,
 * hover raycast tooltips, responsive resize, and 2D chart fallback when WebGL is unavailable.
 */
(function (window) {
  'use strict';

  const FALLBACK_COLORS = [
    '#8b5cf6', '#06b6d4', '#3b82f6', '#10b981',
    '#f59e0b', '#ec4899', '#6366f1', '#14b8a6',
    '#f43f5e', '#a855f7', '#eab308', '#0ea5e9'
  ];

  let isInitialized = false;
  let isActiveSection = false;
  let use2DFallback = false;
  let webglFailureReason = '';
  let autoRotateEnabled = true;
  let threeLoadPromise = null;

  let analyticsState = {
    year: new Date().getFullYear(),
    period: 'current_month',
    categories: [],
    totalExpense: 0,
    monthlyTrends: [],
    goalProgress: {
      totalSavedAmount: 0,
      totalTargetAmount: 0,
      overallCompletionPct: 0
    }
  };

  const scenes = {
    donut: null,
    bar: null,
    ring: null
  };

  let incomeExpenseChart = null;
  let fallbackDonutChart = null;
  let fallbackBarChart = null;
  let fallbackRingChart = null;
  let animFrameId = null;

  function ensureThreeLoaded() {
    if (typeof THREE !== 'undefined') return Promise.resolve(true);
    if (threeLoadPromise) return threeLoadPromise;

    threeLoadPromise = new Promise((resolve) => {
      const existing = document.querySelector('script[data-mw3d-three]');
      if (existing) {
        existing.addEventListener('load', () => resolve(typeof THREE !== 'undefined'), { once: true });
        existing.addEventListener('error', () => resolve(false), { once: true });
        return;
      }

      const script = document.createElement('script');
      script.src = 'https://cdn.jsdelivr.net/npm/@vladkrutenyuk/three-umd/dist/three.umd.min.js';
      script.async = true;
      script.dataset.mw3dThree = '1';
      script.onload = () => resolve(typeof THREE !== 'undefined');
      script.onerror = () => {
        const fallback = document.createElement('script');
        fallback.src = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js';
        fallback.async = true;
        fallback.onload = () => resolve(typeof THREE !== 'undefined');
        fallback.onerror = () => resolve(false);
        document.head.appendChild(fallback);
      };
      document.head.appendChild(script);
    });

    return threeLoadPromise;
  }

  function detectWebGLContext() {
    if (typeof THREE === 'undefined') {
      return { ok: false, reason: 'Three.js library not loaded' };
    }
    try {
      const testCanvas = document.createElement('canvas');
      const gl =
        testCanvas.getContext('webgl2', { failIfMajorPerformanceCaveat: false }) ||
        testCanvas.getContext('webgl', { failIfMajorPerformanceCaveat: false }) ||
        testCanvas.getContext('experimental-webgl', { failIfMajorPerformanceCaveat: false });
      if (!gl) {
        return { ok: false, reason: 'WebGL context unavailable in browser' };
      }
      return { ok: true, reason: '' };
    } catch (err) {
      return { ok: false, reason: err && err.message ? err.message : 'WebGL blocked' };
    }
  }

  function syncModeBadge() {
    const lbl = document.getElementById('renderModeLabel');
    if (lbl) {
      lbl.textContent = use2DFallback ? 'Mode: 2D Lite' : 'Mode: 3D WebGL';
    }
  }

  function renderSectionMarkup() {
    const section = document.getElementById('section-analytics');
    if (!section) return;

    const currentYear = new Date().getFullYear();
    const yearOptions = [currentYear - 2, currentYear - 1, currentYear, currentYear + 1]
      .map((y) => `<option value="${y}" ${y === currentYear ? 'selected' : ''}>${y}</option>`)
      .join('');

    section.innerHTML = `
      <div class="glass-card analytics-toolbar">
        <div class="analytics-toolbar-left">
          <div class="form-group" style="margin:0;">
            <select id="analyticsPeriodSelect" class="form-select form-input-sm">
              <option value="current_month">Current Month (Categories)</option>
              <option value="previous_month">Previous Month (Categories)</option>
              <option value="current_year">Full Year (Categories)</option>
              <option value="all_time">All Time (Categories)</option>
            </select>
          </div>

          <div class="form-group" style="margin:0;">
            <select id="analyticsYearSelect" class="form-select form-input-sm">
              ${yearOptions}
            </select>
          </div>
        </div>

        <div class="analytics-toolbar-right">
          <button type="button" id="toggleAutoRotateBtn" class="btn btn-secondary btn-sm">
            <i data-lucide="rotate-cw"></i>
            <span id="autoRotateLabel">Auto-Rotate: ON</span>
          </button>
          <button type="button" id="toggleRenderModeBtn" class="btn btn-secondary btn-sm">
            <i data-lucide="cpu"></i>
            <span id="renderModeLabel">${use2DFallback ? 'Mode: 2D Lite' : 'Mode: 3D WebGL'}</span>
          </button>
        </div>
      </div>

      <div class="analytics-grid-2">
        <div class="glass-card viz-card">
          <div class="viz-header">
            <div>
              <h3>3D Category Donut Chart</h3>
              <p>Drag to rotate • Scroll to zoom • Hover segments for share</p>
            </div>
            <span class="muted-tag" id="donutTotalBadge">₹0.00</span>
          </div>
          <div id="donutStage" class="viz-stage">
            <span class="viz-overlay-badge">Expense Share</span>
            <div id="donutTooltip" class="viz-tooltip hidden"></div>
          </div>
          <div id="donutLegend" class="viz-legend"></div>
        </div>

        <div class="glass-card viz-card">
          <div class="viz-header">
            <div>
              <h3>3D Monthly Expense Bars</h3>
              <p>Multi-month expense comparison across the selected year</p>
            </div>
            <span class="muted-tag" id="barYearBadge">${currentYear}</span>
          </div>
          <div id="barStage" class="viz-stage">
            <span class="viz-overlay-badge">Monthly Outflow</span>
            <div id="barTooltip" class="viz-tooltip hidden"></div>
          </div>
          <div id="barLegend" class="viz-legend"></div>
        </div>

        <div class="glass-card viz-card">
          <div class="viz-header">
            <div>
              <h3>Income vs Expense Graph</h3>
              <p>12-month cashflow comparison and monthly net savings trend</p>
            </div>
            <span class="muted-tag">12-Month Trend</span>
          </div>
          <div id="incExpStage" class="viz-stage chart-mode">
            <canvas id="analyticsIncomeExpenseCanvas"></canvas>
          </div>
        </div>

        <div class="glass-card viz-card">
          <div class="viz-header">
            <div>
              <h3>3D Savings Progress Ring</h3>
              <p>Animated savings ring tracking current progress toward goals</p>
            </div>
            <span class="muted-tag" id="ringPctBadge">0.0%</span>
          </div>
          <div id="ringStage" class="viz-stage">
            <span class="viz-overlay-badge">Goal Progress</span>
            <div id="ringTooltip" class="viz-tooltip hidden"></div>
          </div>
          <div class="savings-ring-summary">
            <div class="ring-metric">
              <span>Current Saved</span>
              <strong id="ringSavedVal">₹0.00</strong>
            </div>
            <div class="ring-metric">
              <span>Target Total</span>
              <strong id="ringTargetVal">₹0.00</strong>
            </div>
            <div class="ring-metric">
              <span>Completion</span>
              <strong id="ringPctVal">0.00%</strong>
            </div>
          </div>
        </div>
      </div>

      <div class="glass-card category-analysis-card">
        <div class="viz-header">
          <div>
            <h3>Category Analysis</h3>
            <p>Highest spending categories ranked by share of total expenses</p>
          </div>
          <span class="muted-tag" id="highestCatBadge">Top Spender: --</span>
        </div>
        <div id="categoryAnalysisList" class="category-rank-list">
          <div class="empty-state">Loading category breakdown...</div>
        </div>
      </div>
    `;

    if (window.lucide) lucide.createIcons();
    bindAnalyticsControls();
  }

  function setLoadingState(loading) {
    const stages = ['donutStage', 'barStage', 'ringStage'];
    stages.forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      let loader = el.querySelector('.viz-loader');
      if (loading && !loader) {
        loader = document.createElement('div');
        loader.className = 'viz-empty-overlay viz-loader';
        loader.innerHTML = '<div class="skeleton" style="width:160px;height:22px;"></div>';
        el.appendChild(loader);
      } else if (!loading && loader) {
        loader.remove();
      }
    });
  }

  function showStageEmpty(stageId, message) {
    const stage = document.getElementById(stageId);
    if (!stage) return;
    let emptyEl = stage.querySelector('.viz-empty-msg');
    if (!message) {
      if (emptyEl) emptyEl.remove();
      return;
    }
    if (!emptyEl) {
      emptyEl = document.createElement('div');
      emptyEl.className = 'viz-empty-overlay viz-empty-msg';
      stage.appendChild(emptyEl);
    }
    emptyEl.textContent = message;
  }

  function createThreeScene(container, cameraPos) {
    if (!container) return null;

    const check = detectWebGLContext();
    if (!check.ok) {
      webglFailureReason = check.reason;
      use2DFallback = true;
      syncModeBadge();
      return null;
    }

    container.querySelectorAll('canvas').forEach((c) => c.remove());

    const width = Math.max(280, container.clientWidth || 420);
    const height = Math.max(240, container.clientHeight || 300);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    camera.position.set(cameraPos[0], cameraPos[1], cameraPos[2]);
    camera.lookAt(0, 0, 0);

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'default'
      });
    } catch (err) {
      webglFailureReason = err && err.message ? err.message : 'WebGLRenderer error';
      console.error('Three.js WebGLRenderer failed:', err);
      use2DFallback = true;
      syncModeBadge();
      return null;
    }

    webglFailureReason = '';
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.insertBefore(renderer.domElement, container.firstChild);

    scene.add(new THREE.AmbientLight(0xffffff, 0.9));

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.25);
    keyLight.position.set(5, 8, 6);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x22d3ee, 0.85);
    rimLight.position.set(-5, -3, -4);
    scene.add(rimLight);

    const group = new THREE.Group();
    scene.add(group);

    const ctrl = {
      container,
      scene,
      camera,
      renderer,
      group,
      pickables: [],
      isDragging: false,
      prevX: 0,
      prevY: 0,
      targetRotX: 0.45,
      targetRotY: 0.25,
      zoomDist: camera.position.length()
    };

    const onPointerDown = (e) => {
      ctrl.isDragging = true;
      ctrl.prevX = e.clientX;
      ctrl.prevY = e.clientY;
    };

    const onPointerMove = (e) => {
      const rect = container.getBoundingClientRect();
      const tooltipId = container.id === 'donutStage'
        ? 'donutTooltip'
        : container.id === 'barStage'
          ? 'barTooltip'
          : 'ringTooltip';
      const tooltip = document.getElementById(tooltipId);

      if (ctrl.isDragging) {
        const dx = e.clientX - ctrl.prevX;
        const dy = e.clientY - ctrl.prevY;
        ctrl.targetRotY += dx * 0.01;
        ctrl.targetRotX = Math.max(-1.2, Math.min(1.2, ctrl.targetRotX + dy * 0.008));
        ctrl.prevX = e.clientX;
        ctrl.prevY = e.clientY;
        if (tooltip) tooltip.classList.add('hidden');
        return;
      }

      if (tooltip && ctrl.pickables.length > 0 && rect.width > 0 && rect.height > 0) {
        const mouse = new THREE.Vector2(
          ((e.clientX - rect.left) / rect.width) * 2 - 1,
          -((e.clientY - rect.top) / rect.height) * 2 + 1
        );
        const raycaster = new THREE.Raycaster();
        raycaster.setFromCamera(mouse, camera);
        const hits = raycaster.intersectObjects(ctrl.pickables, false);
        if (hits.length > 0 && hits[0].object.userData && hits[0].object.userData.label) {
          tooltip.textContent = hits[0].object.userData.label;
          tooltip.style.left = `${e.clientX - rect.left}px`;
          tooltip.style.top = `${e.clientY - rect.top}px`;
          tooltip.classList.remove('hidden');
        } else {
          tooltip.classList.add('hidden');
        }
      }
    };

    const onPointerUpOrLeave = () => {
      ctrl.isDragging = false;
      const tooltipId = container.id === 'donutStage'
        ? 'donutTooltip'
        : container.id === 'barStage'
          ? 'barTooltip'
          : 'ringTooltip';
      document.getElementById(tooltipId)?.classList.add('hidden');
    };

    const onWheel = (e) => {
      e.preventDefault();
      ctrl.zoomDist = Math.max(3.2, Math.min(14, ctrl.zoomDist + e.deltaY * 0.004));
      const dir = camera.position.clone().normalize();
      camera.position.copy(dir.multiplyScalar(ctrl.zoomDist));
    };

    container.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUpOrLeave);
    container.addEventListener('pointerleave', onPointerUpOrLeave);
    container.addEventListener('wheel', onWheel, { passive: false });

    ctrl.dispose = () => {
      container.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUpOrLeave);
      container.removeEventListener('pointerleave', onPointerUpOrLeave);
      container.removeEventListener('wheel', onWheel);
      renderer.dispose();
    };

    return ctrl;
  }

  function render2DDonutFallback(stage, cats) {
    stage?.classList.add('chart-mode');
    scenes.donut?.dispose?.();
    scenes.donut = null;

    stage?.querySelectorAll('canvas').forEach((c) => c.remove());
    const canvas = document.createElement('canvas');
    canvas.id = 'fallbackDonutCanvas';
    stage?.insertBefore(canvas, stage.firstChild);

    if (fallbackDonutChart) fallbackDonutChart.destroy();
    if (!canvas || typeof Chart === 'undefined') return;

    const note = webglFailureReason ? `2D Lite (${webglFailureReason})` : null;
    showStageEmpty('donutStage', cats.length === 0 ? 'No expense records for this period.' : note);
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';

    fallbackDonutChart = new Chart(canvas.getContext('2d'), {
      type: 'doughnut',
      data: {
        labels: cats.length ? cats.map((c) => c.category) : ['No Expenses'],
        datasets: [{
          data: cats.length ? cats.map((c) => c.amount) : [1],
          backgroundColor: cats.length
            ? cats.map((c, i) => c.color || FALLBACK_COLORS[i % FALLBACK_COLORS.length])
            : [isDark ? 'rgba(148,163,184,0.18)' : 'rgba(15,23,42,0.1)'],
          borderWidth: 0
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '62%',
        plugins: { legend: { labels: { color: isDark ? '#cbd5e1' : '#334155' } } }
      }
    });
  }

  function build3DDonut() {
    const stage = document.getElementById('donutStage');
    const legend = document.getElementById('donutLegend');
    const currency = window.MoneyWiseDB.state.settings.currency_code || 'INR';
    const cats = analyticsState.categories || [];

    if (legend) {
      legend.innerHTML = cats.slice(0, 8).map((c, idx) => {
        const color = c.color || FALLBACK_COLORS[idx % FALLBACK_COLORS.length];
        return `<span class="legend-item"><span class="legend-swatch" style="background:${color};"></span>${window.MoneyWiseApp.escapeHtml(c.category)} (${c.percentage}%)</span>`;
      }).join('');
    }

    if (use2DFallback) {
      render2DDonutFallback(stage, cats);
      return;
    }

    if (!scenes.donut) {
      scenes.donut = createThreeScene(stage, [0, 3.8, 5.4]);
    }
    if (use2DFallback || !scenes.donut) {
      render2DDonutFallback(stage, cats);
      return;
    }

    stage?.classList.remove('chart-mode');
    if (fallbackDonutChart) {
      fallbackDonutChart.destroy();
      fallbackDonutChart = null;
    }

    const ctrl = scenes.donut;
    while (ctrl.group.children.length > 0) {
      ctrl.group.remove(ctrl.group.children[0]);
    }
    ctrl.pickables = [];

    if (cats.length === 0 || analyticsState.totalExpense <= 0) {
      showStageEmpty('donutStage', 'No expense transactions available to render 3D Donut.');
      ctrl.renderer.render(ctrl.scene, ctrl.camera);
      return;
    }
    showStageEmpty('donutStage', null);

    let startAngle = 0;
    const outerR = 1.85;
    const innerR = 0.95;
    const depth = 0.55;

    cats.forEach((cat, idx) => {
      const share = cat.amount / analyticsState.totalExpense;
      const sweep = share * Math.PI * 2;
      if (sweep <= 0.005) return;

      const shape = new THREE.Shape();
      shape.absarc(0, 0, outerR, startAngle, startAngle + sweep, false);
      shape.absarc(0, 0, innerR, startAngle + sweep, startAngle, true);
      shape.closePath();

      const geom = new THREE.ExtrudeGeometry(shape, {
        depth,
        bevelEnabled: true,
        bevelThickness: 0.04,
        bevelSize: 0.03,
        bevelSegments: 2
      });
      geom.rotateX(-Math.PI / 2);

      const hex = cat.color || FALLBACK_COLORS[idx % FALLBACK_COLORS.length];
      const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(hex),
        roughness: 0.3,
        metalness: 0.2
      });

      const mesh = new THREE.Mesh(geom, mat);
      mesh.userData = {
        label: `${cat.category}: ${window.MoneyWiseApp.formatCurrency(cat.amount, currency)} (${cat.percentage}%)`
      };
      ctrl.group.add(mesh);
      ctrl.pickables.push(mesh);

      startAngle += sweep;
    });

    ctrl.group.rotation.x = ctrl.targetRotX;
    ctrl.group.rotation.y = ctrl.targetRotY;
    ctrl.renderer.render(ctrl.scene, ctrl.camera);
  }

  function render2DBarFallback(stage, months, hasExpenses) {
    stage?.classList.add('chart-mode');
    scenes.bar?.dispose?.();
    scenes.bar = null;

    stage?.querySelectorAll('canvas').forEach((c) => c.remove());
    const canvas = document.createElement('canvas');
    canvas.id = 'fallbackBarCanvas';
    stage?.insertBefore(canvas, stage.firstChild);

    if (fallbackBarChart) fallbackBarChart.destroy();
    if (!canvas || typeof Chart === 'undefined') return;

    showStageEmpty('barStage', !hasExpenses ? 'No monthly expense records for this year.' : null);
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';

    fallbackBarChart = new Chart(canvas.getContext('2d'), {
      type: 'bar',
      data: {
        labels: months.map((m) => m.monthLabel),
        datasets: [{
          label: 'Monthly Expenses',
          data: months.map((m) => m.expense),
          backgroundColor: 'rgba(139, 92, 246, 0.8)',
          borderRadius: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { labels: { color: isDark ? '#cbd5e1' : '#334155' } } },
        scales: {
          x: { ticks: { color: isDark ? '#cbd5e1' : '#334155' }, grid: { display: false } },
          y: { ticks: { color: isDark ? '#cbd5e1' : '#334155' }, grid: { color: 'rgba(148,163,184,0.12)' } }
        }
      }
    });
  }

  function build3DBar() {
    const stage = document.getElementById('barStage');
    const legend = document.getElementById('barLegend');
    const currency = window.MoneyWiseDB.state.settings.currency_code || 'INR';
    const months = analyticsState.monthlyTrends || [];
    const hasExpenses = months.some((m) => m.expense > 0);

    if (legend) {
      legend.innerHTML = `<span class="legend-item"><span class="legend-swatch" style="background:#8b5cf6;"></span>Monthly Expense Bars (${analyticsState.year})</span>`;
    }

    if (use2DFallback) {
      render2DBarFallback(stage, months, hasExpenses);
      return;
    }

    if (!scenes.bar) {
      scenes.bar = createThreeScene(stage, [0, 3.4, 8.8]);
    }
    if (use2DFallback || !scenes.bar) {
      render2DBarFallback(stage, months, hasExpenses);
      return;
    }

    stage?.classList.remove('chart-mode');
    if (fallbackBarChart) {
      fallbackBarChart.destroy();
      fallbackBarChart = null;
    }

    const ctrl = scenes.bar;
    while (ctrl.group.children.length > 0) {
      ctrl.group.remove(ctrl.group.children[0]);
    }
    ctrl.pickables = [];

    if (!hasExpenses) {
      showStageEmpty('barStage', `No expense data recorded in ${analyticsState.year}.`);
      ctrl.renderer.render(ctrl.scene, ctrl.camera);
      return;
    }
    showStageEmpty('barStage', null);

    const baseGeom = new THREE.BoxGeometry(8.6, 0.16, 1.4);
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x312e81, roughness: 0.6, metalness: 0.2 });
    const baseMesh = new THREE.Mesh(baseGeom, baseMat);
    baseMesh.position.set(0, -0.08, 0);
    ctrl.group.add(baseMesh);

    const maxExp = Math.max(...months.map((m) => m.expense), 1);
    const spacing = 0.68;
    const startX = -((months.length - 1) * spacing) / 2;

    months.forEach((m, idx) => {
      const ratio = m.expense / maxExp;
      const height = Math.max(0.08, ratio * 3.1);
      const geom = new THREE.BoxGeometry(0.42, height, 0.42);
      const hex = FALLBACK_COLORS[idx % FALLBACK_COLORS.length];
      const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(hex),
        roughness: 0.3,
        metalness: 0.2
      });
      const barMesh = new THREE.Mesh(geom, mat);
      barMesh.position.set(startX + idx * spacing, height / 2, 0);
      barMesh.userData = {
        label: `${m.monthLabel} ${m.year}: ${window.MoneyWiseApp.formatCurrency(m.expense, currency)}`
      };
      ctrl.group.add(barMesh);
      ctrl.pickables.push(barMesh);
    });

    ctrl.group.rotation.x = ctrl.targetRotX;
    ctrl.group.rotation.y = ctrl.targetRotY;
    ctrl.renderer.render(ctrl.scene, ctrl.camera);
  }

  function buildIncomeExpenseGraph() {
    const canvas = document.getElementById('analyticsIncomeExpenseCanvas');
    if (!canvas || typeof Chart === 'undefined') return;
    if (incomeExpenseChart) incomeExpenseChart.destroy();

    const months = analyticsState.monthlyTrends || [];
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const textColor = isDark ? '#cbd5e1' : '#334155';
    const gridColor = isDark ? 'rgba(148, 163, 184, 0.12)' : 'rgba(15, 23, 42, 0.08)';

    incomeExpenseChart = new Chart(canvas.getContext('2d'), {
      type: 'line',
      data: {
        labels: months.map((m) => m.monthLabel),
        datasets: [
          {
            label: 'Income',
            data: months.map((m) => m.income),
            borderColor: '#10b981',
            backgroundColor: 'rgba(16, 185, 129, 0.14)',
            fill: true,
            tension: 0.35
          },
          {
            label: 'Expenses',
            data: months.map((m) => m.expense),
            borderColor: '#8b5cf6',
            backgroundColor: 'rgba(139, 92, 246, 0.14)',
            fill: true,
            tension: 0.35
          },
          {
            label: 'Net Savings',
            data: months.map((m) => m.savings),
            borderColor: '#06b6d4',
            borderDash: [5, 5],
            tension: 0.35
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { labels: { color: textColor } } },
        scales: {
          x: { ticks: { color: textColor }, grid: { display: false } },
          y: { ticks: { color: textColor }, grid: { color: gridColor } }
        }
      }
    });
  }

  function render2DRingFallback(stage, saved, target) {
    stage?.classList.add('chart-mode');
    scenes.ring?.dispose?.();
    scenes.ring = null;

    stage?.querySelectorAll('canvas').forEach((c) => c.remove());
    const canvas = document.createElement('canvas');
    canvas.id = 'fallbackRingCanvas';
    stage?.insertBefore(canvas, stage.firstChild);

    if (fallbackRingChart) fallbackRingChart.destroy();
    if (!canvas || typeof Chart === 'undefined') return;

    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    fallbackRingChart = new Chart(canvas.getContext('2d'), {
      type: 'doughnut',
      data: {
        labels: ['Saved', 'Remaining'],
        datasets: [{
          data: target > 0 ? [saved, Math.max(0, target - saved)] : [0, 1],
          backgroundColor: ['#06b6d4', isDark ? 'rgba(148,163,184,0.16)' : 'rgba(15,23,42,0.1)'],
          borderWidth: 0
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '72%',
        plugins: { legend: { labels: { color: isDark ? '#cbd5e1' : '#334155' } } }
      }
    });
  }

  function build3DSavingsRing() {
    const stage = document.getElementById('ringStage');
    const currency = window.MoneyWiseDB.state.settings.currency_code || 'INR';
    const gp = analyticsState.goalProgress || {};
    const saved = Number(gp.totalSavedAmount) || 0;
    const target = Number(gp.totalTargetAmount) || 0;
    const pct = target > 0 ? Math.min(100, (saved / target) * 100) : 0;

    document.getElementById('ringPctBadge').textContent = `${pct.toFixed(1)}%`;
    document.getElementById('ringSavedVal').textContent = window.MoneyWiseApp.formatCurrency(saved, currency);
    document.getElementById('ringTargetVal').textContent = window.MoneyWiseApp.formatCurrency(target, currency);
    document.getElementById('ringPctVal').textContent = `${pct.toFixed(2)}%`;

    if (use2DFallback) {
      render2DRingFallback(stage, saved, target);
      return;
    }

    if (!scenes.ring) {
      scenes.ring = createThreeScene(stage, [0, 0.3, 5.2]);
    }
    if (use2DFallback || !scenes.ring) {
      render2DRingFallback(stage, saved, target);
      return;
    }

    stage?.classList.remove('chart-mode');
    if (fallbackRingChart) {
      fallbackRingChart.destroy();
      fallbackRingChart = null;
    }

    const ctrl = scenes.ring;
    while (ctrl.group.children.length > 0) {
      ctrl.group.remove(ctrl.group.children[0]);
    }
    ctrl.pickables = [];

    showStageEmpty('ringStage', target <= 0 ? 'Create a Savings Goal to visualize target progress.' : null);

    const trackGeom = new THREE.TorusGeometry(1.45, 0.14, 20, 64);
    const trackMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.2 });
    const trackMesh = new THREE.Mesh(trackGeom, trackMat);
    ctrl.group.add(trackMesh);

    const arcLen = Math.max(0.05, (pct / 100) * Math.PI * 2);
    const progGeom = new THREE.TorusGeometry(1.45, 0.22, 24, 64, arcLen);
    const progMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x0891b2,
      emissiveIntensity: 0.25,
      roughness: 0.25,
      metalness: 0.3
    });
    const progMesh = new THREE.Mesh(progGeom, progMat);
    progMesh.rotation.z = Math.PI / 2;
    progMesh.userData = {
      label: `Savings Progress: ${pct.toFixed(1)}% (${window.MoneyWiseApp.formatCurrency(saved, currency)} / ${window.MoneyWiseApp.formatCurrency(target, currency)})`
    };
    ctrl.group.add(progMesh);
    ctrl.pickables.push(progMesh);

    ctrl.group.rotation.x = ctrl.targetRotX;
    ctrl.group.rotation.y = ctrl.targetRotY;
    ctrl.renderer.render(ctrl.scene, ctrl.camera);
  }

  function renderCategoryAnalysis() {
    const listEl = document.getElementById('categoryAnalysisList');
    const topBadge = document.getElementById('highestCatBadge');
    const totalBadge = document.getElementById('donutTotalBadge');
    if (!listEl) return;

    const currency = window.MoneyWiseDB.state.settings.currency_code || 'INR';
    const cats = analyticsState.categories || [];

    if (totalBadge) {
      totalBadge.textContent = `Total: ${window.MoneyWiseApp.formatCurrency(analyticsState.totalExpense, currency)}`;
    }

    if (cats.length === 0) {
      if (topBadge) topBadge.textContent = 'Top Spender: None';
      listEl.innerHTML = '<div class="empty-state">No category expense records available for the selected period.</div>';
      return;
    }

    const top = cats[0];
    if (topBadge) {
      topBadge.textContent = `Top Spender: ${top.category} (${top.percentage}%)`;
    }

    listEl.innerHTML = cats.map((c, idx) => {
      const color = c.color || FALLBACK_COLORS[idx % FALLBACK_COLORS.length];
      const isTop = idx === 0;
      return `
        <div class="category-rank-row ${isTop ? 'top-spender' : ''}">
          <div class="cat-name-cell">
            <span class="legend-swatch" style="background:${color};"></span>
            <span>${window.MoneyWiseApp.escapeHtml(c.category)}</span>
          </div>
          <div class="cat-bar-track">
            <div class="cat-bar-fill" style="width:${Math.min(100, c.percentage)}%;background:${color};"></div>
          </div>
          <div class="cat-stat-cell">
            <strong>${window.MoneyWiseApp.formatCurrency(c.amount, currency)}</strong>
            <span>${c.percentage.toFixed(1)}% • ${c.count} txn${c.count === 1 ? '' : 's'}</span>
          </div>
        </div>
      `;
    }).join('');
  }

  function startAnimationLoop() {
    if (animFrameId) cancelAnimationFrame(animFrameId);

    const tick = () => {
      animFrameId = requestAnimationFrame(tick);
      if (!isActiveSection || use2DFallback) return;

      ['donut', 'bar', 'ring'].forEach((key) => {
        const ctrl = scenes[key];
        if (!ctrl) return;
        if (autoRotateEnabled && !ctrl.isDragging) {
          ctrl.targetRotY += 0.006;
        }
        ctrl.group.rotation.y += (ctrl.targetRotY - ctrl.group.rotation.y) * 0.12;
        ctrl.group.rotation.x += (ctrl.targetRotX - ctrl.group.rotation.x) * 0.12;
        ctrl.renderer.render(ctrl.scene, ctrl.camera);
      });
    };

    tick();
  }

  function handleResize() {
    if (!isInitialized) return;
    ['donut', 'bar', 'ring'].forEach((key) => {
      const ctrl = scenes[key];
      if (!ctrl || !ctrl.container) return;
      const w = Math.max(280, ctrl.container.clientWidth || 420);
      const h = Math.max(240, ctrl.container.clientHeight || 300);
      ctrl.camera.aspect = w / h;
      ctrl.camera.updateProjectionMatrix();
      ctrl.renderer.setSize(w, h);
    });
  }

  async function loadAnalyticsData() {
    if (!isInitialized) renderSectionMarkup();
    setLoadingState(true);

    const hasThree = await ensureThreeLoaded();
    if (!hasThree) {
      webglFailureReason = 'Three.js library not loaded';
      use2DFallback = true;
      syncModeBadge();
    } else if (webglFailureReason === 'Three.js library not loaded') {
      webglFailureReason = '';
      use2DFallback = false;
      syncModeBadge();
    }

    const period = document.getElementById('analyticsPeriodSelect')?.value || 'current_month';
    const year = parseInt(document.getElementById('analyticsYearSelect')?.value, 10) || new Date().getFullYear();
    analyticsState.period = period;
    analyticsState.year = year;

    document.getElementById('barYearBadge').textContent = String(year);

    try {
      const [catRes, trendRes, goalRes] = await Promise.all([
        window.MoneyWiseAPI.call('getCategoryAnalytics', { period, year }),
        window.MoneyWiseAPI.call('getIncomeExpenseComparison', { year }),
        window.MoneyWiseAPI.call('getGoalProgress', {})
      ]);

      analyticsState.categories = (catRes.data && catRes.data.categories) || [];
      analyticsState.totalExpense = (catRes.data && catRes.data.totalExpense) || 0;
      analyticsState.monthlyTrends = Array.isArray(trendRes.data) ? trendRes.data : [];
      analyticsState.goalProgress = goalRes.data || analyticsState.goalProgress;

      build3DDonut();
      build3DBar();
      buildIncomeExpenseGraph();
      build3DSavingsRing();
      renderCategoryAnalysis();
    } catch (err) {
      window.MoneyWiseApp?.showToast(err.message || 'Failed to load 3D analytics data.', 'error');
    } finally {
      setLoadingState(false);
    }
  }

  function bindAnalyticsControls() {
    document.getElementById('analyticsPeriodSelect')?.addEventListener('change', () => loadAnalyticsData());
    document.getElementById('analyticsYearSelect')?.addEventListener('change', () => loadAnalyticsData());

    document.getElementById('toggleAutoRotateBtn')?.addEventListener('click', () => {
      autoRotateEnabled = !autoRotateEnabled;
      const lbl = document.getElementById('autoRotateLabel');
      if (lbl) lbl.textContent = `Auto-Rotate: ${autoRotateEnabled ? 'ON' : 'OFF'}`;
    });

    document.getElementById('toggleRenderModeBtn')?.addEventListener('click', async () => {
      if (use2DFallback) {
        const hasThree = await ensureThreeLoaded();
        const check = hasThree ? detectWebGLContext() : { ok: false, reason: 'Three.js library not loaded' };
        if (!check.ok) {
          webglFailureReason = check.reason;
          window.MoneyWiseApp?.showToast(`3D WebGL unavailable: ${check.reason}`, 'error');
          return;
        }
        webglFailureReason = '';
        use2DFallback = false;
      } else {
        use2DFallback = true;
      }
      syncModeBadge();
      build3DDonut();
      build3DBar();
      build3DSavingsRing();
      handleResize();
    });

    window.addEventListener('resize', handleResize);
    document.addEventListener('mw3d:themechange', () => {
      if (isInitialized) {
        buildIncomeExpenseGraph();
        if (use2DFallback) {
          build3DDonut();
          build3DBar();
          build3DSavingsRing();
        }
      }
    });

    document.addEventListener('mw3d:dataupdated', () => {
      if (isActiveSection) loadAnalyticsData();
    });
  }

  function activate() {
    isActiveSection = true;
    if (!isInitialized) {
      renderSectionMarkup();
      isInitialized = true;
      startAnimationLoop();
    }
    loadAnalyticsData();
    setTimeout(handleResize, 60);
  }

  window.MoneyWiseApp?.onSectionActivate('analytics', activate);
  document.addEventListener('click', (e) => {
    const navBtn = e.target.closest('[data-section]');
    if (navBtn && navBtn.dataset.section !== 'analytics') {
      isActiveSection = false;
    }
  });

  window.MoneyWiseAnalytics = {
    activate,
    refresh: loadAnalyticsData
  };
})(window);