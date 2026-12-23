"use strict";
(() => {
  const $ = (s, root = document) => root.querySelector(s);
  const all = (s, root = document) => Array.from(root.querySelectorAll(s));
  const lang = document.documentElement.lang;
  const t = (vi, en) => (lang === "vi" ? vi : en);
  const language = $("#language");
  const menu = $("#menu");
  const toggle = $("#toggle");
  const form = $("#rfq");
  const cargo = form.elements.cargo;
  const tabs = all("nav a");
  const sections = tabs.map((a) => $(a.hash));
  const header = $("header");
  const mobile = matchMedia("(max-width:1099px)");
  let active = "";

  // Only remember the interface language. No shipment data goes to storage.
  try {
    if (
      lang === "vi" &&
      location.pathname.endsWith("/") &&
      !location.hash &&
      localStorage.getItem("ryan-lang") === "en"
    ) {
      location.replace(language.href);
      return;
    }
  } catch {}
  language.addEventListener("click", () => {
    try {
      localStorage.setItem("ryan-lang", language.hreflang);
    } catch {}
  });

  function setMenu(open) {
    menu.classList.toggle("open", open);
    toggle.setAttribute("aria-expanded", String(open));
    if (open) tabs[0].focus();
  }
  toggle.addEventListener("click", () => setMenu(!menu.classList.contains("open")));
  document.addEventListener("click", (e) => {
    if (!toggle.contains(e.target)) setMenu(false);
  });
  document.addEventListener("focusin", (e) => {
    if (!menu.contains(e.target) && !toggle.contains(e.target)) setMenu(false);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && menu.classList.contains("open")) {
      setMenu(false);
      toggle.focus();
    }
  });
  mobile.addEventListener("change", () => setMenu(false));
  function scrollSpy() {
    const current =
      sections.filter((s) => s.getBoundingClientRect().top <= header.offsetHeight + 85).pop()?.id || "";
    header.classList.toggle("raised", scrollY > 16);
    if (active === current) return;
    active = current;
    tabs.forEach((a) => {
      if (a.hash === "#" + active) a.setAttribute("aria-current", "location");
      else a.removeAttribute("aria-current");
    });
    language.hash = active || "top";
  }
  window.addEventListener("scroll", scrollSpy, { passive: true });
  window.addEventListener("resize", scrollSpy);
  window.addEventListener("load", scrollSpy);
  scrollSpy();

  if ("IntersectionObserver" in window && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add("enter");
        observer.unobserve(entry.target);
      }
    });
    all(".reveal").forEach((card) => observer.observe(card));
  }
  all(".service").forEach((card) => {
    const dlg = $("dialog", card);
    const trigger = $(".more", card);
    trigger.onclick = () => dlg.showModal();
    $(".close", dlg).onclick = () => dlg.close();
    dlg.onclick = (e) => {
      if (e.target === dlg || e.target.closest("a")) dlg.close();
    };
    dlg.onclose = () => {
      if (!document.querySelector("dialog[open]") && !form.contains(document.activeElement))
        trigger.focus({ preventScroll: true });
    };
  });
  const terms = all("#terms button");
  function showTerm(button) {
    terms.forEach((b) => {
      b.setAttribute("aria-pressed", String(button === b));
      document.getElementById(b.getAttribute("aria-controls")).hidden = b !== button;
    });
  }
  terms.forEach((b) => (b.onclick = () => showTerm(b)));
  showTerm($('#terms [aria-pressed="true"]'));

  const groups = $("#groups");
  const template = $(".package").cloneNode(true);
  const result = $("#result");
  const draft = $("#draft");
  const status = $("#status");
  const retry = $("#retry");
  let version = 0;
  function resetOutput() {
    ++version;
    status.textContent = "";
    result.hidden = true;
    draft.value = "";
    retry.hidden = true;
  }
  function updateCargo() {
    ["dry", "oog"].forEach((type) => {
      const box = $("#" + type + "-fields");
      box.disabled = box.hidden = type !== cargo.value;
    });
    resetOutput();
  }
  cargo.onchange = updateCargo;
  form.hidden = false;
  updateCargo();
  window.addEventListener("pageshow", updateCargo);
  all('a[href="#rfq"]').forEach((a) =>
    a.addEventListener("click", () => {
      if (a.dataset.cargo) cargo.value = a.dataset.cargo;
      updateCargo();
      cargo.focus({ preventScroll: true });
    }),
  );
  $("#add").onclick = () => {
    const group = template.cloneNode(true);
    $("legend span", group).textContent = groups.childElementCount + 1;
    const remove = $(".remove", group);
    remove.hidden = false;
    remove.onclick = () => {
      group.remove();
      all(".package legend span").forEach((span, i) => (span.textContent = i + 1));
      $("#add").focus();
      resetOutput();
    };
    groups.append(group);
    $("input", group).focus();
    resetOutput();
  };

  function clearError(control) {
    control.removeAttribute("aria-invalid");
    control.removeAttribute("aria-describedby");
    $(".error", control.parentElement)?.remove();
  }
  form.addEventListener("input", (e) => {
    if (e.target === draft) return;
    clearError(e.target);
    resetOutput();
  });
  function validate(control) {
    const value = control.value.trim();
    if (
      control.validity.badInput ||
      control.validity.stepMismatch ||
      (control.type === "number" && value && !(Number(value) > 0))
    ) {
      return control.type === "date"
        ? t("Ngày không hợp lệ.", "Invalid date.")
        : control.step === "1"
          ? t("Nhập số nguyên dương.", "Enter a positive whole number.")
          : t("Nhập số lớn hơn 0.", "Enter a number greater than zero.");
    }
    if (control.required && !value) return t("Vui lòng điền mục này.", "Please complete this field.");
    if (
      control.name === "reply" &&
      !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value) &&
      !/^\+?\d{7,15}$/.test(value.replace(/[ ().-]/g, ""))
    )
      return t("Kiểm tra lại email hoặc số điện thoại.", "Enter a valid email address or phone number.");
  }
  function buildRequest() {
    const lines = [t("Chào Ryan, tôi cần báo giá vận chuyển.", "Hi Ryan, please quote for this shipment.")];
    let firstInvalid;
    let lastGroup;
    const controls = all("[name]:enabled", form);
    controls.forEach((control, i) => {
      clearError(control);
      const error = validate(control);
      if (error) {
        firstInvalid ||= control;
        const text = document.createElement("span");
        text.textContent = error;
        text.className = "error";
        text.id = "error-" + i;
        control.setAttribute("aria-invalid", "true");
        control.setAttribute("aria-describedby", text.id);
        control.parentElement.append(text);
      }
      if (!control.value.trim()) return;
      const group = control.closest(".package");
      if (group && lastGroup !== group) {
        lines.push($("legend", group).textContent);
        lastGroup = group;
      }
      const label = control.labels[0].firstElementChild.textContent.replace(/ \*$/, "");
      const value = control.selectedOptions ? control.selectedOptions[0].text : control.value.trim();
      lines.push(label + ": " + value);
    });
    if (firstInvalid) {
      firstInvalid.focus({ preventScroll: true });
      firstInvalid.scrollIntoView({ block: "center" });
      return "";
    }
    return lines.join("\r\n");
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    resetOutput();
    const message = buildRequest();
    if (!message) return;
    const action = e.submitter?.value || "email";
    const current = version;
    const email = "mailto:ryan.nguyen@hcargovn.com";
    const whatsapp = "https://wa.me/84937925607";
    draft.value = message;
    result.hidden = false;
    const manual = t(
      "Hãy sao chép nội dung bên dưới và dán vào ứng dụng.",
      "Copy the text below and paste it into your app.",
    );
    if (action === "email" || action === "whatsapp") {
      const isEmail = action === "email";
      const subject =
        t("Yêu cầu báo giá", "Freight inquiry") +
        " | " +
        form.elements.origin.value.trim() +
        " → " +
        form.elements.destination.value.trim();
      const url = isEmail
        ? email + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(message)
        : whatsapp + "?text=" + encodeURIComponent(message);
      if (url.length > 2000) {
        status.textContent =
          t("Yêu cầu dài, có thể bị cắt khi mở liên kết. ", "Long links may truncate this request. ") + manual;
        retry.href = isEmail ? email : whatsapp;
        retry.textContent = isEmail ? t("Mở email", "Open email") : t("Mở WhatsApp", "Open WhatsApp");
        retry.hidden = false;
        draft.select();
        return;
      }
      status.textContent = t(
        "Kiểm tra bản nháp trong ứng dụng trước khi gửi. Nếu ứng dụng chưa mở, hãy sao chép nội dung dưới đây.",
        "Review the draft before sending. If your app did not open, copy the text below.",
      );
      window.open(url, "_blank", "noopener,noreferrer");
      return;
    }
    const zalo = action === "zalo";
    let copied = false;
    try {
      await navigator.clipboard.writeText(message);
      copied = true;
    } catch {
      draft.select();
      try {
        copied = document.execCommand("copy");
      } catch {}
    }
    if (current !== version) return;
    status.textContent = copied
      ? zalo
        ? t(
            "Đã sao chép. Dán nội dung vào Zalo và kiểm tra trước khi gửi.",
            "Copied. Paste into Zalo and review before sending.",
          )
        : t("Đã sao chép yêu cầu.", "Request copied.")
      : manual;
    if (zalo) {
      retry.hidden = false;
      retry.textContent = t("Mở Zalo", "Open Zalo");
      retry.href = "https://zalo.me/0937925607";
      if (copied) window.open(retry.href, "_blank", "noopener,noreferrer");
    }
    if (!copied) draft.select();
  });
})();
