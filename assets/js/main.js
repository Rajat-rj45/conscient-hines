(() => {
  "use strict";

  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const doc = document.documentElement;
  const body = document.body;

  const qs = (selector, scope = document) => scope.querySelector(selector);
  const qsa = (selector, scope = document) => Array.from(scope.querySelectorAll(selector));

  const sanitizeText = (value) =>
    String(value || "")
      .replace(/[<>]/g, "")
      .replace(/\s+/g, " ")
      .trim();

  const sanitizePhone = (value) => String(value || "").replace(/[^\d+]/g, "").trim();
  const sanitizeEmail = (value) => String(value || "").trim().toLowerCase();

  const isValidIndianPhone = (value) => {
    const cleaned = sanitizePhone(value).replace(/^(\+91|91|0)/, "");
    return /^[6-9]\d{9}$/.test(cleaned);
  };

  const isValidEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(sanitizeEmail(value));

  const setError = (form, name, message) => {
    const input = qs(`[name="${name}"]`, form);
    const error = qs(`[data-error-for="${name}"]`, form);
    if (!input || !error) return;
    input.setAttribute("aria-invalid", message ? "true" : "false");
    error.textContent = message || "";
  };

  const validateForm = (form) => {
    const data = new FormData(form);
    const values = {
      name: sanitizeText(data.get("name")),
      mobile: sanitizePhone(data.get("mobile") || data.get("phone")),
      email: sanitizeEmail(data.get("email")),
      page_url: sanitizeText(data.get("page_url")),
      lead_source: sanitizeText(data.get("lead_source")),
      interest: sanitizeText(data.get("interest") || form.dataset.formContext || "Project Details"),
    };

    let valid = true;

    if (values.name.length < 2) {
      setError(form, "name", "Enter a valid full name.");
      valid = false;
    } else {
      setError(form, "name", "");
    }

    if (!isValidIndianPhone(values.mobile)) {
      setError(form, "mobile", "Enter a valid Indian mobile number.");
      valid = false;
    } else {
      setError(form, "mobile", "");
    }

    if (values.email !== "" && !isValidEmail(values.email)) {
      setError(form, "email", "Enter a valid email address.");
      valid = false;
    } else {
      setError(form, "email", "");
    }

    return { valid, values };
  };

  const toastStack = qs("[data-toast-stack]");
  const showToast = (message, type = "success") => {
    if (!toastStack) return;
    const toast = document.createElement("div");
    toast.className = "toast";
    toast.dataset.type = type;
    toast.textContent = message;
    toastStack.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add("is-visible"));
    window.setTimeout(() => {
      toast.classList.remove("is-visible");
      window.setTimeout(() => toast.remove(), 220);
    }, 5200);
  };

  const header = qs("[data-header]");
  const backTop = qs("[data-back-top]");
  const navLinks = qsa('.desktop-nav a[href^="#"], .menu-drawer a[href^="#"]');
  const sections = qsa("[data-section]");
  const parallaxItems = qsa("[data-parallax]");

  let lastScrollY = window.scrollY;
  let ticking = false;

  const updateScrollState = () => {
    const scrollY = window.scrollY;
    const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
    doc.style.setProperty("--progress", `${(scrollY / maxScroll) * 100}%`);

    if (header) header.classList.toggle("is-scrolled", scrollY > 18);
    if (backTop) backTop.classList.toggle("is-visible", scrollY > 680);

    if (!prefersReducedMotion) {
      const strength = window.innerWidth < 768 ? 0.35 : window.innerWidth < 1180 ? 0.65 : 1;

      parallaxItems.forEach((item) => {
        const speed = Number(item.dataset.speed || 0);
        item.style.transform = `translate3d(0, ${scrollY * speed * strength}px, 0)`;
      });

    }

    const active = sections
      .map((section) => ({
        id: section.id,
        distance: Math.abs(section.getBoundingClientRect().top - 110),
        top: section.getBoundingClientRect().top,
      }))
      .filter((section) => section.top < window.innerHeight * 0.48)
      .sort((a, b) => a.distance - b.distance)[0];

    if (active) {
      navLinks.forEach((link) => {
        link.classList.toggle("is-active", link.getAttribute("href") === `#${active.id}`);
      });
    }

    lastScrollY = scrollY;
    ticking = false;
  };

  const requestScrollUpdate = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(updateScrollState);
  };

  window.addEventListener("scroll", requestScrollUpdate, { passive: true });
  window.addEventListener("resize", requestScrollUpdate);
  updateScrollState();

  const menu = qs("[data-mobile-menu]");
  const menuOpen = qs("[data-menu-open]");
  const menuCloseControls = qsa("[data-menu-close]");
  let lastFocusedElement = null;

  const focusableSelector = 'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

  const trapFocus = (event, container) => {
    if (event.key !== "Tab") return;
    const focusable = qsa(focusableSelector, container);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const openMenu = () => {
    if (!menu || !menuOpen) return;
    lastFocusedElement = document.activeElement;
    menu.classList.add("is-open");
    menu.setAttribute("aria-hidden", "false");
    menuOpen.setAttribute("aria-expanded", "true");
    body.classList.add("menu-open");
    const firstLink = qs("a", menu);
    if (firstLink) firstLink.focus();
  };

  const closeMenu = () => {
    if (!menu || !menuOpen) return;
    menu.classList.remove("is-open");
    menu.setAttribute("aria-hidden", "true");
    menuOpen.setAttribute("aria-expanded", "false");
    body.classList.remove("menu-open");
    if (lastFocusedElement) lastFocusedElement.focus();
  };

  if (menuOpen) menuOpen.addEventListener("click", openMenu);
  menuCloseControls.forEach((control) => control.addEventListener("click", closeMenu));

  if (menu) {
    menu.addEventListener("keydown", (event) => {
      if (event.key === "Escape") closeMenu();
      trapFocus(event, menu);
    });
    qsa('a[href^="#"]', menu).forEach((link) => link.addEventListener("click", closeMenu));
  }

  navLinks.forEach((link) => {
    link.addEventListener("click", (event) => {
      const target = qs(link.getAttribute("href"));
      if (!target) return;
      event.preventDefault();
      target.scrollIntoView({ behavior: prefersReducedMotion ? "auto" : "smooth", block: "start" });
      history.pushState(null, "", link.getAttribute("href"));
    });
  });

  if (backTop) {
    backTop.addEventListener("click", () => {
      window.scrollTo({ top: 0, behavior: prefersReducedMotion ? "auto" : "smooth" });
    });
  }

  const revealItems = qsa(".reveal");
  revealItems.forEach((item, index) => {
    item.style.setProperty("--reveal-delay", `${Math.min(index % 8, 6) * 45}ms`);
  });

  const animateNumber = (element) => {
    if (element.dataset.animated === "true") return;
    const target = Number(element.dataset.count);
    if (!Number.isFinite(target)) return;
    element.dataset.animated = "true";
    const suffix = element.dataset.suffix || "";
    const output = qs("strong", element);
    if (!output) return;

    if (prefersReducedMotion) {
      output.textContent = `${target}${suffix}`;
      return;
    }

    const start = performance.now();
    const duration = 1100;
    const decimals = String(target).includes(".") ? 1 : 0;

    const step = (time) => {
      const progress = Math.min((time - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      output.textContent = `${(target * eased).toFixed(decimals)}${suffix}`;
      if (progress < 1) requestAnimationFrame(step);
    };

    requestAnimationFrame(step);
  };

  const observer = "IntersectionObserver" in window
    ? new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            entry.target.classList.add("is-visible");
            if (entry.target.matches("[data-count]")) animateNumber(entry.target);
            observer.unobserve(entry.target);
          });
        },
        { threshold: 0.18, rootMargin: "0px 0px -40px 0px" }
      )
    : null;

  if (observer) {
    revealItems.forEach((item) => observer.observe(item));
    qsa("[data-count]").forEach((item) => observer.observe(item));
  } else {
    revealItems.forEach((item) => item.classList.add("is-visible"));
    qsa("[data-count]").forEach(animateNumber);
  }

  qsa(".tilt-card").forEach((card) => {
    if (prefersReducedMotion) return;
    card.addEventListener("pointermove", (event) => {
      const rect = card.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width - 0.5;
      const y = (event.clientY - rect.top) / rect.height - 0.5;
      card.style.setProperty("--tilt-y", `${x * 5}deg`);
      card.style.setProperty("--tilt-x", `${y * -5}deg`);
    });
    card.addEventListener("pointerleave", () => {
      card.style.setProperty("--tilt-y", "0deg");
      card.style.setProperty("--tilt-x", "0deg");
    });
  });

  const supportsFinePointer = window.matchMedia("(pointer: fine)").matches;
  qsa(".magnetic-card").forEach((card) => {
    if (prefersReducedMotion || !supportsFinePointer) return;

    card.addEventListener("pointermove", (event) => {
      const rect = card.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width - 0.5;
      const y = (event.clientY - rect.top) / rect.height - 0.5;

      card.style.setProperty("--card-x", `${(x + 0.5) * 100}%`);
      card.style.setProperty("--card-y", `${(y + 0.5) * 100}%`);
      const isLargeCard = card.classList.contains("overview-card");
      card.style.setProperty("--magnet-x", `${x * (isLargeCard ? 6 : 10)}px`);
      card.style.setProperty("--magnet-y", `${y * (isLargeCard ? 4 : 8)}px`);
      card.style.setProperty("--magnet-rx", `${y * (isLargeCard ? -1.4 : -3)}deg`);
      card.style.setProperty("--magnet-ry", `${x * (isLargeCard ? 1.8 : 4)}deg`);
    });

    card.addEventListener("pointerleave", () => {
      card.style.setProperty("--magnet-x", "0px");
      card.style.setProperty("--magnet-y", "0px");
      card.style.setProperty("--magnet-rx", "0deg");
      card.style.setProperty("--magnet-ry", "0deg");
    });
  });

  const accordion = qs("[data-accordion]");
  if (accordion) {
    const buttons = qsa(".faq-item button", accordion);
    const setOpen = (button) => {
      buttons.forEach((item) => {
        const panel = qs(`#${item.getAttribute("aria-controls")}`);
        const isCurrent = item === button;
        item.setAttribute("aria-expanded", String(isCurrent));
        if (panel) panel.hidden = !isCurrent;
      });
    };

    buttons.forEach((button, index) => {
      button.addEventListener("click", () => setOpen(button));
      button.addEventListener("keydown", (event) => {
        const lastIndex = buttons.length - 1;
        let nextIndex = index;
        if (event.key === "ArrowDown") nextIndex = index === lastIndex ? 0 : index + 1;
        if (event.key === "ArrowUp") nextIndex = index === 0 ? lastIndex : index - 1;
        if (event.key === "Home") nextIndex = 0;
        if (event.key === "End") nextIndex = lastIndex;
        if (nextIndex !== index) {
          event.preventDefault();
          buttons[nextIndex].focus();
        }
      });
    });
  }

  const modal = qs("[data-modal]");
  const modalDialog = qs(".modal-dialog", modal);
  const modalTitle = qs("#modal-title");
  const modalInterest = qs("[data-interest]", modal);
  const modalSubmitLabel = qs(".lead-form .btn-label", modal);
  const modalTriggers = qsa("[data-modal-open]");
  const modalCloseControls = qsa("[data-modal-close]");
  const thankYouModal = qs("[data-thank-you-modal]");
  const thankYouDialog = qs(".thank-you-modal-card", thankYouModal);
  const thankYouCloseControls = qsa("[data-close-thank-you]");
  let modalLastFocus = null;
  let legalLastFocus = null;
  let thankYouLastFocus = null;
  let modalOpenedByUser = false;
  let leadSubmitted = false;

  const getModalSubmitText = (intent) => {
    const normalized = intent.toLowerCase();
    if (normalized.includes("floor plan")) return "Submit & View Floor Plan";
    if (normalized.includes("brochure")) return "Submit & Download Brochure";
    if (normalized.includes("site visit")) return "Submit & Book Site Visit";
    if (normalized.includes("location")) return "Submit & Explore Location";
    if (normalized.includes("pricing") || normalized.includes("price")) return "Submit & View Pricing";
    return "Ask an Expert";
  };

  const openModal = (intent = "Project Details", options = {}) => {
    if (!modal || !modalDialog) return;
    if (options.userInitiated) modalOpenedByUser = true;
    modalLastFocus = document.activeElement;
    if (modalTitle) modalTitle.textContent = intent;
    if (modalInterest) modalInterest.value = intent;
    if (modalSubmitLabel) modalSubmitLabel.textContent = getModalSubmitText(intent);
    modal.classList.add("is-open");
    modal.setAttribute("aria-hidden", "false");
    body.classList.add("modal-open");
    modalDialog.focus();
  };

  const closeModal = () => {
    if (!modal) return;
    modal.classList.remove("is-open");
    modal.setAttribute("aria-hidden", "true");
    body.classList.remove("modal-open");
    if (modalLastFocus) modalLastFocus.focus();
  };

  modalTriggers.forEach((trigger) => {
    trigger.addEventListener("click", () => openModal(trigger.dataset.intent || "Project Details", { userInitiated: true }));
  });

  window.setTimeout(() => {
    if (modalOpenedByUser || leadSubmitted || modal?.classList.contains("is-open") || qs(".legal-modal.is-open")) return;
    openModal("Request Project Details");
  }, 10000);

  modalCloseControls.forEach((control) => control.addEventListener("click", closeModal));

  const openThankYouModal = () => {
    if (!thankYouModal) return;
    thankYouLastFocus = document.activeElement;
    thankYouModal.hidden = false;
    requestAnimationFrame(() => thankYouModal.classList.add("is-visible"));
    body.classList.add("modal-open");
    if (thankYouDialog) thankYouDialog.focus();
  };

  const closeThankYouModal = () => {
    if (!thankYouModal) return;
    thankYouModal.classList.remove("is-visible");
    window.setTimeout(() => {
      thankYouModal.hidden = true;
      if (!modal?.classList.contains("is-open") && !qs(".legal-modal.is-open")) {
        body.classList.remove("modal-open");
      }
      if (thankYouLastFocus) thankYouLastFocus.focus();
    }, prefersReducedMotion ? 0 : 220);
  };

  thankYouCloseControls.forEach((control) => control.addEventListener("click", closeThankYouModal));

  if (thankYouModal) {
    thankYouModal.addEventListener("click", (event) => {
      if (event.target === thankYouModal) closeThankYouModal();
    });

    thankYouModal.addEventListener("keydown", (event) => {
      if (event.key === "Escape") closeThankYouModal();
      trapFocus(event, thankYouModal);
    });
  }

  const legalTriggers = qsa("[data-legal-open]");
  const legalModals = qsa("[data-legal-modal]");

  const closeLegalModal = () => {
    const openModal = qs(".legal-modal.is-open");
    if (!openModal) return;
    openModal.classList.remove("is-open");
    openModal.setAttribute("aria-hidden", "true");
    body.classList.remove("modal-open");
    if (legalLastFocus) legalLastFocus.focus();
  };

  const openLegalModal = (type) => {
    const legalModal = qs(`[data-legal-modal="${type}"]`);
    if (!legalModal) return;
    closeLegalModal();
    legalLastFocus = document.activeElement;
    legalModal.classList.add("is-open");
    legalModal.setAttribute("aria-hidden", "false");
    body.classList.add("modal-open");
    const dialog = qs(".legal-dialog", legalModal);
    if (dialog) dialog.focus();
  };

  legalTriggers.forEach((trigger) => {
    trigger.addEventListener("click", () => openLegalModal(trigger.dataset.legalOpen));
  });

  legalModals.forEach((legalModal) => {
    qsa("[data-legal-close]", legalModal).forEach((control) => {
      control.addEventListener("click", closeLegalModal);
    });

    legalModal.addEventListener("keydown", (event) => {
      if (event.key === "Escape") closeLegalModal();
      trapFocus(event, legalModal);
    });
  });

  if (modal) {
    modal.addEventListener("keydown", (event) => {
      if (event.key === "Escape") closeModal();
      trapFocus(event, modal);
    });
  }

  qsa("[data-page-url]").forEach((input) => {
    input.value = window.location.href;
  });

  const getIndiaSubmissionTime = () => {
    const submittedAt = new Date();
    const indiaTime = new Intl.DateTimeFormat("en-IN", {
      dateStyle: "medium",
      timeStyle: "medium",
      hour12: true,
      timeZone: "Asia/Kolkata",
    }).format(submittedAt);

    return {
      display: `${indiaTime} (India - IST)`,
      iso: submittedAt.toISOString(),
    };
  };

  const setHiddenFieldValue = (form, name, value) => {
    let field = qs(`input[name="${name}"]`, form);

    if (!field) {
      field = document.createElement("input");
      field.type = "hidden";
      field.name = name;
      form.appendChild(field);
    }

    field.value = value;
  };

  const getThankYouUrl = () => {
    const currentPath = window.location.pathname.endsWith("/")
      ? window.location.pathname
      : window.location.pathname.replace(/\/[^/]*$/, "/");
    return new URL("thank-you/", `${window.location.origin}${currentPath}`).href;
  };

  const getLeadFormEndpoint = (form) => new URL(form.getAttribute("action") || "contact.php", window.location.href).href;

  const prepareLeadSubmission = (form) => {
    const submissionTime = getIndiaSubmissionTime();
    const subjectField = qs('input[name="_subject"]', form);
    const redirectField = qs("[data-thank-you-url]", form);

    if (redirectField) redirectField.value = getThankYouUrl();
    setHiddenFieldValue(form, "submitted_at_india_ist", submissionTime.display);
    setHiddenFieldValue(form, "submitted_timezone", "Asia/Kolkata");
    setHiddenFieldValue(form, "submitted_at_utc_iso", submissionTime.iso);

    if (subjectField) {
      const baseSubject = subjectField.dataset.baseSubject || subjectField.value;
      subjectField.dataset.baseSubject = baseSubject;
      subjectField.value = `${baseSubject} | India IST: ${submissionTime.display}`;
    }
  };

  qsa("[data-lead-form]").forEach((form) => {
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const { valid } = validateForm(form);
      const submitButton = qs('button[type="submit"]', form);
      const status = qs(".form-status", form);

      if (!valid) {
        showToast("Please fix the highlighted fields before submitting.", "error");
        return;
      }

      if (!submitButton || submitButton.disabled) return;

      const submitLabel = qs(".btn-label", submitButton);
      submitButton.disabled = true;
      const originalLabel = submitLabel ? submitLabel.textContent : submitButton.textContent;
      if (submitLabel) {
        submitLabel.textContent = "Submitting...";
      } else {
        submitButton.textContent = "Submitting...";
      }
      if (status) status.textContent = "Sending your enquiry...";

      try {
        prepareLeadSubmission(form);

        const response = await fetch(getLeadFormEndpoint(form), {
          method: "POST",
          headers: {
            Accept: "application/json",
          },
          body: new FormData(form),
        });

        const result = await response.json().catch(() => null);
        if (!response.ok || result?.success === false) {
          throw new Error(result?.message || "Form submission failed.");
        }

        window.dataLayer = window.dataLayer || [];
        window.dataLayer.push({
          event: "conscient_hines_lead_success",
          form_name: form.getAttribute("data-form-name") || form.elements.form_source?.value || "conscient_hines_enquiry",
          page_path: window.location.pathname,
        });

        form.reset();
        leadSubmitted = true;
        qsa("[data-page-url]", form).forEach((input) => {
          input.value = window.location.href;
        });
        if (status) status.textContent = "";
        closeModal();
        openThankYouModal();
      } catch (error) {
        console.error(error);
        const message = error?.message && error.message !== "Form submission failed."
          ? error.message
          : "Submission failed. Please call the sales team or try again later.";
        if (status) status.textContent = message;
        showToast(message, "error");
      } finally {
        submitButton.disabled = false;
        if (submitLabel) {
          submitLabel.textContent = originalLabel;
        } else {
          submitButton.textContent = originalLabel;
        }
      }
    });

    qsa("input", form).forEach((input) => {
      input.addEventListener("input", () => {
        if (input.name === "name") setError(form, "name", "");
        if (input.name === "mobile") setError(form, "mobile", "");
        if (input.name === "email") setError(form, "email", "");
      });
    });
  });

  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closeMenu();
      closeModal();
      closeLegalModal();
      closeThankYouModal();
    }
  });
})();
