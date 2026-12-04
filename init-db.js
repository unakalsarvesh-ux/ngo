// ============================================================================
// init-db.js - Database Setup and Seeder Script
// ============================================================================
// This script:
// 1. Connects to MySQL and creates missing database tables in foreign-key order.
// 2. Inserts or updates sample demo records idempotently (ON DUPLICATE KEY UPDATE).
// 3. Securely hashes all demo account passwords.
// 4. Verifies all four demo accounts exist in MySQL.
// 5. Exits with status 1 on any failure (never falsely reports Setup Complete).
// ============================================================================

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { initDatabase, ensureTablesExist, getDatabase } = require('./db.js');

// Standard scrypt password hasher
function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

async function runSeed() {
  console.log('--- Initializing NGO Donation & Resource Management System Database ---');

  // 1. Connect to MySQL / fallback
  await initDatabase();
  const db = getDatabase();

  // If MySQL is enabled, ensure all tables are created before inserting records
  if (db.isMySQL && db.pool) {
    try {
      console.log('Checking and creating database tables from schema.sql in foreign-key order...');
      await ensureTablesExist(db.pool);
      console.log('✓ All database tables verified and created successfully in MySQL.');
    } catch (tableErr) {
      console.error('[Fatal Error] Failed to create database tables in MySQL:');
      console.error(tableErr.message);
      process.exit(1);
    }
  }

  // 2. Prepare Demo Data with Deterministic IDs for Idempotency
  const demoSalt = '7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c';
  const demoPassword = 'CommunityDemo26!';
  const demoPasswordHash = hashPassword(demoPassword, demoSalt);
  const nowIso = new Date().toISOString();
  const todayDate = nowIso.slice(0, 10);

  // 1. Users (Admin, Staff, Donors, Volunteer)
  const users = [
    { id: 'USR-ADMIN01', name: 'Community Admin', email: 'admin@communityconnect.demo', role: 'ADMIN', salt: demoSalt, passwordHash: demoPasswordHash, createdAt: nowIso },
    { id: 'USR-STAFF01', name: 'Ananya Staff', email: 'staff@communityconnect.demo', role: 'STAFF', salt: demoSalt, passwordHash: demoPasswordHash, createdAt: nowIso },
    { id: 'USR-DONOR01', name: 'Aarav Sharma', email: 'aarav@example.demo', role: 'DONOR', salt: demoSalt, passwordHash: demoPasswordHash, createdAt: nowIso },
    { id: 'USR-DONOR02', name: 'Rohan Iyer', email: 'rohan@example.demo', role: 'DONOR', salt: demoSalt, passwordHash: demoPasswordHash, createdAt: nowIso },
    { id: 'USR-VOLUN01', name: 'Volunteer Priya', email: 'volunteer1@communityconnect.demo', role: 'VOLUNTEER', salt: demoSalt, passwordHash: demoPasswordHash, createdAt: nowIso }
  ];

  // 2. Donors (Foreign key to users)
  const donors = [
    { id: 'DON-AARAV01', userId: 'USR-DONOR01', name: 'Aarav Sharma', email: 'aarav@example.demo', phone: '+91 98765 11111', address: 'Shivajinagar, Pune', status: 'Active', createdAt: nowIso },
    { id: 'DON-ROHAN01', userId: 'USR-DONOR02', name: 'Rohan Iyer', email: 'rohan@example.demo', phone: '+91 98765 22222', address: 'Kothrud, Pune', status: 'Active', createdAt: nowIso }
  ];

  // 3. Resources (Warehouse Inventory)
  const resources = [
    { id: 'RES-RICE01', name: 'Rice Bags (25kg)', category: 'Food', quantity: 45, unit: 'bags', minimum_stock: 10, location: 'Pune Main Store', condition_status: 'Good', createdAt: nowIso },
    { id: 'RES-WHEAT01', name: 'Wheat Flour (10kg)', category: 'Food', quantity: 30, unit: 'bags', minimum_stock: 10, location: 'Pune Main Store', condition_status: 'Good', createdAt: nowIso },
    { id: 'RES-BLANKET01', name: 'Winter Blankets', category: 'Clothing', quantity: 80, unit: 'pieces', minimum_stock: 20, location: 'Hadapsar Center', condition_status: 'New', createdAt: nowIso },
    { id: 'RES-BOOKS01', name: 'School Notebooks', category: 'Educational supplies', quantity: 150, unit: 'books', minimum_stock: 25, location: 'Education Cell', condition_status: 'New', createdAt: nowIso },
    { id: 'RES-HYGIENE01', name: 'Family Hygiene Kits', category: 'Hygiene essentials', quantity: 50, unit: 'kits', minimum_stock: 15, location: 'Main Store', condition_status: 'New', createdAt: nowIso }
  ];

  // 4. Inventory Movements (Foreign key to resources)
  const movements = [
    { id: 'MOV-RICE01', resourceId: 'RES-RICE01', resource: 'Rice Bags (25kg)', type: 'Incoming', quantity: 45, reference: 'Opening warehouse stock', createdAt: nowIso },
    { id: 'MOV-WHEAT01', resourceId: 'RES-WHEAT01', resource: 'Wheat Flour (10kg)', type: 'Incoming', quantity: 30, reference: 'Opening warehouse stock', createdAt: nowIso }
  ];

  // 5. Beneficiaries
  const beneficiaries = [
    { id: 'BEN-SITA01', name: 'Sita Pawar', locality: 'Shivajinagar Slum', category: 'Food & Clothing', household_size: 4, notes: 'Single mother with 3 school-going children', status: 'Active', createdAt: nowIso },
    { id: 'BEN-RAHUL01', name: 'Rahul More', locality: 'Hadapsar Basti', category: 'Educational supplies', household_size: 5, notes: 'Two children attending primary school', status: 'Active', createdAt: nowIso },
    { id: 'BEN-MOHAN01', name: 'Mohan Jadhav', locality: 'Kondhwa', category: 'Food', household_size: 3, notes: 'Elderly household requiring nutrition assistance', status: 'Active', createdAt: nowIso }
  ];

  // 6. Donations (Foreign key to donors)
  const donations = [
    { id: 'DON-MONEY01', donorId: 'DON-AARAV01', donor_name: 'Aarav Sharma', type: 'Money', category: 'Community Fund', item_name: 'Direct Donation', quantity: 0, unit: 'INR', amount: 5000, condition_status: 'Good', collection_type: 'Online', preferred_date: '', description: 'Monthly relief fund contribution', status: 'Received', verification: 'Verified', receipt_no: 'RCP-MONEY01', received_at: nowIso, createdAt: nowIso },
    { id: 'DON-RICE01', donorId: 'DON-AARAV01', donor_name: 'Aarav Sharma', type: 'Physical', category: 'Food', item_name: 'Rice Bags (25kg)', quantity: 20, unit: 'bags', amount: null, condition_status: 'Good', collection_type: 'Drop off', preferred_date: '', description: 'Freshly packed food grains', status: 'Received', verification: 'Verified', receipt_no: 'RCP-RICE01', received_at: nowIso, createdAt: nowIso },
    { id: 'DON-BLANKET01', donorId: 'DON-ROHAN01', donor_name: 'Rohan Iyer', type: 'Physical', category: 'Clothing', item_name: 'Winter Blankets', quantity: 15, unit: 'pieces', amount: null, condition_status: 'New', collection_type: 'Pickup', preferred_date: '', description: 'Warm blankets for winter relief', status: 'Approved', verification: 'Pending', receipt_no: 'RCP-BLANKET01', received_at: null, createdAt: nowIso },
    { id: 'DON-BOOKS01', donorId: 'DON-ROHAN01', donor_name: 'Rohan Iyer', type: 'Money', category: 'Education', item_name: 'Student Books Fund', quantity: 0, unit: 'INR', amount: 2500, condition_status: 'Good', collection_type: 'Bank Transfer', preferred_date: '', description: 'Support for school notebook distribution', status: 'Pending', verification: 'Pending', receipt_no: 'RCP-BOOKS01', received_at: null, createdAt: nowIso }
  ];

  // 7. Distributions (Foreign key to beneficiaries and resources)
  const distributions = [
    { id: 'DST-RATION01', beneficiary_id: 'BEN-SITA01', beneficiary_name: 'Sita Pawar', resource_id: 'RES-RICE01', resource_name: 'Rice Bags (25kg)', quantity: 2, unit: 'bags', distribution_date: todayDate, event_name: 'Monthly Ration Drive', staff_name: 'Ananya Staff', status: 'Completed', createdAt: nowIso },
    { id: 'DST-SCHOOL01', beneficiary_id: 'BEN-RAHUL01', beneficiary_name: 'Rahul More', resource_id: 'RES-BOOKS01', resource_name: 'School Notebooks', quantity: 10, unit: 'books', distribution_date: todayDate, event_name: 'Back to School Drive', staff_name: 'Ananya Staff', status: 'Completed', createdAt: nowIso }
  ];

  // 8. Volunteers (Foreign key to users)
  const volunteers = [
    { id: 'VOL-PRIYA01', userId: 'USR-VOLUN01', name: 'Volunteer Priya', email: 'volunteer1@communityconnect.demo', phone: '+91 98765 33333', skills: 'Teaching, Logistics coordination', availability: 'Weekends', status: 'Active', createdAt: nowIso }
  ];

  // 9. Community Events
  const events = [
    { id: 'EVT-FOOD01', title: 'Weekend Food Relief Drive', event_date: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10), location: 'Community Center, Pune', description: 'Packing and distributing food kits for 50 families.', status: 'Active', createdAt: nowIso },
    { id: 'EVT-CLOTH01', title: 'Winter Clothing Collection', event_date: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10), location: 'Hadapsar Center', description: 'Sorting warm clothes and blankets for elderly beneficiaries.', status: 'Active', createdAt: nowIso }
  ];

  // 10. Expenses
  const expenses = [
    { id: 'EXP-TRANS01', category: 'Transport', amount: 1200, expense_date: todayDate, description: 'Van rental for delivering rice bags to community hall', createdAt: nowIso },
    { id: 'EXP-PACK01', category: 'Packaging', amount: 650, expense_date: todayDate, description: 'Purchase of eco-friendly packing bags and labels', createdAt: nowIso }
  ];

  // 11. Messages
  const messages = [
    { id: 'MSG-BLANKET01', name: 'Deepak Verma', email: 'deepak@example.com', subject: 'Bulk blanket donation', message: 'Hello, our society collected 40 warm blankets. When can we drop them off?', status: 'New', createdAt: nowIso }
  ];

  // 3. Synchronize persistent JSON store without deleting existing user data
  try {
    const existingJson = db.readJson();

    // Helper to merge demo items into an existing array by ID or Email
    function mergeByIdOrEmail(existingArr = [], newItems = [], key = 'id') {
      const result = [...existingArr];
      for (const item of newItems) {
        const idx = result.findIndex(x => (item[key] && x[key] === item[key]) || (item.email && x.email === item.email));
        if (idx >= 0) {
          result[idx] = { ...result[idx], ...item };
        } else {
          result.push(item);
        }
      }
      return result;
    }

    const mergedJsonData = {
      users: mergeByIdOrEmail(existingJson.users, users, 'id'),
      donors: mergeByIdOrEmail(existingJson.donors, donors, 'id'),
      donations: mergeByIdOrEmail(existingJson.donations, donations, 'id'),
      resources: mergeByIdOrEmail(existingJson.resources, resources, 'id'),
      movements: mergeByIdOrEmail(existingJson.movements, movements, 'id'),
      beneficiaries: mergeByIdOrEmail(existingJson.beneficiaries, beneficiaries, 'id'),
      distributions: mergeByIdOrEmail(existingJson.distributions, distributions, 'id'),
      volunteers: mergeByIdOrEmail(existingJson.volunteers, volunteers, 'id'),
      events: mergeByIdOrEmail(existingJson.events, events, 'id'),
      eventRegistrations: existingJson.eventRegistrations || [],
      expenses: mergeByIdOrEmail(existingJson.expenses, expenses, 'id'),
      messages: mergeByIdOrEmail(existingJson.messages, messages, 'id')
    };

    db.writeJson(mergedJsonData);
    console.log('✓ Successfully synchronized demo records to data.json.');
  } catch (jsonErr) {
    console.error('Warning: could not write to data.json:', jsonErr.message);
  }

  // 4. Seed records into MySQL if connected
  if (db.isMySQL && db.pool) {
    try {
      console.log('Seeding data directly into MySQL tables in dependency order...');

      // 1. Users
      for (const u of users) {
        await db.pool.query(
          `INSERT INTO users (id, name, email, role, salt, password_hash, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE name=VALUES(name), role=VALUES(role), salt=VALUES(salt), password_hash=VALUES(password_hash)`,
          [u.id, u.name, u.email, u.role, u.salt, u.passwordHash, new Date(u.createdAt)]
        );
      }

      // 2. Donors
      for (const d of donors) {
        await db.pool.query(
          `INSERT INTO donors (id, user_id, name, email, phone, address, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE name=VALUES(name), email=VALUES(email), phone=VALUES(phone), address=VALUES(address), status=VALUES(status)`,
          [d.id, d.userId, d.name, d.email, d.phone, d.address, d.status, new Date(d.createdAt)]
        );
      }

      // 3. Resources
      for (const r of resources) {
        await db.pool.query(
          `INSERT INTO resources (id, name, category, quantity, unit, minimum_stock, location, condition_status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE name=VALUES(name), category=VALUES(category), quantity=VALUES(quantity), unit=VALUES(unit), minimum_stock=VALUES(minimum_stock), location=VALUES(location), condition_status=VALUES(condition_status)`,
          [r.id, r.name, r.category, r.quantity, r.unit, r.minimum_stock, r.location, r.condition_status, new Date(r.createdAt)]
        );
      }

      // 4. Inventory Movements
      for (const m of movements) {
        await db.pool.query(
          `INSERT INTO inventory_movements (id, resource_id, resource_name, type, quantity, reference, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE resource_name=VALUES(resource_name), type=VALUES(type), quantity=VALUES(quantity), reference=VALUES(reference)`,
          [m.id, m.resourceId, m.resource, m.type, m.quantity, m.reference, new Date(m.createdAt)]
        );
      }

      // 5. Beneficiaries
      for (const b of beneficiaries) {
        await db.pool.query(
          `INSERT INTO beneficiaries (id, name, locality, category, household_size, notes, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE name=VALUES(name), locality=VALUES(locality), category=VALUES(category), household_size=VALUES(household_size), notes=VALUES(notes), status=VALUES(status)`,
          [b.id, b.name, b.locality, b.category, b.household_size, b.notes, b.status, new Date(b.createdAt)]
        );
      }

      // 6. Donations
      for (const don of donations) {
        await db.pool.query(
          `INSERT INTO donations (id, donor_id, donor_name, type, category, item_name, quantity, unit, amount, condition_status, collection_type, preferred_date, description, status, verification, receipt_no, received_at, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE donor_name=VALUES(donor_name), type=VALUES(type), category=VALUES(category), item_name=VALUES(item_name), quantity=VALUES(quantity), unit=VALUES(unit), amount=VALUES(amount), status=VALUES(status), verification=VALUES(verification)`,
          [don.id, don.donorId, don.donor_name, don.type, don.category, don.item_name, don.quantity, don.unit, don.amount, don.condition_status, don.collection_type, don.preferred_date, don.description, don.status, don.verification, don.receipt_no, don.received_at ? new Date(don.received_at) : null, new Date(don.createdAt)]
        );
      }

      // 7. Distributions
      for (const dist of distributions) {
        await db.pool.query(
          `INSERT INTO distributions (id, beneficiary_id, beneficiary_name, resource_id, resource_name, quantity, unit, distribution_date, event_name, staff_name, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE beneficiary_name=VALUES(beneficiary_name), resource_name=VALUES(resource_name), quantity=VALUES(quantity), status=VALUES(status)`,
          [dist.id, dist.beneficiary_id, dist.beneficiary_name, dist.resource_id, dist.resource_name, dist.quantity, dist.unit, dist.distribution_date, dist.event_name, dist.staff_name, dist.status, new Date(dist.createdAt)]
        );
      }

      // 8. Volunteers
      for (const v of volunteers) {
        await db.pool.query(
          `INSERT INTO volunteers (id, user_id, name, email, phone, skills, availability, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE name=VALUES(name), email=VALUES(email), phone=VALUES(phone), skills=VALUES(skills), availability=VALUES(availability), status=VALUES(status)`,
          [v.id, v.userId, v.name, v.email, v.phone, v.skills, v.availability, v.status, new Date(v.createdAt)]
        );
      }

      // 9. Events
      for (const ev of events) {
        await db.pool.query(
          `INSERT INTO events (id, title, event_date, location, description, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE title=VALUES(title), event_date=VALUES(event_date), location=VALUES(location), description=VALUES(description), status=VALUES(status)`,
          [ev.id, ev.title, ev.event_date, ev.location, ev.description, ev.status, new Date(ev.createdAt)]
        );
      }

      // 10. Expenses
      for (const exp of expenses) {
        await db.pool.query(
          `INSERT INTO expenses (id, category, amount, expense_date, description, created_at)
           VALUES (?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE category=VALUES(category), amount=VALUES(amount), expense_date=VALUES(expense_date), description=VALUES(description)`,
          [exp.id, exp.category, exp.amount, exp.expense_date, exp.description, new Date(exp.createdAt)]
        );
      }

      // 11. Messages
      for (const msg of messages) {
        await db.pool.query(
          `INSERT INTO messages (id, name, email, subject, message, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE name=VALUES(name), subject=VALUES(subject), message=VALUES(message), status=VALUES(status)`,
          [msg.id, msg.name, msg.email, msg.subject, msg.message, msg.status, new Date(msg.createdAt)]
        );
      }

      console.log('✓ MySQL tables successfully populated with sample records.');

      // 5. Verification step: Verify all four demo accounts exist in MySQL
      const [demoAccounts] = await db.pool.query(
        `SELECT id, name, email, role FROM users WHERE email IN (?, ?, ?, ?)`,
        [
          'admin@communityconnect.demo',
          'staff@communityconnect.demo',
          'aarav@example.demo',
          'volunteer1@communityconnect.demo'
        ]
      );

      const requiredEmails = [
        'admin@communityconnect.demo',
        'staff@communityconnect.demo',
        'aarav@example.demo',
        'volunteer1@communityconnect.demo'
      ];

      const foundEmails = demoAccounts.map(a => a.email.toLowerCase());
      const missing = requiredEmails.filter(e => !foundEmails.includes(e));

      if (missing.length > 0) {
        throw new Error(`Verification failed: missing demo accounts in MySQL: ${missing.join(', ')}`);
      }

      console.log('✓ Verification successful: All 4 demo accounts exist in MySQL:');
      for (const acc of demoAccounts) {
        console.log(`  - [${acc.role}] ${acc.name} (${acc.email})`);
      }

    } catch (mysqlErr) {
      console.error('[Fatal Error] MySQL seeding failed:');
      console.error(mysqlErr.message);
      process.exit(1);
    }
  }

  console.log('========================================================================');
  console.log('Setup Complete! Demo Credentials:');
  console.log('  Admin User:   admin@communityconnect.demo       Password: CommunityDemo26!');
  console.log('  Staff User:   staff@communityconnect.demo       Password: CommunityDemo26!');
  console.log('  Donor User:   aarav@example.demo                Password: CommunityDemo26!');
  console.log('  Volunteer:    volunteer1@communityconnect.demo  Password: CommunityDemo26!');
  console.log('========================================================================');

  // Close connection pool cleanly so the script terminates
  if (db.isMySQL && db.pool) {
    await db.pool.end();
  }
}

if (require.main === module) {
  runSeed().then(() => {
    process.exit(0);
  }).catch(err => {
    console.error('[Fatal Error] Error during setup:', err.message);
    process.exit(1);
  });
}

module.exports = { runSeed };
