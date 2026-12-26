(() => {
  "use strict";

  const menuButton = document.getElementById("menuToggle");
  const mobileNav = document.getElementById("mobileNav");
  const searchForm = document.getElementById("searchForm");
  const searchInput = document.getElementById("searchInput");
  const searchMessage = document.getElementById("searchMessage");
  const productCards = Array.from(document.querySelectorAll(".product-card"));
  const categoryButtons = Array.from(document.querySelectorAll("[data-filter]"));
  const year = document.getElementById("currentYear");

  if (year) year.textContent = String(new Date().getFullYear());

  if (menuButton && mobileNav) {
    menuButton.addEventListener("click", () => {
      const opening = mobileNav.hidden;
      mobileNav.hidden = !opening;
      menuButton.setAttribute("aria-expanded", String(opening));
      menuButton.setAttribute("aria-label", opening ? "Close navigation" : "Open navigation");
      menuButton.textContent = opening ? "×" : "☰";
    });

    mobileNav.addEventListener("click", (event) => {
      if (event.target.closest("a")) {
        mobileNav.hidden = true;
        menuButton.setAttribute("aria-expanded", "false");
        menuButton.setAttribute("aria-label", "Open navigation");
        menuButton.textContent = "☰";
      }
    });
  }

  function filterProducts(term, category) {
    const normalized = term.trim().toLowerCase();
    let visible = 0;

    productCards.forEach((card) => {
      const matchesText = !normalized ||
        (card.dataset.name || "").toLowerCase().includes(normalized) ||
        (card.dataset.category || "").toLowerCase().includes(normalized);
      const matchesCategory = !category || card.dataset.category === category;
      const show = matchesText && matchesCategory;
      card.hidden = !show;
      if (show) visible += 1;
    });

    if (searchMessage) {
      if (normalized || category) {
        searchMessage.textContent = visible
          ? visible + " preview item" + (visible === 1 ? "" : "s") + " shown. These are sample listings, not products available to purchase."
          : "No preview items match that search. Live marketplace listings are not available yet.";
      } else {
        searchMessage.textContent = "These are illustrative sample listings. No products are available to purchase yet.";
      }
    }
  }

  if (searchForm && searchInput) {
    searchForm.addEventListener("submit", (event) => {
      event.preventDefault();
      categoryButtons.forEach((button) => button.classList.remove("active"));
      filterProducts(searchInput.value, "");
      document.getElementById("products")?.scrollIntoView({ behavior: "smooth" });
    });
  }

  categoryButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const wasActive = button.classList.contains("active");
      categoryButtons.forEach((item) => item.classList.remove("active"));
      if (wasActive) {
        filterProducts(searchInput?.value || "", "");
      } else {
        button.classList.add("active");
        if (searchInput) searchInput.value = "";
        filterProducts("", button.dataset.filter || "");
      }
      document.getElementById("products")?.scrollIntoView({ behavior: "smooth" });
    });
  });
})();