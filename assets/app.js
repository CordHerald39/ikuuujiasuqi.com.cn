/* ==========================================================================
   iKuuu 加速器 · 站点脚本
   - 移动端菜单
   - 目录高亮（IntersectionObserver）
   - 弹窗广告：会话记忆 + 刷新即弹 + 关闭/ESC/遮罩/焦点圈定
   - 广告曝光与点击打点（本地队列，无第三方依赖）
   ========================================================================== */
(function () {
  "use strict";

  var doc = document;
  var KEY_SHOWN = "ikuuu_popup_shown_at";     // 会话级时间戳（仅统计用）
  var KEY_COUNT = "ikuuu_popup_count";        // 会话级展示次数
  var ALWAYS = true;                          // 每次加载（含刷新、站内跳转）都弹

  /* ---------------------------------------------------------- 菜单 */
  function initMenu() {
    var btn = doc.querySelector(".menu-toggle");
    var nav = doc.getElementById("main-nav");
    if (!btn || !nav) return;
    btn.addEventListener("click", function () {
      var open = nav.classList.toggle("is-open");
      btn.setAttribute("aria-expanded", open ? "true" : "false");
    });
    nav.addEventListener("click", function (e) {
      if (e.target.tagName === "A" && nav.classList.contains("is-open")) {
        nav.classList.remove("is-open");
        btn.setAttribute("aria-expanded", "false");
      }
    });
  }

  /* ---------------------------------------------------------- 目录高亮 */
  function initToc() {
    var links = [].slice.call(doc.querySelectorAll(".toc a[href^='#']"));
    if (!links.length || !("IntersectionObserver" in window)) return;
    var map = {};
    links.forEach(function (a) {
      var id = a.getAttribute("href").slice(1);
      var el = doc.getElementById(id);
      if (el) map[id] = a;
    });
    var obs = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        links.forEach(function (a) { a.classList.remove("active"); });
        var a = map[en.target.id];
        if (a) a.classList.add("active");
      });
    }, { rootMargin: "-84px 0px -70% 0px", threshold: 0 });
    Object.keys(map).forEach(function (id) {
      var el = doc.getElementById(id);
      if (el) obs.observe(el);
    });
  }

  /* ---------------------------------------------------------- 打点 */
  function track(event, target) {
    try {
      var q = window.__ADQ || (window.__ADQ = []);
      q.push({ e: event, t: target, p: location.pathname, ts: Date.now() });
      if (window.localStorage) {
        var raw = localStorage.getItem("ikuuu_ad_log") || "[]";
        var arr = JSON.parse(raw);
        arr.push(q[q.length - 1]);
        localStorage.setItem("ikuuu_ad_log", JSON.stringify(arr.slice(-80)));
      }
    } catch (err) { /* 隐私模式下静默失败 */ }
  }

  /* ---------------------------------------------------------- 弹窗广告 */
  function initPopup() {
    var overlay = doc.getElementById("popup-overlay");
    var box = overlay && overlay.querySelector(".popup-content");
    if (!overlay || !box) return;

    var lastFocus = null;
    var closeBtn = box.querySelector(".popup-close");

    function markShown() {
      try {
        sessionStorage.setItem(KEY_SHOWN, String(Date.now()));
        var n = parseInt(sessionStorage.getItem(KEY_COUNT) || "0", 10) + 1;
        sessionStorage.setItem(KEY_COUNT, String(n));
      } catch (err) { /* ignore */ }
    }

    function shouldShow() {
      if (ALWAYS) return true;                  // 每次打开 / 刷新都弹
      try {
        var at = parseInt(sessionStorage.getItem(KEY_SHOWN) || "0", 10);
        if (!at) return true;
        if (Date.now() - at > 65000) return true;
      } catch (err) { return true; }
      return false;
    }

    function open() {
      lastFocus = doc.activeElement;
      overlay.hidden = false;
      overlay.setAttribute("aria-hidden", "false");
      overlay.classList.add("is-open");
      doc.body.classList.add("is-locked");
      markShown();
      track("popup_impression", "popup");
      setTimeout(function () { if (closeBtn) closeBtn.focus({ preventScroll: true }); }, 60);
    }

    function close() {
      overlay.classList.remove("is-open");
      overlay.setAttribute("aria-hidden", "true");
      doc.body.classList.remove("is-locked");
      track("popup_close", "popup");
      setTimeout(function () { overlay.hidden = true; }, 300);
      if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
    }

    /* 关闭按钮 */
    if (closeBtn) closeBtn.addEventListener("click", close);

    /* 点击遮罩关闭 */
    overlay.addEventListener("click", function (e) {
      if (e.target === overlay) close();
    });

    /* ESC 关闭 + 焦点圈定 */
    doc.addEventListener("keydown", function (e) {
      if (!overlay.classList.contains("is-open")) return;
      if (e.key === "Escape") { e.preventDefault(); close(); return; }
      if (e.key !== "Tab") return;
      var f = box.querySelectorAll("a[href], button:not([disabled])");
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && doc.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && doc.activeElement === last) { e.preventDefault(); first.focus(); }
    });

    /* 广告点击打点（不阻断跳转） */
    box.addEventListener("click", function (e) {
      var a = e.target.closest ? e.target.closest("a") : null;
      if (a) track("popup_click", a.getAttribute("data-ad") || a.href);
    });

    /* 触发：DOM 就绪后立即弹（约 260ms），保证每次打开与刷新都出现 */
    if (shouldShow()) {
      if (doc.readyState === "loading") {
        doc.addEventListener("DOMContentLoaded", function () { setTimeout(open, 260); });
      } else {
        setTimeout(open, 260);
      }
    }

    /* 兜底：若脚本被延迟到 load 之后才执行，也要弹 */
    window.addEventListener("load", function () {
      if (!overlay.classList.contains("is-open") && shouldShow()) setTimeout(open, 120);
    });

    /* 供全站内联广告复用 */
    window.__ikuuuPopup = { open: open, close: close };
  }

  /* ---------------------------------------------------------- 内联广告打点 */
  function initAds() {
    doc.addEventListener("click", function (e) {
      var a = e.target.closest ? e.target.closest("a[data-ad]") : null;
      if (a) track("ad_click", a.getAttribute("data-ad"));
    }, true);

    var slots = doc.querySelectorAll("a[data-ad]");
    if (!slots.length || !("IntersectionObserver" in window)) return;
    var seen = {};
    var obs = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        var id = en.target.getAttribute("data-ad");
        if (!id || seen[id]) return;
        seen[id] = 1;
        track("ad_view", id);
      });
    }, { threshold: .55 });
    slots.forEach(function (el) { obs.observe(el); });
  }

  /* ---------------------------------------------------------- 返回顶部 */
  function initTop() {
    var btn = doc.querySelector(".to-top");
    if (!btn) return;
    btn.hidden = false;                       // 交给 CSS 控制可见性，避免 hidden 优先级压制
    var on = false;
    function sync() {
      var next = window.scrollY > 620;
      if (next === on) return;
      on = next;
      btn.classList.toggle("is-on", on);
    }
    window.addEventListener("scroll", sync, { passive: true });
    sync();
    btn.addEventListener("click", function () {
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  function boot() {
    initMenu();
    initToc();
    initPopup();
    initAds();
    initTop();
  }

  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
