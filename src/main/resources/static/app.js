const $ = (s) => document.querySelector(s),
  main = $("main"),
  dialog = $("dialog");

// ==========================================
// 1. ICONS AND LOGO
// ==========================================

const paths = {
  book: "M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14",

  user: "M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0",

  key: "M6 10V7a6 6 0 0 1 12 0v3M4 10h16v11H4zM12 14v3",

  eye: "M2 12Q12-3 22 12 12 27 2 12M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0",

  next: "M3 12h17m-7-7 7 7-7 7",

  search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6",

  exit: "M10 3H3v18h7m-1-9h12m-5-5 5 5-5 5",

  shelf: "M4 4v16m5-16v16m5-15 5 15",

  plus: "M4 12h16M12 4v16",

  back: "M4 9h11a6 6 0 0 1 0 12h-4M9 4 4 9l5 5",

  grid: "M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z",

  close: "M5 5l14 14M19 5 5 19",
};

const icon = (k) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24">
      <path d="${paths[k]}"/>
   </svg>`;

const logo = `
    <div class="logo">
        ${icon("book")} Folio
    </div>
`;

// ==========================================
// 2. HTML ESCAPING
// ==========================================

const esc = (x) =>
  String(x)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

// ==========================================
// 3. GLOBAL VARIABLES
// ==========================================

let token,
  user,
  db,
  page,
  role,
  query = "",
  category = "",
  timer;

// ==========================================
// 4. NOTIFICATION SYSTEM
// ==========================================

function toast(text) {
  $("#toast").textContent = text;

  $("#toast").classList.add("on");

  clearTimeout(timer);

  timer = setTimeout(() => {
    $("#toast").classList.remove("on");
  }, 3600);
}

// ==========================================
// 5. DATABASE COLUMN NORMALIZATION
// H2, MYSQL AND TIDB COMPATIBILITY
// ==========================================

function normalizeRow(row) {
  const fields = Object.fromEntries(
    Object.entries(row).map(([key, value]) => [
      key.toUpperCase(),
      value,
    ])
  );

  // Normalize role names

  if (typeof fields.KIND === "string") {
    fields.KIND = fields.KIND.trim().toUpperCase();
  }

  return fields;
}

// ==========================================
// 6. BACKEND API CONNECTION
// ==========================================

async function api(path, body) {

  const res = await fetch(
    "/" + path,

    body
      ? {
          method: "POST",

          headers: {
            "X-CSRF-TOKEN": token,
          },

          body: new URLSearchParams(body),
        }

      : {}
  );

  // Handle API errors

  if (!res.ok) {

    if (path === "login" && res.status === 401) {
      throw new Error(
        "Check your username and password."
      );
    }

    if (res.status === 401) {
      location.reload();

      throw new Error(
        "Session expired. Please sign in again."
      );
    }

    if (res.status === 403) {
      throw new Error(
        "Access denied. Please refresh and try again."
      );
    }

    if (res.status === 409) {
      throw new Error(await res.text());
    }

    throw new Error(
      "Unable to complete this action. HTTP " + res.status
    );
  }

  // Handle POST responses

  if (body) {
    return res.text();
  }

  // Handle JSON responses

  const data = await res.json();

  // Normalize session user details

  if (path === "session" && data.user) {
    data.user = normalizeRow(data.user);
  }

  // Normalize library records

  if (path === "library") {

    for (const key of ["books", "members", "loans"]) {

      if (!Array.isArray(data[key])) {
        throw new Error(
          "Missing " + key + " in library response."
        );
      }

      data[key] = data[key].map(normalizeRow);
    }
  }

  return data;
}

// ==========================================
// 7. APPLICATION STARTUP
// ==========================================

async function start(session) {

  ({ token, user } = session || (await api("session")));

  // Show login page if user is not authenticated

  if (!user) {
    return login();
  }

  // Validate authenticated role

  if (!Object.hasOwn(menus, user.KIND)) {

    await api("logout", {});

    token = (await api("session")).token;

    login();

    $(".error").textContent =
      "The server returned a missing or unknown account role.";

    return;
  }

  role = user.KIND;

  document.body.className = role;

  page = menus[role][0][0];

  await refresh();
}

// ==========================================
// 8. LOGIN PAGE
// ==========================================

function login() {

  main.innerHTML = `

    <section class="welcome">

        <div class="intro">

            ${logo}

            <h1>
                Your campus<br>
                <i>library.</i>
            </h1>

            <p>One place for every chapter.</p>

        </div>

        <form class="glass login">

            <small>MEMBER ACCESS</small>

            <h2>Welcome back</h2>

            <div class="tabs">

                ${["Student", "Librarian", "Admin"]
                  .map(
                    (r, i) => `
                        <button
                            type="button"
                            aria-pressed="${!i}">
                            ${r}
                        </button>
                    `
                  )
                  .join("")}

            </div>

            <label>

                Username or email

                <div class="input">

                    ${icon("user")}

                    <input
                        name="username"
                        placeholder="Student username"
                        autocomplete="username"
                        required
                    >

                </div>

            </label>

            <label>

                Password

                <div class="input">

                    ${icon("key")}

                    <input
                        type="password"
                        name="password"
                        placeholder="Enter your password"
                        autocomplete="current-password"
                        required
                    >

                    <button
                        type="button"
                        class="eye"
                        aria-label="Show password">

                        ${icon("eye")}

                    </button>

                </div>

            </label>

            <p class="error" role="alert"></p>

            <button class="primary" type="submit">

                Sign in ${icon("next")}

            </button>

            <footer>

                ${icon("key")} Campus Library System

            </footer>

        </form>

    </section>
  `;

  const form = $(".login");

  let chosen = "Student";

  // ========================================
  // ROLE SELECTION
  // ========================================

  for (const b of document.querySelectorAll(".tabs button")) {

    b.onclick = () => {

      if (form.querySelector(".primary").disabled) {
        return;
      }

      $(".tabs [aria-pressed=true]")
        .setAttribute("aria-pressed", "false");

      b.setAttribute("aria-pressed", "true");

      chosen = b.textContent.trim();

      form.password.type = "password";

      $(".eye").setAttribute(
        "aria-label",
        "Show password"
      );

      form.reset();

      form.username.placeholder =
        chosen + " username or email";

      $(".error").textContent = "";
    };
  }

  // ========================================
  // SHOW AND HIDE PASSWORD
  // ========================================

  $(".eye").onclick = () => {

    const p = form.password;

    p.type =
      p.type === "password"
        ? "text"
        : "password";

    $(".eye").setAttribute(
      "aria-label",

      p.type === "password"
        ? "Show password"
        : "Hide password"
    );
  };

  // ========================================
  // LOGIN AUTHENTICATION
  // ========================================

  form.onsubmit = async (e) => {

    e.preventDefault();

    const loginButton = form.querySelector(".primary");

    loginButton.disabled = true;

    $(".error").textContent = "";

    try {

      // Submit login credentials

      const loginData = new FormData(form);

      loginData.set(
        "username",
        form.username.value.trim()
      );

      await api("login", loginData);

      // Fetch authenticated session

      const s = await api("session");
      console.log("Database Role:", s.user?.KIND);
console.log("Selected Role:", chosen);
console.log("Lowercase Role:", s.user?.kind);
console.log("User Fields:", Object.keys(s.user || {}));

      token = s.token;

      // Check session

      if (!s.user) {

        throw new Error(
          "Login succeeded but the session was lost. " +
          "Check cookies and try again."
        );
      }

      // Check whether the server returned a known role

      if (!Object.hasOwn(menus, s.user.KIND)) {

        return await start(s);
      }

      // Validate selected role

      const actualRole = String(s.user.KIND)
        .trim()
        .toUpperCase();

      const selectedRole = chosen
        .trim()
        .toUpperCase();

      if (actualRole !== selectedRole) {

        await api("logout", {});

        token = (await api("session")).token;

        throw new Error(
          "Please select the role assigned to this account."
        );
      }

      // Open the correct dashboard

      await start(s);

      toast("Welcome, " + user.DISPLAY_NAME + "!");

    } catch (err) {

      if ($(".login .error")) {

        $(".login .error").textContent =
          err.message;

      } else {

        toast(err.message);
      }

    } finally {

      if ($(".login")) {
        loginButton.disabled = false;
      }
    }
  };
}

// ==========================================
// 9. ROLE-BASED NAVIGATION
// ==========================================

const menus = {

  STUDENT: [
    ["Explore", "search"],
    ["My loans", "book"],
    ["History", "back"],
  ],

  LIBRARIAN: [
    ["Issue", "shelf"],
    ["Collect", "back"],
    ["History", "book"],
  ],

  ADMIN: [
    ["Overview", "grid"],
    ["Books", "shelf"],
    ["Members", "user"],
  ],
};

// ==========================================
// 10. DATE FORMATTING
// ==========================================

const date = (x) =>

  new Date(x + "T00:00:00").toLocaleDateString(
    "en-IN",

    {
      day: "numeric",
      month: "short",
      year: "numeric",
    }
  );

// ==========================================
// 11. ACTIVE LOANS
// ==========================================

const active = () =>

  db.loans.filter((l) => !l.RETURNED);

// ==========================================
// 12. REFRESH LIBRARY DATA
// ==========================================

async function refresh() {

  db = await api("library");

  render();
}

// ==========================================
// 13. DASHBOARD RENDERING
// ==========================================

function render() {

  const titles = {

    Explore: "Find your next read",

    Issue: "Issue a book",

    Collect: "Collect returns",

    Overview: "Library overview",
  };

  const list = menus[role];

  const catalog = [
    "Explore",
    "Books",
    "Issue",
  ].includes(page);

  main.innerHTML = `

    <div class="shell">

        <header>

            ${logo}

            <nav class="glass">

                ${list
                  .map(
                    ([label, k]) => `

                        <button
                            class="${label === page ? "sel" : ""}"
                            data-page="${label}">

                            ${icon(k)}

                            ${label}

                        </button>
                    `
                  )
                  .join("")}

            </nav>

            <div class="profile">

                <span>

                    ${esc(user.DISPLAY_NAME)}

                    <small>${role}</small>

                </span>

                <button
                    aria-label="Sign out"
                    title="Sign out"
                    id="exit">

                    ${icon("exit")}

                </button>

            </div>

        </header>

        <section class="content">

            <div class="heading">

                <div>

                    <small>

                        ${
                          role === "STUDENT"
                            ? "READING ROOM"
                            : role === "ADMIN"
                            ? "ADMINISTRATION"
                            : "CIRCULATION DESK"
                        }

                        &nbsp; / &nbsp;

                        ${date(db.today)}

                    </small>

                    <h1>${titles[page] || page}</h1>

                </div>

                ${
                  ["Books", "Members"].includes(page)

                    ? `

                        <button class="primary" id="add">

                            ${icon("plus")}

                            Add ${page === "Books"
                              ? "book"
                              : "member"}

                        </button>

                      `

                    : ""
                }

            </div>

            ${
              page === "Overview"

                ? ""

                : `

                    <div class="toolbar">

                        <div class="input glass">

                            ${icon("search")}

                            <input
                                type="search"
                                aria-label="Search"
                                value="${esc(query)}"
                                placeholder="${
                                  catalog
                                    ? "Search title, author, category or ID"
                                    : page === "Members"
                                    ? "Search members"
                                    : "Search title, student or loan ID"
                                }"
                            >

                        </div>

                        ${
                          catalog

                            ? `

                                <select
                                    class="glass"
                                    aria-label="Category">

                                    <option value="">
                                        All categories
                                    </option>

                                    ${[
                                      ...new Set(
                                        db.books.map(
                                          (b) => b.CATEGORY
                                        )
                                      ),
                                    ]
                                      .sort()
                                      .map(
                                        (c) => `
                                          <option
                                            value="${esc(c)}"
                                            ${category === c
                                              ? "selected"
                                              : ""}>

                                            ${esc(c)}

                                          </option>
                                        `
                                      )
                                      .join("")}

                                </select>
                              `

                            : ""
                        }

                    </div>

                  `
            }

            <div id="results"></div>

        </section>

    </div>
  `;

  // ========================================
  // LOGOUT
  // ========================================

  $("#exit").onclick = async () => {

    try {

      await api("logout", {});

      location.reload();

    } catch (err) {

      toast(err.message);
    }
  };

  // ========================================
  // NAVIGATION BUTTONS
  // ========================================

  document
    .querySelectorAll("nav button")
    .forEach((b) => {

      b.onclick = () => go(b.dataset.page);

    });

  // ========================================
  // SEARCH INPUT
  // ========================================

  if ($(".toolbar input")) {

    $(".toolbar input").oninput = (e) => {

      query = e.target.value;

      results();
    };
  }

  // ========================================
  // CATEGORY FILTER
  // ========================================

  if ($(".toolbar select")) {

    $(".toolbar select").onchange = (e) => {

      category = e.target.value;

      results();
    };
  }

  // ========================================
  // ADD BOOK OR MEMBER
  // ========================================

  if ($("#add")) {

    $("#add").onclick = () => edit();
  }

  results();
}

// ==========================================
// 14. PAGE NAVIGATION
// ==========================================

function go(p) {

  page = p;

  query = "";

  category = "";

  window.scrollTo({
    top: 0,
    behavior: "smooth",
  });

  refresh().catch((e) => toast(e.message));
}

// ==========================================
// 15. SEARCH FUNCTION
// ==========================================

const matches = (...values) =>

  values
    .join(" ")
    .toLowerCase()
    .includes(query.trim().toLowerCase());

// ==========================================
// 16. REUSABLE DATA ROW
// ==========================================

const row = (k, title, detail, action = "") => `

    <article class="row glass">

        <div class="badge">

            ${icon(k)}

        </div>

        <div>

            <strong>${esc(title)}</strong>

            <p>${esc(detail)}</p>

        </div>

        ${action}

    </article>
`;

// ==========================================
// 17. DISPLAY SEARCH AND DASHBOARD RESULTS
// ==========================================

function results() {

  let html = "";

  let n = 0;

  // ========================================
  // ADMIN OVERVIEW
  // ========================================

  if (page === "Overview") {

    const stats = [

      [
        "Titles",
        db.books.length,
        "Books",
      ],

      [
        "Total copies",
        db.books.reduce(
          (s, b) => s + Number(b.COPIES),
          0
        ),
        "Books",
      ],

      [
        "On loan",
        active().length,
        "Books",
      ],

      [
        "Members",
        db.members.length,
        "Members",
      ],
    ];

    html = `

        <div class="stats">

            ${stats
              .map(
                ([label, num, p]) => `

                    <button
                        class="glass"
                        data-go="${p}">

                        ${label}

                        <b>${num}</b>

                    </button>

                `
              )
              .join("")}

        </div>

        <h2>Loans past due</h2>
    `;

    const late = active().filter(
      (l) => l.DUE < db.today
    );

    html +=

      late
        .map((l) =>

          row(
            "back",
            l.TITLE,
            l.USERNAME + " · Due " + date(l.DUE)
          )

        )
        .join("")

      ||

      row(
        "book",
        "All caught up",
        "No overdue loans."
      );

  }

  // ========================================
  // ADMIN MEMBERS LIST
  // ========================================

  else if (page === "Members") {

    const items = db.members.filter((m) =>

      matches(
        m.DISPLAY_NAME,
        m.USERNAME,
        m.KIND
      )

    );

    n = items.length;

    html = items
      .map((m) =>

        row(
          "user",
          m.DISPLAY_NAME,
          m.USERNAME + " · " + m.KIND
        )

      )
      .join("");

  }

  // ========================================
  // COLLECT, HISTORY AND STUDENT LOANS
  // ========================================

  else if (
    ["Collect", "History", "My loans"].includes(page)
  ) {

    const items = db.loans.filter(

      (l) =>

        Boolean(l.RETURNED) ===
          (page === "History") &&

        matches(
          l.TITLE,
          l.USERNAME,
          l.ID
        )

    );

    n = items.length;

    html = items
      .map((l) =>

        row(

          "book",

          l.TITLE,

          `#${l.ID} · ${l.USERNAME} · Issued ${
            date(l.ISSUED)
          } · ${
            l.RETURNED

              ? "Returned " + date(l.RETURNED)

              : (
                  l.DUE < db.today
                    ? "Overdue since "
                    : "Due "
                ) + date(l.DUE)
          }`,

          page === "Collect"

            ? `

                <button
                    class="primary"
                    data-loan="${esc(l.ID)}">

                    Collect

                </button>

              `

            : ""

        )

      )
      .join("");

  }

  // ========================================
  // BOOK CATALOGUE
  // ========================================

  else {

    const items = db.books.filter(

      (b) =>

        (!category || category === b.CATEGORY) &&

        matches(

          b.TITLE,
          b.AUTHOR,
          b.ID,
          b.CATEGORY

        )

    );

    n = items.length;

    html = items
      .map((b) => {

        const status =
          `${b.AVAILABLE} of ${b.COPIES} available`;

        // Student book cards

        if (role === "STUDENT") {

          return `

            <button
                class="glass tile"
                data-book="${esc(b.ID)}">

                ${cover(b)}

                <strong>
                    ${esc(b.TITLE)}
                </strong>

                <p>${esc(b.AUTHOR)}</p>

                <span>${esc(status)}</span>

            </button>
          `;
        }

        // Librarian and admin book rows

        return row(

          "book",

          b.TITLE,

          `#${b.ID} · ${b.AUTHOR} · ${
            b.CATEGORY
          } · ${status}`,

          role === "LIBRARIAN"

            ? `

                <button
                    class="primary"
                    data-book="${esc(b.ID)}"
                    ${Number(b.AVAILABLE) > 0
                      ? ""
                      : "disabled"}>

                    Issue

                </button>

              `

            : ""

        );

      })
      .join("");

    if (role === "STUDENT" && n) {

      html =
        '<div class="grid">' +
        html +
        "</div>";
    }
  }

  // ========================================
  // DISPLAY FINAL RESULTS
  // ========================================

  $("#results").innerHTML =

    (
      page === "Overview"

        ? ""

        : `

            <p class="count">

                ${n} result${n === 1 ? "" : "s"}

            </p>

          `
    )

    +

    (
      html ||

      row(

        "search",

        "Nothing here yet",

        query || category

          ? "Try another search or category."

          : "No records for this view."

      )
    );

  // ========================================
  // BOOK BUTTON EVENTS
  // ========================================

  document
    .querySelectorAll("[data-book]")
    .forEach((b) => {

      b.onclick = () => {

        const selectedBook = db.books.find(

          (x) =>
            String(x.ID) === b.dataset.book

        );

        if (selectedBook) {
          edit(selectedBook);
        }
      };

    });

  // ========================================
  // COLLECTION BUTTON EVENTS
  // ========================================

  document
    .querySelectorAll("[data-loan]")
    .forEach((b) => {

      b.onclick = () => {

        const selectedLoan = db.loans.find(

          (x) =>
            String(x.ID) === b.dataset.loan

        );

        if (selectedLoan) {
          edit(null, selectedLoan);
        }
      };

    });

  // ========================================
  // ADMIN STATISTICS BUTTONS
  // ========================================

  document
    .querySelectorAll("[data-go]")
    .forEach((b) => {

      b.onclick = () => go(b.dataset.go);

    });

  // ========================================
  // SCROLL ANIMATION
  // ========================================

  observer.disconnect();

  document
    .querySelectorAll("article,.tile,.stats button")
    .forEach((el) => {

      observer.observe(el);

    });
}

// ==========================================
// 18. SMOOTH SCROLL REVEAL ANIMATION
// ==========================================

const observer = new IntersectionObserver(

  (entries) => {

    entries.forEach((e) => {

      if (e.isIntersecting) {

        e.target.classList.add("shown");

        observer.unobserve(e.target);
      }

    });

  }

);

// ==========================================
// 19. BOOK COVER DESIGN
// ==========================================

function cover(b) {

  return `

    <div class="cover c${Number(b.ID) % 6}">

        <small>
            ${esc(b.CATEGORY)}
        </small>

        <b>
            ${esc(b.TITLE)}
        </b>

        <i></i>

    </div>
  `;
}

// ==========================================
// 20. POPUP DIALOG MANAGEMENT
// ==========================================

function edit(book, loan) {

  let title;

  let fields;

  let path;

  let action;

  // Reusable input field

  const field = (

    label,

    name,

    max,

    type = "text",

    extra = ""

  ) => `

    <label>

        ${label}

        <input
            name="${name}"
            type="${type}"
            maxlength="${max}"
            required
            ${extra}
        >

    </label>
  `;

  // ========================================
  // BOOK DETAILS AND ISSUE BOOK
  // ========================================

  if (book) {

    title = esc(book.TITLE);

    fields = `

        <p>

            ${esc(book.AUTHOR)}

            · ${esc(book.CATEGORY)}

            · #${esc(book.ID)}

        </p>

        <p>

            ${esc(book.AVAILABLE)}
            of
            ${esc(book.COPIES)}
            available

        </p>
    `;

    // Student view

    if (role === "STUDENT") {

      fields =

        cover(book) +

        fields +

        `

        <p>

            Visit the circulation desk to borrow
            a copy for 14 days.

        </p>
        `;

    }

    // Librarian issue view

    else if (role === "LIBRARIAN") {

      fields += `

        <input
            type="hidden"
            name="book"
            value="${esc(book.ID)}"
        >

        <label>

            Student · 14-day loan

            <select name="username" required>

                <option value="">
                    Choose student
                </option>

                ${db.members

                  .filter(
                    (m) => m.KIND === "STUDENT"
                  )

                  .map(
                    (m) => `

                        <option value="${esc(m.USERNAME)}">

                            ${esc(m.DISPLAY_NAME)}
                            (${esc(m.USERNAME)})

                        </option>

                    `
                  )

                  .join("")}

            </select>

        </label>
      `;

      path = "desk/issue";

      action = "Confirm issue";
    }

  }

  // ========================================
  // COLLECT RETURNED BOOK
  // ========================================

  else if (loan) {

    title = "Collect return";

    fields = `

        <p>

            ${esc(loan.TITLE)}

            from

            ${esc(loan.USERNAME)}

            · #${esc(loan.ID)}

        </p>

        <input
            type="hidden"
            name="loan"
            value="${esc(loan.ID)}"
        >
    `;

    path = "desk/collect";

    action = "Confirm collection";

  }

  // ========================================
  // ADMIN ADD NEW BOOK
  // ========================================

  else if (page === "Books" && role === "ADMIN") {

    title = "New book";

    fields =

      field(
        "Title",
        "title",
        140
      )

      +

      field(
        "Author",
        "author",
        100
      )

      +

      field(
        "Category",
        "category",
        45
      )

      +

      field(
        "Copies",
        "copies",
        3,
        "number",
        'min="1" max="999" value="1"'
      );

    path = "admin/books";

    action = "Save book";

  }

  // ========================================
  // ADMIN ADD NEW MEMBER
  // ========================================

  else if (page === "Members" && role === "ADMIN") {

    title = "New member";

    fields =

      field(
        "Full name",
        "name",
        80
      )

      +

      field(
        "Username or email",
        "username",
        40
      )

      +

      field(
        "Password · 10+ characters",
        "password",
        72,
        "password",
        'minlength="10" autocomplete="new-password"'
      )

      +

      `

        <label>

            Role

            <select name="kind" required>

                <option value="STUDENT">
                    STUDENT
                </option>

                <option value="LIBRARIAN">
                    LIBRARIAN
                </option>

            </select>

        </label>

      `;

    path = "admin/members";

    action = "Create account";

  } else {

    toast("You cannot perform this action.");

    return;
  }

  // ========================================
  // CREATE POPUP FORM
  // ========================================

  dialog.innerHTML = `

    <form>

        <button
            type="button"
            aria-label="Close"
            id="close">

            ${icon("close")}

        </button>

        <h2>${title}</h2>

        ${fields}

        <p class="error" role="alert"></p>

        ${
          action

            ? `

                <button
                    class="primary"
                    type="submit">

                    ${action}

                </button>

              `

            : ""
        }

    </form>
  `;

  // Close popup

  $("#close").onclick = () => {

    dialog.close();
  };

  // Open popup

  dialog.showModal();

  // ========================================
  // SUBMIT POPUP FORM
  // ========================================

  $("dialog form").onsubmit = async (e) => {

    e.preventDefault();

    if (!path) {
      return;
    }

    const btn = $("dialog .primary");

    btn.disabled = true;

    $("dialog .error").textContent = "";

    try {

      const msg = await api(

        path,

        new FormData(e.target)

      );

      dialog.close();

      toast(msg);

      // Clear filters after adding new records

      if (!book && !loan) {

        query = "";

        category = "";
      }

      // Reload latest cloud database records

      await refresh();

    } catch (err) {

      if (dialog.open) {

        $("dialog .error").textContent =
          err.message;

      } else {

        toast(err.message);
      }

    } finally {

      btn.disabled = false;
    }
  };
}

// ==========================================
// 21. START FOLIO APPLICATION
// ==========================================

start().catch((e) => {

  console.error("Folio startup error:", e);

  toast(e.message);

});