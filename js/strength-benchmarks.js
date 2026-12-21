/* =====================================================
   GymLog — سطح‌بندی تخمینی عملکرد هر حرکت (پایه / خوب / هدف)

   ⚠ این معیارها تخمینی و انگیزشی‌اند؛ استاندارد رسمی یا علمی قطعی نیستند.

   این فایل مستقل از ثبت ست و تاریخچه است:
   - هیچ‌چیز در IndexedDB / localStorage / فایل پشتیبان نمی‌نویسد.
   - فقط سوابق (getWorkouts) و وزن بدن کاربر فعال را می‌خواند.
   - وزن بدن هیچ‌جا ثابت نیست: از آخرین اندازه‌گیری وزن کاربر (و در نبود آن، پروفایل) خوانده
     می‌شود، پس با عوض شدن وزن بدن، مقدارها در دفعه‌ی بعد خودکار دوباره محاسبه می‌شوند.

   برای تغییر معیارها فقط جدول BENCHMARKS را عوض کن.
   حرکتی که در BENCHMARKS نیست (یا در جدول «—» است) سطح‌بندی نمی‌شود و
   به‌صورت «پیشرفت شخصی» (مقایسه با جلسات قبلی خودش) نمایش داده می‌شود.

   نوع معیار (type):
     relative_load : بار به‌صورت ضریبی از وزن بدن (unit: "per_dumbbell" = ضریب برای وزن «هر دمبل»)
     reps          : بیشترین تکرار در یک ست
     time          : بیشترین مدت (ثانیه) در یک ست (مقدار ثبت‌شده در فیلد «تکرار»، مثل بقیه‌ی برنامه)

   در معیارهای relative_load فقط ستی که تکرارش داخل repRange باشد با معیار مقایسه می‌شود.
   (جدول بازه‌ی تکرار نداده؛ مقدار پیش‌فرض ۸ تا ۱۲ است. اگر لازم بود DEFAULT_REL_REP_RANGE
   یا repRange هر حرکت را عوض کن، یا repRange: null بگذار تا فیلتر نشود.)

   باید بعد از utils.js و storage.js لود شود.
===================================================== */
(function (global) {
    "use strict";

    const DEFAULT_REL_REP_RANGE = { min: 8, max: 12 };
    const BODY_WEIGHT_RANGE = [20, 400];      // kg؛ هم‌خوان با اعتبارسنجی پروفایل
    const EPS = 1e-9;

    const LEVELS = [
        { key: "base", label: "پایه" },
        { key: "good", label: "خوب" },
        { key: "target", label: "هدف" }
    ];

    /* ---------- تعریف معیارها ---------- */
    function rel(base, good, target) {
        return {
            type: "relative_load",
            unit: "per_dumbbell",
            repRange: Object.assign({}, DEFAULT_REL_REP_RANGE),
            levels: { base, good, target }
        };
    }
    function absolute(type, base, good, target) {
        return { type, unit: type === "time" ? "sec" : "reps", repRange: null, levels: { base, good, target } };
    }

    const BENCHMARKS = {
        incline_dumbbell_press: rel([0.10, 0.15], [0.15, 0.20], [0.20, 0.25]),
        dumbbell_fly: rel([0.05, 0.08], [0.08, 0.12], [0.12, 0.15]),
        chest_supported_row: rel([0.10, 0.15], [0.15, 0.20], [0.20, 0.25]),
        dumbbell_shoulder_press: rel([0.05, 0.10], [0.10, 0.15], [0.15, 0.20]),
        dumbbell_lateral_raise: rel([0.03, 0.05], [0.05, 0.08], [0.08, 0.10]),
        rear_delt_fly: rel([0.03, 0.05], [0.05, 0.08], [0.08, 0.10]),
        hammer_curl: rel([0.05, 0.08], [0.08, 0.12], [0.12, 0.15]),
        dumbbell_romanian_deadlift: rel([0.10, 0.15], [0.15, 0.25], [0.25, 0.30]),
        bulgarian_split_squat: rel([0.025, 0.05], [0.05, 0.10], [0.10, 0.15]),

        dead_bug: absolute("reps", [8, 10], [10, 12], [12, 15]),
        crunch: absolute("reps", [10, 15], [15, 20], [20, 25]),
        plank: absolute("time", [30, 45], [45, 90], [90, 120])
    };

    /* حرکات وزن‌بدنی/زمانی که در «پیشرفت شخصی» با بیشترین تکرار (یا ثانیه) سنجیده می‌شوند */
    const TIMED_IDS = new Set(["plank", "side_plank", "assisted_dead_hang"]);

    function getBenchmark(id) {
        return Object.prototype.hasOwnProperty.call(BENCHMARKS, id) ? BENCHMARKS[id] : null;
    }

    /* =========================
       ابزارها
    ========================= */
    function latin(v) {
        return typeof toLatinDigits === "function" ? toLatinDigits(v) : String(v == null ? "" : v);
    }

    function num(v) {
        if (v === "" || v === null || v === undefined) return null;
        const n = parseFloat(latin(v).replace(/[٫,]/g, "."));
        return isFinite(n) ? n : null;
    }

    function limits() {
        return (typeof SET_INPUT_LIMITS !== "undefined" && SET_INPUT_LIMITS) || { weightMax: 1000, repsMax: 999 };
    }

    function sortedWorkouts(list) {
        return (list || []).slice().sort((a, b) =>
            (a.date || "").localeCompare(b.date || "") || (a.id || 0) - (b.id || 0));
    }

    function safeWorkouts() {
        try { return typeof getWorkouts === "function" ? getWorkouts() : []; } catch (e) { return []; }
    }

    /* ست «معتبر»: عدد معتبر و داخل حدود ورودی برنامه (ناقص/نامعتبر نادیده گرفته می‌شود) */
    function readSet(s) {
        if (!s) return null;
        const L = limits();
        const w = num(s.weight);
        const r = num(s.reps);
        return {
            weight: w !== null && w >= 0 && w <= L.weightMax ? w : null,
            reps: r !== null && r > 0 && r <= L.repsMax && Math.round(r) === r ? r : null
        };
    }

    function isFilled(s) {
        const has = v => v !== undefined && v !== null && String(v).trim() !== "";
        return !!s && (has(s.weight) || has(s.reps));
    }

    /* =========================
       وزن بدن کاربر (از پروفایل/اندازه‌گیری‌ها)
    ========================= */
    function validBodyWeight(v) {
        return typeof v === "number" && isFinite(v) && v >= BODY_WEIGHT_RANGE[0] && v <= BODY_WEIGHT_RANGE[1];
    }

    /* خروجی: {kg, date|null, source} یا null */
    function getBodyWeight(userId) {
        try {
            const uid = userId || (typeof getActiveUserId === "function" ? getActiveUserId() : null);
            if (typeof getUserMeasurements === "function" && uid) {
                const list = getUserMeasurements(uid) || [];
                for (let i = list.length - 1; i >= 0; i--) {
                    const w = num(list[i].weight);
                    if (validBodyWeight(w)) return { kg: w, date: list[i].date || null, source: "measurement" };
                }
            }
            if (typeof getUserProfile === "function") {
                const p = getUserProfile(uid);
                const w = p ? num(p.weight) : null;
                if (validBodyWeight(w)) return { kg: w, date: null, source: "profile" };
            }
        } catch (e) { /* ignore */ }
        return null;
    }

    /* =========================
       سطح‌بندی با معیار
    ========================= */

    /* بهترین ست معتبر یک حرکت در یک جلسه، با توجه به نوع معیار؛ یا null */
    function sessionBest(ex, bm) {
        let best = null;
        let filled = 0;
        (ex.sets || []).forEach(raw => {
            if (!isFilled(raw)) return;
            filled += 1;
            const s = readSet(raw);
            if (!s) return;
            if (bm.type === "relative_load") {
                if (s.weight === null || s.weight <= 0 || s.reps === null) return;
                if (bm.repRange && (s.reps < bm.repRange.min || s.reps > bm.repRange.max)) return;
                if (!best || s.weight > best.weight || (s.weight === best.weight && s.reps > best.reps)) {
                    best = { weight: s.weight, reps: s.reps };
                }
            } else {
                if (s.reps === null) return;
                if (!best || s.reps > best.reps) best = { reps: s.reps };
            }
        });
        return { best, filled };
    }

    /* سطح فعلی از روی مقدار؛ مقدار و بازه‌ها هم‌واحدند.
       خروجی: {position: "below"|"base"|"good"|"target", above, next|null} */
    function locate(value, levels) {
        let idx = -1;
        LEVELS.forEach((lv, i) => { if (value >= levels[lv.key][0] - EPS) idx = i; });
        const above = value >= levels.target[1] - EPS;
        const nextLv = idx < LEVELS.length - 1 ? LEVELS[idx + 1] : null;
        return {
            idx,
            position: idx === -1 ? "below" : LEVELS[idx].key,
            above,
            next: nextLv ? { key: nextLv.key, label: nextLv.label, range: levels[nextLv.key] } : null
        };
    }

    function evaluateBenchmark(id, bm, workouts, opts) {
        const out = {
            mode: "benchmark",
            exerciseId: id,
            type: bm.type,
            unit: bm.unit,
            repRange: bm.repRange ? Object.assign({}, bm.repRange) : null,
            status: "no_data"
        };

        let bw = null;
        if (bm.type === "relative_load") {
            const given = Object.prototype.hasOwnProperty.call(opts, "bodyWeight") ? opts.bodyWeight : undefined;
            if (given === undefined) bw = getBodyWeight(opts.userId);
            else if (given && typeof given === "object") bw = validBodyWeight(given.kg) ? given : null;
            else bw = validBodyWeight(given) ? { kg: given, date: null, source: "given" } : null;
            if (!bw) { out.status = "no_bodyweight"; return out; }
            out.bodyWeight = bw;
        }

        /* آخرین جلسه‌ای که ست معتبر دارد */
        let latest = null;
        let anyFilled = false;
        sortedWorkouts(workouts).forEach(w => {
            const ex = (w.exercises || []).find(e => e.id === id);
            if (!ex) return;
            const r = sessionBest(ex, bm);
            if (r.filled > 0) anyFilled = true;
            if (r.best) latest = { date: w.date, best: r.best };
        });

        if (!latest) { out.status = anyFilled ? "no_valid" : "no_data"; return out; }

        const isLoad = bm.type === "relative_load";
        const value = isLoad ? latest.best.weight : latest.best.reps;
        const levelsAbs = {};
        LEVELS.forEach(lv => {
            const r = bm.levels[lv.key];
            levelsAbs[lv.key] = isLoad ? [r[0] * bw.kg, r[1] * bw.kg] : r;
        });
        /* مقایسه روی ضریب، تا خطای اعشاری وزن‌های مطلق اثر نگذارد */
        const loc = locate(isLoad ? value / bw.kg : value, bm.levels);

        const out2 = Object.assign(out, {
            status: "ok",
            date: latest.date,
            current: isLoad
                ? { weight: latest.best.weight, reps: latest.best.reps, ratio: latest.best.weight / bw.kg }
                : { value: latest.best.reps },
            position: loc.position,
            level: loc.idx === -1 ? null : { key: LEVELS[loc.idx].key, label: LEVELS[loc.idx].label },
            aboveTarget: loc.above,
            currentRange: loc.idx === -1 ? null : bm.levels[LEVELS[loc.idx].key],
            next: null
        });

        if (loc.next) {
            const rr = loc.next.range;
            const lo = isLoad ? Math.ceil(rr[0] * bw.kg * 2 - 1e-9) / 2 : rr[0];   // وزنه‌ی عملی (گام ۰٫۵ kg)
            out2.next = {
                key: loc.next.key,
                label: loc.next.label,
                range: rr.slice(),
                absRange: isLoad ? [rr[0] * bw.kg, rr[1] * bw.kg] : rr.slice(),
                target: lo,
                gap: Math.max(0, lo - value)
            };
        }
        return out2;
    }

    /* =========================
       پیشرفت شخصی (حرکات بدون معیار)
    ========================= */
    function isBodyMode(id, catalog) {
        const da = global.DashAnalytics;
        if (da && da.BODYWEIGHT_IDS && da.BODYWEIGHT_IDS.has(id)) return true;
        if (TIMED_IDS.has(id) || isNoWeightExercise(id)) return true;
        const cat = catalog && catalog[id];
        return !!(cat && cat.bodyweight);
    }

    function compare(a, b, bodyMode) {
        /* a جدیدتر از b */
        if (bodyMode) {
            const d = a.reps - b.reps;
            return { dir: d > 0 ? "up" : d < 0 ? "down" : "same", repsDelta: d, weightDelta: 0 };
        }
        const wd = Math.round((a.weight - b.weight) * 100) / 100;
        const rd = a.reps - b.reps;
        const dir = wd > 0 ? "up" : wd < 0 ? "down" : rd > 0 ? "up" : rd < 0 ? "down" : "same";
        return { dir, weightDelta: wd, repsDelta: rd };
    }

    function evaluateProgress(id, workouts, opts) {
        const catalog = opts.catalog || (typeof getEffectiveCatalog === "function" ? getEffectiveCatalog() : {});
        const bodyMode = isBodyMode(id, catalog);
        const out = {
            mode: "personal_progress",
            exerciseId: id,
            bodyMode,
            unit: bodyMode ? (TIMED_IDS.has(id) ? "ثانیه" : "تکرار") : "kg",
            status: "no_data",
            sessions: 0
        };

        const list = [];
        sortedWorkouts(workouts).forEach(w => {
            const ex = (w.exercises || []).find(e => e.id === id);
            if (!ex) return;
            let best = null;
            (ex.sets || []).forEach(raw => {
                const s = readSet(raw);
                if (!s || s.reps === null) return;
                if (!bodyMode && (s.weight === null || s.weight <= 0)) return;
                const cand = { weight: bodyMode ? 0 : s.weight, reps: s.reps };
                const better = bodyMode
                    ? !best || cand.reps > best.reps
                    : !best || cand.weight > best.weight || (cand.weight === best.weight && cand.reps > best.reps);
                if (better) best = cand;
            });
            if (best) list.push({ date: w.date, best });
        });

        out.sessions = list.length;
        if (!list.length) return out;

        const last = list[list.length - 1];
        out.latest = { date: last.date, weight: last.best.weight, reps: last.best.reps };
        if (list.length === 1) { out.status = "single"; return out; }

        const prev = list[list.length - 2];
        const first = list[0];
        out.status = "ok";
        out.previous = { date: prev.date, weight: prev.best.weight, reps: prev.best.reps };
        out.first = { date: first.date, weight: first.best.weight, reps: first.best.reps };
        out.vsPrevious = compare(last.best, prev.best, bodyMode);
        out.vsFirst = compare(last.best, first.best, bodyMode);
        return out;
    }

    /* =========================
       نقطه‌ی ورود
       opts (همه اختیاری، برای تست یا فراخوانی خاص):
         workouts, bodyWeight (عدد kg یا {kg}), userId, catalog
    ========================= */
    function evaluate(exerciseId, opts) {
        opts = opts || {};
        const workouts = opts.workouts || safeWorkouts();
        const bm = getBenchmark(exerciseId);
        return bm
            ? evaluateBenchmark(exerciseId, bm, workouts, opts)
            : evaluateProgress(exerciseId, workouts, opts);
    }

    /* برای داشبورد: ارزیابی + محدوده‌ی سه سطح (برای معیار وزنی، هم ضریب و هم kg).
       خروجی null یعنی این حرکت معیار ندارد. */
    function describe(exerciseId, opts) {
        const bm = getBenchmark(exerciseId);
        if (!bm) return null;
        const ev = evaluate(exerciseId, opts);
        const isLoad = bm.type === "relative_load";
        const bw = isLoad && ev.bodyWeight ? ev.bodyWeight.kg : null;
        return {
            evaluation: ev,
            type: bm.type,
            unit: bm.unit,
            repRange: bm.repRange ? Object.assign({}, bm.repRange) : null,
            bodyWeight: isLoad ? (ev.bodyWeight || null) : null,
            levels: LEVELS.map(lv => {
                const r = bm.levels[lv.key];
                return {
                    key: lv.key,
                    label: lv.label,
                    range: r.slice(),
                    abs: isLoad ? (bw ? [r[0] * bw, r[1] * bw] : null) : r.slice()
                };
            })
        };
    }

    /* =========================
       نمایش (HTML کوچک برای پنجره‌ی جزئیات حرکت)
    ========================= */
    function nf(n, d) {
        return Number(n).toLocaleString("fa-IR", { maximumFractionDigits: d === undefined ? 1 : d });
    }
    const escH = s => (typeof esc === "function" ? esc(s) : String(s));
    const dateFa = iso => (typeof formatPersianDate === "function" ? formatPersianDate(iso, true) : iso);
    const ltr = s => `<bdi dir="ltr">${s}</bdi>`;

    function ratioRange(r) { return `${nf(r[0], 3)}–${nf(r[1], 3)}`; }

    function wrap(inner, note) {
        return `
        <section class="gl-str" aria-label="سطح عملکرد">
            <h3 class="gl-str-title">${inner.title}</h3>
            ${inner.body}
            ${note ? `<p class="gl-str-note">${note}</p>` : ""}
        </section>`;
    }

    const NOTE_BENCH = "این سطح‌ها معیار تخمینی و انگیزشی‌اند، نه استاندارد رسمی یا رکورد قطعی قدرت.";
    const NOTE_PROGRESS = "فقط با ثبت‌های قبلی خودت مقایسه می‌شود، نه با دستگاه یا فرد دیگر.";

    function renderBenchmark(r) {
        const title = "سطح عملکرد (تخمینی)";
        const rep = r.repRange ? `${nf(r.repRange.min, 0)} تا ${nf(r.repRange.max, 0)}` : "";

        if (r.status === "no_bodyweight") {
            return wrap({ title, body: `<p class="gl-str-msg">برای محاسبه‌ی سطح این حرکت، وزن بدن لازم است. از صفحه‌ی «کاربران» یک اندازه‌گیری وزن ثبت کن.</p>` }, NOTE_BENCH);
        }
        if (r.status === "no_data") {
            return wrap({ title, body: `<p class="gl-str-msg">برای این حرکت هنوز ستی ثبت نشده است.</p>` }, NOTE_BENCH);
        }
        if (r.status === "no_valid") {
            const why = r.type === "relative_load"
                ? `ست معتبری با وزنه‌ی ثبت‌شده و ${rep} تکرار پیدا نشد. سطح فقط با ست‌های داخل همین بازه‌ی تکرار محاسبه می‌شود.`
                : "ست معتبری پیدا نشد؛ مقدار ثبت‌شده کامل یا قابل‌استفاده نیست.";
            return wrap({ title, body: `<p class="gl-str-msg">${why}</p>` }, NOTE_BENCH);
        }

        const isLoad = r.type === "relative_load";
        const unitTxt = r.type === "time" ? "ثانیه" : "تکرار";
        let cur;
        if (isLoad) {
            cur = `${ltr(nf(r.current.weight) + " kg")} ${r.unit === "per_dumbbell" ? "(هر دمبل)" : ""} × ${nf(r.current.reps, 0)} تکرار`;
        } else {
            cur = `${nf(r.current.value, 0)} ${unitTxt}${r.type === "reps" && r.exerciseId === "dead_bug" ? " (هر طرف)" : ""}`;
        }

        const steps = LEVELS.map(lv => {
            const idx = LEVELS.findIndex(x => x.key === lv.key);
            const curIdx = r.level ? LEVELS.findIndex(x => x.key === r.level.key) : -1;
            const cls = idx === curIdx ? "is-current" : idx < curIdx ? "is-done" : "";
            return `<li class="${cls}"${idx === curIdx ? ' aria-current="true"' : ""}>${lv.label}</li>`;
        }).join("");

        const levelTxt = r.level
            ? `${r.level.label}${r.aboveTarget ? " (بالاتر از محدوده‌ی هدف)" : ""}`
            : "هنوز به سطح پایه نرسیده";

        let rows = `
            <div><dt>عملکرد فعلی</dt><dd>${cur}</dd></div>
            <div><dt>سطح فعلی</dt><dd><strong>${levelTxt}</strong></dd></div>`;

        if (isLoad) {
            rows += `<div><dt>نسبت به وزن بدن</dt><dd>${ltr(nf(r.current.ratio, 3))} برابر (وزن بدن ${ltr(nf(r.bodyWeight.kg) + " kg")})</dd></div>`;
        }

        if (r.next) {
            const n = r.next;
            const range = isLoad
                ? `${ratioRange(n.range)} برابر وزن بدن (${ltr(nf(n.absRange[0]) + "–" + nf(n.absRange[1]) + " kg")}${r.unit === "per_dumbbell" ? " برای هر دمبل" : ""})`
                : `${nf(n.range[0], 0)}–${nf(n.range[1], 0)} ${unitTxt}`;
            const gap = isLoad
                ? `حدود ${ltr(nf(n.gap) + " kg")} دیگر (رسیدن به ${ltr(nf(n.target) + " kg")}${r.unit === "per_dumbbell" ? " برای هر دمبل" : ""})`
                : `${nf(n.gap, 0)} ${unitTxt} دیگر`;
            rows += `
            <div><dt>سطح بعدی: ${n.label}</dt><dd>${range}</dd></div>
            <div><dt>فاصله تا سطح بعدی</dt><dd>${gap}</dd></div>`;
        } else {
            rows += `<div><dt>سطح بعدی</dt><dd>به بالاترین سطح تعریف‌شده رسیده‌ای.</dd></div>`;
        }

        const cond = isLoad
            ? `بر پایه‌ی بهترین ست آخرین جلسه با ${rep} تکرار (${dateFa(r.date)}).`
            : `بر پایه‌ی بهترین ست آخرین جلسه (${dateFa(r.date)}).`;

        const body = `
            <ol class="gl-str-steps" aria-label="سطح‌ها">${steps}</ol>
            <dl class="gl-str-list">${rows}</dl>
            <p class="gl-str-sub">${cond}</p>`;
        return wrap({ title, body }, NOTE_BENCH);
    }

    function fmtBest(r, b) {
        return r.bodyMode
            ? `${nf(b.reps, 0)} ${r.unit}`
            : `${ltr(nf(b.weight) + " kg")} × ${nf(b.reps, 0)}`;
    }

    function deltaText(r, c) {
        if (c.dir === "same") return "بدون تغییر";
        const sign = c.dir === "up" ? "+" : "−";
        if (r.bodyMode) return `${c.dir === "up" ? "بیشتر" : "کمتر"} (${ltr(sign + nf(Math.abs(c.repsDelta), 0) + " " + r.unit)})`;
        if (c.weightDelta !== 0) {
            return `${c.dir === "up" ? "وزنه بیشتر" : "وزنه کمتر"} (${ltr(sign + nf(Math.abs(c.weightDelta)) + " kg")})`;
        }
        return `${c.dir === "up" ? "تکرار بیشتر" : "تکرار کمتر"} در همان وزنه (${ltr(sign + nf(Math.abs(c.repsDelta), 0))})`;
    }

    function renderProgress(r) {
        const title = "پیشرفت شخصی";
        if (r.status === "no_data") {
            return wrap({ title, body: `<p class="gl-str-msg">برای این حرکت معیار سطح‌بندی تعریف نشده و هنوز ست معتبری هم ثبت نشده است.</p>` }, NOTE_PROGRESS);
        }
        if (r.status === "single") {
            return wrap({ title, body: `
                <p class="gl-str-msg">برای این حرکت معیار سطح‌بندی تعریف نشده؛ پیشرفتت با ثبت‌های قبلی خودت سنجیده می‌شود.</p>
                <dl class="gl-str-list"><div><dt>آخرین ثبت</dt><dd>${fmtBest(r, r.latest)} · ${dateFa(r.latest.date)}</dd></div></dl>
                <p class="gl-str-sub">برای دیدن روند، دست‌کم دو جلسه‌ی ثبت‌شده لازم است.</p>` }, NOTE_PROGRESS);
        }
        const body = `
            <p class="gl-str-msg">برای این حرکت معیار سطح‌بندی تعریف نشده؛ پیشرفتت با ثبت‌های قبلی خودت سنجیده می‌شود.</p>
            <dl class="gl-str-list">
                <div><dt>آخرین ثبت</dt><dd>${fmtBest(r, r.latest)} · ${dateFa(r.latest.date)}</dd></div>
                <div><dt>جلسه‌ی قبل</dt><dd>${fmtBest(r, r.previous)} · ${dateFa(r.previous.date)}</dd></div>
                <div><dt>تغییر نسبت به جلسه‌ی قبل</dt><dd><strong class="gl-str-${r.vsPrevious.dir}">${deltaText(r, r.vsPrevious)}</strong></dd></div>
                ${r.sessions > 2 ? `<div><dt>تغییر نسبت به اولین ثبت</dt><dd>${deltaText(r, r.vsFirst)} · ${dateFa(r.first.date)}</dd></div>` : ""}
            </dl>
            <p class="gl-str-sub">بر پایه‌ی بهترین ست هر جلسه، در ${nf(r.sessions, 0)} جلسه‌ی ثبت‌شده.</p>`;
        return wrap({ title, body }, NOTE_PROGRESS);
    }

    function renderHtml(result) {
        try {
            if (!result) return "";
            return result.mode === "benchmark" ? renderBenchmark(result) : renderProgress(result);
        } catch (err) {
            console.error("[GymLog Strength] نمایش سطح عملکرد ناموفق بود:", err);
            return "";
        }
    }

    /* کمک‌تابع: محاسبه و نمایش در یک قدم؛ خطا هرگز پنجره را خراب نمی‌کند */
    function sectionHtml(exerciseId) {
        try { return renderHtml(evaluate(exerciseId)); } catch (err) {
            console.error("[GymLog Strength] محاسبه‌ی سطح عملکرد ناموفق بود:", err);
            return "";
        }
    }

    global.GymLogStrength = {
        BENCHMARKS, LEVELS, DEFAULT_REL_REP_RANGE,
        getBenchmark, getBodyWeight, evaluate, describe, renderHtml, sectionHtml
    };
})(typeof window !== "undefined" ? window : globalThis);
