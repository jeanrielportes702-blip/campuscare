# CampusCare v4.1 — Live MySQL & Security Code Release
**Department:** College of Science — BS Information Technology
**Team:** Cabacang, Rusell Tristan | Dela Cruz, Jave | Pelito, Micca Eloisa G. | Portes, Jean Riel
**Instructor:** Ralph Michael Parane Edralin

---

## Key Features & Updates
1. **Removed Demo Mode / Fallback:** Fully connected to MySQL database with strict operational mode.
2. **Security Code Format System:** 
   * **Students:** Register and sign in using Security Codes starting with `STU-` (e.g., `STU-242939`).
   * **Maintenance Personnel:** Register or managed by admins using Security Codes starting with `MNT-` (e.g., `MNT-242939`).
   * **Administrators:** Register and sign in using Security Codes starting with `ADM-` (e.g., `ADM-242939`).
3. **Self-Testing Ready:** New users can easily test the system by registering their own accounts or logging in via the role-based sign-in panel.

---

## How to Run in VS Code
1. Import `sql/schema.sql` and `sql/seed.sql` into your MySQL database (`campuscare_db`) via XAMPP/WAMP phpMyAdmin.
2. Open terminal in the project folder and run:
   ```bash
   npm start
   ```
3. Open **`http://localhost:3000`** in your browser.
