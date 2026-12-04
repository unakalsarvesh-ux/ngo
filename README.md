# Community Connect - NGO Donation & Resource Management System

A beginner-friendly, full-stack NGO Management System designed for diploma and engineering students. Built strictly with standard web technologies: **HTML5, CSS3, Vanilla JavaScript, Node.js, and MySQL**.

---

## 📌 Project Architecture

- **Frontend**: Pure HTML, CSS, and Vanilla JavaScript (No React, Angular, or Vue).
  - Consistent Admin Dashboard with a permanent sidebar navigation.
  - Separate CSS file (`public/style.css`) and separate JavaScript controller (`public/app.js`).
  - Standard HTML forms, responsive data tables, modal popups, and printable donation receipts.
  - Communicates with the backend exclusively via standard REST API calls using `fetch()`.
  - Zero localStorage usage for core database data.
- **Backend**: Node.js REST API (`server.js`).
  - Clear, readable, beginner-friendly route handlers with meaningful variable names.
  - Full CRUD operations for all entities.
  - Secure session management using HTTP-only cookies and scrypt password hashing.
- **Database**: Relational **MySQL** storage (`schema.sql` & `db.js`).
  - Relational tables for Users, Donors, Donations, Resources, Beneficiaries, Distributions, Volunteers, Events, Expenses, and Contact Messages.
  - Auto-fallback to local JSON store if MySQL is not running yet, preventing runtime crashes.

---

## 🚀 Quick Setup & Run Instructions

### Step 1: Clone or Open the Project
Open the project directory in your terminal or VS Code:
```bash
cd "NGO Donation and Resource Management System"
```

### Step 2: Configure MySQL Database (Optional / Recommended)
1. Start your MySQL Server (e.g., using **XAMPP**, **WAMP**, or native MySQL).
2. Open your MySQL client (such as phpMyAdmin or MySQL Workbench).
3. Import `schema.sql` or let the initialization script do it automatically.
4. Verify database credentials in your `.env` file:
```env
PORT=3000
HOST=0.0.0.0
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=
DB_NAME=ngo_management
DB_PORT=3306
COOKIE_SECURE=false
```

### Step 3: Initialize Database & Seed Demo Data
Run the seeder script to populate sample admin, staff, donors, and warehouse stock:
```bash
node init-db.js
```

### Step 4: Start the Server
```bash
node server.js
```
Open your web browser and visit: **<http://localhost:3000>**

---

## 🔑 Demo Login Accounts

All demo accounts share the password: `CommunityDemo26!`

| Role | Email Address | Access Level |
| --- | --- | --- |
| **Admin** | `admin@communityconnect.demo` | Full access to all dashboard operations, records, and approvals |
| **Staff** | `staff@communityconnect.demo` | Operations, stock updates, distributions, and review |
| **Donor** | `aarav@example.demo` | Contributor portal: submit donation requests and view receipts |
| **Volunteer** | `volunteer1@communityconnect.demo` | Volunteer portal: view and register for community drives |

---

## 📊 Core Features & Workflows

1. **Donation Management (CRUD)**:
   - Donors pledge monetary gifts or physical goods (rice bags, blankets, books).
   - Staff review, approve, or mark donations as received.
   - Marking physical donations as "Received" automatically increases warehouse stock!
   - Instant printable acknowledgment receipts for donors.
2. **Warehouse Stock & Inventory (CRUD)**:
   - Real-time stock counts and automatic low-stock alerts.
   - Inward and outward movement tracking.
3. **Beneficiary & Distribution Tracking (CRUD)**:
   - Private welfare records for individuals and families in need.
   - Resource distribution forms that validate against available warehouse quantities (preventing overdraws).
4. **Volunteer & Event Management**:
   - Volunteer skill profiles and availability tracking.
   - Event creation and registration for local relief drives.
5. **Operating Expenses**:
   - Transparent financial record-keeping for transport, storage, and supplies.
6. **Public Inquiries & Contact Messages**:
   - Public visitors can submit inquiries directly to the staff inbox.

---

## 🧪 Testing

To run the automated test suite:
```bash
node --test smoke.test.js
```

To build production-ready files in `dist/`:
```bash
node build.js
```
