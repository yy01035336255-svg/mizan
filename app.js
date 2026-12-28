(function () {
  "use strict";

  var SUPABASE_URL = "https://mbetcmjxwarfgwctxiqb.supabase.co";
  var SUPABASE_KEY = "sb_publishable_sKqNWicNtGj5sVwIouiMjQ_v5X4ruyl";
  var TABLE = "mizan_promises";

  var lib = window.supabase;
  var sb = (lib && typeof lib.createClient === "function")
    ? lib.createClient(SUPABASE_URL, SUPABASE_KEY)
    : null;

  var state = { mode: "login", filter: "all", items: [], userId: null, loadFailed: false };

  function $(id) { return document.getElementById(id); }

  function pad(n) { return (n < 10 ? "0" : "") + n; }

  function toast(text) {
    var t = $("toast");
    t.textContent = text;
    t.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.hidden = true; }, 3200);
  }

  function say(el, text, kind) {
    el.textContent = text || "";
    el.className = "msg" + (kind ? " " + kind : "");
  }

  function todayISO() {
    var d = new Date();
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }

  function fmtDate(iso) {
    if (!iso) return "";
    var parts = String(iso).split("-");
    if (parts.length !== 3) return iso;
    return parts[2] + "/" + parts[1] + "/" + parts[0];
  }

  var MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];

  function fmtLong(iso) {
    var p = String(iso || "").split("-");
    if (p.length !== 3) return iso || "";
    var m = parseInt(p[1], 10);
    var d = parseInt(p[2], 10);
    return (isNaN(d) ? p[2] : d) + " " + (MONTHS[m - 1] || p[1]) + " " + p[0];
  }

  function fmtStamp(ts) {
    if (!ts) return "";
    var d = new Date(ts);
    if (isNaN(d.getTime())) return "";
    return fmtDate(d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()));
  }

  function isAuthError(err) {
    if (!err) return false;
    var code = String(err.code || "");
    var msg = String(err.message || "").toLowerCase();
    return code === "PGRST301" || code === "401" ||
      msg.indexOf("jwt") > -1 || msg.indexOf("invalid api key") > -1 ||
      msg.indexOf("not authenticated") > -1;
  }

  function setPressed(group, active) {
    for (var i = 0; i < group.length; i++) {
      group[i].setAttribute("aria-pressed", group[i] === active ? "true" : "false");
    }
  }

  function setMode(mode) {
    state.mode = mode;
    var tabs = document.querySelectorAll(".tab");
    var active = null;
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].classList.toggle("is-on", tabs[i].dataset.mode === mode);
      if (tabs[i].dataset.mode === mode) active = tabs[i];
    }
    setPressed(tabs, active);
    $("authSubmit").textContent = mode === "login" ? "ادخل" : "اعمل حساب";
    $("password").setAttribute("autocomplete", mode === "login" ? "current-password" : "new-password");
    say($("authMsg"), "");
  }

  function setFilter(filter) {
    state.filter = filter;
    var chips = document.querySelectorAll(".chip");
    var active = null;
    for (var i = 0; i < chips.length; i++) {
      chips[i].classList.toggle("is-on", chips[i].dataset.filter === filter);
      if (chips[i].dataset.filter === filter) active = chips[i];
    }
    setPressed(chips, active);
  }

  function errText(err) {
    var m = (err && err.message) ? err.message : "";
    var low = m.toLowerCase();
    if (low.indexOf("invalid login") > -1) return "الإيميل أو الباسورد غلط.";
    if (low.indexOf("already registered") > -1 || low.indexOf("already been registered") > -1) return "الإيميل ده مسجل قبل كده. اضغط دخول وادخل بيه.";
    if (low.indexOf("email not confirmed") > -1) return "لازم تأكد إيميلك من اللينك اللي وصلك، وبعدها ادخل.";
    if (low.indexOf("password should be") > -1) return "الباسورد لازم 6 حروف على الأقل.";
    if (low.indexOf("rate limit") > -1 || low.indexOf("too many") > -1) return "محاولات كتير. استنى شوية وجرب تاني.";
    if (low.indexOf("invalid email") > -1 || low.indexOf("unable to validate email") > -1) return "اكتب إيميل صح.";
    if (low.indexOf("failed to fetch") > -1 || low.indexOf("network") > -1) return "مشكلة في الاتصال. جرب تاني.";
    return "حصلت مشكلة: " + (m || "حاول تاني.");
  }

  function dataErrText(err) {
    var m = (err && err.message) ? err.message : "";
    if (!m) return "حاول تاني.";
    if (String(err.code || "") === "23514") return "البيانات أطول من المسموح.";
    return m;
  }

  /* ---------- auth ---------- */

  var authForm = $("authForm");

  authForm.addEventListener("submit", async function (e) {
    e.preventDefault();
    if (!sb) { say($("authMsg"), "الصفحة مش قادرة توصل للسيرفر. اعمل تحديث وجرب تاني.", "err"); return; }

    var email = $("email").value.trim();
    var password = $("password").value;
    var btn = $("authSubmit");
    if (!email || email.indexOf("@") < 1) { say($("authMsg"), "اكتب إيميل صح.", "err"); $("email").focus(); return; }
    if (password.length < 6) { say($("authMsg"), "الباسورد لازم 6 حروف على الأقل.", "err"); $("password").focus(); return; }

    btn.disabled = true;
    var label = btn.textContent;
    btn.textContent = state.mode === "login" ? "بيدخل..." : "بيعمل الحساب...";
    say($("authMsg"), "");

    try {
      if (state.mode === "login") {
        var r = await sb.auth.signInWithPassword({ email: email, password: password });
        if (r.error) throw r.error;
        await enterApp(r.data.session);
      } else {
        var s = await sb.auth.signUp(
          { email: email, password: password },
          { emailRedirectTo: window.location.origin + window.location.pathname }
        );
        if (s.error) throw s.error;
        if (s.data.session) {
          await enterApp(s.data.session);
        } else {
          setMode("login");
          say($("authMsg"), "الحساب اتعمل. افتح لينك التأكيد اللي وصلك على الإيميل، وبعدها ادخل.", "ok");
        }
      }
    } catch (err) {
      say($("authMsg"), errText(err), "err");
    } finally {
      btn.disabled = false;
      btn.textContent = label;
    }
  });

  var tabs = document.querySelectorAll(".tab");
  for (var i = 0; i < tabs.length; i++) {
    tabs[i].addEventListener("click", function () { setMode(this.dataset.mode); });
  }

  $("signOut").addEventListener("click", async function () {
    var btn = this;
    btn.disabled = true;
    try {
      if (sb) await sb.auth.signOut();
    } catch (e) { /* the local session is cleared below anyway */ }
    btn.disabled = false;
    leaveApp("خرجت. سلام.");
  });

  function leaveApp(message, kind) {
    state.items = [];
    state.userId = null;
    state.loadFailed = false;
    state.filter = "all";
    setFilter("all");
    $("promiseList").innerHTML = "";
    $("appScreen").hidden = true;
    $("authScreen").hidden = false;
    $("password").value = "";
    $("person").value = "";
    $("promiseText").value = "";
    $("due").value = "";
    say($("formMsg"), "");
    setMode("login");
    updateDueLabel();
    if (message) say($("authMsg"), message, kind || "ok");
  }

  async function enterApp(session) {
    if (!session || !session.user) return;
    state.userId = session.user.id;
    state.items = [];
    state.loadFailed = false;
    state.filter = "all";
    setFilter("all");
    $("whoami").textContent = session.user.email || "";
    $("whoami").title = session.user.email || "";
    $("authScreen").hidden = true;
    $("appScreen").hidden = false;
    say($("authMsg"), "");
    say($("formMsg"), "");
    $("password").value = "";
    await load();
  }

  /* ---------- data ---------- */

  async function expireSession() {
    try { if (sb) await sb.auth.signOut(); } catch (e) { /* ignore */ }
    leaveApp("انتهت الجلسة. ادخل تاني.", "err");
  }

  async function load() {
    if (!sb) return;
    var r;
    try {
      r = await sb.from(TABLE)
        .select("id,person,promise,due_on,status,created_at,resolved_at")
        .order("created_at", { ascending: false });
    } catch (e) {
      r = { error: e };
    }
    if (r.error) {
      if (isAuthError(r.error)) { await expireSession(); return; }
      state.loadFailed = true;
      state.items = [];
      render();
      toast("مش قادر أجيب الوعود: " + dataErrText(r.error));
      return;
    }
    state.loadFailed = false;
    state.items = r.data || [];
    render();
  }

  var promiseForm = $("promiseForm");

  function updateDueLabel() {
    var v = $("due").value;
    var hint = $("dueHint");
    hint.hidden = !v;
    hint.textContent = v ? "الميعاد: " + fmtLong(v) : "";
  }
  $("due").addEventListener("change", updateDueLabel);
  $("due").addEventListener("input", updateDueLabel);

  promiseForm.addEventListener("submit", async function (e) {
    e.preventDefault();
    if (!sb) { say($("formMsg"), "الصفحة مش قادرة توصل للسيرفر. اعمل تحديث وجرب تاني.", "err"); return; }

    var person = $("person").value.trim();
    var text = $("promiseText").value.trim();
    var due = $("due").value || null;
    if (!person) { say($("formMsg"), "اكتب اسم الشخص.", "err"); $("person").focus(); return; }
    if (!text) { say($("formMsg"), "اكتب الوعد نفسه.", "err"); $("promiseText").focus(); return; }
    if (!state.userId) { say($("formMsg"), "لازم تدخل الأول.", "err"); return; }

    say($("formMsg"), "");
    var btn = promiseForm.querySelector("button[type=submit]");
    btn.disabled = true;
    var r;
    try {
      r = await sb.from(TABLE).insert({ user_id: state.userId, person: person, promise: text, due_on: due });
    } catch (err) {
      r = { error: err };
    }
    btn.disabled = false;

    if (r.error) {
      if (isAuthError(r.error)) { await expireSession(); return; }
      say($("formMsg"), "مش قادر أسجل الوعد: " + dataErrText(r.error), "err");
      return;
    }
    $("person").value = "";
    $("promiseText").value = "";
    $("due").value = "";
    updateDueLabel();
    toast("اتسجل. متنساه.");
    $("person").focus();
    await load();
  });

  async function resolve(id, status, btn, other) {
    btn.disabled = true;
    other.disabled = true;
    var r;
    try {
      r = await sb.from(TABLE)
        .update({ status: status, resolved_at: new Date().toISOString() })
        .eq("id", id);
    } catch (err) {
      r = { error: err };
    }
    if (r.error) {
      btn.disabled = false;
      other.disabled = false;
      if (isAuthError(r.error)) { await expireSession(); return; }
      toast("مش قادر أحدّث: " + dataErrText(r.error));
      return;
    }
    toast(status === "kept" ? "اتحسب لك وفاء." : "اتحسبت عليك.");
    await load();
  }

  var chips = document.querySelectorAll(".chip");
  for (var c = 0; c < chips.length; c++) {
    chips[c].addEventListener("click", function () {
      setFilter(this.dataset.filter);
      render();
    });
  }

  /* ---------- render ---------- */

  function order(items) {
    return items.slice().sort(function (a, b) {
      var ao = a.status === "open" ? 0 : 1;
      var bo = b.status === "open" ? 0 : 1;
      if (ao !== bo) return ao - bo;
      if (ao === 0) {
        if (a.due_on && b.due_on) return a.due_on < b.due_on ? -1 : (a.due_on > b.due_on ? 1 : 0);
        if (a.due_on) return -1;
        if (b.due_on) return 1;
        return 0;
      }
      var ax = String(a.resolved_at || a.created_at || "");
      var bx = String(b.resolved_at || b.created_at || "");
      return ax < bx ? 1 : (ax > bx ? -1 : 0);
    });
  }

  function render() {
    var kept = 0, broken = 0, open = 0, late = 0;
    var today = todayISO();
    state.items.forEach(function (it) {
      if (it.status === "kept") kept++;
      else if (it.status === "broken") broken++;
      else {
        open++;
        if (it.due_on && it.due_on < today) late++;
      }
    });
    var decided = kept + broken;
    var score = decided ? Math.round((kept / decided) * 100) : 0;
    var hasScore = decided > 0;

    $("scoreNum").textContent = hasScore ? String(score) : "لسه";
    $("scoreNum").parentNode.classList.toggle("is-empty", !hasScore);
    $("scorePct").hidden = !hasScore;
    $("barFill").style.width = (hasScore ? score : 0) + "%";
    $("bar").setAttribute("aria-valuenow", hasScore ? String(score) : "0");
    $("bar").setAttribute("aria-label", hasScore ? "نسبة الوفاء " + score + " بالمئة" : "نسبة الوفاء لسه محسبتش");
    $("cKept").textContent = String(kept);
    $("cBroken").textContent = String(broken);
    $("cOpen").textContent = String(open);

    var note;
    if (state.loadFailed) {
      note = "الوعود مش ظاهرة دلوقتي. جرّب تحميلها تاني.";
    } else if (!state.items.length) {
      note = "سجّل أول وعد عشان الميزان يبدأ يشتغل.";
    } else if (late) {
      note = "عندك " + late + (late === 1 ? " وعد فات ميعاده." : " وعود فات ميعادها.") +
        (decided ? " وفّيت " + kept + " من " + decided + " وعد محسوم." : "");
    } else if (!decided) {
      note = "لسه محسمتش ولا وعد. الميزان بيبدأ يحسب أول ما تحسم.";
    } else {
      note = "وفّيت " + kept + " من " + decided + " وعد محسوم.";
    }
    $("scaleNote").textContent = note;

    var list = $("promiseList");
    list.innerHTML = "";

    if (state.loadFailed) {
      var errLi = document.createElement("li");
      errLi.className = "item is-error";
      var errTextEl = document.createElement("p");
      errTextEl.className = "item-text";
      errTextEl.textContent = "مش قادر أجيب الوعود من السيرفر.";
      var retry = document.createElement("button");
      retry.type = "button";
      retry.className = "btn btn-ghost";
      retry.textContent = "جرّب تاني";
      retry.addEventListener("click", function () {
        retry.disabled = true;
        retry.textContent = "بيحاول...";
        load();
      });
      errLi.appendChild(errTextEl);
      errLi.appendChild(retry);
      list.appendChild(errLi);
      $("listEmpty").hidden = true;
      return;
    }

    var shown = order(state.items).filter(function (it) {
      if (state.filter === "open") return it.status === "open";
      if (state.filter === "done") return it.status !== "open";
      return true;
    });

    $("listEmpty").hidden = shown.length > 0;
    $("listEmpty").textContent = state.filter === "open"
      ? "مفيش وعود مفتوحة."
      : (state.filter === "done" ? "مفيش وعود محسومة لسه." : "مفيش وعود هنا لسه.");

    shown.forEach(function (it) {
      var li = document.createElement("li");
      var isLate = it.status === "open" && it.due_on && it.due_on < today;
      li.className = "item";
      if (it.status === "kept") li.className = "item is-kept";
      else if (it.status === "broken") li.className = "item is-broken";
      else if (isLate) li.className = "item is-late";

      var top = document.createElement("div");
      top.className = "item-top";
      var person = document.createElement("span");
      person.className = "person";
      person.textContent = it.person;
      person.title = it.person;
      var when = document.createElement("span");
      when.className = "when";
      if (it.due_on) when.textContent = fmtDate(it.due_on);
      top.appendChild(person);
      if (isLate) {
        var lateTag = document.createElement("b");
        lateTag.className = "late-tag";
        lateTag.textContent = "متأخر";
        top.appendChild(lateTag);
      }
      if (it.due_on) top.appendChild(when);

      var body = document.createElement("p");
      body.className = "item-text";
      body.textContent = it.promise;

      li.appendChild(top);
      li.appendChild(body);

      if (it.status === "open") {
        var actions = document.createElement("div");
        actions.className = "item-actions";
        var bKept = document.createElement("button");
        bKept.type = "button";
        bKept.className = "btn btn-kept";
        bKept.textContent = "وفّيت";
        var bBroken = document.createElement("button");
        bBroken.type = "button";
        bBroken.className = "btn btn-broken";
        bBroken.textContent = "فسخت";
        bKept.addEventListener("click", function () { resolve(it.id, "kept", bKept, bBroken); });
        bBroken.addEventListener("click", function () { resolve(it.id, "broken", bBroken, bKept); });
        actions.appendChild(bKept);
        actions.appendChild(bBroken);
        li.appendChild(actions);
      } else {
        var tag = document.createElement("span");
        tag.className = "state-tag " + it.status;
        var stamp = fmtStamp(it.resolved_at);
        tag.textContent = (it.status === "kept" ? "اتوفّى" : "اتفسخ") + (stamp ? " · " + stamp : "");
        li.appendChild(tag);
      }

      list.appendChild(li);
    });
  }

  /* ---------- boot ---------- */

  if (!sb) {
    say($("authMsg"), "مش قادر أحمّل مكتبة الاتصال. اتأكد من الإنترنت واعمل تحديث للصفحة.", "err");
    $("authSubmit").disabled = true;
    $("authSubmit").textContent = "الصفحة مش جاهزة";
    return;
  }

  $("authSubmit").disabled = true;
  var bootTimer = setTimeout(function () { $("authSubmit").disabled = false; }, 6000);
  sb.auth.getSession().then(function (r) {
    clearTimeout(bootTimer);
    $("authSubmit").disabled = false;
    var s = (r && r.data) ? r.data.session : null;
    if (s) enterApp(s);
    else { $("authScreen").hidden = false; setMode("login"); }
  }).catch(function () {
    clearTimeout(bootTimer);
    $("authSubmit").disabled = false;
    $("authScreen").hidden = false;
    setMode("login");
    say($("authMsg"), "مش قادر أتأكد من الجلسة. جرب تحديث الصفحة.", "err");
  });

  sb.auth.onAuthStateChange(function (event, session) {
    if (event === "SIGNED_OUT") {
      if (state.userId) leaveApp("");
    } else if (event === "TOKEN_REFRESHED" && !session) {
      expireSession();
    }
  });
})();
