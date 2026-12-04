/**
 * CineBook Application Controller
 * Handles navigation, search, filtering, interactive seat booking,
 * localStorage persistence for bookings/auth, and modals.
 */
(function () {
  "use strict";

  const DATA = window.CINEBOOK_DATA;
  const STORAGE_BOOKINGS_KEY = "cinebook_bookings_v1";
  const STORAGE_USER_KEY = "cinebook_user_v1";

  const state = {
    activeView: "home",
    featuredIndex: 0,
    featuredMovies: DATA.movies.filter((m) => m.featured),
    catalogCategory: "all",
    catalogSearch: "",
    catalogGenre: "All",
    catalogLanguage: "All",
    catalogSort: "featured",
    authMode: "login",
    user: loadUser(),
    bookings: loadBookings(),
    bookingFlow: {
      movie: null,
      theater: DATA.theaters[0],
      format: DATA.formats[2], // IMAX 4K default
      date: "",
      time: DATA.showtimes[2],
      seats: [],
      snackCombo: false,
      paymentMethod: "Card"
    }
  };

  // ==================== DOM HELPERS ====================
  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => Array.from(document.querySelectorAll(selector));

  function loadUser() {
    try {
      const raw = localStorage.getItem(STORAGE_USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function saveUser(user) {
    state.user = user;
    try {
      if (user) {
        localStorage.setItem(STORAGE_USER_KEY, JSON.stringify(user));
      } else {
        localStorage.removeItem(STORAGE_USER_KEY);
      }
    } catch {
      // Ignore storage errors in restricted modes
    }
    renderAuthUI();
  }

  function loadBookings() {
    try {
      const raw = localStorage.getItem(STORAGE_BOOKINGS_KEY);
      if (raw) {
        return JSON.parse(raw);
      }
    } catch {
      // Fall through to seed ticket
    }
    const seed = [
      {
        id: "CB-849201",
        movieId: "interstellar-imax",
        movieTitle: "Interstellar: IMAX Encore",
        poster: "https://image.tmdb.org/t/p/w500/rAiYTfKGqDCRIIqo664sY9XZIvQ.jpg",
        theater: "CineBook IMAX Downtown",
        format: "IMAX 4K",
        date: getUpcomingDateLabel(2),
        time: "08:30 PM",
        seats: ["F5", "F6"],
        snackCombo: true,
        total: 56,
        status: "Confirmed"
      }
    ];
    try {
      localStorage.setItem(STORAGE_BOOKINGS_KEY, JSON.stringify(seed));
    } catch {
      // Ignore
    }
    return seed;
  }

  function saveBookings() {
    try {
      localStorage.setItem(STORAGE_BOOKINGS_KEY, JSON.stringify(state.bookings));
    } catch {
      // Ignore
    }
    updateBookingBadges();
  }

  function getUpcomingDateLabel(offsetDays) {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  }

  function showToast(message) {
    const container = $("#toastContainer");
    const toast = document.createElement("div");
    toast.className = "toast";
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = "0";
      toast.style.transform = "translateY(8px)";
      toast.style.transition = "all 0.25s ease";
      setTimeout(() => toast.remove(), 260);
    }, 3200);
  }

  function attachPosterFallback(imgEl, movie) {
    imgEl.addEventListener("error", function onImgErr() {
      if (movie.altPoster && imgEl.dataset.triedAlt !== "1") {
        imgEl.dataset.triedAlt = "1";
        imgEl.src = movie.altPoster;
        return;
      }
      imgEl.removeEventListener("error", onImgErr);
      imgEl.src = window.getPosterFallback(movie.title, movie.genre, movie.rating);
    });
  }

  // ==================== NAVIGATION & VIEWS ====================
  function switchView(viewName, scrollToTop = true) {
    const valid = ["home", "movies", "bookings", "about"];
    const target = valid.includes(viewName) ? viewName : "home";
    state.activeView = target;

    $$(".view-section").forEach((sec) => {
      const isMatch = sec.id === `${target}-view`;
      sec.classList.toggle("hidden", !isMatch);
      sec.classList.toggle("active", isMatch);
    });

    $$("[data-nav]").forEach((el) => {
      el.classList.toggle("active", el.dataset.nav === target);
    });

    // Close mobile drawer if open
    closeMobileDrawer();

    if (target === "movies") {
      renderCatalogMovies();
    } else if (target === "bookings") {
      renderBookingsView();
    }

    if (window.location.hash !== `#${target}`) {
      history.replaceState(null, "", `#${target}`);
    }

    if (scrollToTop) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  function closeMobileDrawer() {
    const toggle = $("#mobileMenuToggle");
    const drawer = $("#mobileDrawer");
    toggle.classList.remove("open");
    toggle.setAttribute("aria-expanded", "false");
    drawer.classList.remove("open");
    drawer.setAttribute("aria-hidden", "true");
  }

  // ==================== HERO FEATURED BANNER ====================
  function renderFeaturedSpotlight(index) {
    const list = state.featuredMovies;
    if (!list.length) return;
    state.featuredIndex = (index + list.length) % list.length;
    const movie = list[state.featuredIndex];

    const backdrop = $("#heroBackdrop");
    backdrop.style.backgroundImage = `url('${movie.backdrop || movie.poster}')`;

    const posterImg = $("#featuredPosterImg");
    posterImg.dataset.triedAlt = "0";
    posterImg.src = movie.poster;
    posterImg.alt = `${movie.title} Poster`;
    posterImg.onerror = () => {
      if (movie.altPoster && posterImg.dataset.triedAlt !== "1") {
        posterImg.dataset.triedAlt = "1";
        posterImg.src = movie.altPoster;
      } else {
        posterImg.src = window.getPosterFallback(movie.title, movie.genre, movie.rating);
      }
    };

    $("#featuredRating").textContent = `${movie.rating.toFixed(1)} ★`;
    $("#featuredFormatPill").textContent = movie.badge;
    $("#featuredKicker").textContent = movie.kicker;
    $("#featuredTitle").textContent = movie.title;
    $("#featuredMeta").textContent = `${movie.genre} • ${movie.language} • ${movie.duration}`;
    $("#featuredDesc").textContent = movie.synopsis;

    $("#featuredBookBtn").onclick = () => openBookingModal(movie);
    $("#heroBookFeaturedBtn").onclick = () => openBookingModal(movie);
    $("#featuredDetailsBtn").onclick = () => openDetailsModal(movie);

    const switcher = $("#featuredSwitcher");
    switcher.innerHTML = "";
    list.forEach((item, idx) => {
      const dot = document.createElement("button");
      dot.type = "button";
      dot.className = `switcher-dot ${idx === state.featuredIndex ? "active" : ""}`;
      dot.setAttribute("aria-label", `Spotlight ${item.title}`);
      dot.addEventListener("click", () => renderFeaturedSpotlight(idx));
      switcher.appendChild(dot);
    });
  }

  // ==================== MOVIE CARD RENDERING ====================
  function createMovieCard(movie) {
    const card = document.createElement("article");
    card.className = "movie-card";

    card.innerHTML = `
      <div class="movie-poster-box" role="button" tabindex="0" aria-label="View details for ${movie.title}">
        <img src="${movie.poster}" alt="${movie.title} movie poster" loading="lazy" />
        <div class="movie-poster-gradient"></div>
        <span class="movie-badge">${movie.badge}</span>
        <span class="movie-rating-pill"><span class="imdb-tag">IMDb</span> &#9733; ${movie.rating.toFixed(1)}</span>
      </div>
      <div class="movie-card-body">
        <h3 class="movie-card-title">${movie.title}</h3>
        <div class="movie-meta-list">
          <div class="movie-meta-row">
            <span class="meta-pill">${movie.genre}</span>
            <span class="meta-pill">${movie.language}</span>
          </div>
          <div class="movie-meta-row">
            <span>Duration: <strong>${movie.duration}</strong></span>
            <span>IMDb: <strong>${movie.rating.toFixed(1)}/10</strong></span>
          </div>
          <div class="movie-meta-row">
            <span>Release Date: <strong>${movie.releaseDate}</strong></span>
          </div>
        </div>
        <div class="movie-card-footer">
          <button type="button" class="btn btn-gradient movie-book-btn">Book Now</button>
        </div>
      </div>
    `;

    const img = card.querySelector("img");
    attachPosterFallback(img, movie);

    const posterBox = card.querySelector(".movie-poster-box");
    const titleEl = card.querySelector(".movie-card-title");
    const bookBtn = card.querySelector(".movie-book-btn");

    posterBox.addEventListener("click", () => openDetailsModal(movie));
    posterBox.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openDetailsModal(movie);
      }
    });
    titleEl.addEventListener("click", () => openDetailsModal(movie));
    bookBtn.addEventListener("click", () => openBookingModal(movie));

    return card;
  }

  function renderHomeSections(genreFilter = "All") {
    const sections = [
      { id: "#nowShowingGrid", category: "now-showing" },
      { id: "#upcomingGrid", category: "upcoming" },
      { id: "#popularGrid", category: "popular" },
      { id: "#recommendedGrid", category: "recommended" }
    ];

    sections.forEach(({ id, category }) => {
      const container = $(id);
      container.innerHTML = "";

      let movies = DATA.movies.filter((m) => m.categories.includes(category));
      if (genreFilter !== "All") {
        const filtered = movies.filter((m) => m.genres.includes(genreFilter));
        movies = filtered.length ? filtered : movies;
      }

      movies.slice(0, 4).forEach((movie) => {
        container.appendChild(createMovieCard(movie));
      });
    });
  }

  // ==================== CATALOG (MOVIES VIEW) ====================
  function renderCatalogMovies() {
    const nowShowingSection = $("#moviesNowShowingSection");
    const upcomingSection = $("#moviesUpcomingSection");
    const nowShowingGrid = $("#moviesNowShowingGrid");
    const upcomingGrid = $("#moviesUpcomingGrid");
    const nowShowingCount = $("#moviesNowShowingCount");
    const upcomingCount = $("#moviesUpcomingCount");
    const emptyStateWrap = $("#moviesEmptyStateWrap");
    const meta = $("#catalogResultsMeta");
    const totalPill = $("#moviesTotalPill");
    const clearBtn = $("#catalogSearchClear");

    const search = state.catalogSearch.trim().toLowerCase();
    if (clearBtn) {
      clearBtn.classList.toggle("hidden", !search);
    }

    let results = DATA.movies.filter((m) => {
      const matchLang = state.catalogLanguage === "All" || m.language === state.catalogLanguage;
      const matchGenre = state.catalogGenre === "All" || m.genres.includes(state.catalogGenre);
      const matchSearch = !search || m.title.toLowerCase().includes(search);
      return matchLang && matchGenre && matchSearch;
    });

    if (state.catalogSort === "rating-desc") {
      results.sort((a, b) => b.rating - a.rating);
    } else if (state.catalogSort === "duration-desc") {
      results.sort((a, b) => b.durationMinutes - a.durationMinutes);
    } else if (state.catalogSort === "title-asc") {
      results.sort((a, b) => a.title.localeCompare(b.title));
    }

    const nowShowingMovies = results.filter((m) => m.sectionType === "now-showing");
    const upcomingMovies = results.filter((m) => m.sectionType === "upcoming");

    nowShowingGrid.innerHTML = "";
    upcomingGrid.innerHTML = "";

    nowShowingMovies.forEach((movie) => nowShowingGrid.appendChild(createMovieCard(movie)));
    upcomingMovies.forEach((movie) => upcomingGrid.appendChild(createMovieCard(movie)));

    nowShowingCount.textContent = `${nowShowingMovies.length} Movie${nowShowingMovies.length === 1 ? "" : "s"}`;
    upcomingCount.textContent = `${upcomingMovies.length} Movie${upcomingMovies.length === 1 ? "" : "s"}`;

    nowShowingSection.classList.toggle("hidden", nowShowingMovies.length === 0);
    upcomingSection.classList.toggle("hidden", upcomingMovies.length === 0);
    emptyStateWrap.classList.toggle("hidden", results.length > 0);

    const langLabel = state.catalogLanguage === "All" ? "All Languages" : state.catalogLanguage;
    const genreLabel = state.catalogGenre === "All" ? "All Genres" : state.catalogGenre;
    meta.textContent = `Showing ${results.length} movie${results.length === 1 ? "" : "s"} (${langLabel} • ${genreLabel})`;
    totalPill.textContent = `${DATA.movies.length} Movies Available`;
  }

  function resetCatalogFilters() {
    state.catalogCategory = "all";
    state.catalogSearch = "";
    state.catalogGenre = "All";
    state.catalogLanguage = "All";
    state.catalogSort = "featured";
    $("#catalogSearchInput").value = "";
    $("#catalogGenreFilter").value = "All";
    $("#catalogSortFilter").value = "featured";
    syncCatalogTabButtons();
    renderCatalogMovies();
  }

  function syncCatalogTabButtons() {
    $$("#catalogLanguageTabs .tab-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.lang === state.catalogLanguage);
    });
  }

  // ==================== HERO LIVE SEARCH ====================
  function setupSearchBar() {
    const input = $("#heroSearchInput");
    const clearBtn = $("#heroSearchClear");
    const dropdown = $("#heroSearchDropdown");
    const form = $("#heroSearchForm");

    function updateDropdown() {
      const q = input.value.trim().toLowerCase();
      clearBtn.classList.toggle("hidden", !q);

      if (!q) {
        dropdown.classList.add("hidden");
        dropdown.innerHTML = "";
        return;
      }

      const matches = DATA.movies.filter(
        (m) =>
          m.title.toLowerCase().includes(q) ||
          m.genre.toLowerCase().includes(q) ||
          m.language.toLowerCase().includes(q)
      );

      dropdown.classList.remove("hidden");
      dropdown.innerHTML = "";

      if (!matches.length) {
        dropdown.innerHTML = `<div class="search-dropdown-empty">No movies matching "${input.value.trim()}". Press Search to browse all films.</div>`;
        return;
      }

      matches.slice(0, 6).forEach((movie) => {
        const item = document.createElement("div");
        item.className = "search-dropdown-item";
        item.setAttribute("role", "option");
        item.innerHTML = `
          <img src="${movie.poster}" alt="${movie.title}" />
          <div class="search-dropdown-info">
            <strong>${movie.title}</strong>
            <span>${movie.genre} &bull; ${movie.language} &bull; &#9733; ${movie.rating.toFixed(1)}</span>
          </div>
          <button type="button" class="btn btn-gradient btn-sm">Book</button>
        `;

        const img = item.querySelector("img");
        attachPosterFallback(img, movie);

        item.querySelector("button").addEventListener("click", (e) => {
          e.stopPropagation();
          dropdown.classList.add("hidden");
          openBookingModal(movie);
        });

        item.addEventListener("click", () => {
          dropdown.classList.add("hidden");
          openDetailsModal(movie);
        });

        dropdown.appendChild(item);
      });
    }

    input.addEventListener("input", updateDropdown);
    clearBtn.addEventListener("click", () => {
      input.value = "";
      updateDropdown();
      input.focus();
    });

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      state.catalogSearch = input.value.trim();
      state.catalogLanguage = "All";
      state.catalogGenre = "All";
      $("#catalogSearchInput").value = state.catalogSearch;
      $("#catalogGenreFilter").value = "All";
      syncCatalogTabButtons();
      dropdown.classList.add("hidden");
      switchView("movies");
    });

    document.addEventListener("click", (e) => {
      if (!e.target.closest(".hero-search-wrapper")) {
        dropdown.classList.add("hidden");
      }
    });
  }

  // ==================== BOOKING MODAL & SEAT ENGINE ====================
  function openBookingModal(movie) {
    state.bookingFlow.movie = movie;
    state.bookingFlow.seats = [];
    state.bookingFlow.snackCombo = false;
    state.bookingFlow.date = getUpcomingDateLabel(0);
    state.bookingFlow.theater = DATA.theaters[0];
    state.bookingFlow.format = DATA.formats[2];
    state.bookingFlow.time = DATA.showtimes[2];

    const poster = $("#bookingPosterImg");
    poster.dataset.triedAlt = "0";
    poster.src = movie.poster;
    poster.alt = movie.title;
    attachPosterFallback(poster, movie);

    $("#bookingMovieTitle").textContent = movie.title;
    $("#bookingMovieMeta").textContent = `${movie.genre} • ${movie.language} • ${movie.duration} • ★ ${movie.rating.toFixed(1)}`;
    $("#snackComboToggle").checked = false;

    if (state.user) {
      $("#checkoutName").value = state.user.name;
      $("#checkoutEmail").value = state.user.email;
    }

    renderBookingStep1Options();
    showBookingStep(1);
    $("#bookingModal").classList.remove("hidden");
    document.body.style.overflow = "hidden";
  }

  function closeBookingModal() {
    $("#bookingModal").classList.add("hidden");
    document.body.style.overflow = "";
  }

  function showBookingStep(stepNumber) {
    $("#bookingStep1").classList.toggle("hidden", stepNumber !== 1);
    $("#bookingStep2").classList.toggle("hidden", stepNumber !== 2);
    $("#bookingStep3").classList.toggle("hidden", stepNumber !== 3);
    $("#bookingConfirmedStep").classList.toggle("hidden", stepNumber !== 4);

    const labels = {
      1: "STEP 1 OF 3 • SHOWTIME",
      2: "STEP 2 OF 3 • SELECT SEATS",
      3: "STEP 3 OF 3 • PAYMENT",
      4: "CONFIRMED • E-TICKET READY"
    };
    $("#bookingStepPill").textContent = labels[stepNumber];
  }

  function renderBookingStep1Options() {
    const theaterBox = $("#theaterOptions");
    const formatBox = $("#formatOptions");
    const dateBox = $("#dateOptions");
    const timeBox = $("#timeOptions");

    theaterBox.innerHTML = "";
    DATA.theaters.forEach((th) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `choice-pill ${state.bookingFlow.theater.id === th.id ? "active" : ""}`;
      btn.textContent = th.name;
      btn.addEventListener("click", () => {
        state.bookingFlow.theater = th;
        renderBookingStep1Options();
      });
      theaterBox.appendChild(btn);
    });

    formatBox.innerHTML = "";
    DATA.formats.forEach((fmt) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `choice-pill ${state.bookingFlow.format.id === fmt.id ? "active" : ""}`;
      btn.textContent = fmt.priceOffset > 0 ? `${fmt.label} (+$${fmt.priceOffset})` : fmt.label;
      btn.addEventListener("click", () => {
        state.bookingFlow.format = fmt;
        renderBookingStep1Options();
      });
      formatBox.appendChild(btn);
    });

    dateBox.innerHTML = "";
    for (let i = 0; i < 5; i++) {
      const label = i === 0 ? `Today, ${getUpcomingDateLabel(0)}` : getUpcomingDateLabel(i);
      const val = getUpcomingDateLabel(i);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `choice-pill ${state.bookingFlow.date === val ? "active" : ""}`;
      btn.textContent = label;
      btn.addEventListener("click", () => {
        state.bookingFlow.date = val;
        renderBookingStep1Options();
      });
      dateBox.appendChild(btn);
    }

    timeBox.innerHTML = "";
    DATA.showtimes.forEach((tm) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `choice-pill ${state.bookingFlow.time === tm ? "active" : ""}`;
      btn.textContent = tm;
      btn.addEventListener("click", () => {
        state.bookingFlow.time = tm;
        renderBookingStep1Options();
      });
      timeBox.appendChild(btn);
    });

    $("#step1SummaryText").textContent = `${state.bookingFlow.theater.name} • ${state.bookingFlow.format.label} • ${state.bookingFlow.time}`;
  }

  function getSeatPrice(rowLetter) {
    const base = rowLetter === "G" || rowLetter === "H" ? 22 : rowLetter === "A" || rowLetter === "B" ? 12 : 16;
    return base + state.bookingFlow.format.priceOffset;
  }

  function isSeatOccupied(movieId, time, seatCode) {
    const hashStr = `${movieId}-${time}-${seatCode}`;
    let hash = 0;
    for (let i = 0; i < hashStr.length; i++) {
      hash = (hash * 31 + hashStr.charCodeAt(i)) % 997;
    }
    return hash % 5 === 0;
  }

  function renderSeatMap() {
    const grid = $("#seatMapGrid");
    grid.innerHTML = "";
    const rows = ["A", "B", "C", "D", "E", "F", "G", "H"];

    rows.forEach((row) => {
      const rowEl = document.createElement("div");
      rowEl.className = "seat-row";

      const labelLeft = document.createElement("span");
      labelLeft.className = "row-label";
      labelLeft.textContent = row;
      rowEl.appendChild(labelLeft);

      for (let col = 1; col <= 10; col++) {
        if (col === 6) {
          const aisle = document.createElement("span");
          aisle.className = "seat-aisle-gap";
          rowEl.appendChild(aisle);
        }

        const seatCode = `${row}${col}`;
        const occupied = isSeatOccupied(state.bookingFlow.movie.id, state.bookingFlow.time, seatCode);
        const isVip = row === "G" || row === "H";
        const isSelected = state.bookingFlow.seats.includes(seatCode);

        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `seat-btn ${isVip ? "vip" : ""} ${occupied ? "occupied" : ""} ${isSelected ? "selected" : ""}`;
        btn.textContent = col;
        btn.disabled = occupied;
        btn.title = occupied ? `${seatCode} Occupied` : `${seatCode} ($${getSeatPrice(row)})`;

        btn.addEventListener("click", () => {
          const idx = state.bookingFlow.seats.indexOf(seatCode);
          if (idx >= 0) {
            state.bookingFlow.seats.splice(idx, 1);
          } else {
            if (state.bookingFlow.seats.length >= 8) {
              showToast("You can select up to 8 seats per booking.");
              return;
            }
            state.bookingFlow.seats.push(seatCode);
          }
          renderSeatMap();
        });

        rowEl.appendChild(btn);
      }

      grid.appendChild(rowEl);
    });

    updateSeatTotals();
  }

  function calculateSeatsTotal() {
    return state.bookingFlow.seats.reduce((sum, code) => sum + getSeatPrice(code[0]), 0);
  }

  function updateSeatTotals() {
    const seats = state.bookingFlow.seats;
    const total = calculateSeatsTotal();
    $("#selectedSeatsLabel").textContent = seats.length ? `Seats: ${seats.join(", ")}` : "No seats selected";
    $("#seatTotalLabel").textContent = `$${total.toFixed(2)}`;
    $("#toStep3Btn").disabled = seats.length === 0;
  }

  function renderCheckoutSummary() {
    const flow = state.bookingFlow;
    const ticketSum = calculateSeatsTotal();
    const snackCost = flow.snackCombo ? 14 : 0;
    const grandTotal = ticketSum + snackCost;

    $("#checkoutSummaryRows").innerHTML = `
      <div class="summary-row"><span>Movie</span><strong>${flow.movie.title}</strong></div>
      <div class="summary-row"><span>Venue</span><strong>${flow.theater.name}</strong></div>
      <div class="summary-row"><span>Format</span><strong>${flow.format.label}</strong></div>
      <div class="summary-row"><span>Date &amp; Time</span><strong>${flow.date} • ${flow.time}</strong></div>
      <div class="summary-row"><span>Seats (${flow.seats.length})</span><strong>${flow.seats.join(", ")}</strong></div>
      <div class="summary-row"><span>Tickets Subtotal</span><strong>$${ticketSum.toFixed(2)}</strong></div>
      ${snackCost ? `<div class="summary-row"><span>Popcorn &amp; Drinks Combo</span><strong>$14.00</strong></div>` : ""}
    `;
    $("#finalTotalLabel").textContent = `$${grandTotal.toFixed(2)}`;
  }

  function confirmCurrentBooking() {
    const flow = state.bookingFlow;
    const total = calculateSeatsTotal() + (flow.snackCombo ? 14 : 0);
    const ticketId = `CB-${Math.floor(100000 + Math.random() * 900000)}`;

    const booking = {
      id: ticketId,
      movieId: flow.movie.id,
      movieTitle: flow.movie.title,
      poster: flow.movie.poster,
      theater: flow.theater.name,
      format: flow.format.label,
      date: flow.date,
      time: flow.time,
      seats: [...flow.seats],
      snackCombo: flow.snackCombo,
      total,
      status: "Confirmed"
    };

    state.bookings.unshift(booking);
    saveBookings();

    $("#confirmedTicketPreview").innerHTML = createTicketMarkup(booking, false);
    const img = $("#confirmedTicketPreview img");
    if (img) attachPosterFallback(img, flow.movie);

    showBookingStep(4);
    showToast(`Tickets booked for ${flow.movie.title}!`);
  }

  // ==================== MY BOOKINGS VIEW ====================
  function updateBookingBadges() {
    const count = state.bookings.length;
    $("#bookingCountBadge").textContent = count;
    $("#mobileBookingBadge").textContent = count;
  }

  function createTicketMarkup(booking, allowCancel = true) {
    const qrSquares = Array.from({ length: 16 }, () => "<span></span>").join("");
    const catalogMovie = DATA.movies.find((m) => m.id === booking.movieId);
    const posterSrc = catalogMovie ? catalogMovie.poster : booking.poster;
    return `
      <article class="ticket-card" data-booking-id="${booking.id}">
        <img class="ticket-poster" src="${posterSrc}" alt="${booking.movieTitle} poster" />
        <div>
          <div class="ticket-top-row">
            <div>
              <h3 class="ticket-title">${booking.movieTitle}</h3>
              <span class="ticket-id">PASS #${booking.id}</span>
            </div>
            <span class="ticket-status">${booking.status}</span>
          </div>

          <div class="ticket-info-grid">
            <div><span>Venue</span><strong>${booking.theater}</strong></div>
            <div><span>Format</span><strong>${booking.format}</strong></div>
            <div><span>Showtime</span><strong>${booking.date} • ${booking.time}</strong></div>
            <div><span>Seats</span><strong>${booking.seats.join(", ")}</strong></div>
          </div>

          <div class="ticket-qr-box">
            <div class="mini-qr" aria-hidden="true">${qrSquares}</div>
            <div style="font-size:0.8rem; color: var(--text-secondary);">
              <strong style="color:#fff; display:block;">Scan at Auditorium Gate</strong>
              ${booking.snackCombo ? "Includes Popcorn & Drinks Combo" : "Standard E-Ticket Admission"}
            </div>
          </div>

          <div class="ticket-bottom-row">
            <strong>Total Paid: $${Number(booking.total).toFixed(2)}</strong>
            ${
              allowCancel
                ? `<button type="button" class="btn btn-outline btn-sm cancel-booking-btn" data-id="${booking.id}">Cancel Booking</button>`
                : ""
            }
          </div>
        </div>
      </article>
    `;
  }

  function renderBookingsView() {
    const container = $("#bookingsContainer");
    if (!state.bookings.length) {
      container.innerHTML = `
        <div class="empty-state">
          <h3>No active bookings yet</h3>
          <p>Browse our latest IMAX and Dolby Atmos screenings to book your next cinema night.</p>
          <button type="button" class="btn btn-gradient" id="emptyExploreBtn">Explore Movies</button>
        </div>
      `;
      $("#emptyExploreBtn").addEventListener("click", () => switchView("movies"));
      return;
    }

    container.innerHTML = `<div class="bookings-list">${state.bookings.map((b) => createTicketMarkup(b, true)).join("")}</div>`;

    $$("#bookingsContainer .ticket-card").forEach((card) => {
      const bId = card.dataset.bookingId;
      const booking = state.bookings.find((b) => b.id === bId);
      const movieObj = DATA.movies.find((m) => m.id === booking?.movieId) || {
        title: booking?.movieTitle,
        genre: "Cinema",
        rating: "8.5"
      };
      const img = card.querySelector("img");
      if (img) attachPosterFallback(img, movieObj);
    });

    $$(".cancel-booking-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.id;
        state.bookings = state.bookings.filter((b) => b.id !== id);
        saveBookings();
        renderBookingsView();
        showToast(`Booking ${id} cancelled.`);
      });
    });
  }

  // ==================== MOVIE DETAILS MODAL ====================
  function openDetailsModal(movie) {
    const hero = $("#detailsBackdropHero");
    hero.style.backgroundImage = `url('${movie.backdrop || movie.poster}')`;

    const poster = $("#detailsPosterImg");
    poster.dataset.triedAlt = "0";
    poster.src = movie.poster;
    poster.alt = movie.title;
    attachPosterFallback(poster, movie);

    $("#detailsTags").innerHTML = `
      <span class="meta-pill">${movie.badge}</span>
      <span class="meta-pill">&#9733; ${movie.rating.toFixed(1)} / 10</span>
      <span class="meta-pill">${movie.year}</span>
    `;
    $("#detailsTitle").textContent = movie.title;
    $("#detailsMeta").textContent = `${movie.genre} • ${movie.language} • ${movie.duration}`;
    $("#detailsSynopsis").textContent = movie.synopsis;
    $("#detailsCredits").innerHTML = `
      <p><strong>Director:</strong> ${movie.director}</p>
      <p><strong>Starring:</strong> ${movie.cast.join(", ")}</p>
    `;

    $("#detailsBookBtn").onclick = () => {
      closeDetailsModal();
      openBookingModal(movie);
    };

    $("#detailsModal").classList.remove("hidden");
    document.body.style.overflow = "hidden";
  }

  function closeDetailsModal() {
    $("#detailsModal").classList.add("hidden");
    document.body.style.overflow = "";
  }

  // ==================== AUTH MODAL ====================
  function renderAuthUI() {
    const btn = $("#authTriggerBtn");
    const label = $("#authBtnLabel");
    const mobileBtn = $("#mobileAuthBtn");

    if (state.user) {
      btn.classList.add("logged-in");
      label.textContent = `${state.user.name.split(" ")[0]} (Sign Out)`;
      mobileBtn.textContent = `Signed in: ${state.user.name} (Sign Out)`;
    } else {
      btn.classList.remove("logged-in");
      label.textContent = "Login / Sign Up";
      mobileBtn.textContent = "Login / Sign Up";
    }
  }

  function openAuthModal(mode = "login") {
    state.authMode = mode;
    syncAuthModalMode();
    $("#authModal").classList.remove("hidden");
    document.body.style.overflow = "hidden";
  }

  function closeAuthModal() {
    $("#authModal").classList.add("hidden");
    document.body.style.overflow = "";
  }

  function syncAuthModalMode() {
    const isSignup = state.authMode === "signup";
    $$(".auth-tab").forEach((t) => t.classList.toggle("active", t.dataset.authMode === state.authMode));
    $("#authNameField").classList.toggle("hidden", !isSignup);
    $("#authNameInput").required = isSignup;
    $("#authModalTitle").textContent = isSignup ? "Create Your CineBook Account" : "Welcome Back";
    $("#authSubmitBtn").textContent = isSignup ? "Create Account" : "Login to CineBook";
  }

  function handleAuthTrigger() {
    if (state.user) {
      const name = state.user.name;
      saveUser(null);
      showToast(`Signed out of ${name}'s account.`);
    } else {
      openAuthModal("login");
    }
  }

  // ==================== EVENT WIRING ====================
  function bindEvents() {
    // Nav & view triggers
    document.addEventListener("click", (e) => {
      const navTarget = e.target.closest("[data-nav]");
      if (navTarget) {
        e.preventDefault();
        switchView(navTarget.dataset.nav);
      }

      const jumpTarget = e.target.closest("[data-category-jump]");
      if (jumpTarget) {
        e.preventDefault();
        const cat = jumpTarget.dataset.categoryJump;
        resetCatalogFilters();
        switchView("movies", false);
        if (cat === "upcoming") {
          setTimeout(() => $("#moviesUpcomingSection").scrollIntoView({ behavior: "smooth", block: "start" }), 60);
        } else {
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
      }
    });

    $("#exploreMoviesBtn").addEventListener("click", () => switchView("movies"));

    // Mobile drawer toggle
    $("#mobileMenuToggle").addEventListener("click", () => {
      const toggle = $("#mobileMenuToggle");
      const drawer = $("#mobileDrawer");
      const isOpen = drawer.classList.toggle("open");
      toggle.classList.toggle("open", isOpen);
      toggle.setAttribute("aria-expanded", String(isOpen));
      drawer.setAttribute("aria-hidden", String(!isOpen));
    });

    // Quick Genre Chips on Home
    $$("#homeQuickGenres .chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        $$("#homeQuickGenres .chip").forEach((c) => c.classList.remove("active"));
        chip.classList.add("active");
        renderHomeSections(chip.dataset.genre);
      });
    });

    // Catalog Controls (Language tabs, search by name, genre, sort, reset)
    $$("#catalogLanguageTabs .tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.catalogLanguage = btn.dataset.lang;
        syncCatalogTabButtons();
        renderCatalogMovies();
      });
    });

    $("#catalogSearchInput").addEventListener("input", (e) => {
      state.catalogSearch = e.target.value;
      renderCatalogMovies();
    });

    $("#catalogSearchClear").addEventListener("click", () => {
      state.catalogSearch = "";
      $("#catalogSearchInput").value = "";
      renderCatalogMovies();
      $("#catalogSearchInput").focus();
    });

    $("#catalogGenreFilter").addEventListener("change", (e) => {
      state.catalogGenre = e.target.value;
      renderCatalogMovies();
    });

    $("#catalogSortFilter").addEventListener("change", (e) => {
      state.catalogSort = e.target.value;
      renderCatalogMovies();
    });

    $("#resetCatalogFiltersBtn").addEventListener("click", resetCatalogFilters);

    // Booking Modal Flow
    $("#closeBookingModal").addEventListener("click", closeBookingModal);
    $("#bookingModal").addEventListener("click", (e) => {
      if (e.target === $("#bookingModal")) closeBookingModal();
    });

    $("#toStep2Btn").addEventListener("click", () => {
      renderSeatMap();
      showBookingStep(2);
    });
    $("#backToStep1Btn").addEventListener("click", () => showBookingStep(1));
    $("#toStep3Btn").addEventListener("click", () => {
      renderCheckoutSummary();
      showBookingStep(3);
    });
    $("#backToStep2Btn").addEventListener("click", () => showBookingStep(2));

    $("#snackComboToggle").addEventListener("change", (e) => {
      state.bookingFlow.snackCombo = e.target.checked;
      renderCheckoutSummary();
    });

    $$("#paymentMethods .pay-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        $$("#paymentMethods .pay-tab").forEach((t) => t.classList.remove("active"));
        tab.classList.add("active");
        state.bookingFlow.paymentMethod = tab.dataset.method;
      });
    });

    $("#confirmBookingBtn").addEventListener("click", confirmCurrentBooking);
    $("#closeAfterConfirmBtn").addEventListener("click", closeBookingModal);
    $("#viewMyBookingsAfterBtn").addEventListener("click", () => {
      closeBookingModal();
      switchView("bookings");
    });

    // Details Modal
    $("#closeDetailsModal").addEventListener("click", closeDetailsModal);
    $("#detailsModal").addEventListener("click", (e) => {
      if (e.target === $("#detailsModal")) closeDetailsModal();
    });

    // Auth Modal
    $("#authTriggerBtn").addEventListener("click", handleAuthTrigger);
    $("#mobileAuthBtn").addEventListener("click", () => {
      closeMobileDrawer();
      handleAuthTrigger();
    });
    $("#closeAuthModal").addEventListener("click", closeAuthModal);
    $("#authModal").addEventListener("click", (e) => {
      if (e.target === $("#authModal")) closeAuthModal();
    });

    $$(".auth-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        state.authMode = tab.dataset.authMode;
        syncAuthModalMode();
      });
    });

    $("#authForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const email = $("#authEmailInput").value.trim();
      const rawName = $("#authNameInput").value.trim();
      const displayName =
        state.authMode === "signup" && rawName
          ? rawName
          : email.split("@")[0].replace(/[._-]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

      saveUser({ name: displayName, email });
      closeAuthModal();
      showToast(`Welcome to CineBook, ${displayName}!`);
    });

    $("#demoLoginBtn").addEventListener("click", () => {
      saveUser({ name: "Alex Mercer", email: "alex.mercer@cinebook.io" });
      closeAuthModal();
      showToast("Signed in as Alex Mercer!");
    });

    // Forms
    $("#aboutContactForm").addEventListener("submit", (e) => {
      e.preventDefault();
      e.target.reset();
      showToast("Thanks! Our cinema concierge team will reply shortly.");
    });

    $("#newsletterForm").addEventListener("submit", (e) => {
      e.preventDefault();
      e.target.reset();
      showToast("Subscribed to CineBook IMAX premiere alerts!");
    });

    // Escape closes active modals
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeBookingModal();
        closeDetailsModal();
        closeAuthModal();
      }
    });

    // Navbar scroll styling
    window.addEventListener("scroll", () => {
      $("#navbar").classList.toggle("scrolled", window.scrollY > 16);
    });
  }

  function setupScrollReveal() {
    const sections = $$(".reveal-section");
    if (!("IntersectionObserver" in window)) {
      sections.forEach((s) => s.classList.add("visible"));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08 }
    );

    sections.forEach((s) => observer.observe(s));
  }

  // ==================== INITIALIZATION ====================
  function init() {
    renderFeaturedSpotlight(0);
    renderHomeSections("All");
    renderCatalogMovies();
    renderAuthUI();
    updateBookingBadges();
    setupSearchBar();
    bindEvents();
    setupScrollReveal();

    // Auto-cycle hero spotlight every 7s unless user hovers the featured card
    let spotlightPaused = false;
    const featuredCard = $("#featuredBannerCard");
    featuredCard.addEventListener("mouseenter", () => (spotlightPaused = true));
    featuredCard.addEventListener("mouseleave", () => (spotlightPaused = false));
    setInterval(() => {
      if (!spotlightPaused && state.activeView === "home") {
        renderFeaturedSpotlight(state.featuredIndex + 1);
      }
    }, 7000);

    // Handle initial URL hash
    const hash = window.location.hash.replace("#", "");
    if (["home", "movies", "bookings", "about"].includes(hash)) {
      switchView(hash, false);
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
