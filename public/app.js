// ============================================================================
// app.js - Vanilla JavaScript Frontend Controller
// NGO Donation and Resource Management System
// ============================================================================
// This file coordinates:
// 1. User Authentication (Login, Register, Logout, Session check)
// 2. Consistent Sidebar Navigation & View Switching
// 3. Simple REST API calls to the Node.js / MySQL backend using fetch()
// 4. CRUD operations for Donors, Donations, Resources, Beneficiaries,
//    Distributions, Volunteers, Events, and Expenses.
// 5. Dynamic HTML Table rendering, Search filtering, and Printable Receipts.
// ============================================================================

// --- Global Application State ---
let currentUser = null;           // Holds the currently logged-in user profile
let activePage = 'dashboard';     // Currently active page in dashboard
let tableDataCache = [];          // In-memory cache of records for the active table
let currentEntityConfig = null;   // Active table configuration

// ============================================================================
// 1. SIMPLE REST API HELPER FUNCTIONS (Using fetch)
// ============================================================================

/**
 * General API helper function for backwards compatibility & clean calls
 */
async function api(endpoint, opts = {}) {
  const method = opts.method || 'GET';
  const url = '/api/' + endpoint;
  const fetchOpts = {
    method,
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) }
  };
  if (opts.body) {
    fetchOpts.body = typeof opts.body === 'string' ? opts.body : JSON.stringify(opts.body);
  }
  const response = await fetch(url, fetchOpts);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'API request failed');
  }
  return data;
}

/**
 * Auth modal trigger helper
 */
function auth(mode = 'login') {
  openAuthModal(mode);
}

/**
 * Standard GET request to retrieve data from backend
 */
async function apiGet(endpoint) {
  const response = await fetch('/api/' + endpoint, {
    method: 'GET',
    headers: { 'Content-Type': 'application/json' }
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Failed to fetch data');
  }
  return data;
}

/**
 * Standard POST request to create a new record
 */
async function apiPost(endpoint, payload) {
  const response = await fetch('/api/' + endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Failed to submit data');
  }
  return data;
}

/**
 * Standard PUT request to update an existing record
 */
async function apiPut(endpoint, payload) {
  const response = await fetch('/api/' + endpoint, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Failed to update record');
  }
  return data;
}

/**
 * Standard PATCH request for status transitions
 */
async function apiPatch(endpoint, payload) {
  const response = await fetch('/api/' + endpoint, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Failed to update status');
  }
  return data;
}

/**
 * Standard DELETE request to delete a record
 */
async function apiDelete(endpoint) {
  const response = await fetch('/api/' + endpoint, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' }
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Failed to delete record');
  }
  return data;
}

// ============================================================================
// 2. TOAST NOTIFICATIONS (Friendly user feedback)
// ============================================================================

/**
 * Display a temporary alert message at the bottom right
 */
function showToast(message, isError = false) {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.className = 'toast ' + (isError ? 'toast-error' : 'toast-success');
  toast.classList.remove('hidden');

  setTimeout(() => {
    toast.classList.add('hidden');
  }, 3500);
}

// ============================================================================
// 3. AUTHENTICATION & SESSION MANAGEMENT
// ============================================================================

/**
 * Check if the user already has an active session on page load
 */
async function checkAuthSession() {
  try {
    const res = await apiGet('auth/me');
    if (res && res.user) {
      currentUser = res.user;
      showDashboardView();
    } else {
      showPublicView();
    }
  } catch {
    showPublicView();
  }
}

/**
 * Handle user sign-in form submission
 */
async function handleLoginSubmit(event) {
  event.preventDefault();
  const form = event.target;
  const payload = {
    email: form.email.value.trim(),
    password: form.password.value
  };

  try {
    const res = await apiPost('auth/login', payload);
    currentUser = res.user;
    closeAuthModal();
    showToast('Welcome back, ' + currentUser.name + '!');
    showDashboardView();
  } catch (err) {
    showToast(err.message, true);
  }
}

/**
 * Handle user registration form submission
 */
async function handleRegisterSubmit(event) {
  event.preventDefault();
  const form = event.target;
  const payload = {
    name: form.name.value.trim(),
    email: form.email.value.trim(),
    password: form.password.value,
    role: form.role.value,
    phone: form.phone.value.trim()
  };

  try {
    const res = await apiPost('auth/register', payload);
    currentUser = res.user;
    closeAuthModal();
    showToast('Account created successfully! Welcome to Community Connect.');
    showDashboardView();
  } catch (err) {
    showToast(err.message, true);
  }
}

/**
 * Handle logout
 */
async function handleLogout() {
  try {
    await apiPost('auth/logout', {});
    currentUser = null;
    showToast('You have been signed out.');
    showPublicView();
  } catch (err) {
    showToast(err.message, true);
  }
}

// ============================================================================
// 4. VIEW SWITCHING (Public Site vs. Admin Dashboard)
// ============================================================================

/**
 * Show Public Website and hide dashboard
 */
function showPublicView() {
  document.getElementById('public-header').classList.remove('hidden');
  document.getElementById('public-view').classList.remove('hidden');
  document.getElementById('dashboard-layout').classList.add('hidden');
  loadPublicEvents(); loadCampaigns();
}

/**
 * Show Dashboard and set up sidebar for current user role
 */
function showDashboardView() {
  document.getElementById('public-header').classList.add('hidden');
  document.getElementById('public-view').classList.add('hidden');
  document.getElementById('dashboard-layout').classList.remove('hidden');

  // Update sidebar user badge
  document.getElementById('sidebar-user-name').textContent = currentUser.name;
  document.getElementById('sidebar-user-email').textContent = currentUser.email;
  document.getElementById('sidebar-user-avatar').textContent = currentUser.name.charAt(0).toUpperCase();
  document.getElementById('user-role-badge').textContent = currentUser.role + ' Portal';

  // Toggle staff-only sidebar links based on role
  const isStaff = ['ADMIN', 'STAFF'].includes(currentUser.role);
  const staffLinks = document.querySelectorAll('.staff-only');
  staffLinks.forEach(link => {
    if (isStaff) {
      link.classList.remove('hidden');
    } else {
      link.classList.add('hidden');
    }
  });

  // Navigate to Dashboard default
  navigateToPage('dashboard');
}

/**
 * Switch to public section smoothly
 */
function showPublicSection(sectionId) {
  const el = document.getElementById(sectionId);
  if (el) el.scrollIntoView({ behavior: 'smooth' });
}

/**
 * Return from dashboard to view public landing page
 */
function exitDashboardToPublic() {
  document.getElementById('public-header').classList.remove('hidden');
  document.getElementById('public-view').classList.remove('hidden');
  document.getElementById('dashboard-layout').classList.add('hidden');
}

// ============================================================================
// 5. CONSISTENT SIDEBAR NAVIGATION
// ============================================================================

/**
 * Entity Configurations: Defines columns, labels, and forms for each CRUD module
 */
const ENTITY_CONFIGS = {
  dashboard: {
    title: 'Dashboard Overview',
    subtitle: 'Real-time metrics of donations, warehouse inventory, and relief drives.'
  },
  donations: {
    endpoint: 'donations',
    title: 'Donation Contributions',
    subtitle: 'Track incoming money gifts and physical goods contributed by supporters.',
    columns: [
      { key: 'id', label: 'Reference ID' },
      { key: 'donor_name', label: 'Donor Name', fallback: 'donor' },
      { key: 'type', label: 'Type' },
      { key: 'category', label: 'Category' },
      { key: 'details', label: 'Contribution Details', render: item => item.type === 'Money' ? '₹' + Number(item.amount || 0).toLocaleString('en-IN') : (item.item || item.item_name || 'Goods') + ' (' + item.quantity + ' ' + (item.unit || 'items') + ')' },
      { key: 'status', label: 'Status', isBadge: true },
      { key: 'createdAt', label: 'Submitted Date', isDate: true }
    ],
    fields: [
      { name: 'type', label: 'Donation Type', type: 'select', options: ['Physical', 'Money'], required: true },
      { name: 'category', label: 'Category', type: 'select', options: ['Food', 'Clothing', 'Books', 'Educational supplies', 'Hygiene essentials', 'Household essentials', 'General'], required: true },
      { name: 'item', label: 'Item Name (for physical goods)', type: 'text', placeholder: 'e.g. Rice Bags, Warm Blankets' },
      { name: 'quantity', label: 'Quantity', type: 'number', placeholder: '1', min: '1' },
      { name: 'unit', label: 'Unit', type: 'text', placeholder: 'bags / pieces / items', defaultValue: 'items' },
      { name: 'amount', label: 'Amount in ₹ (for money contributions)', type: 'number', placeholder: '1000', min: '1' },
      { name: 'collection', label: 'Collection Preference', type: 'select', options: ['Drop off', 'Pickup', 'Online'] },
      { name: 'description', label: 'Additional Notes / Description', type: 'textarea' }
    ]
  },
  donors: {
    endpoint: 'donors',
    title: 'Registered Donors',
    subtitle: 'Supporters contributing resources and funds to the organization.',
    columns: [
      { key: 'name', label: 'Full Name' },
      { key: 'email', label: 'Email Address' },
      { key: 'phone', label: 'Phone' },
      { key: 'address', label: 'Location' },
      { key: 'status', label: 'Status', isBadge: true }
    ],
    fields: [
      { name: 'name', label: 'Full Name', type: 'text', required: true },
      { name: 'email', label: 'Email Address', type: 'email', required: true },
      { name: 'phone', label: 'Phone Number', type: 'text' },
      { name: 'address', label: 'City / Locality', type: 'text' },
      { name: 'status', label: 'Status', type: 'select', options: ['Active', 'Inactive'] }
    ]
  },
  resources: {
    endpoint: 'resources',
    title: 'Warehouse Stock & Resources',
    subtitle: 'Current physical inventory available for distribution to beneficiaries.',
    columns: [
      { key: 'name', label: 'Resource Name' },
      { key: 'category', label: 'Category' },
      { key: 'quantity', label: 'Available Stock' },
      { key: 'unit', label: 'Unit' },
      { key: 'minimum', label: 'Minimum Alert Level', fallback: 'minimum_stock' },
      { key: 'location', label: 'Storage Center' }
    ],
    fields: [
      { name: 'name', label: 'Resource Name', type: 'text', required: true },
      { name: 'category', label: 'Category', type: 'select', options: ['Food', 'Clothing', 'Books', 'Educational supplies', 'Hygiene essentials', 'Household essentials'], required: true },
      { name: 'quantity', label: 'Opening Quantity', type: 'number', min: '0', required: true },
      { name: 'unit', label: 'Unit', type: 'text', defaultValue: 'items', required: true },
      { name: 'minimum', label: 'Minimum Stock Threshold', type: 'number', min: '0', defaultValue: '10' },
      { name: 'location', label: 'Storage Warehouse Location', type: 'text', defaultValue: 'Main Center' }
    ]
  },
  inventory: {
    endpoint: 'inventory',
    title: 'Inventory Stock Movements',
    subtitle: 'Audit trail of incoming donations, outgoing distributions, and adjustments.',
    columns: [
      { key: 'resource', label: 'Resource Item', fallback: 'resource_name' },
      { key: 'type', label: 'Movement Type', isBadge: true },
      { key: 'quantity', label: 'Quantity' },
      { key: 'reference', label: 'Reference / Reason' },
      { key: 'createdAt', label: 'Date', isDate: true }
    ],
    fields: [
      { name: 'resourceId', label: 'Select Resource', type: 'dynamic-resources', required: true },
      { name: 'type', label: 'Movement Type', type: 'select', options: ['Incoming', 'Outgoing', 'Adjustment'], required: true },
      { name: 'quantity', label: 'Quantity', type: 'number', min: '1', required: true },
      { name: 'reference', label: 'Reference / Note', type: 'text', required: true, placeholder: 'e.g., Donated batch / Expired stock' }
    ]
  },
  beneficiaries: {
    endpoint: 'beneficiaries',
    title: 'Beneficiary Records',
    subtitle: 'Families and individuals registered for community welfare support.',
    columns: [
      { key: 'name', label: 'Beneficiary Name' },
      { key: 'locality', label: 'Locality' },
      { key: 'category', label: 'Assistance Needed' },
      { key: 'household_size', label: 'Household Size', fallback: 'householdSize' },
      { key: 'status', label: 'Status', isBadge: true }
    ],
    fields: [
      { name: 'name', label: 'Full Name', type: 'text', required: true },
      { name: 'locality', label: 'Locality / Area', type: 'text', required: true },
      { name: 'category', label: 'Assistance Category', type: 'text', placeholder: 'Food, Clothing, School Supplies' },
      { name: 'household_size', label: 'Household Size (Number of people)', type: 'number', min: '1', defaultValue: '1' },
      { name: 'notes', label: 'Family Notes', type: 'textarea' },
      { name: 'status', label: 'Status', type: 'select', options: ['Active', 'Assisted', 'Inactive'] }
    ]
  },
  distributions: {
    endpoint: 'distributions',
    title: 'Resource Distributions',
    subtitle: 'Record of goods allocated and handed over to beneficiaries.',
    columns: [
      { key: 'beneficiary', label: 'Beneficiary', fallback: 'beneficiary_name' },
      { key: 'resource', label: 'Resource Distributed', fallback: 'resource_name' },
      { key: 'quantity', label: 'Quantity' },
      { key: 'unit', label: 'Unit' },
      { key: 'date', label: 'Distribution Date', fallback: 'distribution_date' },
      { key: 'staff', label: 'Handled By', fallback: 'staff_name' },
      { key: 'status', label: 'Status', isBadge: true }
    ],
    fields: [
      { name: 'beneficiaryId', label: 'Select Beneficiary', type: 'dynamic-beneficiaries', required: true },
      { name: 'resourceId', label: 'Select Resource', type: 'dynamic-resources', required: true },
      { name: 'quantity', label: 'Quantity to Distribute', type: 'number', min: '1', required: true },
      { name: 'date', label: 'Date', type: 'date', defaultValue: new Date().toISOString().slice(0, 10) },
      { name: 'event', label: 'Drive or Event Name', type: 'text', placeholder: 'e.g. Monthly Ration Drive' }
    ]
  },
  volunteers: {
    endpoint: 'volunteers',
    title: 'Volunteers Directory',
    subtitle: 'Dedicated community members assisting with drives and events.',
    columns: [
      { key: 'name', label: 'Volunteer Name' },
      { key: 'email', label: 'Email' },
      { key: 'phone', label: 'Phone' },
      { key: 'skills', label: 'Skills & Experience' },
      { key: 'availability', label: 'Availability' },
      { key: 'status', label: 'Status', isBadge: true }
    ],
    fields: [
      { name: 'name', label: 'Volunteer Name', type: 'text', required: true },
      { name: 'email', label: 'Email', type: 'email', required: true },
      { name: 'phone', label: 'Phone', type: 'text' },
      { name: 'skills', label: 'Skills (e.g. Teaching, Packing, Driving)', type: 'text' },
      { name: 'availability', label: 'Availability', type: 'select', options: ['Weekends', 'Weekdays', 'Flexible'] },
      { name: 'status', label: 'Status', type: 'select', options: ['Active', 'Pending', 'Inactive'] }
    ]
  },
  events: {
    endpoint: 'events',
    title: 'Community Relief Drives & Events',
    subtitle: 'Scheduled events and donation drives organized by the NGO.',
    columns: [
      { key: 'title', label: 'Event Title' },
      { key: 'date', label: 'Date', fallback: 'event_date' },
      { key: 'location', label: 'Location' },
      { key: 'description', label: 'Description' },
      { key: 'status', label: 'Status', isBadge: true }
    ],
    fields: [
      { name: 'title', label: 'Event Title', type: 'text', required: true },
      { name: 'date', label: 'Event Date', type: 'date', required: true },
      { name: 'location', label: 'Event Location', type: 'text', required: true },
      { name: 'description', label: 'Event Description & Volunteer Roles', type: 'textarea' },
      { name: 'status', label: 'Status', type: 'select', options: ['Active', 'Planned', 'Completed'] }
    ]
  },
  expenses: {
    endpoint: 'expenses',
    title: 'NGO Operating Expenses',
    subtitle: 'Recorded expenditures for logistics, transport, and supplies.',
    columns: [
      { key: 'category', label: 'Category' },
      { key: 'amount', label: 'Amount (₹)', render: item => '₹' + Number(item.amount || 0).toLocaleString('en-IN') },
      { key: 'date', label: 'Date', fallback: 'expense_date' },
      { key: 'description', label: 'Description' }
    ],
    fields: [
      { name: 'category', label: 'Expense Category', type: 'select', options: ['Transport', 'Storage', 'Packing supplies', 'Food procurement', 'Admin', 'Utilities'], required: true },
      { name: 'amount', label: 'Amount in ₹', type: 'number', min: '1', required: true },
      { name: 'date', label: 'Expense Date', type: 'date', defaultValue: new Date().toISOString().slice(0, 10), required: true },
      { name: 'description', label: 'Description / Purpose', type: 'textarea' }
    ]
  },
  feedback: { endpoint: "feedback", title: "Feedback", subtitle: "Visitor ratings and suggestions", columns: [{key:"name",label:"Full Name"},{key:"rating",label:"Rating",render:item=>"★".repeat(Math.max(0,Math.min(5,Number(item.rating)||0)))},{key:"comment",label:"Feedback"},{key:"createdAt",label:"Date",isDate:true}], fields: [] },
  messages: {
    endpoint: 'messages',
    title: 'Contact Form Inquiries',
    subtitle: 'Messages submitted by website visitors and external partners.',
    columns: [
      { key: 'name', label: 'Sender Name' },
      { key: 'email', label: 'Email' },
      { key: 'subject', label: 'Subject' },
      { key: 'message', label: 'Message' },
      { key: 'status', label: 'Status', isBadge: true },
      { key: 'createdAt', label: 'Received', isDate: true }
    ],
    fields: []
  }
};

/**
 * Navigate to a specific page inside the Dashboard
 */
async function navigateToPage(pageKey) {
  activePage = pageKey;

  // Highlight active sidebar item
  document.querySelectorAll('.sidebar-nav .nav-item').forEach(item => {
    if (item.dataset.page === pageKey) {
      item.classList.add('active');
    } else {
      item.classList.remove('active');
    }
  });

  const config = ENTITY_CONFIGS[pageKey];
  currentEntityConfig = config;

  // Set Page Title and Subtitle
  document.getElementById('page-title').textContent = config.title;
  document.getElementById('page-subtitle').textContent = config.subtitle;

  // Control visibility of "Add New Record" button
  const addBtn = document.getElementById('add-record-btn');
  const isStaff = ['ADMIN', 'STAFF'].includes(currentUser.role);
  const canAdd = (isStaff && config.fields && config.fields.length > 0) ||
                 (currentUser.role === 'DONOR' && pageKey === 'donations');

  if (canAdd) {
    addBtn.classList.remove('hidden');
    addBtn.textContent = '＋ Add ' + (pageKey === 'donations' ? 'Donation Request' : 'New Record');
  } else {
    addBtn.classList.add('hidden');
  }

  // View toggle: Dashboard vs. Table View
  const viewDashboard = document.getElementById('view-dashboard');
  const viewTable = document.getElementById('view-table');

  if (pageKey === 'dashboard') {
    viewDashboard.classList.remove('hidden');
    viewTable.classList.add('hidden');
    await loadDashboardOverview();
  } else {
    viewDashboard.classList.add('hidden');
    viewTable.classList.remove('hidden');
    await loadTableData(config);
  }
}

// ============================================================================
// 6. DASHBOARD OVERVIEW METRICS
// ============================================================================

/**
 * Fetch summary numbers and render dashboard cards
 */
async function loadDashboardOverview() {
  try {
    const isStaff = ['ADMIN', 'STAFF'].includes(currentUser.role);
    if (!isStaff) {
      // For donor/volunteer accounts, show personalized summary
      const donationsRes = await apiGet('donations');
      const items = donationsRes.items || [];
      document.getElementById('stat-donations').textContent = items.length;
      document.getElementById('stat-donors').textContent = '1 (You)';
      document.getElementById('stat-funds').textContent = '₹' + items.filter(d => d.type === 'Money').reduce((s, d) => s + Number(d.amount || 0), 0);
      document.getElementById('stat-pending').textContent = items.filter(d => d.status === 'Pending').length;
      renderRecentDonations(items.slice(0, 5));
      renderExtraAnalytics(items); document.getElementById('campaign-admin').classList.add('hidden');
      return;
    }

    const [summary, donations, distributions] = await Promise.all([
      apiGet('dashboard/summary'),
      apiGet('donations'),
      apiGet('distributions')
    ]);

    renderExtraAnalytics(donations.items || []);
    document.getElementById('campaign-admin').classList.remove('hidden'); loadCampaigns();
    // Populate stat values
    document.getElementById('stat-donors').textContent = summary.donors;
    document.getElementById('stat-donations').textContent = summary.donations;
    document.getElementById('stat-funds').textContent = '₹' + Number(summary.money || 0).toLocaleString('en-IN');
    document.getElementById('stat-pending').textContent = summary.pending;
    document.getElementById('stat-resources').textContent = summary.resources;
    document.getElementById('stat-beneficiaries').textContent = summary.beneficiaries;
    document.getElementById('stat-distributions').textContent = summary.distributions;
    document.getElementById('stat-volunteers').textContent = summary.volunteers;

    // Show low stock alert banner if necessary
    const alertBox = document.getElementById('low-stock-alert');
    if (summary.lowStock > 0) {
      alertBox.innerHTML = `⚠️ <strong>Inventory Alert:</strong> ${summary.lowStock} resource item(s) are at or below minimum threshold.`;
      alertBox.classList.remove('hidden');
    } else {
      alertBox.classList.add('hidden');
    }

    // Populate recent lists
    renderRecentDonations(donations.items ? donations.items.slice(0, 5) : []);
    renderRecentDistributions(distributions.items ? distributions.items.slice(0, 5) : []);

  } catch (err) {
    showToast('Failed to load dashboard statistics: ' + err.message, true);
  }
}

/**
 * Render recent donations on the dashboard
 */
function renderRecentDonations(items) {
  const container = document.getElementById('recent-donations-list');
  if (!items.length) {
    container.innerHTML = '<div class="empty-state">No donations recorded yet.</div>';
    return;
  }
  container.innerHTML = items.map(d => `
    <div class="list-item-row">
      <div>
        <strong>${escapeHtml(d.donor_name || d.donor || 'Supporter')}</strong><br>
        <small class="text-muted">${escapeHtml(d.category)} · ${d.type === 'Money' ? '₹' + d.amount : (d.item || d.item_name || 'Goods')}</small>
      </div>
      <span class="badge ${d.status}">${d.status}</span>
    </div>
  `).join('');
}

/**
 * Render recent distributions on the dashboard
 */
function renderRecentDistributions(items) {
  const container = document.getElementById('recent-distributions-list');
  if (!items.length) {
    container.innerHTML = '<div class="empty-state">No distributions recorded yet.</div>';
    return;
  }
  container.innerHTML = items.map(x => `
    <div class="list-item-row">
      <div>
        <strong>${escapeHtml(x.resource_name || x.resource)}</strong> → ${escapeHtml(x.beneficiary_name || x.beneficiary)}<br>
        <small class="text-muted">${x.date || x.distribution_date || ''} · Handled by ${escapeHtml(x.staff_name || x.staff || 'Staff')}</small>
      </div>
      <span class="badge Completed">${x.quantity} ${escapeHtml(x.unit || 'units')}</span>
    </div>
  `).join('');
}

// ============================================================================
// 7. GENERIC CRUD DATA TABLE CONTROLLER
// ============================================================================

/**
 * Fetch records for the active entity and render HTML table
 */
async function loadTableData(config) {
  const tbody = document.getElementById('crud-table-body');
  tbody.innerHTML = '<tr><td colspan="10" class="empty-state">Loading records...</td></tr>';

  try {
    const data = await apiGet(config.endpoint);
    tableDataCache = data.items || [];
    renderTable(tableDataCache, config);
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="10" class="empty-state text-warning">${escapeHtml(err.message)}</td></tr>`;
  }
}

/**
 * Render data array into HTML table
 */
function renderTable(items, config) {
  const thead = document.getElementById('crud-table-head');
  const tbody = document.getElementById('crud-table-body');

  // Build Table Headers
  const headerHtml = `
    <tr>
      ${config.columns.map(col => `<th>${escapeHtml(col.label)}</th>`).join('')}
      <th style="width: 170px;">Actions</th>
    </tr>
  `;
  thead.innerHTML = headerHtml;

  // Empty State Check
  if (!items || items.length === 0) {
    tbody.innerHTML = `<tr><td colspan="${config.columns.length + 1}" class="empty-state">No records found. Click "+ Add New Record" to create one.</td></tr>`;
    return;
  }

  const isStaff = ['ADMIN', 'STAFF'].includes(currentUser.role);

  // Build Table Rows
  tbody.innerHTML = items.map(item => {
    const cellsHtml = config.columns.map(col => {
      let val = item[col.key];
      if (val === undefined && col.fallback) val = item[col.fallback];

      if (col.render) {
        return `<td>${col.render(item)}</td>`;
      }
      if (col.isBadge) {
        return `<td><span class="badge ${escapeHtml(val)}">${escapeHtml(val || '—')}</span></td>`;
      }
      if (col.isDate && val) {
        return `<td>${new Date(val).toLocaleDateString('en-IN')}</td>`;
      }
      return `<td>${escapeHtml(val !== undefined && val !== null ? String(val) : '—')}</td>`;
    }).join('');

    // Action buttons per row
    let actionButtons = '';

    // Donation-specific workflow actions (Approve, Receive, Cancel, Receipt)
    if (activePage === 'donations') {
      actionButtons += `<button class="btn btn-outline btn-sm" onclick="trackDonation('${item.id}')">Track</button> `;
      actionButtons += `<button class="btn btn-outline btn-sm" onclick="viewReceipt('${item.id}')">Receipt</button> `;
      if (isStaff) {
        if (item.status === 'Pending') {
          actionButtons += `<button class="btn btn-primary btn-sm" onclick="changeDonationStatus('${item.id}', 'Approved')">Approve</button> `;
          actionButtons += `<button class="btn btn-danger btn-sm" onclick="changeDonationStatus('${item.id}', 'Rejected')">Decline</button> `;
        } else if (item.status === 'Approved' || item.status === 'Scheduled') {
          actionButtons += `<button class="btn btn-primary btn-sm" onclick="changeDonationStatus('${item.id}', 'Received')">Mark Received</button> `;
        }
      } else if (item.status === 'Pending') {
        actionButtons += `<button class="btn btn-danger btn-sm" onclick="cancelDonation('${item.id}')">Cancel</button> `;
      }
    }

    // Edit and Delete buttons for editable entities (Staff only)
    const canEdit = isStaff && !['inventory', 'messages', 'distributions', 'feedback'].includes(activePage);
    const canDelete = isStaff && activePage !== 'inventory';

    if (canEdit && activePage !== 'donations') {
      actionButtons += `<button class="btn btn-outline btn-sm" onclick="openEditModal('${item.id}')">Edit</button> `;
    }
    if (canDelete && activePage !== 'donations') {
      actionButtons += `<button class="btn btn-danger btn-sm" onclick="deleteRecord('${item.id}')">Delete</button>`;
    }

    return `
      <tr>
        ${cellsHtml}
        <td class="action-buttons">${actionButtons || '—'}</td>
      </tr>
    `;
  }).join('');
}

/**
 * Filter the active table records by search query
 */
function handleTableSearch(event) {
  const query = event.target.value.toLowerCase().trim();
  if (!query) {
    renderTable(tableDataCache, currentEntityConfig);
    return;
  }
  const filtered = tableDataCache.filter(item => {
    return JSON.stringify(item).toLowerCase().includes(query);
  });
  renderTable(filtered, currentEntityConfig);
}

/**
 * Export current table rows as a downloadable CSV file
 */
function exportCurrentTableCSV() {
  if (!tableDataCache || !tableDataCache.length) {
    showToast('No records available to export', true);
    return;
  }
  const config = currentEntityConfig;
  const headers = config.columns.map(c => `"${c.label}"`).join(',');
  const rows = tableDataCache.map(item => {
    return config.columns.map(c => {
      let val = item[c.key];
      if (val === undefined && c.fallback) val = item[c.fallback];
      return `"${String(val ?? '').replace(/"/g, '""')}"`;
    }).join(',');
  });

  const csvContent = [headers, ...rows].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const downloadLink = document.createElement('a');
  downloadLink.href = url;
  downloadLink.download = `${activePage}-export.csv`;
  downloadLink.click();
  URL.revokeObjectURL(url);
  showToast('Exported CSV file successfully!');
}

// ============================================================================
// 8. CRUD MODAL FORMS (Create & Edit Record)
// ============================================================================

/**
 * Open modal to add a new record for the current active page
 */
async function openCurrentEntityModal() {
  const config = currentEntityConfig;
  if (!config || !config.fields) return;

  document.getElementById('modal-title').textContent = 'Add ' + config.title;
  document.getElementById('record-id').value = ''; // empty ID means CREATE

  await buildFormFields(config.fields, null);
  document.getElementById('record-modal').classList.remove('hidden');
}

/**
 * Open modal to edit an existing record
 */
async function openEditModal(recordId) {
  const config = currentEntityConfig;
  const item = tableDataCache.find(x => x.id === recordId);
  if (!item) return;

  document.getElementById('modal-title').textContent = 'Edit ' + config.title;
  document.getElementById('record-id').value = recordId;

  await buildFormFields(config.fields, item);
  document.getElementById('record-modal').classList.remove('hidden');
}

/**
 * Build dynamic HTML form fields based on configuration
 */
async function buildFormFields(fields, existingData = null) {
  const container = document.getElementById('record-fields-container');
  container.innerHTML = '';

  for (const field of fields) {
    const value = existingData ? (existingData[field.name] ?? '') : (field.defaultValue ?? '');
    const requiredAttr = field.required ? 'required' : '';

    let inputHtml = '';

    if (field.type === 'select') {
      const optionsHtml = field.options.map(opt => `
        <option value="${opt}" ${String(value) === opt ? 'selected' : ''}>${opt}</option>
      `).join('');
      inputHtml = `<select name="${field.name}" ${requiredAttr}>${optionsHtml}</select>`;

    } else if (field.type === 'textarea') {
      inputHtml = `<textarea name="${field.name}" rows="3" ${requiredAttr} placeholder="${field.placeholder || ''}">${escapeHtml(value)}</textarea>`;

    } else if (field.type === 'dynamic-resources') {
      // Fetch resources from backend to populate select dropdown
      let resources = [];
      try {
        const res = await apiGet('resources');
        resources = res.items || [];
      } catch {}
      const optionsHtml = resources.map(r => `
        <option value="${r.id}" ${value === r.id ? 'selected' : ''}>${escapeHtml(r.name)} (Stock: ${r.quantity} ${escapeHtml(r.unit)})</option>
      `).join('');
      inputHtml = `<select name="${field.name}" ${requiredAttr}>${optionsHtml}</select>`;

    } else if (field.type === 'dynamic-campaigns') {
      let campaigns=[]; try {campaigns=(await apiGet('campaigns')).items||[];} catch {}
      inputHtml='<select name="campaignId"><option value="">No campaign</option>'+campaigns.map(c=>`<option value="${escapeHtml(c.id)}">${escapeHtml(c.title)}</option>`).join('')+'</select>';
    } else if (field.type === 'dynamic-beneficiaries') {
      // Fetch beneficiaries from backend to populate dropdown
      let beneficiaries = [];
      try {
        const res = await apiGet('beneficiaries');
        beneficiaries = res.items || [];
      } catch {}
      const optionsHtml = beneficiaries.map(b => `
        <option value="${b.id}" ${value === b.id ? 'selected' : ''}>${escapeHtml(b.name)} - ${escapeHtml(b.locality || '')}</option>
      `).join('');
      inputHtml = `<select name="${field.name}" ${requiredAttr}>${optionsHtml}</select>`;

    } else {
      inputHtml = `
        <input type="${field.type}" name="${field.name}" value="${escapeHtml(value)}"
               ${field.min ? `min="${field.min}"` : ''}
               placeholder="${field.placeholder || ''}" ${requiredAttr}>
      `;
    }

    const fieldGroup = document.createElement('div');
    fieldGroup.className = 'form-group';
    fieldGroup.innerHTML = `
      <label>${field.label} ${field.required ? '*' : ''}</label>
      ${inputHtml}
    `;
    container.appendChild(fieldGroup);
  }
}

/**
 * Handle submission of the Record Form (Create or Update)
 */
async function handleRecordFormSubmit(event) {
  event.preventDefault();
  const form = event.target;
  const formData = new FormData(form);
  const payload = Object.fromEntries(formData.entries());
  const recordId = payload.id;
  delete payload.id; // remove ID from payload body

  // Convert numbers appropriately
  if (payload.quantity) payload.quantity = Number(payload.quantity);
  if (payload.amount) payload.amount = Number(payload.amount);
  if (payload.minimum) payload.minimum = Number(payload.minimum);

  const endpoint = currentEntityConfig.endpoint;

  try {
    if (recordId) {
      // Update existing record with PUT
      await apiPut(`${endpoint}/${recordId}`, payload);
      showToast('Record updated successfully!');
    } else {
      // Create new record with POST
      await apiPost(endpoint, payload);
      showToast('New record created successfully!');
    }
    closeRecordModal();
    // Reload table
    await loadTableData(currentEntityConfig);
  } catch (err) {
    showToast(err.message, true);
  }
}

/**
 * Delete a record
 */
async function deleteRecord(recordId) {
  if (!confirm('Are you sure you want to delete this record?')) return;
  try {
    await apiDelete(`${currentEntityConfig.endpoint}/${recordId}`);
    showToast('Record deleted.');
    await loadTableData(currentEntityConfig);
  } catch (err) {
    showToast(err.message, true);
  }
}

/**
 * Close Record Modal
 */
function closeRecordModal() {
  document.getElementById('record-modal').classList.add('hidden');
}

// ============================================================================
// 9. DONATION SPECIFIC ACTIONS & RECEIPT GENERATION
// ============================================================================

/**
 * Change status of a donation (Approve, Reject, Received)
 */
async function changeDonationStatus(donationId, newStatus) {
  try {
    await apiPatch(`donations/${donationId}/status`, { status: newStatus });
    showToast(`Donation marked as ${newStatus}.`);
    await loadTableData(currentEntityConfig);
  } catch (err) {
    showToast(err.message, true);
  }
}

/**
 * Cancel a pending donation request (for donors)
 */
async function cancelDonation(donationId) {
  if (!confirm('Are you sure you want to cancel this donation request?')) return;
  try {
    await apiPatch(`donations/${donationId}/cancel`, {});
    showToast('Donation request cancelled.');
    await loadTableData(currentEntityConfig);
  } catch (err) {
    showToast(err.message, true);
  }
}

/**
 * View and print donation receipt
 */
function viewReceipt(donationId) {
  const donation = tableDataCache.find(d => d.id === donationId);
  if (!donation) return;

  const receiptContent = document.getElementById('receipt-content');
  receiptContent.innerHTML = `
    <div style="text-align: center; margin-bottom: 20px;">
      <div class="receipt-title">🤝 Community Connect NGO</div>
      <p class="text-muted">Donation Acknowledgment & Official Receipt</p>
    </div>
    <div class="receipt-row"><strong>Receipt Number:</strong> <span>${escapeHtml(donation.receipt_no || donation.receipt || donation.id)}</span></div>
    <div class="receipt-row"><strong>Donor Name:</strong> <span>${escapeHtml(donation.donor_name || donation.donor || 'Supporter')}</span></div>
    <div class="receipt-row"><strong>Donation Type:</strong> <span>${escapeHtml(donation.type)}</span></div>
    <div class="receipt-row"><strong>Category:</strong> <span>${escapeHtml(donation.category)}</span></div>
    <div class="receipt-row"><strong>Contribution:</strong> <span>${donation.type === 'Money' ? '₹' + Number(donation.amount || 0).toLocaleString('en-IN') : (donation.item || donation.item_name || 'Goods') + ' (' + donation.quantity + ' ' + (donation.unit || 'items') + ')'}</span></div>
    <div class="receipt-row"><strong>Status:</strong> <span>${escapeHtml(donation.status)} ${donation.type === 'Money' ? '· ' + escapeHtml(donation.verification || '') : ''}</span></div>
    <div class="receipt-row"><strong>Date Submitted:</strong> <span>${new Date(donation.createdAt).toLocaleDateString('en-IN')}</span></div>
    <div style="margin-top: 24px; font-size: 12px; color: #555;">
      <p>Thank you for your generous support to Community Connect. Your contribution directly assists local families and community relief operations.</p>
      <br>
      <p><strong>Authorized Signatory:</strong> Community Connect Foundation Staff</p>
    </div>
  `;

  document.getElementById('receipt-modal').classList.remove('hidden');
}

/**
 * Trigger print dialog for the receipt
 */
function printReceiptWindow() {
  window.print();
}

/**
 * Close Receipt Modal
 */
function closeReceiptModal() {
  document.getElementById('receipt-modal').classList.add('hidden');
}

// ============================================================================
// 10. PUBLIC SITE INTERACTIONS (Events & Contact Form)
// ============================================================================

/**
 * Fetch and display active community drives on the public website
 */
async function loadPublicEvents() {
  const container = document.getElementById('public-events-list');
  try {
    const res = await apiGet('events');
    const items = res.items || [];
    if (!items.length) {
      container.innerHTML = '<div class="empty-state">No public events scheduled currently. Check back soon!</div>';
      return;
    }
    container.innerHTML = items.map(e => `
      <div class="feature-card">
        <div class="card-icon">📅</div>
        <h3>${escapeHtml(e.title)}</h3>
        <p><strong>Date:</strong> ${escapeHtml(e.date || e.event_date || 'Upcoming')}</p>
        <p><strong>Location:</strong> ${escapeHtml(e.location || 'Pune Community Center')}</p>
        <p class="text-muted" style="margin: 8px 0;">${escapeHtml(e.description || 'Join us for this community relief activity.')}</p>
        <button class="btn btn-outline btn-sm" onclick="handleEventRegister('${e.id}')">Register Interest →</button>
      </div>
    `).join('');
  } catch {
    container.innerHTML = '<div class="empty-state">Events will appear here once announced by staff.</div>';
  }
}

/**
 * Register interest in an event (Volunteers)
 */
async function handleEventRegister(eventId) {
  if (!currentUser) {
    openAuthModal('register', 'VOLUNTEER');
    showToast('Please create or sign into your volunteer account first.');
    return;
  }
  try {
    await apiPost(`events/${eventId}/register`, {});
    showToast('Thank you! You have been registered for this event.');
  } catch (err) {
    showToast(err.message, true);
  }
}

/**
 * Public Contact Form Submission
 */
async function handlePublicContactSubmit(event) {
  event.preventDefault();
  const form = event.target;
  const payload = {
    name: form.name.value.trim(),
    email: form.email.value.trim(),
    subject: form.subject.value.trim(),
    message: form.message.value.trim()
  };

  try {
    await apiPost('contact', payload);
    form.reset();
    showToast('Thank you! Your message has been sent to our team.');
  } catch (err) {
    showToast(err.message, true);
  }
}

// ============================================================================
// 11. AUTH MODAL CONTROLLERS (Switch between Login / Register)
// ============================================================================

function openAuthModal(mode = 'login', defaultRole = 'DONOR') {
  document.getElementById('auth-modal').classList.remove('hidden');
  switchAuthMode(mode);
  if (mode === 'register' && defaultRole) {
    const roleSelect = document.getElementById('reg-role');
    if (roleSelect) roleSelect.value = defaultRole;
  }
}

function closeAuthModal() {
  document.getElementById('auth-modal').classList.add('hidden');
}

function switchAuthMode(mode) {
  const loginForm = document.getElementById('login-form');
  const registerForm = document.getElementById('register-form');
  const title = document.getElementById('auth-title');

  if (mode === 'register') {
    loginForm.classList.add('hidden');
    registerForm.classList.remove('hidden');
    title.textContent = 'Create an Account';
  } else {
    loginForm.classList.remove('hidden');
    registerForm.classList.add('hidden');
    title.textContent = 'Sign In to Your Account';
  }
}

// Helper to escape HTML characters and prevent XSS injection
function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// ============================================================================
// 12. INITIALIZATION ON PAGE LOAD
// ============================================================================
window.addEventListener('DOMContentLoaded', () => {
  checkAuthSession();
});

async function submitFeedback(event) {
 event.preventDefault(); const form=event.target; const button=form.querySelector('button'); button.disabled=true;
 try { await apiPost('feedback',Object.fromEntries(new FormData(form))); form.reset(); showToast(translateLabel('Thank you for your feedback!')); }
 catch(err){showToast(err.message,true);} finally {button.disabled=false;}
}
const languageLabels = {"Home": ["ಮುಖಪುಟ", "होम"], "About Us": ["ನಮ್ಮ ಬಗ್ಗೆ", "हमारे बारे में"], "Community Events": ["ಸಮುದಾಯ ಕಾರ್ಯಕ್ರಮಗಳು", "सामुदायिक कार्यक्रम"], "Contact": ["ಸಂಪರ್ಕ", "संपर्क"], "Sign In": ["ಲಾಗಿನ್", "साइन इन"], "Get Involved": ["ಭಾಗವಹಿಸಿ", "जुड़ें"], "Feedback": ["ಪ್ರತಿಕ್ರಿಯೆ", "प्रतिक्रिया"], "Share your feedback": ["ನಿಮ್ಮ ಪ್ರತಿಕ್ರಿಯೆ ಹಂಚಿಕೊಳ್ಳಿ", "अपनी प्रतिक्रिया साझा करें"], "Help us improve our community services.": ["ನಮ್ಮ ಸಮುದಾಯ ಸೇವೆಗಳನ್ನು ಸುಧಾರಿಸಲು ಸಹಾಯ ಮಾಡಿ.", "हमारी सामुदायिक सेवाओं को बेहतर बनाने में मदद करें।"], "Full Name": ["ಪೂರ್ಣ ಹೆಸರು", "पूरा नाम"], "Rating": ["ರೇಟಿಂಗ್", "रेटिंग"], "Select rating": ["ರೇಟಿಂಗ್ ಆಯ್ಕೆಮಾಡಿ", "रेटिंग चुनें"], "Submit feedback": ["ಪ್ರತಿಕ್ರಿಯೆ ಸಲ್ಲಿಸಿ", "प्रतिक्रिया भेजें"], "Thank you for your feedback!": ["ನಿಮ್ಮ ಪ್ರತಿಕ್ರಿಯೆಗೆ ಧನ್ಯವಾದಗಳು!", "आपकी प्रतिक्रिया के लिए धन्यवाद!"], "Transparent Giving. Meaningful Relief.": ["ಪಾರದರ್ಶಕ ದೇಣಿಗೆ. ಅರ್ಥಪೂರ್ಣ ನೆರವು.", "पारदर्शी दान। सार्थक सहायता।"], "Donate Resources": ["ಸಂಪನ್ಮೂಲಗಳನ್ನು ದಾನ ಮಾಡಿ", "संसाधन दान करें"], "Become a Volunteer": ["ಸ್ವಯಂಸೇವಕರಾಗಿ", "स्वयंसेवक बनें"], "Staff & Admin Login": ["ಸಿಬ್ಬಂದಿ ಮತ್ತು ನಿರ್ವಾಹಕರ ಲಾಗಿನ್", "कर्मचारी और व्यवस्थापक लॉगिन"], "Dashboard Overview": ["ಡ್ಯಾಶ್‌ಬೋರ್ಡ್ ಅವಲೋಕನ", "डैशबोर्ड अवलोकन"], "Donations": ["ದೇಣಿಗೆಗಳು", "दान"], "Donors": ["ದಾನಿಗಳು", "दाता"], "Resources / Stock": ["ಸಂಪನ್ಮೂಲಗಳು / ದಾಸ್ತಾನು", "संसाधन / स्टॉक"], "Stock Movements": ["ದಾಸ್ತಾನು ಚಲನೆ", "स्टॉक गतिविधियाँ"], "Beneficiaries": ["ಫಲಾನುಭವಿಗಳು", "लाभार्थी"], "Distributions": ["ವಿತರಣೆಗಳು", "वितरण"], "Volunteers": ["ಸ್ವಯಂಸೇವಕರು", "स्वयंसेवक"], "Expenses": ["ವೆಚ್ಚಗಳು", "खर्च"], "Messages": ["ಸಂದೇಶಗಳು", "संदेश"], "Sign Out": ["ಲಾಗ್ ಔಟ್", "साइन आउट"], "← View Public Site": ["← ಸಾರ್ವಜನಿಕ ತಾಣ", "← सार्वजनिक साइट"], "Actions": ["ಕ್ರಮಗಳು", "कार्रवाई"], "Delete": ["ಅಳಿಸಿ", "हटाएँ"], "Edit": ["ಸಂಪಾದಿಸಿ", "संपादित करें"], "Date": ["ದಿನಾಂಕ", "तारीख"], "Visitor ratings and suggestions": ["ಸಂದರ್ಶಕರ ರೇಟಿಂಗ್ ಮತ್ತು ಸಲಹೆಗಳು", "आगंतुकों की रेटिंग और सुझाव"], "Send Message": ["ಸಂದೇಶ ಕಳುಹಿಸಿ", "संदेश भेजें"], "Contact the NGO Support Team": ["ಎನ್‌ಜಿಒ ಸಹಾಯ ತಂಡವನ್ನು ಸಂಪರ್ಕಿಸಿ", "एनजीओ सहायता टीम से संपर्क करें"], "How Community Connect Works": ["ಕಮ್ಯುನಿಟಿ ಕನೆಕ್ಟ್ ಹೇಗೆ ಕಾರ್ಯನಿರ್ವಹಿಸುತ್ತದೆ", "कम्युनिटी कनेक्ट कैसे काम करता है"], "Upcoming Community Drives & Events": ["ಮುಂಬರುವ ಸಮುದಾಯ ಕಾರ್ಯಕ್ರಮಗಳು", "आगामी सामुदायिक कार्यक्रम"], "Email Address": ["ಇಮೇಲ್ ವಿಳಾಸ", "ईमेल पता"], "Password": ["ಗುಪ್ತಪದ", "पासवर्ड"], "Create Account": ["ಖಾತೆ ರಚಿಸಿ", "खाता बनाएँ"], "Cancel": ["ರದ್ದುಮಾಡಿ", "रद्द करें"], "Export CSV": ["CSV ರಫ್ತು ಮಾಡಿ", "CSV निर्यात करें"]};
let selectedLanguage='en';
try { selectedLanguage=localStorage.getItem('ngoLanguage') || 'en'; } catch {}
const originalLabels=new WeakMap();
function translateLabel(value){return languageLabels[value]?.[selectedLanguage==='kn'?0:1] && selectedLanguage!=='en' ? languageLabels[value][selectedLanguage==='kn'?0:1] : value;}
function applyLanguage(){
 document.documentElement.lang=selectedLanguage;
 document.querySelectorAll('.language-picker').forEach(el=>el.value=selectedLanguage);
 const selectors='#public-header a,#public-header button,#public-view h1,#public-view h2,#public-view h3,#public-view p,#public-view label,#public-view button,#fb-rating option,#auth-modal label,#auth-modal button,#auth-modal a,.sidebar-nav button,.sidebar-footer button,#page-title,#page-subtitle,#crud-table-head th,.action-buttons button,.table-toolbar button';
 document.querySelectorAll(selectors).forEach(el=>{for(const node of el.childNodes){if(node.nodeType!==3)continue;const raw=node.nodeValue;const old=originalLabels.get(node);const source=old && raw===old.last ? old.source : raw;const trimmed=source.trim();const translated=translateLabel(trimmed);const next=source.replace(trimmed,translated);originalLabels.set(node,{source,last:next});if(raw!==next)node.nodeValue=next;}});
}
function setLanguage(value){selectedLanguage=['en','kn','hi'].includes(value)?value:'en';try{localStorage.setItem('ngoLanguage',selectedLanguage);}catch{} applyLanguage();}
window.addEventListener('DOMContentLoaded',()=>{setLanguage(selectedLanguage);new MutationObserver(applyLanguage).observe(document.body,{childList:true,subtree:true,characterData:true});});

ENTITY_CONFIGS.donations.fields.push({name:'campaignId',label:'Fundraising campaign (money only)',type:'dynamic-campaigns'});
function toggleTheme(){const dark=document.documentElement.classList.toggle('ngo-dark');try{localStorage.setItem('ngoTheme',dark?'dark':'light');}catch{}}
function renderExtraAnalytics(items){
 const counts={}; const months={};
 for(const d of items){const status=d.status||'Unknown';counts[status]=(counts[status]||0)+1;const month=String(d.createdAt||'').slice(0,7);if(/^\d{4}-\d{2}$/.test(month))months[month]=(months[month]||0)+1;}
 const bars=(obj)=>Object.entries(obj).map(([k,v])=>`<div class="extra-bar"><span>${escapeHtml(k)} (${v})</span><progress max="${Math.max(1,...Object.values(obj))}" value="${v}"></progress></div>`).join('')||'<p>No donations yet.</p>';
 document.getElementById('extra-analytics').innerHTML='<h3>Donation analytics</h3><div class="overview-grid"><div><h4>Monthly donation count</h4>'+bars(Object.fromEntries(Object.entries(months).sort().slice(-12)))+'</div><div><h4>Donation status breakdown</h4>'+bars(counts)+'</div></div>';
}
async function loadCampaigns(){try{const {items}=await apiGet('campaigns');const html=items.map(c=>`<article class="feature-card"><h3>${escapeHtml(c.title)}</h3><p>${escapeHtml(c.description)}</p><p>₹${Number(c.raised).toLocaleString('en-IN')} / ₹${Number(c.goal).toLocaleString('en-IN')}</p><progress max="${Number(c.goal)}" value="${Math.min(c.goal,c.raised)}"></progress><p>${Math.round(c.raised/c.goal*100)}% funded</p></article>`).join('')||'<p>No campaigns yet. Staff can create one in the dashboard.</p>';for(const id of ['campaign-public','campaign-dashboard'])document.getElementById(id).innerHTML=html;}catch(e){document.getElementById('campaign-public').textContent='Unable to load campaigns.';}}
async function trackDonation(id){try{const {item}=await apiGet('donations/'+encodeURIComponent(id));const stages=['Pending','Approved','Received','Completed'];const rank={Pending:0,Approved:1,Scheduled:1,Received:2,Completed:3}[item.status];document.getElementById('tracking-content').innerHTML='<p>Reference: '+escapeHtml(item.id)+'</p><p>Current status: '+escapeHtml(item.status)+'</p><ol class="tracking-list">'+stages.map((s,i)=>`<li>${rank!==undefined&&i<=rank?'✓':'○'} ${s==='Pending'?'Submitted':s}</li>`).join('')+'</ol>';document.getElementById('tracking-dialog').showModal();}catch(e){showToast(e.message,true);}}
window.addEventListener('DOMContentLoaded',()=>{try{document.documentElement.classList.toggle('ngo-dark',localStorage.getItem('ngoTheme')==='dark');}catch{} loadCampaigns();document.getElementById('campaign-form').addEventListener('submit',async e=>{e.preventDefault();try{await apiPost('campaigns',Object.fromEntries(new FormData(e.target)));e.target.reset();loadCampaigns();showToast('Campaign created');}catch(err){showToast(err.message,true);}});const faq=[['How can I donate?','Create a donor account, open Donations, and add a donation request.'],['How can I support a campaign?','Sign in as a donor, create a Money donation and select a fundraising campaign.'],['How do I track my donation?','Open Donations and click Track next to your donation.'],['How can I volunteer?','Create an account and choose Volunteer.'],['How do I contact the NGO?','Use the Contact form on the public website.']];for(const [q,a] of faq){const b=document.createElement('button');b.className='btn btn-outline btn-sm';b.textContent=q;b.onclick=()=>document.getElementById('chat-answer').textContent=a;document.getElementById('chat-questions').append(b);}});
