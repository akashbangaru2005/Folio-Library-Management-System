# Folio | Campus Library

A local Java full-stack project with Spring Boot, Spring Security, JDBC, H2 and a responsive HTML/CSS/JavaScript frontend.

## Start in VS Code

1. Extract the entire ZIP. Open the Folio folder containing pom.xml in VS Code.
2. Install a full JDK 17 or 21. Check both `java -version` and `javac -version` in a new terminal. Use the same major version for both.
3. On Windows use `.\Start.cmd` from PowerShell or double-click Start.cmd. On macOS or Linux use `sh start.sh`. These scripts compile the Java source against the included runtime jars. No Maven, npm or separate SQL installation is needed for this route.
4. Wait for "Started Folio" and open [localhost](http://localhost:8080). Keep the terminal open. Ctrl+C stops the server. Restart after editing Java files.

Alternatively, use Maven with internet access and run `mvn spring-boot:run` or `mvn clean package` followed by `java -jar target/folio-1.0.jar`. Maven resolves dependencies from pom.xml independently. The VS Code Extension Pack for Java is optional. Only run one instance at a time.

## Demo accounts

Select the matching role. Usernames are lowercase. All three start with the demo password `Folio@2026`.

| Tab | Username | Tasks |
| --- | --- | --- |
| Student | student | Search by title, author, category or book ID, view availability and personal loan history |
| Librarian | librarian | Issue to a student, collect returns and check history |
| Admin | admin | Add titles, set initial stock, register students or librarians and monitor overdue loans |

## Suggested project demonstration

1. Sign in as Admin. Add a title with one copy. Create a student account or use the demo student.
2. Sign out using the arrow at the top right. As Librarian, search the title, choose Issue, select the student and confirm. The due date is 14 calendar days later.
3. As that student, find the book in My loans. Check that Explore shows zero copies left.
4. As Librarian, open Collect, search by student username and confirm collection. Check History and the restored availability. Restart the app to demonstrate persistence.

## Settings and data

The default bind address is 127.0.0.1. Phone layouts can be demonstrated with browser device emulation. The server is local to this machine by default.

Set environment variables in the terminal that starts the application. Example for PowerShell before the first launch (replace all sample values).

```powershell
$env:PORT = "8080"
$env:DB_PASSWORD = "replace-with-private-database-password"
$env:STUDENT_PASSWORD = "replace-with-student-password"
$env:LIBRARIAN_PASSWORD = "replace-with-librarian-password"
$env:ADMIN_PASSWORD = "replace-with-admin-password"
.\Start.cmd
```

These are operating system variables. No .env reader is required. Use distinct passwords of 10–72 ASCII characters. The account variables apply when the members table is empty. Changing them later does not reset existing accounts. Keep the original database password across restarts. The local database password defaults to local-demo. If port 8080 is occupied, change PORT and open the corresponding URL.

The database lives in data/folio.mv.db relative to the project root. Stop the server before backing up the data folder. To start a fresh demonstration, move that folder to a safe location while stopped. The next launch creates a new database with 16 sample titles and three accounts.

## Implementation

- Folio.java configures session authentication, BCrypt password hashing, CSRF protection, route permissions and first-run records.
- Library.java serves session and library data. The student response only includes that student's loans. Only librarians can change circulation and only admins can create titles and accounts.
- schema.sql defines members, books and loans. A loan references one student and one book title. Available copies are calculated from stock minus outstanding loans. A transaction locks the book row during issue. Collection updates only an open loan.
- static/ contains the UI and original vector artwork. Search filters the loaded catalogue in the browser. Reopen a tab or refresh to see another session's changes.
- tests/smoke.py is an optional Python 3 integration test requiring requests. Run against a disposable default demo instance on port 8080 with no other users. It adds a test book, member and loan records. Run `python -m pip install requests` then `python tests/smoke.py`. Python is unnecessary for normal use.

Intended for local coursework. Inventory is tracked by title and quantity, without individual copy barcodes. Before any public deployment, review dependencies, replace demo credentials, configure HTTPS, secure the database and add operational controls such as backups and login throttling.
