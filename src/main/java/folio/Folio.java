package folio;

import java.util.Locale;

import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;

@SpringBootApplication
public class Folio {

    // =========================================
    // 1. MAIN APPLICATION
    // =========================================

    public static void main(String[] args) {

        SpringApplication.run(Folio.class, args);

        String port = System.getenv()
                .getOrDefault("PORT", "8080");

        System.out.println();
        System.out.println("======================================");
        System.out.println("       FOLIO LIBRARY MANAGEMENT       ");
        System.out.println("======================================");
        System.out.println("Application started successfully!");
        System.out.println("Open: http://localhost:" + port);
        System.out.println("======================================");
        System.out.println();
    }

    // =========================================
    // 2. PASSWORD HASHING
    // =========================================

    @Bean
    public BCryptPasswordEncoder encoder() {

        return new BCryptPasswordEncoder(11);
    }

    // =========================================
    // 3. USER AUTHENTICATION
    // SUPPORTS EMAIL AND USERNAME LOGIN
    // =========================================

    @Bean
    public UserDetailsService users(JdbcTemplate db) {

        return name -> {

            String username = name.strip()
                    .toLowerCase(Locale.ROOT);

            return db.query(
                """
                SELECT
                    username,
                    password_hash,
                    kind
                FROM members
                WHERE LOWER(username) = ?
                """,

                (rs, i) -> User
                    .withUsername(
                        rs.getString("username")
                    )
                    .password(
                        rs.getString("password_hash")
                    )
                    .roles(
                        rs.getString("kind")
                    )
                    .build(),

                username

            ).stream()
             .findFirst()
             .orElseThrow(() ->
                 new UsernameNotFoundException(
                     "Invalid username or password."
                 )
             );
        };
    }

    // =========================================
    // 4. SPRING SECURITY CONFIGURATION
    // =========================================

    @Bean
    public SecurityFilterChain security(
            HttpSecurity http) throws Exception {

        http

            // Authorization configuration

            .authorizeHttpRequests(auth -> auth

                // Public resources

                .requestMatchers(
                    "/",
                    "/index.html",
                    "/style.css",
                    "/app.js",
                    "/lake.svg",
                    "/favicon.ico",
                    "/favicon.svg",
                    "/session",
                    "/error"
                ).permitAll()

                // Static resources

                .requestMatchers(
                    "/css/**",
                    "/js/**",
                    "/images/**",
                    "/assets/**",
                    "/fonts/**"
                ).permitAll()

                // Librarian access

                .requestMatchers(
                    "/desk/**"
                ).hasRole("LIBRARIAN")

                // Admin access

                .requestMatchers(
                    "/admin/**"
                ).hasRole("ADMIN")

                // Authenticated library access

                .requestMatchers(
                    "/library"
                ).authenticated()

                // Other protected endpoints

                .anyRequest().authenticated()
            )

            // =================================
            // LOGIN CONFIGURATION
            // =================================

            .formLogin(form -> form

                .loginPage("/")

                .loginProcessingUrl("/login")

                .usernameParameter("username")

                .passwordParameter("password")

                // Successful login

                .successHandler(
                    (request, response, authentication) -> {

                        response.setStatus(204);
                    }
                )

                // Failed login

                .failureHandler(
                    (request, response, exception) -> {

                        response.setStatus(401);
                    }
                )

                .permitAll()
            )

            // =================================
            // LOGOUT CONFIGURATION
            // =================================

            .logout(logout -> logout

                .logoutUrl("/logout")

                .invalidateHttpSession(true)

                .clearAuthentication(true)

                .deleteCookies("JSESSIONID")

                .logoutSuccessHandler(
                    (request, response, authentication) -> {

                        response.setStatus(204);
                    }
                )

                .permitAll()
            )

            // =================================
            // ERROR HANDLING
            // =================================

            .exceptionHandling(exception -> exception

                .authenticationEntryPoint(
                    (request, response, error) -> {

                        response.setStatus(401);
                    }
                )

                .accessDeniedHandler(
                    (request, response, error) -> {

                        response.setStatus(403);
                    }
                )
            );

        // CSRF protection remains enabled.
        // Existing app.js sends the CSRF token.

        return http.build();
    }

    // =========================================
    // 5. INITIAL DATABASE SETUP
    // =========================================

    @Bean
    public CommandLineRunner seed(
            JdbcTemplate db,
            BCryptPasswordEncoder encoder) {

        return args -> {

            // =================================
            // DEFAULT USER ACCOUNTS
            // =================================

            Integer memberCount = db.queryForObject(
                "SELECT COUNT(*) FROM members",
                Integer.class
            );

            if (memberCount != null && memberCount == 0) {

                String[][] defaultUsers = {

                    {
                        "student",
                        "Aarav Rao",
                        "STUDENT"
                    },

                    {
                        "librarian",
                        "Meera Shah",
                        "LIBRARIAN"
                    },

                    {
                        "admin",
                        "Dev Patel",
                        "ADMIN"
                    }
                };

                for (String[] member : defaultUsers) {

                    String username = member[0];

                    String displayName = member[1];

                    String role = member[2];

                    // Read password from environment

                    String password = System.getenv()
                            .getOrDefault(
                                role + "_PASSWORD",
                                "Folio@2026"
                            );

                    // Hash password using BCrypt

                    String hashedPassword =
                            encoder.encode(password);

                    // Insert account into database

                    db.update(
                        """
                        INSERT INTO members
                        (
                            username,
                            display_name,
                            password_hash,
                            kind
                        )
                        VALUES (?, ?, ?, ?)
                        """,
                        username,
                        displayName,
                        hashedPassword,
                        role
                    );
                }

                System.out.println(
                    "Default accounts created successfully."
                );

            } else {

                System.out.println(
                    "Existing member database loaded."
                );
            }

            // =================================
            // DEFAULT BOOK COLLECTION
            // =================================

            Integer bookCount = db.queryForObject(
                "SELECT COUNT(*) FROM books",
                Integer.class
            );

            if (bookCount != null && bookCount == 0) {

                String[][] books = {

                    {
                        "The Blue Castle",
                        "L. M. Montgomery",
                        "Fiction"
                    },

                    {
                        "The Art of War",
                        "Sun Tzu",
                        "History"
                    },

                    {
                        "The Time Machine",
                        "H. G. Wells",
                        "Fiction"
                    },

                    {
                        "A Room of One’s Own",
                        "Virginia Woolf",
                        "Essays"
                    },

                    {
                        "The Secret Garden",
                        "Frances Hodgson Burnett",
                        "Fiction"
                    },

                    {
                        "Clean Code",
                        "Robert C. Martin",
                        "Computing"
                    },

                    {
                        "Fluid Mechanics",
                        "Frank M. White",
                        "Engineering"
                    },

                    {
                        "Concrete Technology",
                        "M. S. Shetty",
                        "Engineering"
                    },

                    {
                        "Pride and Prejudice",
                        "Jane Austen",
                        "Fiction"
                    },

                    {
                        "The Odyssey",
                        "Homer",
                        "Poetry"
                    },

                    {
                        "A Brief History of Time",
                        "Stephen Hawking",
                        "Science"
                    },

                    {
                        "Effective Java",
                        "Joshua Bloch",
                        "Computing"
                    },

                    {
                        "Structural Analysis",
                        "R. C. Hibbeler",
                        "Engineering"
                    },

                    {
                        "The Jungle Book",
                        "Rudyard Kipling",
                        "Fiction"
                    },

                    {
                        "The Republic",
                        "Plato",
                        "Philosophy"
                    },

                    {
                        "Cosmos",
                        "Carl Sagan",
                        "Science"
                    }
                };

                for (String[] book : books) {

                    db.update(
                        """
                        INSERT INTO books
                        (
                            title,
                            author,
                            category,
                            copies
                        )
                        VALUES (?, ?, ?, ?)
                        """,
                        book[0],
                        book[1],
                        book[2],
                        3
                    );
                }

                System.out.println(
                    "Default books added successfully."
                );

            } else {

                System.out.println(
                    "Existing book database loaded."
                );
            }

            System.out.println(
                "Library database initialized successfully."
            );
        };
    }
}