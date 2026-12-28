(function () {
  "use strict";

  var SUPABASE_URL = "https://mbetcmjxwarfgwctxiqb.supabase.co";
  var SUPABASE_KEY = "sb_publishable_sKqNWicNtGj5sVwIouiMjQ_v5X4ruyl";
  var TABLE = "mizan_promises";

  var sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
  var state = { mode: "login", filter: "all", items: [], userId: null };

  function $(id) { return document.getElementById(id); }

  function toast(text) {
    var t = $("toast");
    t.textContent = text;
    t.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.hidden = true; }, 2600);
  }

  function say(el, text, kind) {
    el.textContent = text || "";
    el.className = "msg" + (kind ? " " + kind : "");
  }

  function todayISO() {
    var d = new Date();
    var m = String(d.getMonth() + 1).padStart(2, "0");
    var day = String(d.getDate()).padStart(2, "0");
    return d.getFullYear() + "-" + m + "-" + day;
  }

  function fmtDate(iso) {
    if (!iso) return "";
    var parts = iso.split("-");
    if (parts.length !== 3) return iso;
    return parts[2] + "/" + parts[1] + "/" + parts[0];
  }

  function setMode(mode) {
    state.mode = mode;
    var tabs = document.querySelectorAll(".tab");
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].classList.toggle("is-on", tabs[i].dataset.mode === mode);
    }
    $("authSubmit").textContent = mode === "login" ? "ادخل" : "اعمل حساب";
    $("password").setAttribute("autocomplete", mode === "login" ? "current-password" : "new-password");
    say($("authMsg"), "");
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

  /* ---------- auth ---------- */

  $("authForm").addEventListener("submit", async function (e) {
    e.preventDefault();
    var email = $("email").value.trim();
    var password = $("password").value;
    var btn = $("authSubmit");
    if (!email || email.indexOf("@") < 1) { say($("authMsg"), "اكتب إيميل صح.", "err"); return; }
    if (password.length < 6) { say($("authMsg"), "الباسورد لازم 6 حروف على الأقل.", "err"); return; }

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
        var s = await sb.auth.signUp({ email: email, password: password }, { emailRedirectTo: "https://yy01035336255-svg.github.io/mizan/" });
        if (s.error) throw s.error;
        if (s.data.session) {
          await enterApp(s.data.session);
        } else {
          say($("authMsg"), "الحساب اتعمل. لو طلب منك تأكيد الإيميل، افتح اللينك اللي وصلك وبعدها اضغط دخول.", "ok");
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
    await sb.auth.signOut();
    state.items = [];
    state.userId = null;
    $("appScreen").hidden = true;
    $("authScreen").hidden = false;
    $("password").value = "";
    say($("authMsg"), "خرجت. سلام.", "ok");
  });

  async function enterApp(session) {
    if (!session || !session.user) return;
    state.userId = session.user.id;
    $("whoami").textContent = session.user.email || "";
    $("authScreen").hidden = true;
    $("appScreen").hidden = false;
    say($("authMsg"), "");
    $("password").value = "";
    await load();
  }

  /* ---------- data ---------- */

  async function load() {
    var r = await sb.from(TABLE).select("id,person,promise,due_on,status,created_at,resolved_at").order("created_at", { ascending: false });
    if (r.error) {
      toast("مش قادر أجيب الوعود: " + r.error.message);
      state.items = [];
    } else {
      state.items = r.data || [];
    }
    render();
  }

  $("promiseForm").addEventListener("submit", async function (e) {
    e.preventDefault();
    var person = $("person").value.trim();
    var text = $("promiseText").value.trim();
    var due = $("due").value || null;
    if (!person) { say($("formMsg"), "اكتب اسم الشخص.", "err"); return; }
    if (!text) { say($("formMsg"), "اكتب الوعد نفسه.", "err"); return; }
    if (!state.userId) { say($("formMsg"), "لازم تدخل الأول.", "err"); return; }

    say($("formMsg"), "");
    var btn = this.querySelector("button[type=submit]");
    btn.disabled = true;
    var r = await sb.from(TABLE).insert({ user_id: state.userId, person: person, promise: text, due_on: due });
    btn.disabled = false;

    if (r.error) { say($("formMsg"), "مش قادر أسجل الوعد: " + r.error.message, "err"); return; }
    $("person").value = "";
    $("promiseText").value = "";
    $("due").value = "";
    toast("اتسجل. متنساه.");
    await load();
  });

  async function resolve(id, status) {
    var r = await sb.from(TABLE).update({ status: status, resolved_at: new Date().toISOString() }).eq("id", id);
    if (r.error) { toast("مش قادر أحدّث: " + r.error.message); return; }
    toast(status === "kept" ? "اتحسب لك وفاء." : "اتحسبت عليك.");
    await load();
  }

  var chips = document.querySelectorAll(".chip");
  for (var c = 0; c < chips.length; c++) {
    chips[c].addEventListener("click", function () {
      state.filter = this.dataset.filter;
      var all = document.querySelectorAll(".chip");
      for (var k = 0; k < all.length; k++) all[k].classList.toggle("is-on", all[k] === this);
      render();
    });
  }

  /* ---------- render ---------- */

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

    $("scoreNum").textContent = String(score);
    $("barFill").style.width = score + "%";
    $("cKept").textContent = String(kept);
    $("cBroken").textContent = String(broken);
    $("cOpen").textContent = String(open);

    var note;
    if (!state.items.length) note = "سجّل أول وعد عشان الميزان يبدأ يشتغل.";
    else if (!decided) note = "لسه محسمتش ولا وعد. الميزان بيبدأ يحسب أول ما تحسم.";
    else if (late) note = "وفّيت " + kept + " من " + decided + " وعد محسوم، وعندك " + late + " وعد فات ميعاده.";
    else note = "وفّيت " + kept + " من " + decided + " وعد محسوم.";
    $("scaleNote").textContent = note;

    var list = $("promiseList");
    list.innerHTML = "";
    var shown = state.items.filter(function (it) {
      if (state.filter === "open") return it.status === "open";
      if (state.filter === "done") return it.status !== "open";
      return true;
    });

    $("listEmpty").hidden = shown.length > 0;
    $("listEmpty").textContent = state.filter === "open" ? "مفيش وعود مفتوحة." : (state.filter === "done" ? "مفيش وعود محسومة لسه." : "مفيش وعود هنا لسه.");

    shown.forEach(function (it) {
      var li = document.createElement("li");
      li.className = "item";
      var isLate = it.status === "open" && it.due_on && it.due_on < today;
      if (it.status === "kept") li.className = "item is-kept";
      else if (it.status === "broken") li.className = "item is-broken";
      else if (isLate) li.className = "item is-late";

      var top = document.createElement("div");
      top.className = "item-top";
      var person = document.createElement("span");
      person.className = "person";
      person.textContent = it.person;
      var when = document.createElement("span");
      when.className = "when";
      if (it.due_on) when.textContent = fmtDate(it.due_on) + (isLate ? " · متأخر" : "");
      top.appendChild(person);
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
        bKept.addEventListener("click", function () { bKept.disabled = true; resolve(it.id, "kept"); });
        var bBroken = document.createElement("button");
        bBroken.type = "button";
        bBroken.className = "btn btn-broken";
        bBroken.textContent = "فسخت";
        bBroken.addEventListener("click", function () { bBroken.disabled = true; resolve(it.id, "broken"); });
        actions.appendChild(bKept);
        actions.appendChild(bBroken);
        li.appendChild(actions);
      } else {
        var tag = document.createElement("span");
        tag.className = "state-tag " + it.status;
        tag.textContent = it.status === "kept" ? "اتوفّى" : "اتفسخ";
        li.appendChild(tag);
      }

      list.appendChild(li);
    });
  }

  /* ---------- boot ---------- */

  sb.auth.getSession().then(function (r) {
    var s = r.data ? r.data.session : null;
    if (s) enterApp(s);
    else { $("authScreen").hidden = false; setMode("login"); }
  });

  sb.auth.onAuthStateChange(function (event, session) {
    if (event === "SIGNED_OUT") {
      $("appScreen").hidden = true;
      $("authScreen").hidden = false;
    }
  });
})();
