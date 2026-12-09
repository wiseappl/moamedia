(function () {
  "use strict";

  const measurementId = "G-8GQL1EB69B";
  const storageKey = "hovercat-analytics-consent-v1";
  const language = (document.documentElement.lang || "en").slice(0, 2);
  const copy = {
    ko: { title: "웹사이트 이용 통계", body: "동의하면 Google Analytics가 페이지 방문과 기본 기기 정보를 수집해 웹사이트 이용 현황을 집계합니다. 메시지 내용은 수집하지 않습니다. 자세한 내용은 개인정보 처리방침을 확인하세요.", allow: "동의", reject: "거부", settings: "분석 설정", privacy: "개인정보 처리방침" },
    en: { title: "Website analytics", body: "If you agree, Google Analytics will collect page visits and basic device information to measure website use. Message content is not collected. See our Privacy Policy for details.", allow: "Allow", reject: "Reject", settings: "Analytics settings", privacy: "Privacy Policy" },
    ja: { title: "ウェブサイト利用状況の分析", body: "同意すると、Google Analyticsがページ訪問と基本的な端末情報を収集し、サイト利用状況を測定します。メッセージ内容は収集しません。詳しくはプライバシーポリシーをご覧ください。", allow: "同意する", reject: "拒否", settings: "分析設定", privacy: "プライバシー" },
    es: { title: "Analítica del sitio web", body: "Si aceptas, Google Analytics recopilará visitas a páginas e información básica del dispositivo para medir el uso del sitio. No se recopila el contenido de los mensajes. Consulta la Política de privacidad.", allow: "Aceptar", reject: "Rechazar", settings: "Configuración de analítica", privacy: "Privacidad" }
  };
  const text = copy[language] || copy.en;

  function loadAnalytics() {
    if (window.__hovercatAnalyticsLoaded) return;
    window.__hovercatAnalyticsLoaded = true;
    window["ga-disable-" + measurementId] = false;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag("js", new Date());
    window.gtag("config", measurementId);
    const script = document.createElement("script");
    script.async = true;
    script.src = "https://www.googletagmanager.com/gtag/js?id=" + measurementId;
    document.head.appendChild(script);
  }

  function saveChoice(choice) {
    try { window.localStorage.setItem(storageKey, choice); } catch (_) {}
    if (choice === "accepted") loadAnalytics();
    else {
      window["ga-disable-" + measurementId] = true;
      document.cookie.split(";").forEach(function (cookie) {
        const name = cookie.split("=")[0].trim();
        if (name === "_ga" || name.indexOf("_ga_") === 0) {
          document.cookie = name + "=; Max-Age=0; path=/; domain=imoamedia.com; SameSite=Lax";
          document.cookie = name + "=; Max-Age=0; path=/; SameSite=Lax";
        }
      });
    }
    const banner = document.getElementById("hovercat-analytics-banner");
    if (banner) banner.remove();
  }

  function showBanner() {
    if (document.getElementById("hovercat-analytics-banner")) return;
    const style = document.createElement("style");
    style.textContent = "#hovercat-analytics-banner{position:fixed;z-index:10000;inset:auto 16px 16px;max-width:880px;margin:auto;padding:20px 22px;background:#10131d;color:#f4f6fa;border:1px solid #4b5363;border-radius:14px;box-shadow:0 10px 40px #0008;font:inherit;display:flex;gap:20px;align-items:center;justify-content:space-between}#hovercat-analytics-banner p{margin:6px 0 0;line-height:1.5;color:#d1d5de}#hovercat-analytics-banner a{color:#9debd4}#hovercat-analytics-banner .hc-actions{display:flex;gap:8px;flex-shrink:0}#hovercat-analytics-banner button,#hovercat-analytics-settings{font:inherit;cursor:pointer;border:1px solid #80908e;border-radius:8px;padding:9px 13px;background:#10131d;color:#f4f6fa}#hovercat-analytics-banner button[data-accept]{background:#9debd4;color:#10131d;border-color:#9debd4}@media(max-width:620px){#hovercat-analytics-banner{inset:auto 10px 10px;display:block;padding:16px}#hovercat-analytics-banner .hc-actions{margin-top:12px}#hovercat-analytics-banner button{flex:1}}";
    document.head.appendChild(style);
    const banner = document.createElement("section");
    banner.id = "hovercat-analytics-banner";
    banner.setAttribute("role", "region");
    banner.setAttribute("aria-label", text.title);
    banner.innerHTML = "<div><strong>" + text.title + "</strong><p>" + text.body + " <a href=\"/hovercat/privacy/\">" + text.privacy + "</a></p></div><div class=\"hc-actions\"><button type=\"button\" data-reject>" + text.reject + "</button><button type=\"button\" data-accept>" + text.allow + "</button></div>";
    banner.querySelector("[data-reject]").addEventListener("click", function () { saveChoice("rejected"); });
    banner.querySelector("[data-accept]").addEventListener("click", function () { saveChoice("accepted"); });
    document.body.appendChild(banner);
  }

  function init() {
    let choice = "";
    try { choice = window.localStorage.getItem(storageKey) || ""; } catch (_) {}
    if (choice === "accepted") loadAnalytics();
    else if (choice !== "rejected") showBanner();
    const footer = document.querySelector("footer");
    if (footer) {
      const settings = document.createElement("button");
      settings.id = "hovercat-analytics-settings";
      settings.type = "button";
      settings.textContent = text.settings;
      settings.addEventListener("click", showBanner);
      footer.appendChild(settings);
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
}());
