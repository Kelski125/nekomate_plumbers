(() => {
  "use strict";

  const WHATSAPP_NUMBER = "27617764905";
  const CONTACT_EMAIL = "pqgonese@gmail.com";

  // 1. Feature-detect Popover API and load polyfill only when missing
  const ensurePopoverSupport = async () => {
    if (Object.hasOwn(HTMLElement.prototype, "popover")) return;
    try {
      await import("https://unpkg.com/@oddbird/popover-polyfill@latest/dist/popover.min.js");
    } catch {
      // Fallback: if offline without native popover, menu remains accessible inline via CSS fallback
    }
  };

  // 2. Responsive Site Navigation (inline when it fits, popover when collapsed)
  const initNavigation = () => {
    const header = document.querySelector(".site-header");
    const headerInner = header?.querySelector(".header-inner");
    const menu = document.getElementById("site-menu");
    if (!header || !headerInner || !menu) return;

    let lastCollapsedWidth = 0;

    const measureAndSyncNav = (force = false) => {
      const isCurrentlyWide = header.classList.contains("is-wide");
      const currentWidth = headerInner.clientWidth;

      // Avoid layout thrashing: while collapsed, only re-measure when width grows
      if (!force && !isCurrentlyWide && currentWidth <= lastCollapsedWidth) {
        return;
      }

      const wasOpen = !isCurrentlyWide && menu.matches(":popover-open");
      if (wasOpen && typeof menu.hidePopover === "function") {
        menu.hidePopover();
      }

      header.classList.add("is-measuring", "is-wide");
      menu.removeAttribute("popover");

      const fitsInline = headerInner.scrollWidth <= headerInner.clientWidth;

      if (fitsInline) {
        header.classList.add("is-wide");
        menu.removeAttribute("popover");
        lastCollapsedWidth = 0;
      } else {
        header.classList.remove("is-wide");
        menu.setAttribute("popover", "auto");
        lastCollapsedWidth = currentWidth;
        if (wasOpen && typeof menu.showPopover === "function") {
          try {
            menu.showPopover();
          } catch {
            // Ignore if polyfill has not finished upgrading
          }
        }
      }

      requestAnimationFrame(() => {
        header.classList.remove("is-measuring");
      });
    };

    measureAndSyncNav(true);

    if ("ResizeObserver" in window) {
      const resizeObserver = new ResizeObserver(() => measureAndSyncNav(false));
      resizeObserver.observe(headerInner);
      resizeObserver.observe(menu);
    } else {
      window.addEventListener("resize", () => measureAndSyncNav(false));
    }

    if (document.fonts?.ready) {
      document.fonts.ready.then(() => measureAndSyncNav(true));
    }

    ensurePopoverSupport().then(() => measureAndSyncNav(true));

    // Close the mobile popover when a navigation link is activated
    const navLinks = menu.querySelectorAll('a[href^="#"]');
    navLinks.forEach((link) => {
      link.addEventListener("click", () => {
        if (!header.classList.contains("is-wide") && menu.matches(":popover-open")) {
          menu.hidePopover?.();
        }
      });
    });

    // Keep aria-current="page" aligned with visible section
    const sections = Array.from(navLinks)
      .map((link) => {
        const id = link.getAttribute("href")?.slice(1);
        const section = id ? document.getElementById(id) : null;
        return section ? { link, section } : null;
      })
      .filter(Boolean);

    if (sections.length && "IntersectionObserver" in window) {
      const setCurrentLink = (activeLink) => {
        navLinks.forEach((link) => {
          if (link === activeLink) link.setAttribute("aria-current", "page");
          else link.removeAttribute("aria-current");
        });
      };

      const sectionObserver = new IntersectionObserver(
        (entries) => {
          const visible = entries
            .filter((entry) => entry.isIntersecting)
            .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
          if (!visible.length) return;
          const match = sections.find((item) => item.section === visible[0].target);
          if (match) setCurrentLink(match.link);
        },
        { rootMargin: "-30% 0px -55% 0px", threshold: [0.05, 0.25, 0.5] }
      );

      sections.forEach(({ section }) => sectionObserver.observe(section));
    }
  };

  // 3. Scroll-reveal fallback only where native CSS Scroll-Driven Animations are unsupported
  const initScrollRevealFallback = () => {
    const supportsViewTimeline =
      typeof CSS !== "undefined" &&
      CSS.supports("(animation-timeline: view()) and (animation-range: entry)");
    const prefersNoReducedMotion = window.matchMedia("(prefers-reduced-motion: no-preference)").matches;

    if (supportsViewTimeline || !prefersNoReducedMotion || !("IntersectionObserver" in window)) {
      return;
    }

    const revealElements = document.querySelectorAll(".reveal");
    if (!revealElements.length) return;

    revealElements.forEach((el) => el.classList.add("js-reveal-pending"));

    const revealObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("visible");
            revealObserver.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.12 }
    );

    revealElements.forEach((el) => revealObserver.observe(el));
  };

  // 4. Native <details> FAQ Accordion: Expand/Collapse All + state sync
  const initFaqAccordion = () => {
    const accordion = document.getElementById("faq-accordion");
    const toggleAllBtn = document.getElementById("faq-toggle-all");
    if (!accordion || !toggleAllBtn) return;

    const syncToggleAllState = () => {
      const items = accordion.querySelectorAll(":scope > details");
      const allOpen = items.length > 0 && Array.prototype.every.call(items, (d) => d.open);
      toggleAllBtn.setAttribute("aria-expanded", String(allOpen));
    };

    const runToggleAll = () => {
      const expand = toggleAllBtn.getAttribute("aria-expanded") !== "true";
      for (const details of accordion.querySelectorAll(":scope > details")) {
        details.open = expand;
      }
      syncToggleAllState();
    };

    if (Object.hasOwn(HTMLButtonElement.prototype, "commandForElement")) {
      document.addEventListener(
        "command",
        (event) => {
          if (event.target === accordion && event.command === "--toggle-all") {
            runToggleAll();
          }
        },
        { capture: true }
      );
    } else {
      toggleAllBtn.addEventListener("click", runToggleAll);
    }

    document.addEventListener(
      "toggle",
      (event) => {
        if (event.target instanceof HTMLDetailsElement && event.target.parentElement === accordion) {
          syncToggleAllState();
        }
      },
      { capture: true }
    );

    syncToggleAllState();
  };

  // 5. Service card quick-select pre-fills the contact form dropdown
  const initServicePreselect = () => {
    const serviceSelect = document.getElementById("serviceType");
    if (!serviceSelect) return;

    document.querySelectorAll(".service-action[data-service]").forEach((trigger) => {
      trigger.addEventListener("click", () => {
        const serviceName = trigger.dataset.service;
        if (!serviceName) return;
        serviceSelect.value = serviceName;
        serviceSelect.dispatchEvent(new Event("input", { bubbles: true }));
        serviceSelect.dispatchEvent(new Event("change", { bubbles: true }));
      });
    });
  };

  // 6. Accessible Form Validation (:user-invalid + ARIA sync + polite live announcer + WhatsApp/Email/Copy)
  const initContactForm = () => {
    const form = document.getElementById("quoteForm");
    if (!form) return;

    const supportsUserInvalid = typeof CSS !== "undefined" && CSS.supports("selector(:user-invalid)");
    const flagged = new WeakSet();
    const announced = new WeakSet();
    const fallbackInvalid = new WeakSet();

    // Single polite live region for screen-reader error announcements
    const announcer = document.createElement("div");
    announcer.setAttribute("aria-live", "polite");
    announcer.classList.add("visually-hidden");
    document.body.append(announcer);

    let announceTimer;
    let announcedField;

    const linkError = (el, shown) => {
      const errorId = el.dataset.error;
      if (!errorId) return;
      const ids = (el.getAttribute("aria-describedby") || "")
        .split(/\s+/)
        .filter((id) => id && id !== errorId);
      if (shown) ids.push(errorId);
      if (ids.length) el.setAttribute("aria-describedby", ids.join(" "));
      else el.removeAttribute("aria-describedby");
    };

    const spokenText = (node) => {
      const copy = node.cloneNode(true);
      copy.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove());
      copy.querySelectorAll('[role="img"][aria-label]').forEach((n) => {
        n.replaceWith(`${n.getAttribute("aria-label")}: `);
      });
      return copy.textContent.replace(/\s+/g, " ").trim();
    };

    const announceError = (el) => {
      const error = el.dataset.error ? document.getElementById(el.dataset.error) : null;
      if (!error) return;
      const label = el.labels?.[0] ? `${spokenText(el.labels[0])}: ` : "";
      clearTimeout(announceTimer);
      announcer.textContent = "";
      announcedField = el;
      announceTimer = setTimeout(() => {
        announcer.textContent = label + spokenText(error);
      }, 500);
    };

    const isFieldInvalid = (el) => {
      if (!el.matches?.("input, select, textarea")) return false;
      if (el.type === "radio") return false;
      if (fallbackInvalid.has(el)) return !el.validity.valid;
      return supportsUserInvalid ? el.matches(":user-invalid") : false;
    };

    const syncAria = (el, announce = false) => {
      if (!el.matches?.("input, select, textarea") || el.type === "radio") return;
      const invalid = isFieldInvalid(el);

      if (invalid) {
        if (announce && !announced.has(el)) {
          announceError(el);
          announced.add(el);
        }
        el.setAttribute("aria-invalid", "true");
        el.classList.add("user-invalid-fallback");
        el.classList.remove("user-valid-fallback");
        linkError(el, true);
        flagged.add(el);
      } else {
        el.setAttribute("aria-invalid", "false");
        el.classList.remove("user-invalid-fallback");
        if (flagged.has(el) && el.validity.valid && el.value.trim() !== "") {
          el.classList.add("user-valid-fallback");
        }
        linkError(el, false);
        flagged.delete(el);
        announced.delete(el);
        if (announcedField === el) {
          clearTimeout(announceTimer);
          announcer.textContent = "";
        }
      }
    };

    const controls = form.querySelectorAll("input, select, textarea");
    controls.forEach((el) => {
      if (el.type !== "radio") el.setAttribute("aria-invalid", "false");
    });

    form.addEventListener(
      "blur",
      (event) => {
        const el = event.target;
        if (!el.matches?.("input, select, textarea") || el.type === "radio") return;
        if (!supportsUserInvalid && el.value.trim() !== "") {
          fallbackInvalid.add(el);
        } else if (supportsUserInvalid && el.matches(":user-invalid")) {
          fallbackInvalid.add(el);
        }
        syncAria(el, true);
      },
      true
    );

    form.addEventListener("input", (event) => {
      const el = event.target;
      if (!el.matches?.("input, select, textarea") || el.type === "radio") return;
      if (el.validity.valid) {
        fallbackInvalid.delete(el);
      }
      if (el.hasAttribute("aria-invalid")) {
        syncAria(el, false);
      }
    });

    form.addEventListener(
      "change",
      (event) => {
        const el = event.target;
        if (!el.matches?.("select")) return;
        if (!el.validity.valid) fallbackInvalid.add(el);
        else fallbackInvalid.delete(el);
        syncAria(el, true);
      },
      true
    );

    const formResult = document.getElementById("formResult");
    const waFallbackLink = document.getElementById("waFallbackLink");
    const emailFallbackLink = document.getElementById("emailFallbackLink");
    const copyBtn = document.getElementById("copyEnquiryBtn");
    let latestPlainText = "";

    form.addEventListener("submit", (event) => {
      event.preventDefault();

      if (!form.checkValidity()) {
        let firstInvalid = null;
        for (const el of form.elements) {
          if (!el.matches?.("input, select, textarea") || el.type === "radio") continue;
          if (!el.validity.valid) {
            fallbackInvalid.add(el);
            announced.add(el);
            syncAria(el, false);
            if (!firstInvalid) firstInvalid = el;
          }
        }
        firstInvalid?.focus();
        return;
      }

      const name = document.getElementById("customerName").value.trim();
      const phone = document.getElementById("customerPhone").value.trim();
      const service = document.getElementById("serviceType").value;
      const location = document.getElementById("customerLocation").value.trim();
      const message = document.getElementById("customerMessage").value.trim();
      const urgency = form.querySelector('input[name="urgency"]:checked')?.value || "Standard enquiry";

      latestPlainText = [
        "Hello Nekomate Plumbers!",
        "",
        `Urgency: ${urgency}`,
        `Name: ${name}`,
        `Phone: ${phone}`,
        `Service: ${service}`,
        `Location: ${location}`,
        `Problem: ${message || "Please contact me about this service."}`
      ].join("\n");

      const waUrl = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(latestPlainText)}`;
      const mailSubject = encodeURIComponent(`Plumbing Enquiry (${urgency}): ${service}`);
      const mailBody = encodeURIComponent(latestPlainText);
      const mailUrl = `mailto:${CONTACT_EMAIL}?subject=${mailSubject}&body=${mailBody}`;

      if (waFallbackLink) waFallbackLink.href = waUrl;
      if (emailFallbackLink) emailFallbackLink.href = mailUrl;
      if (formResult) formResult.hidden = false;

      window.open(waUrl, "_blank", "noopener,noreferrer");
    });

    copyBtn?.addEventListener("click", async () => {
      if (!latestPlainText) return;
      const labelSpan = copyBtn.querySelector("span");
      try {
        await navigator.clipboard.writeText(latestPlainText);
        if (labelSpan) labelSpan.textContent = "Copied!";
        setTimeout(() => {
          if (labelSpan) labelSpan.textContent = "Copy Details";
        }, 2500);
      } catch {
        if (labelSpan) labelSpan.textContent = "Copy unavailable";
      }
    });
  };

  // 7. Scroll-translucent header fallback where scroll-driven animations are unsupported
  const initHeaderScrollFallback = () => {
    const supportsScrollTimeline =
      typeof CSS !== "undefined" &&
      CSS.supports("(animation-timeline: scroll()) and (animation-range: 0% 100%)");
    if (supportsScrollTimeline) return;

    const header = document.querySelector(".site-header");
    if (!header) return;

    const syncScrolled = () => {
      header.classList.toggle("is-scrolled", window.scrollY > 16);
    };

    syncScrolled();
    window.addEventListener("scroll", syncScrolled, { passive: true });
  };

  // 8. Automatic copyright year
  const initYear = () => {
    const yearEl = document.getElementById("year");
    if (yearEl) {
      yearEl.textContent = String(new Date().getFullYear());
    }
  };

  initNavigation();
  initHeaderScrollFallback();
  initScrollRevealFallback();
  initFaqAccordion();
  initServicePreselect();
  initContactForm();
  initYear();
})();
