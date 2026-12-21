/* =====================================================
   Gym Progress Tracker — Dashboard Shell & Views

   این فایل فقط ناوبری و ویوهای جانبی را نگه می‌دارد:
   تاریخچه، تقویم، برنامه‌ها، بانک حرکات، پشتیبان و تنظیمات.

   صفحه‌ی اصلی داشبورد (renderDesktopDashboard) در
     js/dashboard-overview.js
   (همراه با محاسبات آن) قرار دارد و باید بعد از این فایل لود شود.
===================================================== */

let currentDesktopView = "dashboard";

/* =====================================================
   Navigation Controller
   (Reports page is fully embedded inside Dashboard)
===================================================== */

const VIEW_TITLES = {
    dashboard: "داشبورد مدیریت و تحلیل تمرین",
    workout: "ثبت جلسه تمرینی",
    programs: "برنامه‌های تمرینی",
    history: "تاریخچه کامل تمرینات",
    bank: "بانک جامع حرکات ورزشی",
    calendar: "تقویم تمرینات",
    user: "کاربران",
    help: "راهنما و سوالات متداول",
    backup: "پشتیبان‌گیری و بازیابی داده‌ها",
    settings: "تنظیمات برنامه"
};

/* =====================================================
   Router (hash-based): #/home #/dashboard #/workout #/calendar #/history
   #/programs #/bank #/users #/backup #/help #/settings
   - هر switchView آدرس را به‌روز می‌کند؛ hashchange (Back/Forward/لینک) view را عوض می‌کند.
   - ویزارد و مودال‌ها route جدا ندارند.
   - برای افزودن صفحه: به ROUTE_TO_VIEW / VIEW_TO_ROUTE / ROUTE_TITLES اضافه کن.
===================================================== */
const ROUTE_TO_VIEW = {
    home: "home", dashboard: "dashboard", workout: "workout", calendar: "calendar",
    history: "history", programs: "programs", bank: "bank", users: "user", user: "user",
    backup: "backup", help: "help", settings: "settings"
};
const VIEW_TO_ROUTE = {
    home: "home", dashboard: "dashboard", workout: "workout", calendar: "calendar",
    history: "history", programs: "programs", bank: "bank", user: "users",
    backup: "backup", help: "help", settings: "settings"
};
const ROUTE_TITLES = {
    home: "خانه", dashboard: "داشبورد", workout: "تمرین امروز", calendar: "تقویم تمرین",
    history: "تاریخچه تمرینات", programs: "برنامه‌های تمرینی", bank: "بانک حرکات",
    user: "کاربران", backup: "پشتیبان‌گیری", help: "راهنما", settings: "تنظیمات"
};

function viewFromHash(hash) {
    const m = /^#\/?([A-Za-z]+)\/?(?:\?.*)?$/.exec(hash || "");
    if (!m) return null;
    const key = m[1].toLowerCase();
    return Object.prototype.hasOwnProperty.call(ROUTE_TO_VIEW, key) ? ROUTE_TO_VIEW[key] : null;
}

/* hash لحظه‌ی لود (قبل از اینکه برنامه خودش آن را بازنویسی کند) */
const INITIAL_ROUTE_VIEW = viewFromHash(location.hash);
let routerReady = false;
let routerSuppressUntil = 0;
let routerFocusTimer = null;

function routeHash(view) {
    return VIEW_TO_ROUTE[view] ? "#/" + VIEW_TO_ROUTE[view] : null;
}

function restoreRouteHash() {
    const target = routeHash(currentDesktopView);
    if (target && location.hash !== target) history.replaceState(history.state, "", target);
}

function syncRouteHash(view, opts) {
    if (!routerReady) return;
    const target = routeHash(view);
    if (!target || location.hash === target) return;
    const st = history.state;
    try {
        if (opts && opts.replace) {
            history.replaceState(st, "", target);
        } else if (st && st.modal) {
            /* مودال/ویزاردی که با history.back() بسته می‌شود: بعد از بسته‌شدنش hashchange کاذب نادیده گرفته می‌شود */
            routerSuppressUntil = Date.now() + 800;
            history.replaceState(st, "", target);
        } else if (st && st.subview) {
            history.replaceState(st, "", target);
        } else {
            location.hash = target;
        }
    } catch (e) { /* ignore */ }
}

function focusRouteHeading(view) {
    const el = document.getElementById("view" + capitalize(view));
    if (!el) return;
    let h = view === "home" ? el.querySelector(".gl-hero h1") : null;
    if (!h) {
        h = el.querySelector(":scope > h1.gl-route-h1");
        if (!h) {
            h = document.createElement("h1");
            h.className = "gl-route-h1";
            el.insertBefore(h, el.firstChild);
        }
        h.textContent = ROUTE_TITLES[view] || "";
    }
    h.setAttribute("tabindex", "-1");
    try { h.focus({ preventScroll: true }); } catch (e) { h.focus(); }
}

function routerAfterSwitch(view, opts) {
    syncRouteHash(view, opts);
    document.title = (ROUTE_TITLES[view] || "") + " · GymLog";
    if (!(opts && opts.replace)) window.scrollTo(0, 0);
    clearTimeout(routerFocusTimer);
    /* بعد از رندر کامل (مثلاً صفحه‌ی خانه که gl-ui بعد از switchView می‌سازد) */
    routerFocusTimer = setTimeout(() => focusRouteHeading(view), 0);
}

function startRouter(view) {
    if (routerReady) return;
    routerReady = true;
    switchView(view || INITIAL_ROUTE_VIEW || currentDesktopView, { replace: true });
}

window.addEventListener("hashchange", () => {
    if (!routerReady) return;
    const view = viewFromHash(location.hash);
    if (!view || Date.now() < routerSuppressUntil) { restoreRouteHash(); return; }
    if (view === currentDesktopView) return;
    switchView(view, { fromHash: true });
    if (currentDesktopView !== view) restoreRouteHash();   // مثلاً انصراف از بستن ویزارد
});

/* اگر gl-ui.js لود نشد/دیر شد، با load شروع می‌شود */
window.addEventListener("load", () => startRouter(null));

window.GymLogRouter = {
    initialView: () => INITIAL_ROUTE_VIEW,
    start: startRouter,
    hashFor: routeHash
};

function switchView(viewName, opts) {
    // صفحه‌ی گزارش جداگانه حذف شده؛ به داشبورد هدایت می‌شود
    if (viewName === "reports") viewName = "dashboard";

    if (!VIEW_TITLES[viewName]) return;
    if (typeof settingsReturnView !== "undefined" && settingsReturnView && viewName !== settingsReturnView) {
        settingsReturnView = null;
    }
    currentDesktopView = viewName;

    // 1. Update views visibility
    const targetView = document.getElementById("view" + capitalize(viewName));
    document.querySelectorAll(".app-view").forEach(view => {
        const on = view === targetView;
        view.classList.toggle("active", on);
        view.hidden = !on;
        view.inert = !on;
    });

    // 2. Update mobile tab switcher
    document.querySelectorAll(".mobile-tab-btn").forEach(btn => {
        const on = btn.dataset.nav === viewName;
        btn.classList.toggle("active", on);
        if (on) btn.setAttribute("aria-current", "page");
        else btn.removeAttribute("aria-current");
    });

    // 3. Trigger view-specific renderers
    if (viewName === "dashboard") {
        renderDesktopDashboard();
    } else if (viewName === "programs") {
        renderProgramsView();
    } else if (viewName === "history") {
        renderFullHistoryView();
    } else if (viewName === "bank") {
        renderBankView();
    } else if (viewName === "calendar") {
        renderCalendarView();
    } else if (viewName === "user") {
        if (typeof renderUserView === "function") renderUserView();
    } else if (viewName === "help") {
        renderHelpView();
    } else if (viewName === "backup") {
        renderBackupView();
    } else if (viewName === "settings") {
        renderSettingsView();
    } else if (viewName === "workout") {
        if (typeof renderAll === "function") renderAll();
    }

    routerAfterSwitch(viewName, opts);
}

function capitalize(s) {
    return s.charAt(0).toUpperCase() + s.slice(1);
}

/* =====================================================
   Render Cycle Progress Grid (Week 1..4 Tracker)
===================================================== */
function renderCycleGrid(data) {
    if (!data.programData || !data.programData.sessions) {
        return `<p class="gl-empty-pad">برنامه فعالی بارگذاری نشده است.</p>`;
    }

    const sessionKeys = Object.keys(data.programData.sessions).sort((a, b) => Number(a) - Number(b));
    let html = "";

    for (let wk = 1; wk <= 4; wk++) {
        let sessionItems = "";

        sessionKeys.forEach(sKey => {
            const sNum = Number(sKey);
            const sessInfo = data.programData.sessions[sKey];

            // Find if this session was done in this week
            const matches = (data.cycleWorkouts || []).filter(w => Number(w.week) === wk && Number(w.session) === sNum);
            const doneWorkout = matches.find(isWorkoutDone);
            const progressWorkout = doneWorkout ? null : matches.find(w => !isWorkoutDone(w));
            const isNext = (data.detected.week === wk && data.detected.session === sNum && !doneWorkout && !progressWorkout);

            let itemClass = "dash-cycle-session-item";
            let statusIcon = glIcon("circle", 16);
            let subText = "انجام‌نشده";

            if (doneWorkout) {
                itemClass += " done";
                statusIcon = glIcon("check", 16);
                subText = typeof formatPersianDate === "function" ? formatPersianDate(doneWorkout.date) : doneWorkout.date;
            } else if (progressWorkout) {
                itemClass += " active-next in-progress";
                statusIcon = glIcon("half", 16);
                subText = "در حال انجام";
            } else if (isNext) {
                itemClass += " active-next";
                statusIcon = glIcon("play", 16);
                subText = "جلسه بعدی";
            }

            sessionItems += `
                <div class="${itemClass}" data-week="${wk}" data-session="${sNum}" data-date="${progressWorkout ? esc(progressWorkout.date) : ""}" title="کلیک برای باز کردن جلسه">
                    <div class="dash-cycle-session-info">
                        <strong>جلسه ${toFa(sNum)}: ${esc(sessInfo.title)}</strong>
                        <span>${subText}</span>
                    </div>
                    <span class="dash-cycle-status-icon">${statusIcon}</span>
                </div>
            `;
        });

        html += `
            <div class="dash-cycle-week-col">
                <div class="dash-cycle-week-title">
                    <span>هفته ${toFa(wk)}</span>
                    <span class="dash-cycle-week-badge">${wk === data.detected.week ? "هفته جاری" : ""}</span>
                </div>
                ${sessionItems}
            </div>
        `;
    }

    return html;
}

/* =====================================================
   Workouts Table Snippet (Point 3: Comprehensive display)
===================================================== */
function renderWorkoutsTableSnippet(workoutsList) {
    if (!workoutsList || workoutsList.length === 0) {
        return `<div class="dash-empty-notice">هیچ جلسه تمرینی در این بخش پیدا نشد.</div>`;
    }

    const items = workoutsList.map(w => {
        const isW1S1 = Number(w.week) === 1 && Number(w.session) === 1;
        return {
            w,
            isW1S1,
            dStr: typeof formatPersianDate === "function" ? formatPersianDate(w.date, true) : w.date,
            volStr: Math.round(typeof calculateVolume === "function" ? calculateVolume(w) : 0).toLocaleString("fa-IR"),
            sets: countWorkoutSets(w),
            exCount: countWorkoutExercises(w),
            badges: (isW1S1 ? `<span class="dv-start-badge">آغاز دوره</span>` : "") +
                (isWorkoutDone(w) ? "" : `<span class="dv-progress-badge">در حال انجام</span>`)
        };
    });

    const rows = items.map(i => `
            <tr class="${i.isW1S1 ? 'w1s1-row' : ''}">
                <td><div class="gl-cell-flex"><span>${i.dStr}</span>${i.badges}</div></td>
                <td><strong>هفته ${toFa(i.w.week || 1)}</strong></td>
                <td>جلسه ${toFa(i.w.session || 1)}</td>
                <td>${toFa(i.exCount)} حرکت</td>
                <td>${toFa(i.sets)} ست</td>
                <td><strong>${i.volStr}</strong> <small class="gl-unit">kg×reps</small></td>
                <td><button type="button" class="dash-table-action-btn view-workout-detail-btn" data-id="${i.w.id}">مشاهده جزئیات</button></td>
            </tr>`).join("");

    /* موبایل (زیر ۶۰۰px): هر جلسه یک کارت؛ دکمه‌ی جزئیات همیشه دیده می‌شود */
    const cards = items.map(i => `
            <article class="dash-wk-card ${i.isW1S1 ? 'w1s1-row' : ''}">
                <div class="dash-wk-head"><strong>${i.dStr}</strong><span class="dash-wk-badges">${i.badges}</span></div>
                <div class="dash-wk-sub">هفته ${toFa(i.w.week || 1)} · جلسه ${toFa(i.w.session || 1)}</div>
                <dl class="dash-wk-stats">
                    <div><dt>حرکات</dt><dd>${toFa(i.exCount)}</dd></div>
                    <div><dt>ست‌ها</dt><dd>${toFa(i.sets)}</dd></div>
                    <div><dt>حجم کل</dt><dd>${i.volStr}</dd></div>
                </dl>
                <button type="button" class="dash-table-action-btn view-workout-detail-btn" data-id="${i.w.id}">مشاهده جزئیات</button>
            </article>`).join("");

    return `
        <table class="dash-table">
            <thead>
                <tr><th>تاریخ جلسه</th><th>هفته</th><th>جلسه</th><th>حرکات</th><th>مجموع ست‌ها</th><th>حجم کل</th><th>عملیات</th></tr>
            </thead>
            <tbody>${rows}</tbody>
        </table>
        <div class="dash-wk-cards">${cards}</div>
    `;
}

/* =====================================================
   Workout Detail Modal
===================================================== */
function showWorkoutDetailModal(workout) {
    const old = document.querySelector(".dash-detail-modal-overlay");
    if (old) old.remove();

    const dStr = typeof formatPersianDate === "function" ? formatPersianDate(workout.date, true) : workout.date;
    const vol = typeof calculateVolume === "function" ? calculateVolume(workout) : 0;
    const catalog = typeof getEffectiveCatalog === "function" ? getEffectiveCatalog() : {};

    const exercisesHtml = (workout.exercises || []).filter(ex => countFilledSets(ex) > 0).map((ex, idx) => {
        const exName = catalog[ex.id] ? catalog[ex.id].name : ex.id;
        /* ست خالی نمایش داده نمی‌شود؛ شماره‌ی ست همان شماره‌ی واقعی در فرم می‌ماند */
        const setsHtml = (ex.sets || []).map((s, sIdx) => isSetFilled(s) ? `
            <div class="dv-detail-set">
                <span>ست ${toFa(sIdx + 1)}</span>
                <strong>${isNoWeightExercise(ex.id) ? "" : esc(toFa(s.weight || "—")) + " kg × "}${esc(toFa(s.reps || "—"))}</strong>
            </div>
        ` : "").join("");

        return `
            <div class="dv-detail-ex">
                <h4>${toFa(idx + 1)}. ${esc(exName)}</h4>
                <div class="dv-detail-sets">${setsHtml}</div>
                ${ex.note ? `<p class="dv-detail-note">${ico("note", 14)}${esc(ex.note)}</p>` : ""}
            </div>
        `;
    }).join("");

    const overlay = document.createElement("div");
    overlay.className = "dash-detail-modal-overlay";
    overlay.innerHTML = `
        <div class="dash-detail-modal">
            <div class="dash-detail-modal-header">
                <h3 id="dashDetailTitle">جزئیات تمرین — ${dStr}</h3>
                <button type="button" class="exercise-guide-close" id="closeDetailModalBtn" aria-label="بستن">×</button>
            </div>
            <div class="dv-detail-meta">
                <span>هفته: <strong>${toFa(workout.week)}</strong></span>
                <span>جلسه: <strong>${toFa(workout.session)}</strong></span>
                <span>حجم کل: <strong>${Math.round(vol).toLocaleString("fa-IR")} kg×reps</strong></span>
                <span>ست: <strong>${countWorkoutSets(workout).toLocaleString("fa-IR")}</strong></span>
                ${isWorkoutDone(workout) ? "" : '<span class="dv-progress-badge">در حال انجام</span>'}
            </div>
            ${workout.note ? `<p class="dv-detail-note dv-detail-note-session">${ico("note", 14)}یادداشت جلسه: ${esc(workout.note)}</p>` : ""}
            <div class="dv-detail-body">${exercisesHtml || '<div class="dv-empty">ستی ثبت نشده است.</div>'}</div>
            <button type="button" class="secondary-btn gl-btn-block" id="doneDetailModalBtn">بستن</button>
        </div>
    `;

    const close = openModalHistory("workoutDetail", () => overlay.remove());
    overlay.querySelector("#closeDetailModalBtn").addEventListener("click", close);
    overlay.querySelector("#doneDetailModalBtn").addEventListener("click", close);
    overlay.addEventListener("click", e => { if (e.target === overlay) close(); });

    document.body.appendChild(overlay);
    glDialogAttach(overlay, { dialog: overlay.querySelector(".dash-detail-modal"), labelledby: "dashDetailTitle", onClose: close });
}

/* =====================================================
   Comprehensive Workout History View
===================================================== */

let historySortOrder = "asc"; // Default "asc" so Week 1 Session 1 is right at top
let historyFilterWeek = "all";
let historySearchQuery = "";

function renderFullHistoryView() {
    const container = document.getElementById("viewHistoryContainer");
    if (!container) return;

    const rawWorkouts = typeof getWorkouts === "function" ? getWorkouts() : [];
    const catalog = typeof getEffectiveCatalog === "function" ? getEffectiveCatalog() : {};

    // Filter by week & search query
    let filtered = rawWorkouts.filter(w => {
        if (historyFilterWeek !== "all" && Number(w.week) !== Number(historyFilterWeek)) {
            return false;
        }
        if (historySearchQuery.trim()) {
            const q = historySearchQuery.trim().toLowerCase();
            const dateStr = (w.date || "").toLowerCase();
            const pDateStr = (typeof formatPersianDate === "function" ? formatPersianDate(w.date, true) : "").toLowerCase();
            const weekStr = `هفته ${w.week}`;
            const sessStr = `جلسه ${w.session}`;
            const hasEx = (w.exercises || []).some(ex => {
                const exName = catalog[ex.id] ? catalog[ex.id].name.toLowerCase() : "";
                return ex.id.toLowerCase().includes(q) || exName.includes(q);
            });
            if (!dateStr.includes(q) && !pDateStr.includes(q) && !weekStr.includes(q) && !sessStr.includes(q) && !hasEx) {
                return false;
            }
        }
        return true;
    });

    // Sort order (handles Week 1 Session 1 cleanly)
    filtered.sort((a, b) => {
        const dComp = (a.date || "").localeCompare(b.date || "");
        if (dComp !== 0) {
            return historySortOrder === "asc" ? dComp : -dComp;
        }
        return historySortOrder === "asc" ? (a.id || 0) - (b.id || 0) : (b.id || 0) - (a.id || 0);
    });

    container.innerHTML = `
        <div class="dash-table-card">
            <div class="dash-table-header gl-hist-head">
                <div>
                    <h3 class="gl-hist-title">تاریخچه کامل تمرینات (شامل تمام هفته‌ها و جلسات)</h3>
                    <span class="gl-muted-sm">
                        نمایش ${filtered.length.toLocaleString("fa-IR")} جلسه از مجموع ${rawWorkouts.length.toLocaleString("fa-IR")} تمرین ثبت‌شده (بدون حذف هیچ جلسه‌ای از هفته ۱ جلسه ۱ به بعد)
                    </span>
                </div>
            </div>

            <!-- Filters Bar -->
            <div class="history-filters-bar">
                <select id="historySortSelect" class="history-filter-select" aria-label="ترتیب نمایش جلسات">
                    <option value="asc" ${historySortOrder === "asc" ? "selected" : ""}>ترتیب: از شروع دوره (هفته ۱ جلسه ۱)</option>
                    <option value="desc" ${historySortOrder === "desc" ? "selected" : ""}>ترتیب: جدیدترین جلسه ابتدا</option>
                </select>

                <select id="historyWeekSelect" class="history-filter-select" aria-label="فیلتر بر اساس هفته">
                    <option value="all" ${historyFilterWeek === "all" ? "selected" : ""}>همه هفته‌ها</option>
                    <option value="1" ${historyFilterWeek === "1" ? "selected" : ""}>هفته ۱ (جلسه ۱، ۲، ۳)</option>
                    <option value="2" ${historyFilterWeek === "2" ? "selected" : ""}>هفته ۲</option>
                    <option value="3" ${historyFilterWeek === "3" ? "selected" : ""}>هفته ۳</option>
                    <option value="4" ${historyFilterWeek === "4" ? "selected" : ""}>هفته ۴</option>
                </select>

                <input type="text" id="historySearchInput" class="history-search-input" aria-label="جستجو در تاریخچه تمرینات" placeholder="جستجو بر اساس نام حرکت (فارسی/انگلیسی) یا تاریخ..." value="${esc(historySearchQuery)}">
            </div>

            <div class="dash-table-wrap">
                ${renderWorkoutsTableSnippet(filtered)}
            </div>
        </div>
    `;

    // Hook filter events
    const sortSelect = container.querySelector("#historySortSelect");
    if (sortSelect) {
        sortSelect.addEventListener("change", e => {
            historySortOrder = e.target.value;
            renderFullHistoryView();
        });
    }

    const weekSelect = container.querySelector("#historyWeekSelect");
    if (weekSelect) {
        weekSelect.addEventListener("change", e => {
            historyFilterWeek = e.target.value;
            renderFullHistoryView();
        });
    }

    const searchInput = container.querySelector("#historySearchInput");
    if (searchInput) {
        searchInput.addEventListener("input", e => {
            historySearchQuery = e.target.value;
            renderFullHistoryView();
            const reInp = document.getElementById("historySearchInput");
            if (reInp) {
                reInp.focus();
                reInp.setSelectionRange(reInp.value.length, reInp.value.length);
            }
        });
    }

    // Attach click listeners to workout details buttons
    container.querySelectorAll(".view-workout-detail-btn").forEach(btn => {
        btn.addEventListener("click", () => {
            const wid = Number(btn.dataset.id);
            const target = rawWorkouts.find(w => w.id === wid);
            if (target) showWorkoutDetailModal(target);
        });
    });
}

/* =====================================================
   Point 4: Workout Calendar (Identical to "Today's Workout" Calendar)
   Designed exactly like the datepicker modal in Today's Workout:
   clean, compact, centered card, circular day highlights,
   month navigation, and selected day workout inspection.
===================================================== */

let calendarState = null; // { jy, jm }
let calendarSelectedDate = null;

function isWideCalendar() {
    return !!(window.matchMedia && window.matchMedia("(min-width: 1024px)").matches);
}

function renderCalendarView() {
    const container = document.getElementById("viewCalendarContainer");
    if (!container) return;

    const allWorkouts = typeof getWorkouts === "function" ? getWorkouts() : [];
    const doneWorkouts = allWorkouts.filter(isWorkoutDone);
    const datesSet = new Set(doneWorkouts.map(w => w.date));
    const progressSet = new Set(allWorkouts.filter(w => !isWorkoutDone(w) && !datesSet.has(w.date)).map(w => w.date));
    const todayIso = getToday();
    const fmt = (iso, long) => (typeof formatPersianDate === "function" ? formatPersianDate(iso, long) : iso);
    const vol = w => Math.round(typeof calculateVolume === "function" ? calculateVolume(w) : 0).toLocaleString("fa-IR");

    if (!calendarState) {
        calendarState = typeof isoToJalali === "function" ? isoToJalali(todayIso) : { jy: 1405, jm: 7 };
    }
    if (!calendarSelectedDate) {
        calendarSelectedDate = todayIso;
    }

    const selectedDateWorkouts = allWorkouts.filter(w => w.date === calendarSelectedDate);

    let selectedDayHtml;
    if (selectedDateWorkouts.length > 0) {
        selectedDayHtml = `
            <div class="calendar-day-details-card">
                <div class="calendar-day-head">
                    <strong>تمرین‌های ثبت‌شده در ${fmt(calendarSelectedDate, true)}</strong>
                    <span>${selectedDateWorkouts.length.toLocaleString("fa-IR")} جلسه</span>
                </div>
                ${selectedDateWorkouts.map(w => `
                    <div class="calendar-day-item">
                        <div>
                            <strong>هفته ${toFa(w.week)} · جلسه ${toFa(w.session)}${isWorkoutDone(w) ? "" : ' <span class="dv-progress-badge">در حال انجام</span>'}</strong>
                            <span class="calendar-day-sub">
                                ${countWorkoutExercises(w).toLocaleString("fa-IR")} حرکت · ${countWorkoutSets(w).toLocaleString("fa-IR")} ست · حجم: ${vol(w)} kg×reps
                            </span>
                        </div>
                        <div class="calendar-day-actions">
                            <button type="button" class="dash-table-action-btn cal-view-detail-btn" data-id="${w.id}">مشاهده جزئیات</button>
                            <button type="button" class="dash-table-action-btn cal-open-workout-btn" data-session="${w.session}" data-week="${w.week}" data-date="${w.date}">رفتن به جلسه</button>
                        </div>
                    </div>
                `).join("")}
            </div>
        `;
    } else {
        selectedDayHtml = `
            <div class="calendar-day-details-card calendar-day-empty">
                <p>در تاریخ ${fmt(calendarSelectedDate, true)} هیچ تمرینی ثبت نشده است.</p>
                <button type="button" class="secondary-btn" id="calRecordNewDateBtn">${ico("edit")}ثبت تمرین برای این روز</button>
            </div>
        `;
    }

    const weekdays = (typeof PERSIAN_WEEKDAY_LABELS !== "undefined" ? PERSIAN_WEEKDAY_LABELS : [])
        .slice().reverse().map(l => `<span>${l}</span>`).join("");
    const monthNames = typeof PERSIAN_MONTH_NAMES !== "undefined" ? PERSIAN_MONTH_NAMES : [];
    const wide = isWideCalendar();

        if (wide) {
        /* دسکتاپ: دو ماه قبل، ماه جاری، یک ماه بعد؛ با قبل/بعد یک ماه جابه‌جا می‌شود */
        const todayJ = typeof isoToJalali === "function" ? isoToJalali(todayIso) : { jy: 0, jm: 0 };
        const shift = off => {
            let m = calendarState.jm + off, y = calendarState.jy;
            while (m < 1) { m += 12; y -= 1; }
            while (m > 12) { m -= 12; y += 1; }
            return { jy: y, jm: m };
        };
        const months = [-2, -1, 0, 1].map(shift);
        let rangeCount = 0;

        const cards = months.map(({ jy, jm }) => {
            const len = jalaliMonthLength(jy, jm);
            const start = jalaliToIsoDate(jy, jm, 1);
            const end = jalaliToIsoDate(jy, jm, len);
            const count = doneWorkouts.filter(w => w.date >= start && w.date <= end).length;
            rangeCount += count;
            const isCurrent = todayJ.jy === jy && todayJ.jm === jm;
            const yFa = toFa(jy);
            return `
                <section class="cal-month-card ${isCurrent ? "current" : ""}">
                    <header>
                        <h4>${monthNames[jm - 1] || jm} ${yFa}</h4>
                        <span>${count ? count.toLocaleString("fa-IR") + " جلسه" : ""}</span>
                    </header>
                    <div class="date-picker-weekdays">${weekdays}</div>
                    <div class="date-picker-grid">${buildDatePickerGrid(jy, jm, calendarSelectedDate, todayIso, datesSet, progressSet)}</div>
                </section>`;
        }).join("");

        const first = months[0], last = months[3];
        const fa4 = n => toFa(n);
        const rangeTitle = `${monthNames[first.jm - 1]} ${fa4(first.jy)} تا ${monthNames[last.jm - 1]} ${fa4(last.jy)}`;

        container.innerHTML = `
            <div class="cal-wide">
                <div class="cal-wide-main">
                    <div class="cal-wide-bar">
                        <div class="cal-wide-nav">
                            <button type="button" class="date-picker-nav" id="calPrevBtn" aria-label="ماه قبل">‹</button>
                            <h3>${rangeTitle}</h3>
                            <button type="button" class="date-picker-nav" id="calNextBtn" aria-label="ماه بعد">›</button>
                            <button type="button" class="secondary-btn cal-today-btn" id="calTodayBtn">امروز</button>
                        </div>
                        <span class="cal-wide-count">${rangeCount.toLocaleString("fa-IR")} جلسه در این بازه</span>
                    </div>
                    <div class="cal-year-grid">${cards}</div>
                    <div class="date-picker-legend"><span class="date-picker-legend-circle"></span> جلسه‌ی پایان‌یافته <span class="date-picker-legend-circle in-progress"></span> در حال انجام</div>
                </div>
                <aside class="cal-wide-side">${selectedDayHtml}</aside>
            </div>
        `;
    
    } else {
        /* موبایل: نمای یک ماه */
        const monthName = monthNames[calendarState.jm - 1] || `ماه ${calendarState.jm}`;
        container.innerHTML = `
            <div class="gl-cal-mobile">
                <div class="date-picker-modal gl-cal-mobile-card">
                    <div class="date-picker-header">
                        <button type="button" class="date-picker-nav" id="calPrevBtn" aria-label="ماه قبل">‹</button>
                        <h3 class="gl-cal-title">${monthName} ${toFa(calendarState.jy)}</h3>
                        <button type="button" class="date-picker-nav" id="calNextBtn" aria-label="ماه بعد">›</button>
                    </div>
                    <div class="date-picker-weekdays">${weekdays}</div>
                    <div class="date-picker-grid">
                        ${buildDatePickerGrid(calendarState.jy, calendarState.jm, calendarSelectedDate, todayIso, datesSet, progressSet)}
                    </div>
                    <div class="date-picker-legend">
                        <span class="date-picker-legend-circle"></span> جلسه‌ی پایان‌یافته
                        <span class="date-picker-legend-circle in-progress"></span> در حال انجام
                    </div>
                </div>
                <div class="gl-cal-day">${selectedDayHtml}</div>
            </div>
        `;
    }

    container.querySelector("#calPrevBtn").addEventListener("click", () => {
        calendarState.jm -= 1;
        if (calendarState.jm < 1) { calendarState.jm = 12; calendarState.jy -= 1; }
        renderCalendarView();
    });

    container.querySelector("#calNextBtn").addEventListener("click", () => {
        calendarState.jm += 1;
        if (calendarState.jm > 12) { calendarState.jm = 1; calendarState.jy += 1; }
        renderCalendarView();
    });

    const todayBtn = container.querySelector("#calTodayBtn");
    if (todayBtn) {
        todayBtn.addEventListener("click", () => {
            calendarState = typeof isoToJalali === "function" ? isoToJalali(todayIso) : calendarState;
            calendarSelectedDate = todayIso;
            renderCalendarView();
        });
    }

    container.querySelectorAll(".date-picker-day:not(.empty)").forEach(cell => {
        cell.addEventListener("click", () => {
            calendarSelectedDate = cell.dataset.iso;
            renderCalendarView();
        });
    });

    container.querySelectorAll(".cal-view-detail-btn").forEach(btn => {
        btn.addEventListener("click", () => {
            const target = allWorkouts.find(w => w.id === Number(btn.dataset.id));
            if (target) showWorkoutDetailModal(target);
        });
    });

    container.querySelectorAll(".cal-open-workout-btn").forEach(btn => {
        btn.addEventListener("click", () => {
            const sNum = Number(btn.dataset.session);
            const wNum = Number(btn.dataset.week);
            const dVal = btn.dataset.date;
            if (sNum) currentSession = sNum;
            if (wNum && weekNumber) weekNumber.value = wNum;
            if (dVal && workoutDate) {
                workoutDate.value = dVal;
                if (typeof updatePersianWorkoutDate === "function") updatePersianWorkoutDate();
            }
            switchView("workout");
        });
    });

    const newDateBtn = container.querySelector("#calRecordNewDateBtn");
    if (newDateBtn) {
        newDateBtn.addEventListener("click", () => {
            if (workoutDate) {
                workoutDate.value = calendarSelectedDate;
                if (typeof updatePersianWorkoutDate === "function") updatePersianWorkoutDate();
            }
            switchView("workout");
        });
    }
}

/* با تغییر اندازه‌ی پنجره بین حالت موبایل (یک ماه) و دسکتاپ (یک سال) جابه‌جا شود */
if (window.matchMedia) {
    const calMq = window.matchMedia("(min-width: 1024px)");
    const onCalMqChange = () => { if (currentDesktopView === "calendar") renderCalendarView(); };
    if (calMq.addEventListener) calMq.addEventListener("change", onCalMqChange);
    else if (calMq.addListener) calMq.addListener(onCalMqChange);
}

/* =====================================================
   Programs View with Dedicated Clear Box (Requirement 3)
===================================================== */
async function deleteProgramFlow(mKey) {
    const month = workoutPrograms[mKey];
    if (!month) return;

    if (!(await glConfirm(`برنامه «${month.title}» حذف شود؟\nاین کار قابل بازگشت نیست؛ بهتر است قبلش پشتیبان بگیری.`,
        { title: "حذف برنامه", ok: "حذف برنامه", danger: true }))) return;

    const count = getWorkouts().filter(w => w.month === mKey).length;
    let withWorkouts = false;
    if (count > 0) {
        const choice = await glDialog({
            title: "سوابق این برنامه",
            message: `${count.toLocaleString("fa-IR")} جلسه‌ی تمرین برای این برنامه ثبت شده است. با سوابق چه کنیم؟`,
            dismissValue: null,
            focusIndex: 1,
            buttons: [
                { label: "حذف برنامه و سوابق", value: "all", danger: true },
                { label: "فقط حذف برنامه (سوابق بماند)", value: "keep", primary: true },
                { label: "انصراف", value: null }
            ]
        });
        if (choice === null) return;
        withWorkouts = choice === "all";
    }

    try {
        await deleteProgram(mKey, null, withWorkouts);
    } catch (err) {
        toast("حذف برنامه انجام نشد. دوباره تلاش کن.", "warning");
        return;
    }

    workoutPrograms = buildWorkoutPrograms(getEffectiveCatalog(), getEffectiveProgramsRaw());
    currentMonth = getLatestMonthKey();
    viewingMonth = currentMonth;
    if (currentMonth) {
        const d = detectNextWeekAndSession(currentMonth);
        currentSession = d.session;
        if (weekNumber) weekNumber.value = d.week;
    }
    renderAll();
    renderProgramsView();
    toast("برنامه حذف شد.");
}

/* فایل نمونه‌ی برنامه: نشان می‌دهد فایل قابل بارگذاری چه ساختاری دارد */
function downloadSampleProgramFile() {
    const sample = {
        _help: [
            "این یک فایل نمونه برای بارگذاری برنامه‌ی تمرینی در GymLog است. فایل خودت را با همین ساختار بساز.",
            "programsRaw: هر کلید یک برنامه است (مثلاً month1). title عنوان برنامه است.",
            "sessions: هر کلید شماره‌ی جلسه است (\"1\"، \"2\"، …) و title عنوان آن جلسه.",
            "exercises: فهرست حرکات به‌ترتیب اجرا. id باید شناسه‌ی حرکت در «بانک حرکات» باشد (مثلاً machine_chest_press).",
            "target: هدف ست و تکرار به شکل «ست × تکرار»؛ برای بازه «4 × 6–10»؛ برای زمان «3 × 30–45 ثانیه».",
            "rest: زمان استراحت (مثلاً «90 ثانیه» یا «2 دقیقه»). sets: تعداد ست (عدد ۱ تا ۱۲).",
            "superset (اختیاری): حرکات پشت‌سرهم با مقدار یکسان، یک سوپرست حساب می‌شوند.",
            "catalogAdditions (اختیاری): اگر حرکت جدیدی استفاده کرده‌ای که در بانک حرکات نیست، اینجا تعریف کن. در این نمونه استفاده نشده است.",
            "قبل از افزودن، پیش‌نمایش برنامه نشان داده می‌شود و فقط با تأیید تو اضافه می‌شود."
        ],
        app: "GymLog Program",
        schemaVersion: 1,
        programsRaw: {
            month1: {
                title: "برنامه نمونه",
                sessions: {
                    "1": {
                        title: "سینه + پشت بازو",
                        exercises: [
                            { id: "machine_chest_press", target: "4 × 6–10", rest: "2 دقیقه", sets: 4 },
                            { id: "incline_dumbbell_press", target: "3 × 8–12", rest: "90 ثانیه", sets: 3 },
                            { id: "rope_triceps_pushdown", target: "3 × 8–12", rest: "90 ثانیه", sets: 3 },
                            { id: "plank", target: "3 × 30–45 ثانیه", rest: "60 ثانیه", sets: 3 }
                        ]
                    },
                    "2": {
                        title: "پشت + جلو بازو",
                        exercises: [
                            { id: "medium_grip_lat_pulldown", target: "4 × 6–10", rest: "2 دقیقه", sets: 4 },
                            { id: "seated_cable_row", target: "3 × 8–12", rest: "90 ثانیه", sets: 3 },
                            { id: "hammer_curl", target: "3 × 8–12", rest: "60 ثانیه", sets: 3, superset: "1" },
                            { id: "cable_curl", target: "3 × 10–15", rest: "60 ثانیه", sets: 3, superset: "1" }
                        ]
                    }
                }
            }
        }
    };
    downloadBlob(new Blob([JSON.stringify(sample, null, 2)], { type: "application/json" }), "gymlog-program-sample.json");
    toast("فایل نمونه دانلود شد.");
}

function renderProgramsView() {
    const container = document.getElementById("viewProgramsContainer");
    if (!container) return;

    const monthKeys = Object.keys(workoutPrograms || {});
    const activeUser = typeof getUserById === "function" ? getUserById(getActiveUserId()) : null;
    const activeName = esc(typeof getUserDisplayName === "function" ? getUserDisplayName(activeUser) : "");

    let programsCardsHtml = "";
    if (monthKeys.length === 0) {
        programsCardsHtml = `<div class="dash-empty-notice">هنوز هیچ برنامه تمرینی روی این دستگاه وجود ندارد. از کادر بالا برای بارگذاری فایل برنامه استفاده کنید.</div>`;
    } else {
        /* برنامه جاری اول و باز؛ برنامه‌های قبلی (جدیدترین اول) بسته و با کلیک باز می‌شوند */
        const ordered = monthKeys.filter(k => k === currentMonth).concat(
            monthKeys.filter(k => k !== currentMonth).reverse()
        );
        programsCardsHtml = ordered.map(mKey => {
            const month = workoutPrograms[mKey];
            const isCur = mKey === currentMonth;
            const sessionsHtml = Object.keys(month.sessions || {})
                .sort((a, b) => Number(a) - Number(b))
                .map(k => buildProgramSessionTableHtml(month.sessions[k], k))
                .join("");

            return `
                <div class="card gl-program-card ${isCur ? "open" : "collapsed"}" data-prog-card="${esc(mKey)}">
                    <div class="gl-program-card-head" ${isCur ? "" : 'data-prog-toggle role="button" tabindex="0" aria-expanded="false"'}>
                        <div>
                            <h3 class="gl-program-card-title">
                                ${esc(month.title)} ${isCur ? '<span class="my-program-current-badge">برنامه جاری</span>' : `<span class="gl-prog-chev" aria-hidden="true">${glIcon("chevron", 18, "gl-in")}</span>`}
                            </h3>
                            <span class="gl-muted-sm">${typeof getMonthDateRangeText === "function" ? getMonthDateRangeText(mKey) : ""}</span>
                        </div>
                        <div class="gl-program-card-actions">
                            <button type="button" class="secondary-btn" data-prog-edit="${esc(mKey)}">${ico("edit")}ویرایش برنامه</button>
                            <button type="button" class="danger-btn" data-prog-delete="${esc(mKey)}">${ico("trash")}حذف برنامه</button>
                        </div>
                    </div>
                    <div class="dv-prog-sessions" ${isCur ? "" : "hidden"}>${sessionsHtml}</div>
                </div>
            `;
        }).join("");
    }

    container.innerHTML = `
        <div class="gl-page-head">
            <div><h2 class="gl-page-title">برنامه‌های تمرینی</h2><span class="gl-muted-sm">کاربر فعال: <strong>${activeName}</strong>؛ برنامه‌ها و اطلاعات تمرین این صفحه مربوط به همین کاربر است (کاربر را از نوار بالا یا صفحه‌ی «کاربران» عوض کن).</span></div>
            <button type="button" class="primary-btn gl-new-prog-btn" id="progsBuildBtn">${ico("programs")}ساخت برنامه‌ی جدید</button>
        </div>

        <div class="gl-upload-box">
            <div class="gl-upload-inner">
                <div class="gl-upload-content">
                    <div class="gl-upload-icon" aria-hidden="true">${glIcon("upload", 24)}</div>
                    <div class="gl-upload-text">
                        <h3>بارگذاری برنامه تمرینی جدید</h3>
                        <p>
                            فایل برنامه تمرینی مربی یا باشگاه خود را از طریق دکمه زیر بارگذاری کنید. این برنامه به عنوان یک دوره ماهانه به فهرست برنامه‌ها اضافه شده و تمامی سوابق، رکوردهای وزنه و برنامه‌های قبلی شما روی همین دستگاه محفوظ خواهند ماند.
                        </p>
                        <div class="gl-upload-badges">
                            <span class="gl-badge">${ico("file", 14)}فایل برنامه (با پسوند .json)</span>
                            <span class="gl-badge">${ico("check", 14)}پیش‌نمایش قبل از افزودن</span>
                            <span class="gl-badge">${ico("lock", 14)}ذخیره‌سازی امن روی همین دستگاه</span>
                            <span class="gl-badge">${ico("history", 14)}حفظ کامل دوره‌ها و تاریخچه قبلی</span>
                        </div>
                    </div>
                </div>
                <div>
                    <label class="primary-btn file-btn gl-upload-btn">
                        ${ico("upload")}بارگذاری فایل برنامه جدید
                        <input type="file" id="programsTabUploadInput" accept=".json" hidden>
                    </label>
                    <button type="button" class="secondary-btn gl-sample-btn" id="programsSampleBtn">${ico("download")}دانلود فایل نمونه</button>
                </div>
            </div>
        </div>

        <div class="gl-upload-box gl-merge-box">
            <div class="gl-upload-inner">
                <div class="gl-upload-content">
                    <div class="gl-upload-icon" aria-hidden="true">${glIcon("sync", 24)}</div>
                    <div class="gl-upload-text">
                        <h3>به‌روزرسانی اطلاعات تمرین</h3>
                        <p>فایل پشتیبان یک کاربر (مثلاً شاگرد یا خودت روی دستگاه دیگر) را انتخاب کن تا تمرین‌ها، برنامه‌ها و اندازه‌گیری‌های آن به اطلاعات «${activeName}» اضافه شود. موارد تکراری دوباره ثبت نمی‌شوند و چیزی حذف نمی‌شود.</p>
                    </div>
                </div>
                <div>
                    <label class="secondary-btn file-btn gl-upload-btn">
                        ${ico("upload")}انتخاب فایل پشتیبان
                        <input type="file" id="programsMergeInput" accept=".json" hidden>
                    </label>
                </div>
            </div>
        </div>

        <div class="gl-section-title">
            <h3>فهرست برنامه‌های تمرینی شما</h3>
        </div>

        ${programsCardsHtml}
    `;

    container.querySelectorAll("[data-prog-toggle]").forEach(head => {
        const card = head.closest(".gl-program-card");
        const body = card.querySelector(".dv-prog-sessions");
        const toggle = () => {
            const open = body.hidden;
            body.hidden = !open;
            card.classList.toggle("open", open);
            card.classList.toggle("collapsed", !open);
            head.setAttribute("aria-expanded", String(open));
        };
        head.addEventListener("click", e => {
            if (e.target.closest("button, a")) return;
            toggle();
        });
        head.addEventListener("keydown", e => {
            if (e.target !== head) return;
            if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); }
        });
    });
    container.querySelectorAll("[data-prog-edit]").forEach(btn => {
        btn.addEventListener("click", () => {
            if (typeof openProgramEditor === "function") openProgramEditor(btn.dataset.progEdit);
        });
    });
    container.querySelectorAll("[data-prog-delete]").forEach(btn => {
        btn.addEventListener("click", () => deleteProgramFlow(btn.dataset.progDelete));
    });

    const buildBtn = container.querySelector("#progsBuildBtn");
    if (buildBtn) buildBtn.addEventListener("click", () => {
        if (typeof openProgramBuilder === "function") openProgramBuilder();
    });

    const sampleBtn = container.querySelector("#programsSampleBtn");
    if (sampleBtn) sampleBtn.addEventListener("click", downloadSampleProgramFile);

    const mergeInput = container.querySelector("#programsMergeInput");
    if (mergeInput) {
        mergeInput.addEventListener("change", async e => {
            const file = e.target.files[0];
            e.target.value = "";
            if (file && typeof glMergeFromFile === "function") await glMergeFromFile(file, getActiveUserId());
        });
    }

    const uploadInput = container.querySelector("#programsTabUploadInput");
    if (uploadInput) {
        uploadInput.addEventListener("change", e => {
            const file = e.target.files[0];
            if (file) handleBackupFileSelected(file);
            e.target.value = "";
        });
    }
}

/* =====================================================
   Bank View
===================================================== */
function renderBankView() {
    const container = document.getElementById("viewBankContainer");
    if (!container) return;

    const catalog = typeof getEffectiveCatalog === "function" ? getEffectiveCatalog() : {};
    const overrides = typeof loadCatalogOverrides === "function" ? loadCatalogOverrides() : {};
    const keys = Object.keys(catalog);

    const groups = {};
    keys.forEach(k => {
        const item = catalog[k];
        const cat = getExerciseCategory(k, item);
        if (!groups[cat]) groups[cat] = [];
        groups[cat].push({ key: k, ...item });
    });

    const order = CATEGORY_GROUP_ORDER;
    const categories = Object.keys(groups).sort((a, b) => {
        const ia = order.indexOf(a), ib = order.indexOf(b);
        if (ia !== -1 && ib !== -1) return ia - ib;
        if (ia !== -1) return -1;
        if (ib !== -1) return 1;
        return a.localeCompare(b, "fa");
    });

    const badgeFor = k => {
        if (!overrides[k]) return "";
        const builtIn = typeof exerciseCatalog !== "undefined" && exerciseCatalog[k];
        return `<span class="dv-bank-badge">${builtIn ? "ویرایش‌شده" : "سفارشی"}</span>`;
    };

    const groupsHtml = categories.map(cat => `
        <section class="dv-bank-group">
            <h4>${esc(cat)} <span>${groups[cat].length.toLocaleString("fa-IR")} حرکت</span></h4>
            <div class="dv-bank-grid">
                ${groups[cat].map(ex => `
                    <div class="dv-bank-card" data-search="${esc(String(ex.name + " " + (ex.nameEn || "") + " " + ex.key).toLowerCase())}">
                        <button type="button" class="dv-bank-item" data-id="${esc(ex.key)}">
                            <strong>${esc(ex.name)}</strong>
                            <span>${esc(ex.key)}</span>
                            ${badgeFor(ex.key)}
                        </button>
                    </div>
                `).join("")}
            </div>
        </section>
    `).join("");

    container.innerHTML = `
        <div class="dv-bank">
            <div class="dv-bank-head">
                <h3 class="dv-bank-title">کاتالوگ حرکات بدنسازی (${keys.length.toLocaleString("fa-IR")} حرکت)</h3>
                <div class="dv-bank-tools">
                    <input type="search" id="bankSearchInput" class="dv-bank-search" aria-label="جستجوی حرکت" placeholder="جستجوی حرکت…">
                    <button type="button" class="primary-btn dv-bank-add" id="bankAddBtn">+ افزودن حرکت جدید</button>
                    <button type="button" class="secondary-btn dv-bank-export" id="bankExportBtn" title="دریافت فایل exercise-catalog.js با همه‌ی حرکت‌ها">${ico("download", 16)}exercise-catalog.js</button>
                    <button type="button" class="secondary-btn dv-bank-export" id="bankMediaBtn" title="دانلود تصویر/ویدیوهای بارگذاری‌شده با نام شناسه‌ی یکتا">${ico("download", 16)}فایل‌های رسانه</button>
                </div>
            </div>
            <p class="dv-note">برای ویرایش یک حرکت، روی آن کلیک کن و در پنجره‌ی باز‌شده «ویرایش» را بزن. تصویرها در خروجی با مسیر assets/exercises/شناسه‌ی‌یکتا.پسوند نوشته می‌شوند؛ خودِ فایل‌ها را با دکمه‌ی «فایل‌های رسانه» بگیر و در همان پوشه بگذار.</p>
            ${groupsHtml}
            <div class="dv-bank-none" id="bankNoResult">حرکتی پیدا نشد.</div>
        </div>
    `;

    container.querySelectorAll(".dv-bank-item").forEach(item => {
        item.addEventListener("click", () => {
            if (typeof showExerciseGuide === "function") showExerciseGuide(item.dataset.id);
        });
    });

    const afterChange = refreshAfterCatalogChange;

    container.querySelector("#bankAddBtn").addEventListener("click", () => {
        if (typeof openExerciseEditor === "function") openExerciseEditor(null, afterChange);
    });

    container.querySelector("#bankExportBtn").addEventListener("click", () => {
        if (typeof exportExerciseCatalogJs === "function") exportExerciseCatalogJs();
    });
    container.querySelector("#bankMediaBtn").addEventListener("click", () => {
        if (typeof downloadUploadedMedia === "function") downloadUploadedMedia();
    });

    const search = container.querySelector("#bankSearchInput");
    search.addEventListener("input", () => {
        const q = search.value.trim().toLowerCase();
        let total = 0;
        container.querySelectorAll(".dv-bank-group").forEach(group => {
            let visible = 0;
            group.querySelectorAll(".dv-bank-card").forEach(card => {
                const show = !q || card.dataset.search.includes(q);
                card.style.display = show ? "" : "none";
                if (show) visible += 1;
            });
            group.style.display = visible ? "" : "none";
            total += visible;
        });
        container.querySelector("#bankNoResult").style.display = total ? "none" : "block";
    });
}

/* =====================================================
   Backup View
===================================================== */
function renderBackupView() {
    const container = document.getElementById("viewBackupContainer");
    if (!container) return;

    const lastBackup = typeof getLastBackupAt === "function" ? getLastBackupAt() : null;
    const lastBackupStr = lastBackup && typeof formatPersianDate === "function" ? formatPersianDate(lastBackup.split("T")[0], true) : "هنوز پشتیبانی گرفته نشده است.";

    container.innerHTML = `
        <div class="card gl-panel">
            <h3 class="gl-panel-title">پشتیبان‌گیری و بازیابی اطلاعات</h3>
            <p class="gl-panel-desc">اطلاعات شما فقط روی همین دستگاه (در حافظه‌ی مرورگر) ذخیره می‌شود. این پشتیبان شامل اطلاعات همه‌ی کاربران (${typeof getUsers === "function" ? getUsers().length.toLocaleString("fa-IR") : "—"} کاربر)، برنامه‌ها و بانک حرکات است؛ آن را جای امن نگه دارید. برای پشتیبان یک کاربر خاص، از صفحه‌ی «کاربران» استفاده کنید.</p>

            <div class="gl-info-box">
                <strong>آخرین پشتیبان موفق:</strong>
                <span>${lastBackupStr}</span>
            </div>

            <div class="gl-grid-2">
                <button type="button" class="primary-btn" id="dashExportBtn">
                    ${ico("download")}دریافت فایل پشتیبان
                </button>
                <label class="secondary-btn file-btn gl-file-label">
                    ${ico("upload")}بازیابی از فایل پشتیبان
                    <input type="file" id="dashImportFile" accept=".json" hidden>
                </label>
            </div>
        </div>

        <div class="card gl-panel gl-gap-top">
            <h3 class="gl-panel-title">همگام‌سازی با بله</h3>
            <p class="gl-panel-desc">پشتیبان روی بله با اطلاعات این دستگاه مقایسه و نسخه‌ی جدیدتر جایگزین می‌شود. توکن ربات و شناسه‌ی چت بله را از بخش «تنظیمات» وارد کن.</p>
            <div class="gl-info-box">
                <strong>وضعیت:</strong>
                <span class="bs-status" data-bale-status></span>
            </div>
            <button type="button" class="primary-btn" data-bale-sync>${ico("sync")}همگام‌سازی</button>
        </div>
    `;
    if (typeof refreshBaleStatus === "function") refreshBaleStatus();

    container.querySelector("#dashExportBtn").addEventListener("click", () => {
        if (typeof exportData === "function") exportData();
        renderBackupView();
    });

    const fileInput = container.querySelector("#dashImportFile");
    if (fileInput) {
        fileInput.addEventListener("change", e => {
            const file = e.target.files[0];
            if (file && typeof handleBackupFileSelected === "function") {
                handleBackupFileSelected(file);
            }
            e.target.value = "";
        });
    }
}

/* =====================================================
   Settings View
===================================================== */
function renderSettingsView() {
    const container = document.getElementById("viewSettingsContainer");
    if (!container) return;

    container.innerHTML = `
        <div class="card gl-panel gl-panel-col">
            <h3 class="gl-panel-title">تنظیمات و نگهداری برنامه</h3>

            <div class="setting-row gl-setting-row">
                <div class="setting-info">
                    <strong>ساخت برنامه تمرینی</strong>
                    <span>طراحی برنامه‌ی جدید و ثبت مستقیم در برنامه یا دانلود به‌صورت فایل برنامه</span>
                </div>
                <button type="button" class="primary-btn" id="dashOpenBuilderBtn">
                    ساخت برنامه
                </button>
            </div>

            <div class="setting-row gl-setting-row">
                <div class="setting-info">
                    <strong>برنامه‌های تمرینی</strong>
                    <span>مشاهده و بارگذاری برنامه‌ها در بخش برنامه‌های تمرینی</span>
                </div>
                <button type="button" class="secondary-btn" onclick="switchView('programs')">
                    مشاهده برنامه‌ها
                </button>
            </div>

            <div class="setting-row gl-setting-row bale-setting">
                <div class="bs-panel" data-bale-panel></div>
            </div>

            <div class="setting-row gl-setting-row">
                <div class="setting-info">
                    <strong>پاک‌سازی تاریخچه تمرینات</strong>
                    <span>فقط سوابق وزنه‌ها و تکرارهای کاربر فعال پاک می‌شود؛ برنامه تمرینی و سایر کاربران دست‌نخورده می‌مانند.</span>
                </div>
                <button type="button" class="danger-btn" id="dashClearHistoryBtn">
                    حذف تاریخچه
                </button>
            </div>

            <div class="setting-row">
                <div class="setting-info">
                    <strong class="gl-danger-text">بازنشانی کامل</strong>
                    <span>تمام اطلاعات همه‌ی کاربران از حافظه‌ی همین دستگاه حذف می‌شود (با تایپ کلمه‌ی «حذف» تأیید می‌شود). توکن و شناسه‌ی چت بله فقط اگر هنگام تأیید انتخاب کنی پاک می‌شوند.</span>
                </div>
                <button type="button" class="danger-btn" id="dashFullResetBtn">
                    حذف همه‌چیز
                </button>
            </div>
        </div>
    `;

    renderBaleSyncPanels(container);

    const builderBtn = container.querySelector("#dashOpenBuilderBtn");
    if (builderBtn) {
        builderBtn.addEventListener("click", () => {
            if (typeof openProgramBuilder === "function") openProgramBuilder();
        });
    }

    container.querySelector("#dashClearHistoryBtn").addEventListener("click", async () => {
        if (await confirmClearHistory()) switchView("dashboard");
    });

    container.querySelector("#dashFullResetBtn").addEventListener("click", confirmFullReset);
}

/* =====================================================
   Help / FAQ View (راهنما و سوالات متداول)
   محتوا فقط داده است: برای افزودن سؤال، یک آیتم به HELP_GROUPS اضافه کن.
===================================================== */
const HELP_CONTACT = {
    email: "j_rafiee@yahoo.com",
    telegramId: "@javadrafie",
    telegramUrl: "https://t.me/javadrafie"
};

const HELP_AUDIENCE = [
    {
        icon: "workout",
        title: "ورزشکارِ تنها",
        desc: "اگر تمرین‌هایت را خودت پیش می‌بری و می‌خواهی وزنه‌ها و تکرارها را جایی داشته باشی، GymLog تاریخچه‌ی کامل تمرینت را نگه می‌دارد. می‌بینی هر حرکت از کجا شروع کرده‌ای، کِی رکورد زده‌ای و کدام حرکت آماده‌ی افزایش وزنه است."
    },
    {
        icon: "programs",
        title: "مربی",
        desc: "اگر چند شاگرد داری، برای هر کدام یک کاربر جدا بساز، تمرین‌هایشان را رصد کن، پایبندی‌شان به برنامه را ببین و وقتی دوره تمام شد، برنامه‌ی جدیدتری برایشان بساز و تحویل بده."
    },
    {
        icon: "users",
        title: "ورزشکار دارای مربی",
        desc: "برنامه‌ی مربی را بارگذاری کن، هر ست را ثبت کن و در پایان دوره فایل پشتیبانت را برای مربی بفرست تا بر اساس عملکرد واقعی‌ات برنامه‌ی بعدی را بنویسد."
    }
];

const HELP_FEATURES = [
    ["ثبت تمرین", "وزنه و تکرار هر ست، یادداشت جلسه و هر حرکت، تایمر استراحت، مقایسه با جلسه‌ی قبل و هشدار برای اعداد مشکوک."],
    ["داشبورد", "نمودار روند هر حرکت، تعداد ست هر گروه عضلانی، رکوردهای اخیر، پایبندی به برنامه و وضعیت جلسات ۴ هفته."],
    ["برنامه‌های تمرینی", "بارگذاری برنامه از فایل، ساخت برنامه‌ی جدید با انتخاب حرکت، و نگه‌داری همه‌ی برنامه‌های قبلی."],
    ["تاریخچه و تقویم", "فهرست همه‌ی جلسات با جستجو و فیلتر، و تقویم ماهانه با روزهای تمرین‌کرده."],
    ["بانک حرکات", "حرکات همراه با تصویر و توضیح اجرا؛ امکان افزودن و ویرایش حرکت و بارگذاری تصویر یا ویدیو."],
    ["چند کاربره", "برای هر نفر تمرین‌ها و برنامه‌ی جدا؛ پشتیبان تکی یا کلی و اضافه‌کردن اطلاعات یک فایل به یک کاربر."],
    ["پشتیبان‌گیری", "گرفتن فایل پشتیبان از همه‌چیز و بازیابی آن، همگام‌سازی پشتیبان با چت بله با یک دکمه، و یادآوری وقتی مدتی پشتیبان نگرفته‌ای."],
    ["کار بدون اینترنت", "بعد از اولین بازکردن، برنامه آفلاین هم کار می‌کند و روی گوشی هم می‌توانی آن را به‌صورت اپ نصب کنی."]
];

const HELP_GROUPS = [
    {
        icon: "bolt",
        title: "شروع کار",
        items: [
            {
                q: "برای شروع چه کار کنم؟",
                a: `<p>سه راه داری:</p>
                    <ol>
                        <li><b>بارگذاری برنامه:</b> فایل برنامه‌ای که مربی یا خودت داری (فایل با پسوند .json) را از «برنامه‌های تمرینی» بارگذاری کن.</li>
                        <li><b>ساخت برنامه:</b> از «ساخت برنامه تمرینی» تعداد روزها را انتخاب کن، حرکات هر روز را بچین و ست و تکرار و استراحت را بنویس.</li>
                        <li><b>برنامه‌ی پیش‌فرض:</b> برای آشنایی سریع، در صفحه‌ی خوش‌آمدگویی می‌توانی با برنامه‌ی نمونه شروع کنی.</li>
                    </ol>
                    <p>بعد از آن به «تمرین امروز» برو و ثبت را شروع کن.</p>`
            },
            {
                q: "هر جلسه‌ی تمرین را چطور ثبت کنم؟",
                a: `<p>جلسه و تاریخ را انتخاب کن و برای هر ست وزنه و تکرار را بنویس. با هر تغییر، اطلاعات خودکار ذخیره می‌شود. در پایان روی «پایان جلسه و رفتن به تمرین بعدی» بزن؛ برنامه یک فایل پشتیبان هم دانلود می‌کند و جلسه‌ی بعد را باز می‌کند.</p>
                    <p>جلسه‌ای که هیچ ستی در آن ثبت نشده باشد ذخیره نمی‌شود.</p>`
            },
            {
                q: "این هشدارهای زرد زیر ست‌ها چیست؟",
                a: `<p>اگر وزنه یا تکرارِ یک ست خیلی با ثبت قبلی همان حرکت فرق داشته باشد (مثلاً وزنه ۳۰٪ بیشتر یا کمتر)، برنامه می‌پرسد مطمئنی درست وارد کرده‌ای؟ این فقط یادآوری برای جلوگیری از اشتباه تایپی است. همچنین اگر فقط وزنه یا فقط تکرار را پر کرده باشی، ست «ناقص» حساب می‌شود.</p>`
            },
            {
                q: "تایمر استراحت و یادداشت‌ها چطور کار می‌کنند؟",
                a: `<p>دکمه‌ی «استراحت» روی هر حرکت، زمان استراحتِ همان حرکت در برنامه را شروع می‌کند. با «±۱۵ ثانیه» می‌توانی آن را تنظیم کنی و در پایان لرزش و بوق می‌دهد. در هر حرکت و در انتهای جلسه می‌توانی یادداشت بنویسی (مثلاً تنظیم دستگاه یا خواب شب قبل)؛ در جلسه‌ی بعد یادداشت قبلی بالای آن نمایش داده می‌شود.</p>`
            }
        ]
    },
    {
        icon: "chart",
        title: "امکانات و گزارش‌ها",
        items: [
            {
                q: "داشبورد چه چیزهایی نشان می‌دهد؟",
                a: `<ul>
                        <li><b>وضعیت تمرین:</b> تعداد جلسات ۷ روز اخیر، آخرین جلسه و میزان پایبندی به برنامه.</li>
                        <li><b>روند عملکرد حرکات:</b> برای هر حرکت یک نمودار کوچک از بهترین ست هر جلسه؛ با کلیک، نمودار بزرگ و تفسیر آن باز می‌شود.</li>
                        <li><b>تعداد ست هر گروه عضلانی:</b> نمودار عنکبوتی برای دیدن تعادل تمرین.</li>
                        <li><b>آماده‌ی افزایش وزنه</b> و <b>رکوردهای اخیر</b>.</li>
                        <li><b>وضعیت جلسات دوره:</b> هفته‌های ۱ تا ۴ و جلسه‌ی بعدی.</li>
                    </ul>`
            },
            {
                q: "«آماده‌ی افزایش وزنه» یعنی چه؟",
                a: `<p>یعنی در آخرین ثبتِ آن حرکت، همه‌ی ست‌های هدف در یک وزن به سقف محدوده‌ی تکرار برنامه رسیده‌اند. مثلاً هدف «۴ × ۶–۱۰» بوده و هر چهار ست را با ۱۰ تکرار زده‌ای. این یک پیشنهاد آماری است؛ تصمیم نهایی با خودت یا مربی‌ات است.</p>`
            },
            {
                q: "چرا برای بعضی حرکات نمودار وزنه ندارم؟",
                a: `<p>در حرکات وزن‌بدنی یا زمانی (مثل شنا و پلانک) وزنه‌ی قابل‌مقایسه‌ای وجود ندارد؛ به‌جای آن بیشترین تکرار (یا ثانیه) هر جلسه رسم می‌شود. هنگام افزودن حرکت جدید در بانک حرکات می‌توانی آن را «وزن‌بدنی یا زمانی» علامت بزنی.</p>`
            },
            {
                q: "تاریخچه و تقویم به چه دردی می‌خورند؟",
                a: `<p>«تاریخچه تمرینات» همه‌ی جلسات را با فیلتر هفته، مرتب‌سازی و جستجو (نام حرکت یا تاریخ) نشان می‌دهد و می‌توانی جزئیات هر جلسه را ببینی. «تقویم تمرین» روزهایی که تمرین کرده‌ای را با دایره‌ی سبز مشخص می‌کند و می‌توانی از آن برای ثبت یا دیدن تمرین یک روز مشخص استفاده کنی.</p>`
            },
            {
                q: "می‌توانم حرکت جدید اضافه کنم یا تصویرش را عوض کنم؟",
                a: `<p>بله. در «بانک حرکات» روی هر حرکت و سپس «ویرایش» بزن، یا «افزودن حرکت جدید» را انتخاب کن. نام فارسی و انگلیسی، گروه عضلانی، توضیح اجرا و تصویر/ویدیو قابل ثبت است. شناسه‌ی هر حرکت بعد از ساخت تغییر نمی‌کند، چون سابقه‌ی تمرین‌ها با همان شناسه ذخیره شده است.</p>`
            }
        ]
    },
    {
        icon: "users",
        title: "مخصوص مربی‌ها",
        items: [
            {
                q: "چطور وضعیت چند شاگرد را رصد کنم؟",
                a: `<p>از بخش «کاربران» برای هر شاگرد یک کاربر بساز. بعد کاربر فعال را از نوار بالای صفحه عوض کن؛ داشبورد، تاریخچه و تقویم به‌طور کامل مربوط به همان نفر نمایش داده می‌شود. تمرین‌ها و برنامه‌ی هر کاربر جدا نگه‌داری می‌شود.</p>`
            },
            {
                q: "شاگردم تمرین‌هایش را کجا ثبت کند و من چطور آن‌ها را ببینم؟",
                a: `<p>GymLog سرور ندارد؛ پس تبادل اطلاعات با فایل انجام می‌شود:</p>
                    <ol>
                        <li>شاگرد برنامه را روی گوشی خودش بارگذاری می‌کند و تمرین‌ها را ثبت می‌کند.</li>
                        <li>هر وقت خواستی (مثلاً آخر هر دوره)، از «پشتیبان‌گیری» فایل پشتیبان را می‌گیرد و با پیام‌رسان یا ایمیل برایت می‌فرستد.</li>
                        <li>تو در «کاربران» روی «مشاهده برنامه‌های …» همان شاگرد می‌زنی (او کاربر فعال می‌شود)، در صفحه‌ی «برنامه‌های تمرینی» روی «به‌روزرسانی اطلاعات تمرین» می‌زنی و فایل را انتخاب می‌کنی. تمرین‌های جدید اضافه می‌شوند و چیزی حذف نمی‌شود.</li>
                    </ol>`
            },
            {
                q: "چطور برنامه‌ی جدید بدهم؟",
                a: `<p>در «کاربران» روی «مشاهده برنامه‌های …» همان شاگرد بزن، در صفحه‌ی «برنامه‌های تمرینی» روی «ساخت برنامه‌ی جدید» بزن، حرکات و ست و تکرار را مشخص کن و در مرحله‌ی آخر «فقط دانلود فایل برنامه» را انتخاب کن. فایل را برای شاگرد بفرست تا از «برنامه‌های تمرینی ← بارگذاری برنامه‌ی جدید» اضافه‌اش کند (قبل از افزودن پیش‌نمایش برنامه نشان داده می‌شود و فایل نمونه‌ی ساختار هم در همان صفحه هست). برنامه‌های قبلی و همه‌ی سوابق او حفظ می‌شود و نمودارها روند را در برنامه‌های مختلف نشان می‌دهند.</p>`
            },
            {
                q: "از کجا بفهمم وقت برنامه‌ی جدید است؟",
                a: `<p>در داشبورد، «پایبندی به برنامه»، «وضعیت جلسات دوره» و «آماده‌ی افزایش وزنه» نشان می‌دهند شاگرد دوره را چقدر پیش برده و در کدام حرکات به سقف هدف رسیده است. وقتی بیشتر حرکات به سقف رسیده‌اند یا هفته‌ی ۴ تمام شده، معمولاً زمان بازنگری برنامه است.</p>`
            }
        ]
    },
    {
        icon: "lock",
        title: "ذخیره‌سازی و پشتیبان‌گیری",
        items: [
            {
                q: "اطلاعات تمرین‌هایم کجا ذخیره می‌شود؟",
                a: `<p>GymLog سرور ندارد. هر چه ثبت می‌کنی فقط داخل مرورگرِ همین دستگاه ذخیره می‌شود و به اینترنت یا جای دیگری فرستاده نمی‌شود؛ پس نگه‌داری اطلاعات با خودِ توست.</p>`
            },
            {
                q: "پشتیبان‌گیری چطور است؟",
                a: `<p>بعد از «پایان جلسه»، برنامه خودش یک فایل پشتیبان دانلود می‌کند. هر وقت خواستی هم از منو، بخش «پشتیبان‌گیری» فایل بگیر. این فایل همه‌ی کاربران، تمرین‌ها و برنامه‌ها را دارد. آن را جای امن نگه دار (فضای ابری، ایمیل یا پیام‌رسان). اگر بیش از ۷ روز پشتیبان نگرفته باشی، برنامه یادآوری می‌کند. برای پشتیبان یک کاربر خاص از صفحه‌ی «کاربران» استفاده کن.</p>`
            },
            {
                q: "اگر اطلاعات مرورگر پاک شود چه می‌شود؟",
                a: `<p>با پاک‌کردن اطلاعات سایت یا مرورگر، حذف برنامه، عوض‌کردن گوشی یا مرورگر، یا استفاده از حالت ناشناس، همه‌ی تمرین‌ها از بین می‌رود و راهی برای برگرداندنش نیست؛ مگر اینکه فایل پشتیبان داشته باشی. پس اگر تمرین‌هایت برایت مهم است، فایل پشتیبان را همیشه داشته باش.</p>`
            },
            {
                q: "فایل پشتیبان را چطور برگردانم؟",
                a: `<p>از «پشتیبان‌گیری ← بازیابی از فایل پشتیبان» فایل را انتخاب کن. توجه: بازیابی کامل، اطلاعات فعلی را با محتوای فایل <b>جایگزین</b> می‌کند. اگر فقط می‌خواهی تمرین‌های یک فایل را به اطلاعات فعلی <b>اضافه</b> کنی، از «برنامه‌های تمرینی ← به‌روزرسانی اطلاعات تمرین» استفاده کن.</p>`
            },
            {
                q: "چطور اطلاعاتم را به گوشی یا مرورگر دیگر ببرم؟",
                a: `<p>در دستگاه قدیمی پشتیبان بگیر، فایل را به دستگاه جدید بفرست و آنجا «بازیابی از فایل پشتیبان» را بزن. همه‌ی کاربران، برنامه‌ها، حرکات سفارشی و سوابق منتقل می‌شود.</p>`
            },
            {
                q: "بدون اینترنت هم کار می‌کند؟",
                a: `<p>بله. بعد از اولین بازکردن با اینترنت، برنامه و فایل‌های آموزشی روی دستگاه ذخیره می‌شوند و بدون اینترنت هم می‌توانی تمرین ثبت کنی. وقتی نسخه‌ی جدید برنامه آماده شود، در «تنظیمات» دکمه‌ی «به‌روزرسانی» فعال می‌شود.</p>`
            },
            {
                q: "همگام‌سازی با بله چیست و چطور راه‌اندازی می‌شود؟",
                a: `<p>با دکمه‌ی «همگام‌سازی»، پشتیبان روی بله با اطلاعات این دستگاه مقایسه می‌شود: اگر بله قدیمی‌تر باشد پشتیبان کامل به چت بله‌ی خودت فرستاده می‌شود و اگر جدیدتر باشد، دانلود و در برنامه بارگذاری می‌شود (قبلش تأیید می‌گیرد). برای راه‌اندازی:</p>
                    <ol>
                        <li>در بله با <b>BotFather</b> یک ربات بساز (دستور <bdi dir="ltr">/newbot</bdi>) و توکن را بگیر.</li>
                        <li>ربات را در بله استارت کن و یک پیام برایش بفرست تا شناسه‌ی چتت مشخص شود.</li>
                        <li>در «تنظیمات ← همگام‌سازی با بله» توکن و شناسه‌ی چت بله را وارد کن و «ارسال پیام آزمایشی» را بزن.</li>
                    </ol>
                    <p>توکن فقط روی همین دستگاه می‌ماند و داخل فایل پشتیبان نمی‌رود. اگر اینترنت نبود، ارسال در صف می‌ماند و بعداً خودکار انجام می‌شود. اگر فایل خیلی بزرگ باشد (مثلاً به‌خاطر ویدیوهای حرکات سفارشی)، نسخه‌ی بدون تصویر/ویدیو ارسال می‌شود. چون پشتیبان شامل اطلاعات همه‌ی کاربران است، چت مقصد را خصوصی نگه دار.</p>`
            },
            {
                q: "تفاوت «حذف تاریخچه» و «حذف همه‌چیز» چیست؟",
                a: `<p>«حذف تاریخچه» فقط وزنه و تکرارهای کاربر فعال را پاک می‌کند و برنامه‌ها و سایر کاربران می‌مانند. «حذف همه‌چیز» تمام کاربران، برنامه‌ها و سوابق را پاک می‌کند. هر دو برگشت‌پذیر نیستند؛ قبلش پشتیبان بگیر.</p>`
            }
        ]
    }
];

function helpContactHtml() {
    return `
    <section class="hp-contact" aria-labelledby="hpContactTitle">
        <h3 id="hpContactTitle">${ico("mail", 20)}تماس با من</h3>
        <p>سؤال، پیشنهاد یا گزارش مشکل داری؟ خوشحال می‌شوم بشنوم.</p>
        <div class="hp-contact-links">
            <a class="secondary-btn hp-contact-btn" href="mailto:${HELP_CONTACT.email}">
                <span aria-hidden="true">${glIcon("mail", 18)}</span>
                <bdi dir="ltr">${HELP_CONTACT.email}</bdi>
            </a>
            <a class="secondary-btn hp-contact-btn" href="${HELP_CONTACT.telegramUrl}" target="_blank" rel="noopener noreferrer">
                <span aria-hidden="true">${glIcon("send", 18)}</span>
                <bdi dir="ltr">${HELP_CONTACT.telegramId}</bdi>
            </a>
        </div>
    </section>`;
}

function renderHelpView() {
    const container = document.getElementById("viewHelpContainer");
    if (!container) return;

    const audience = HELP_AUDIENCE.map(a => `
        <div class="hp-aud">
            <span class="hp-aud-icon" aria-hidden="true">${glIcon(a.icon, 28)}</span>
            <strong>${a.title}</strong>
            <p>${a.desc}</p>
        </div>`).join("");

    const features = HELP_FEATURES.map(f => `
        <li><strong>${f[0]}</strong><span>${f[1]}</span></li>`).join("");

    const groups = HELP_GROUPS.map((g, gi) => `
        <section class="hp-group" data-hp-group>
            <h3 class="hp-group-title">${ico(g.icon, 20)}${g.title}</h3>
            ${g.items.map((it, ii) => `
            <details class="hp-q" ${gi === 0 && ii === 0 ? "open" : ""}>
                <summary>${it.q}</summary>
                <div class="hp-a">${it.a}</div>
            </details>`).join("")}
        </section>`).join("");

    container.innerHTML = `
    <div class="hp-wrap">
        <section class="hp-hero">
            <h2>راهنمای GymLog</h2>
            <p>GymLog یک دفترچه‌ی تمرین فارسی و رایگان است که روی مرورگر یا گوشی‌ات اجرا می‌شود: تمرین‌ها را ثبت می‌کنی، پیشرفتت را می‌بینی و بدون حساب کاربری، همه‌چیز به‌طور پیش‌فرض پیش خودت می‌ماند (فقط اگر همگام‌سازی با بله را روشن کنی، پشتیبان به چت بله‌ی خودت ارسال می‌شود).</p>
        </section>

        <section class="hp-block">
            <h3 class="hp-block-title">به درد چه کسانی می‌خورد؟</h3>
            <div class="hp-aud-grid">${audience}</div>
        </section>

        <section class="hp-block">
            <h3 class="hp-block-title">امکانات در یک نگاه</h3>
            <ul class="hp-features">${features}</ul>
        </section>

        <section class="hp-block">
            <h3 class="hp-block-title">سوالات متداول</h3>
            <input type="search" id="hpSearch" class="hp-search" placeholder="جستجو در سوالات… (مثلاً پشتیبان، مربی، تایمر)" aria-label="جستجو در سوالات متداول">
            <div id="hpFaq">${groups}</div>
            <div class="hp-none" id="hpNone" hidden>سؤالی با این عبارت پیدا نشد. می‌توانی از راه‌های تماس زیر بپرسی.</div>
        </section>

        ${helpContactHtml()}
    </div>`;

    const search = container.querySelector("#hpSearch");
    const none = container.querySelector("#hpNone");
    search.addEventListener("input", () => {
        const q = search.value.trim().toLowerCase();
        let total = 0;
        container.querySelectorAll("[data-hp-group]").forEach(group => {
            let visible = 0;
            group.querySelectorAll(".hp-q").forEach(d => {
                const show = !q || d.textContent.toLowerCase().includes(q);
                d.style.display = show ? "" : "none";
                if (q && show) d.open = true;
                if (show) visible += 1;
            });
            group.style.display = visible ? "" : "none";
            total += visible;
        });
        none.hidden = total > 0;
    });
}

/* =====================================================
   Bale Sync UI — تنظیمات، وضعیت و دکمه‌ی «همگام‌سازی»
   منطق ارسال در storage.js است (syncBackupToBale و ...).
   هر عنصر با data-bale-panel یک پنل کامل می‌گیرد (منوی موبایل و صفحه‌ی تنظیمات)،
   و هر دکمه‌ی دارای data-bale-sync همگام‌سازی را اجرا می‌کند.
===================================================== */
function baleStatusInfo() {
    const cfg = getBaleSettings();
    if (!cfg.token || !cfg.chatId) return { cls: "", text: "هنوز تنظیم نشده است." };
    if (cfg.pending) {
        return { cls: "pending", text: "ارسال در صف است (اینترنت یا سرور در دسترس نبود)؛ با دسترسی دوباره خودکار ارسال می‌شود." };
    }
    if (cfg.lastStatus === "error") {
        return { cls: "err", text: "آخرین تلاش ناموفق بود: " + (cfg.lastError || "خطای نامشخص") };
    }
    if (cfg.lastSyncAt) {
        const d = new Date(cfg.lastSyncAt);
        const day = formatPersianDate(_localIsoFromStamp(cfg.lastSyncAt), true);
        const time = isNaN(d.getTime()) ? "" : " ساعت " + d.toLocaleTimeString("fa-IR", { hour: "2-digit", minute: "2-digit" });
        return { cls: "ok", text: "آخرین ارسال موفق: " + day + time + (cfg.lastStripped ? " (بدون تصویر/ویدیو)" : "") };
    }
    return { cls: "", text: "تنظیم شده است؛ هنوز ارسالی انجام نشده." };
}

function refreshBaleStatus() {
    const info = baleStatusInfo();
    document.querySelectorAll("[data-bale-status]").forEach(el => {
        el.textContent = info.text;
        el.className = "bs-status" + (info.cls ? " " + info.cls : "");
    });
}

function goToBaleSettings() {
    if (isWideCalendar()) switchView("settings");
    else if (typeof openSettingsPage === "function") openSettingsPage();
}

let _baleRunning = false;

async function runBaleSync() {
    if (_baleRunning) return;
    if (typeof isBaleConfigured !== "function" || !isBaleConfigured()) {
        toast("اول توکن ربات و شناسه‌ی چت بله را در تنظیمات وارد کن.", "warning");
        goToBaleSettings();
        return;
    }

    _baleRunning = true;
    const buttons = Array.from(document.querySelectorAll("[data-bale-sync]"));
    const labels = buttons.map(b => b.innerHTML);
    buttons.forEach(b => { b.disabled = true; b.textContent = "در حال همگام‌سازی…"; });

    let r;
    try {
        r = await syncWithBale();
    } catch (err) {
        console.error(err);
        r = { ok: false, message: "خطای غیرمنتظره در همگام‌سازی." };
    }

    buttons.forEach((b, i) => { b.disabled = false; b.innerHTML = labels[i]; });
    _baleRunning = false;

    refreshBaleStatus();
    if (typeof renderBackupWarning === "function") renderBackupWarning();

    if (r.ok) {
        if (r.action === "downloaded") {
            toast("پشتیبان جدیدتر از بله دریافت و در برنامه بارگذاری شد.");
            setTimeout(() => location.reload(), 1200);
        } else if (r.action === "same") {
            toast("اطلاعات این دستگاه و بله هم‌نسخه هستند؛ نیازی به همگام‌سازی نبود.", "info");
        } else {
            toast(r.stripped
                ? "پشتیبان به بله ارسال شد، ولی به‌خاطر حجم زیاد بدون تصویر/ویدیوی حرکات سفارشی."
                : "بله قدیمی‌تر بود؛ پشتیبان کامل به بله ارسال شد.");
        }
    } else {
        toast(r.message, r.cancelled || r.pending ? "info" : "warning");
    }
}

function renderBaleSyncPanels(root) {
    (root || document).querySelectorAll("[data-bale-panel]").forEach(el => renderBalePanel(el));
}

function renderBalePanel(el) {
    const cfg = getBaleSettings();
    const hasToken = !!cfg.token;

    el.innerHTML = `
        <div class="bs-head">
            <strong>همگام‌سازی با بله</strong>
            <span class="bs-status" data-bale-status></span>
        </div>
        <p class="bs-desc">با دکمه‌ی «همگام‌سازی»، پشتیبان روی بله با اطلاعات این دستگاه مقایسه می‌شود: اگر بله قدیمی‌تر باشد، پشتیبان کامل ارسال می‌شود؛ اگر جدیدتر باشد، دانلود و در برنامه بارگذاری می‌شود. توکن فقط روی همین دستگاه می‌ماند و داخل فایل پشتیبان نمی‌رود.</p>
        <button type="button" class="primary-btn bs-sync-btn" data-bale-sync>${ico("sync")}همگام‌سازی</button>

        <div class="bs-fields">
            <div class="bs-field">
                <span class="bs-label">توکن ربات</span>
                <div class="bs-input-row">
                    <input type="password" name="baleToken" dir="ltr" autocomplete="off" autocapitalize="off" spellcheck="false"
                        aria-label="توکن ربات بله"
                        placeholder="${hasToken ? "ذخیره شده — برای تغییر، توکن جدید را وارد کن" : "123456789:AbCdEf..."}">
                    <button type="button" class="secondary-btn" data-bs-act="toggle">نمایش</button>
                </div>
            </div>
            <div class="bs-field">
                <span class="bs-label">شناسه‌ی چت بله</span>
                <input type="text" name="baleChat" dir="ltr" inputmode="numeric" autocomplete="off"
                    aria-label="شناسه‌ی چت بله" value="${esc(cfg.chatId)}" placeholder="123456789">
            </div>
        </div>

        <label class="bs-check">
            <input type="checkbox" name="baleAuto" ${cfg.autoAfterSession ? "checked" : ""}>
            <span>بعد از «پایان جلسه»، پشتیبان خودکار به بله هم ارسال شود
                <small>دانلود فایل بعد از پایان جلسه مثل قبل انجام می‌شود.</small></span>
        </label>

        <div class="bs-actions">
            <button type="button" class="primary-btn" data-bs-act="save">ذخیره</button>
            <button type="button" class="secondary-btn" data-bs-act="test">ارسال پیام آزمایشی</button>
            ${hasToken || cfg.chatId ? `<button type="button" class="danger-btn" data-bs-act="clear">حذف تنظیمات همگام‌سازی</button>` : ""}
        </div>
        <p class="bs-msg" role="status"></p>
        <small class="gl-hint">پشتیبان کامل شامل اطلاعات همه‌ی کاربران (از جمله قد، وزن و دور کمر) است و در همان چت بله می‌ماند. بهتر است چت مقصد یک چت خصوصی باشد.</small>
    `;

    const q = s => el.querySelector(s);
    const setMsg = (text, kind) => {
        const m = q(".bs-msg");
        if (!m) return;
        m.textContent = text || "";
        m.className = "bs-msg" + (kind ? " " + kind : "");
    };

    function readInputs() {
        const typed = toLatinDigits(q('[name="baleToken"]').value).trim();
        const token = typed || cfg.token;
        const chatId = toLatinDigits(q('[name="baleChat"]').value).trim();
        if (!token) return { error: "توکن ربات را وارد کن." };
        if (!BALE_TOKEN_RE.test(token)) return { error: "شکل توکن درست نیست؛ باید شبیه 123456789:AbCdEf… باشد." };
        if (!chatId) return { error: "شناسه‌ی چت بله را وارد کن." };
        if (!/^(-?\d+|@\w+)$/.test(chatId)) return { error: "شناسه‌ی چت باید عدد باشد." };
        return { token, chatId, auto: q('[name="baleAuto"]').checked };
    }

    el.onclick = async e => {
        const btn = e.target.closest("[data-bs-act]");
        if (!btn) return;
        const act = btn.dataset.bsAct;

        if (act === "toggle") {
            const input = q('[name="baleToken"]');
            const show = input.type === "password";
            input.type = show ? "text" : "password";
            btn.textContent = show ? "پنهان" : "نمایش";
            return;
        }

        if (act === "clear") {
            if (!confirm("توکن و شناسه‌ی چت از این دستگاه پاک شوند؟ ارسال به بله متوقف می‌شود.")) return;
            await clearBaleSettings();
            renderBaleSyncPanels();
            refreshBaleStatus();
            if (typeof renderBackupWarning === "function") renderBackupWarning();
            toast("تنظیمات همگام‌سازی پاک شد.");
            return;
        }

        const r = readInputs();
        if (r.error) { setMsg(r.error, "err"); return; }

        if (act === "save") {
            const changed = r.token !== cfg.token || r.chatId !== cfg.chatId;
            await saveBaleSettings({
                token: r.token,
                chatId: r.chatId,
                autoAfterSession: r.auto,
                ...(changed ? { pending: false, lastStatus: "", lastError: "" } : {})
            });
            renderBaleSyncPanels();
            refreshBaleStatus();
            if (typeof renderBackupWarning === "function") renderBackupWarning();
            setMsg("ذخیره شد.", "ok");
        } else if (act === "test") {
            btn.disabled = true;
            setMsg("در حال ارسال پیام آزمایشی…", "");
            const res = await baleTestConnection(r.token, r.chatId);
            btn.disabled = false;
            setMsg(res.ok ? "پیام آزمایشی ارسال شد؛ بله را بررسی کن." : res.message, res.ok ? "ok" : "err");
        }
    };

    refreshBaleStatus();
}

document.addEventListener("click", e => {
    const btn = e.target.closest("[data-bale-sync]");
    if (!btn) return;
    e.preventDefault();
    runBaleSync();
});

/* =====================================================
   Init Dashboard & Desktop Shell
===================================================== */
function initDashboardShell() {
    // 1. Mobile Tab Switcher Click Handlers
    document.querySelectorAll(".mobile-tab-btn").forEach(btn => {
        btn.addEventListener("click", () => {
            const nav = btn.dataset.nav;
            if (nav) switchView(nav);
        });
    });

    // 3. Desktop Theme Icon Button (top-left)
    const desktopThemeIconBtn = document.getElementById("desktopThemeIconBtn");
    function syncDesktopThemeIcon() {
        const isDark = document.body.classList.contains("dark-mode");
        if (desktopThemeIconBtn) {
            desktopThemeIconBtn.innerHTML = glIcon(isDark ? "sun" : "moon", 18);
            desktopThemeIconBtn.title = isDark ? "تغییر ظاهر برنامه به حالت روشن" : "تغییر ظاهر برنامه به حالت تیره";
        }
    }

    if (desktopThemeIconBtn) {
        desktopThemeIconBtn.addEventListener("click", () => {
            if (typeof themeToggleBtn !== "undefined" && themeToggleBtn) {
                themeToggleBtn.click();
            } else {
                document.body.classList.toggle("dark-mode");
            }
            syncDesktopThemeIcon();
        });
        syncDesktopThemeIcon();

        // Observe dark-mode class changes on body
        const themeObserver = new MutationObserver(() => syncDesktopThemeIcon());
        themeObserver.observe(document.body, { attributes: true, attributeFilter: ["class"] });
    }

    // 4. Default View: Dashboard on desktop, Workout recorder on mobile
    // بدون برنامه، داشبورد (صفحه‌ی خوش‌آمدگویی) اولین صفحه است، حتی در موبایل
    const isDesktop = window.innerWidth >= 1024;
    const hasProgram = typeof getEffectiveProgramsRaw === "function" &&
        Object.keys(getEffectiveProgramsRaw() || {}).length > 0;
    /* بعد از تغییر کاربر فعال، صفحه‌ی قبلی دوباره باز می‌شود */
    let returnView = null;
    try {
        returnView = sessionStorage.getItem("gymReturnView");
        sessionStorage.removeItem("gymReturnView");
    } catch (e) { /* ignore */ }

    /* اولویت: hash معتبر در آدرس ← آخرین view (بعد از تغییر کاربر) ← پیش‌فرض.
       «خانه» هنوز ساخته نشده؛ gl-ui.js بعد از ساختنش router را با GymLogRouter.start راه می‌اندازد. */
    const hashView = INITIAL_ROUTE_VIEW;
    if (hashView && VIEW_TITLES[hashView]) {
        switchView(hashView, { replace: true });
    } else if (returnView && VIEW_TITLES[returnView]) {
        switchView(returnView, { replace: true });
    } else {
        switchView(isDesktop || !hasProgram ? "dashboard" : "workout", { replace: true });
    }
}

// Start dashboard once DOM is ready
if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", initDashboardShell);
    } else {
        initDashboardShell();
    }
}
