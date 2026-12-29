package folio;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class Library {

    private final JdbcTemplate db;
    private final BCryptPasswordEncoder encoder;

    public Library(
            JdbcTemplate db,
            BCryptPasswordEncoder encoder) {

        this.db = db;
        this.encoder = encoder;
    }

    // =========================================
    // 1. SESSION MANAGEMENT
    // =========================================

    @GetMapping("/session")
    public Map<String, Object> session(
            CsrfToken token,
            Authentication user) {

        Map<String, Object> data = new HashMap<>();

        data.put("token", token.getToken());

        if (user != null) {

            data.put(
                "user",
                db.queryForMap(
                    """
                    SELECT username, display_name, kind
                    FROM members
                    WHERE username = ?
                    """,
                    user.getName()
                )
            );
        }

        return data;
    }

    // =========================================
    // 2. LIBRARY DASHBOARD
    // =========================================

    @GetMapping("/library")
    public Map<String, Object> library(Authentication user) {

        boolean student = user.getAuthorities()
                .stream()
                .anyMatch(a ->
                    a.getAuthority().equals("ROLE_STUDENT")
                );

String sql = """
        SELECT
            l.id AS ID,
            l.username AS USERNAME,
            b.title AS TITLE,
            l.book AS BOOK,
            CAST(l.issued AS CHAR) AS ISSUED,
            CAST(l.due AS CHAR) AS DUE,
            CAST(l.returned AS CHAR) AS RETURNED
        FROM loans l
        JOIN books b ON b.id = l.book
        """;

        Map<String, Object> result = new HashMap<>();

        result.put(
            "today",
            LocalDate.now().toString()
        );

        // Fetch all books and available copies

        result.put(
            "books",
            db.queryForList(
                """
                SELECT
                    b.*,
                    b.copies - (
                        SELECT COUNT(*)
                        FROM loans l
                        WHERE l.book = b.id
                        AND l.returned IS NULL
                    ) AS available
                FROM books b
                ORDER BY b.id DESC
                """
            )
        );

        // Students cannot access other member details

        if (student) {

            result.put("members", List.of());

            result.put(
                "loans",
                db.queryForList(
                    sql + """
                     WHERE l.username = ?
                     ORDER BY l.id DESC
                    """,
                    user.getName()
                )
            );

        } else {

            result.put(
                "members",
                db.queryForList(
                    """
                    SELECT
                        username,
                        display_name,
                        kind
                    FROM members
                    ORDER BY username
                    """
                )
            );

            result.put(
                "loans",
                db.queryForList(
                    sql + " ORDER BY l.id DESC"
                )
            );
        }

        return result;
    }

    // =========================================
    // 3. ISSUE BOOK
    // =========================================

    @PostMapping("/desk/issue")
    @Transactional
    public String issue(
            @RequestParam("book") long book,
            @RequestParam("username") String username) {

        username = username.strip()
                .toLowerCase(Locale.ROOT);

        // Lock the selected book during issue

        List<Integer> copies = db.queryForList(
            """
            SELECT copies
            FROM books
            WHERE id = ?
            FOR UPDATE
            """,
            Integer.class,
            book
        );

        require(
            !copies.isEmpty(),
            "Book not found."
        );

        // Check whether the student exists

        Integer studentCount = db.queryForObject(
            """
            SELECT COUNT(*)
            FROM members
            WHERE username = ?
            AND kind = 'STUDENT'
            """,
            Integer.class,
            username
        );

        require(
            studentCount != null && studentCount == 1,
            "Please select a valid student."
        );

        // Fetch active loans

        List<String> active = db.queryForList(
            """
            SELECT username
            FROM loans
            WHERE book = ?
            AND returned IS NULL
            """,
            String.class,
            book
        );

        // Prevent duplicate book issue

        require(
            !active.contains(username),
            "This student already has this book."
        );

        // Check availability

        require(
            active.size() < copies.get(0),
            "All copies of this book are currently issued."
        );

        LocalDate issuedDate = LocalDate.now();

        LocalDate dueDate = issuedDate.plusDays(14);

        // Insert loan record

        db.update(
            """
            INSERT INTO loans
            (username, book, issued, due)
            VALUES (?, ?, ?, ?)
            """,
            username,
            book,
            issuedDate,
            dueDate
        );

        return "Book issued successfully to "
                + username
                + ". Due date: "
                + dueDate;
    }

    // =========================================
    // 4. COLLECT / RETURN BOOK
    // =========================================

    @PostMapping("/desk/collect")
    @Transactional
    public String collect(
            @RequestParam("loan") long loan) {

        int updated = db.update(
            """
            UPDATE loans
            SET returned = ?
            WHERE id = ?
            AND returned IS NULL
            """,
            LocalDate.now(),
            loan
        );

        require(
            updated == 1,
            "Loan not found or book already returned."
        );

        return "Book collected successfully. "
                + "Available copies updated.";
    }

    // =========================================
    // 5. ADD NEW BOOK
    // =========================================

    @PostMapping("/admin/books")
    @Transactional
    public String book(
            @RequestParam("title") String title,
            @RequestParam("author") String author,
            @RequestParam("category") String category,
            @RequestParam("copies") int copies) {

        title = clean(title, 140);

        author = clean(author, 100);

        category = clean(category, 45);

        require(
            copies > 0 && copies <= 999,
            "Number of copies must be between 1 and 999."
        );

        // Check duplicate book

        Integer existingBook = db.queryForObject(
            """
            SELECT COUNT(*)
            FROM books
            WHERE LOWER(title) = LOWER(?)
            AND LOWER(author) = LOWER(?)
            """,
            Integer.class,
            title,
            author
        );

        require(
            existingBook != null && existingBook == 0,
            "This book already exists in the library."
        );

        // Insert new book

        db.update(
            """
            INSERT INTO books
            (title, author, category, copies)
            VALUES (?, ?, ?, ?)
            """,
            title,
            author,
            category,
            copies
        );

        return "Book added successfully.";
    }

    // =========================================
    // 6. CREATE NEW MEMBER
    // SUPPORTS EMAIL AND NORMAL USERNAMES
    // =========================================

    @PostMapping("/admin/members")
    @Transactional
    public String member(
            @RequestParam("username") String username,
            @RequestParam("name") String name,
            @RequestParam("password") String password,
            @RequestParam("kind") String kind) {

        // Remove unnecessary spaces

        username = username.strip()
                .toLowerCase(Locale.ROOT);

        name = clean(name, 80);

        kind = kind.strip()
                .toUpperCase(Locale.ROOT);

        // Username length validation

        require(
            username.length() >= 3
                && username.length() <= 40,
            "Username or email must contain 3 to 40 characters."
        );

        // Normal username validation

        boolean validUsername = username.matches(
            "[a-z0-9._-]{3,40}"
        );

        // Email address validation

        boolean validEmail = username.matches(
            "[a-z0-9._%+-]+@[a-z0-9.-]+\\.[a-z]{2,}"
        );

        // Allow normal usernames and email addresses

        require(
            validUsername || validEmail,
            "Please enter a valid username or email address."
        );

        // Validate member role

        require(
            Set.of("STUDENT", "LIBRARIAN")
                .contains(kind),
            "Please select Student or Librarian."
        );

        // Password validation

        require(
            !password.isBlank(),
            "Password cannot be empty."
        );

        require(
            password.length() >= 10,
            "Password must contain at least 10 characters."
        );

        require(
            password.getBytes(StandardCharsets.UTF_8)
                .length <= 72,
            "Password must not exceed 72 bytes."
        );

        // Check whether username or email already exists

        Integer existingUser = db.queryForObject(
            """
            SELECT COUNT(*)
            FROM members
            WHERE LOWER(username) = LOWER(?)
            """,
            Integer.class,
            username
        );

        require(
            existingUser != null && existingUser == 0,
            "This username or email is already registered."
        );

        // Generate BCrypt password hash

        String hashedPassword = encoder.encode(password);

        // Save member details into database

        db.update(
            """
            INSERT INTO members
            (username, display_name, password_hash, kind)
            VALUES (?, ?, ?, ?)
            """,
            username,
            name,
            hashedPassword,
            kind
        );

        return "Account created successfully for " + name;
    }

    // =========================================
    // 7. INPUT VALIDATION
    // =========================================

    private String clean(String value, int max) {

        require(
            value != null && !value.isBlank(),
            "Please fill in all required fields."
        );

        value = value.strip();

        require(
            value.length() <= max,
            "Input cannot exceed " + max + " characters."
        );

        return value;
    }

    // =========================================
    // 8. CUSTOM VALIDATION METHOD
    // =========================================

    private void require(boolean condition, String error) {

        if (!condition) {
            throw new IllegalArgumentException(error);
        }
    }

    // =========================================
    // 9. VALIDATION ERROR HANDLING
    // =========================================

    @ExceptionHandler(IllegalArgumentException.class)
    @ResponseStatus(HttpStatus.CONFLICT)
    public String validationError(IllegalArgumentException e) {

        return e.getMessage();
    }

    // =========================================
    // 10. DUPLICATE DATABASE ERROR HANDLING
    // =========================================

    @ExceptionHandler(DuplicateKeyException.class)
    @ResponseStatus(HttpStatus.CONFLICT)
    public String duplicateError(DuplicateKeyException e) {

        return "This username, email or book already exists.";
    }
}