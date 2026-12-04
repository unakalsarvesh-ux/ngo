// ============================================================================
// server.js - NGO Donation and Resource Management System
// Backend Server built with Node.js and MySQL
// ============================================================================
// This server handles:
// 1. User Authentication (Login, Register, Session Cookies)
// 2. Full CRUD APIs for Donors, Donations, Resources, Beneficiaries,
//    Distributions, Volunteers, Community Events, and Expenses.
// 3. Stock management and receipt generation.
// 4. Serving static HTML, CSS, and vanilla JavaScript frontend files.
// ============================================================================

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { URL } = require('node:url');

// Load environment variables from .env file if available
const ENV_FILE = path.join(__dirname, '.env');
if (fs.existsSync(ENV_FILE)) {
  const envContent = fs.readFileSync(ENV_FILE, 'utf8');
  for (const line of envContent.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (match && !Object.hasOwn(process.env, match[1])) {
      process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
    }
  }
}

// Database helper module
const { initDatabase, getDatabase, readJsonData, writeJsonData } = require('./db.js');

const ROOT_DIR = __dirname;
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';

// ============================================================================
// HELPER FUNCTIONS (Easy to understand and explain in viva/exam)
// ============================================================================

/**
 * Generate a unique readable ID with a given prefix, e.g., 'DON-A1B2C3'
 */
function generateId(prefix) {
  const randomHex = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${prefix}-${randomHex}`;
}

/**
 * Hash password securely using standard scrypt algorithm
 */
function hashPassword(plainText, salt) {
  return crypto.scryptSync(plainText, salt, 64).toString('hex');
}

/**
 * Return user object without sensitive fields (password hash, salt, token)
 */
function sanitizeUser(userObj) {
  if (!userObj) return null;
  const { passwordHash, salt, token, ...safeUser } = userObj;
  return safeUser;
}

/**
 * Send JSON HTTP Response
 */
function sendJsonResponse(res, statusCode, data) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store'
  });
  res.end(JSON.stringify(data));
}

/**
 * Send Error HTTP Response
 */
function sendErrorResponse(res, statusCode, message) {
  sendJsonResponse(res, statusCode, { error: message });
}

/**
 * Set HTTP-Only Session Cookie
 */
function setSessionCookie(res, token, req, maxAgeSeconds = 604800) {
  const isSecure = process.env.COOKIE_SECURE === 'true' ||
                   process.env.NODE_ENV === 'production' ||
                   req.headers['x-forwarded-proto'] === 'https';
  res.setHeader(
    'Set-Cookie',
    `session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAgeSeconds}${isSecure ? '; Secure' : ''}`
  );
}

/**
 * Parse incoming JSON request body
 */
async function parseRequestBody(req) {
  let rawBody = '';
  for await (const chunk of req) {
    rawBody += chunk;
  }
  if (rawBody.length > 1e6) {
    throw new Error('Request payload too large (max 1MB allowed)');
  }
  return rawBody ? JSON.parse(rawBody) : {};
}

/**
 * Extract session token from request cookie header
 */
function getSessionTokenFromCookie(req) {
  const cookieHeader = req.headers.cookie;
  if (!cookieHeader) return null;
  const cookies = cookieHeader.split(';').map(part => part.trim());
  for (const cookieItem of cookies) {
    const [key, value] = cookieItem.split('=');
    if (key === 'session') {
      return decodeURIComponent(value);
    }
  }
  return null;
}

/**
 * Find authenticated user by session token
 */
function getAuthenticatedUser(req, dataStore) {
  const token = getSessionTokenFromCookie(req);
  if (!token) return null;
  return dataStore.users.find(u => u.token === token) || null;
}

/**
 * Check if the user has one of the allowed roles
 */
function hasRole(user, allowedRoles) {
  return Boolean(user && allowedRoles.includes(user.role));
}

// ============================================================================
// MAIN HTTP REQUEST ROUTER
// ============================================================================

const server = http.createServer(async (req, res) => {
  // Security headers for student best practices
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');

  const requestUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = requestUrl.pathname;
  const method = req.method;

  try {
    // Read current data store
    const data = readJsonData();
    const currentUser = getAuthenticatedUser(req, data);

    // ------------------------------------------------------------------------
    // API ROUTE HANDLING
    // ------------------------------------------------------------------------
    if (pathname.startsWith('/api/')) {

      // --- Health Check ---
      if (pathname === '/api/health' && method === 'GET') {
        const dbState = getDatabase();
        return sendJsonResponse(res, 200, {
          ok: true,
          storage: dbState.isMySQL ? 'MySQL Database' : 'Persistent Storage (JSON)',
          mysqlConnected: dbState.isMySQL,
          demo: data.users.length === 0
        });
      }

      // --- Authentication: Register ---
      if (pathname === '/api/auth/register' && method === 'POST') {
        const body = await parseRequestBody(req);
        if (!body.name || !/^\S+@\S+\.\S+$/.test(body.email) || !body.password || body.password.length < 8) {
          return sendErrorResponse(res, 400, 'Please provide name, valid email, and password of at least 8 characters');
        }

        const emailLower = body.email.toLowerCase();
        if (data.users.some(u => u.email === emailLower)) {
          return sendErrorResponse(res, 400, 'Email address is already registered');
        }

        const role = body.role === 'VOLUNTEER' ? 'VOLUNTEER' : 'DONOR';
        const salt = crypto.randomBytes(16).toString('hex');
        const newUser = {
          id: generateId('USR'),
          name: body.name.trim(),
          email: emailLower,
          role: role,
          salt: salt,
          passwordHash: hashPassword(body.password, salt),
          createdAt: new Date().toISOString()
        };

        // Create linked profile
        if (role === 'DONOR') {
          data.donors.push({
            id: generateId('DON'),
            userId: newUser.id,
            name: newUser.name,
            email: newUser.email,
            phone: body.phone || '',
            address: body.address || '',
            status: 'Active',
            createdAt: newUser.createdAt
          });
        } else if (role === 'VOLUNTEER') {
          data.volunteers.push({
            id: generateId('VOL'),
            userId: newUser.id,
            name: newUser.name,
            email: newUser.email,
            phone: body.phone || '',
            skills: body.skills || '',
            availability: body.availability || 'Flexible',
            status: 'Pending',
            createdAt: newUser.createdAt
          });
        }

        const sessionToken = crypto.randomBytes(32).toString('hex');
        newUser.token = sessionToken;
        data.users.push(newUser);
        writeJsonData(data);

        setSessionCookie(res, sessionToken, req);
        return sendJsonResponse(res, 201, { user: sanitizeUser(newUser) });
      }

      // --- Authentication: Login ---
      if (pathname === '/api/auth/login' && method === 'POST') {
        const body = await parseRequestBody(req);
        const emailLower = String(body.email || '').toLowerCase();
        const user = data.users.find(u => u.email === emailLower);

        if (!user || hashPassword(body.password || '', user.salt) !== user.passwordHash) {
          return sendErrorResponse(res, 401, 'Email or password is incorrect');
        }

        const sessionToken = crypto.randomBytes(32).toString('hex');
        user.token = sessionToken;
        writeJsonData(data);

        setSessionCookie(res, sessionToken, req);
        return sendJsonResponse(res, 200, { user: sanitizeUser(user) });
      }

      // --- Authentication: Logout ---
      if (pathname === '/api/auth/logout' && method === 'POST') {
        if (currentUser) {
          currentUser.token = null;
          writeJsonData(data);
        }
        res.setHeader('Set-Cookie', 'session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');
        return sendJsonResponse(res, 200, { ok: true, message: 'Logged out successfully' });
      }

      // --- Authentication: Get Current User Profile ---
      if (pathname === '/api/auth/me' && method === 'GET') {
        return sendJsonResponse(res, 200, { user: sanitizeUser(currentUser) });
      }

      // --- Public Contact Message Submission ---
      if (pathname === '/api/contact' && method === 'POST') {
        const body = await parseRequestBody(req);
        if (!body.name || !body.email || !body.message) {
          return sendErrorResponse(res, 400, 'Name, email, and message are required');
        }
        const messageRecord = {
          id: generateId('MSG'),
          name: body.name.trim(),
          email: body.email.trim(),
          subject: body.subject || 'General Inquiry',
          message: body.message.trim(),
          status: 'New',
          createdAt: new Date().toISOString()
        };
        data.messages.unshift(messageRecord);
        writeJsonData(data);
        return sendJsonResponse(res, 201, { ok: true, item: messageRecord });
      }

      if (pathname === '/api/feedback' && method === 'POST') {
        const body = await parseRequestBody(req);
        const name = typeof body.name === 'string' ? body.name.trim() : '';
        const comment = typeof body.comment === 'string' ? body.comment.trim() : '';
        const rating = Number(body.rating);
        if (!name || name.length > 100 || !comment || comment.length > 2000 || !Number.isInteger(rating) || rating < 1 || rating > 5) return sendErrorResponse(res, 400, 'Invalid feedback');
        const latest = readJsonData();
        const item = {id: generateId('FDB'), name, comment, rating, createdAt: new Date().toISOString()};
        latest.feedback.unshift(item);
        writeJsonData(latest);
        return sendJsonResponse(res, 201, {ok:true});
      }
      // --- Public Events View (Active events only) ---
      if (pathname === '/api/events' && method === 'GET' && !currentUser) {
        const activeEvents = data.events.filter(e => e.status === 'Active');
        return sendJsonResponse(res, 200, { items: activeEvents, total: activeEvents.length });
      }

      // Campaign totals are calculated from received monetary donations only.
      if (pathname === '/api/campaigns' && method === 'GET') {
        return sendJsonResponse(res, 200, {items: data.campaigns.map(c => ({...c, raised: data.donations.filter(d => d.campaignId === c.id && d.type === 'Money' && ['Received','Completed'].includes(d.status)).reduce((sum,d)=>sum+Number(d.amount||0),0)}))});
      }
      if (pathname === '/api/campaigns' && method === 'POST') {
        if (!hasRole(currentUser, ['ADMIN','STAFF'])) return sendErrorResponse(res,403,'Staff access required');
        const body=await parseRequestBody(req);
        const title=typeof body.title==='string'?body.title.trim():'';
        const description=typeof body.description==='string'?body.description.trim():'';
        const goal=Number(body.goal);
        if (!title || title.length>100 || description.length>1000 || !Number.isFinite(goal) || goal<=0) return sendErrorResponse(res,400,'Invalid campaign details');
        const latest=readJsonData();
        const item={id:generateId('CMP'),title,description,goal};
        latest.campaigns.push(item); writeJsonData(latest);
        return sendJsonResponse(res,201,{item});
      }
      // All remaining API endpoints require authentication
      if (!currentUser) {
        return sendErrorResponse(res, 401, 'Please sign in to access this resource');
      }

      const isStaffOrAdmin = hasRole(currentUser, ['ADMIN', 'STAFF']);

      // --- Dashboard Summary Metrics ---
      if (pathname === '/api/dashboard/summary' && method === 'GET') {
        if (!isStaffOrAdmin) {
          return sendErrorResponse(res, 403, 'Staff or Admin access required');
        }

        const totalMoney = data.donations
          .filter(d => d.type === 'Money' && (d.verification === 'Verified' || d.status === 'Received'))
          .reduce((sum, d) => sum + Number(d.amount || 0), 0);

        const totalStockUnits = data.resources.reduce((sum, r) => sum + Number(r.quantity || 0), 0);
        const lowStockCount = data.resources.filter(r => Number(r.quantity) <= Number(r.minimum_stock || r.minimum || 0)).length;

        const summary = {
          donors: data.donors.length,
          donations: data.donations.length,
          money: totalMoney,
          pending: data.donations.filter(d => d.status === 'Pending').length,
          resources: totalStockUnits,
          lowStock: lowStockCount,
          beneficiaries: data.beneficiaries.length,
          distributions: data.distributions.length,
          volunteers: data.volunteers.filter(v => v.status === 'Active').length,
          events: data.events.filter(e => e.status === 'Active').length
        };
        return sendJsonResponse(res, 200, summary);
      }

      // ======================================================================
      // GENERAL CRUD RESOURCE ROUTING
      // Maps URL paths to collections: /api/donors, /api/donations, etc.
      // ======================================================================
      const resourceMatch = pathname.match(/^\/api\/(donors|donations|resources|inventory|beneficiaries|distributions|volunteers|events|expenses|messages|feedback)(?:\/([^/]+)(?:\/(status|cancel|register))?)?$/);

      if (resourceMatch) {
        const [, resourceName, recordId, action] = resourceMatch;

        // Key mapping for local data array
        const keyMap = {
          donors: 'donors',
          donations: 'donations',
          resources: 'resources',
          inventory: 'movements',
          beneficiaries: 'beneficiaries',
          distributions: 'distributions',
          volunteers: 'volunteers',
          events: 'events',
          expenses: 'expenses',
          messages: 'messages', feedback: 'feedback'
        };

        const collectionKey = keyMap[resourceName];
        if (!collectionKey || !data[collectionKey]) {
          data[collectionKey] = [];
        }

        // Restrict private entities to Staff/Admin
        const staffOnlyEntities = ['beneficiaries', 'distributions', 'expenses', 'messages', 'inventory', 'feedback'];
        if (staffOnlyEntities.includes(resourceName) && !isStaffOrAdmin) {
          return sendErrorResponse(res, 403, 'Staff access required for this record');
        }

        // --------------------------------------------------------------------
        // 1. GET (Read all or single item)
        // --------------------------------------------------------------------
        if (method === 'GET') {
          // Single record lookup by ID
          if (recordId) {
            const item = data[collectionKey].find(x => x.id === recordId);
            if (!item) {
              return sendErrorResponse(res, 404, 'Record not found');
            }
            // If donor, ensure they only view their own donation
            if (!isStaffOrAdmin && resourceName === 'donations') {
              const myDonor = data.donors.find(d => d.userId === currentUser.id);
              if (item.donorId !== myDonor?.id) {
                return sendErrorResponse(res, 404, 'Record not found');
              }
            }
            return sendJsonResponse(res, 200, { item });
          }

          // List records with search & filter
          let list = [...data[collectionKey]];

          // Role-based filtering for donors & volunteers
          if (!isStaffOrAdmin && resourceName === 'donations') {
            const myDonor = data.donors.find(d => d.userId === currentUser.id);
            list = list.filter(d => d.donorId === myDonor?.id);
          }
          if (!isStaffOrAdmin && resourceName === 'volunteers') {
            list = list.filter(v => v.userId === currentUser.id);
          }

          // Search query filter (?q=...)
          const searchQuery = (requestUrl.searchParams.get('q') || '').toLowerCase();
          if (searchQuery) {
            list = list.filter(x => JSON.stringify(x).toLowerCase().includes(searchQuery));
          }

          return sendJsonResponse(res, 200, { items: list, total: list.length });
        }

        // --------------------------------------------------------------------
        // 2. POST (Create new record)
        // --------------------------------------------------------------------
        if (method === 'POST') {
          const body = await parseRequestBody(req);

          // --- Create Donation ---
          if (resourceName === 'donations') {
            if (!body.category || !body.type) {
              return sendErrorResponse(res, 400, 'Donation category and type are required');
            }

            let donor = null;
            if (isStaffOrAdmin && body.donorId) {
              donor = data.donors.find(d => d.id === body.donorId);
            } else {
              donor = data.donors.find(d => d.userId === currentUser.id);
            }

            if (!donor) {
              // Create auto donor profile if missing
              donor = {
                id: generateId('DON'),
                userId: currentUser.id,
                name: currentUser.name,
                email: currentUser.email,
                phone: currentUser.phone || '',
                address: '',
                status: 'Active',
                createdAt: new Date().toISOString()
              };
              data.donors.push(donor);
            }

            const isMoney = body.type === 'Money';
            if (isMoney && (!(Number(body.amount) > 0))) {
              return sendErrorResponse(res, 400, 'Please enter a valid positive donation amount');
            }

            if (body.campaignId && (!isMoney || !data.campaigns.some(c=>c.id===body.campaignId))) return sendErrorResponse(res,400,'Select a valid campaign for a money donation');
            const newDonation = {
              campaignId: body.campaignId || null,
              id: generateId('DON'),
              donorId: donor.id,
              donor: donor.name,
              donor_name: donor.name,
              type: body.type,
              category: body.category,
              item: body.item || body.item_name || '',
              quantity: Number(body.quantity) || 0,
              unit: body.unit || (isMoney ? 'INR' : 'items'),
              amount: isMoney ? Number(body.amount) : null,
              condition: body.condition || 'Good',
              condition_status: body.condition || 'Good',
              collection: body.collection || 'Drop off',
              preferredDate: body.preferredDate || '',
              description: body.description || '',
              status: 'Pending',
              verification: 'Pending',
              receipt: generateId('RCP'),
              receipt_no: generateId('RCP'),
              createdAt: new Date().toISOString()
            };

            data.donations.unshift(newDonation);
            writeJsonData(data);
            return sendJsonResponse(res, 201, { item: newDonation });
          }

          // --- Create Resource (Inventory Item) ---
          if (resourceName === 'resources') {
            if (!isStaffOrAdmin) return sendErrorResponse(res, 403, 'Staff access required');
            if (!body.name || !(Number(body.quantity) >= 0)) {
              return sendErrorResponse(res, 400, 'Resource name and non-negative quantity are required');
            }

            const newResource = {
              id: generateId('RES'),
              name: body.name.trim(),
              category: body.category || 'General',
              quantity: Number(body.quantity) || 0,
              unit: body.unit || 'items',
              minimum: Number(body.minimum || body.minimum_stock || 0),
              minimum_stock: Number(body.minimum || body.minimum_stock || 0),
              location: body.location || 'Main Store',
              condition: body.condition || 'Good',
              condition_status: body.condition || 'Good',
              createdAt: new Date().toISOString()
            };

            data.resources.unshift(newResource);
            // Record opening stock movement
            if (newResource.quantity > 0) {
              data.movements.unshift({
                id: generateId('MOV'),
                resourceId: newResource.id,
                resource: newResource.name,
                type: 'Incoming',
                quantity: newResource.quantity,
                reference: 'Initial opening stock',
                createdAt: new Date().toISOString()
              });
            }

            writeJsonData(data);
            return sendJsonResponse(res, 201, { item: newResource });
          }

          // --- Stock Inventory Movement ---
          if (resourceName === 'inventory') {
            if (!isStaffOrAdmin) return sendErrorResponse(res, 403, 'Staff access required');
            const qty = Number(body.quantity);
            const resource = data.resources.find(r => r.id === body.resourceId);

            if (!resource || !Number.isInteger(qty) || qty <= 0) {
              return sendErrorResponse(res, 400, 'Select a valid resource and positive whole quantity');
            }

            if (body.type === 'Outgoing' && qty > resource.quantity) {
              return sendErrorResponse(res, 400, 'Movement exceeds currently available stock');
            }

            if (body.type === 'Incoming') resource.quantity += qty;
            else if (body.type === 'Outgoing') resource.quantity -= qty;
            else if (body.type === 'Adjustment') resource.quantity = qty;

            const movement = {
              id: generateId('MOV'),
              resourceId: resource.id,
              resource: resource.name,
              type: body.type,
              quantity: qty,
              reference: body.reference || 'Manual stock update',
              createdAt: new Date().toISOString()
            };

            data.movements.unshift(movement);
            writeJsonData(data);
            return sendJsonResponse(res, 201, { item: movement });
          }

          // --- Create Distribution ---
          if (resourceName === 'distributions') {
            if (!isStaffOrAdmin) return sendErrorResponse(res, 403, 'Staff access required');
            const qty = Number(body.quantity);
            const resource = data.resources.find(r => r.id === body.resourceId);
            const beneficiary = data.beneficiaries.find(b => b.id === body.beneficiaryId);

            if (!resource || !beneficiary || !Number.isInteger(qty) || qty < 1) {
              return sendErrorResponse(res, 400, 'Please choose a beneficiary, resource, and valid quantity');
            }

            if (resource.quantity < qty) {
              return sendErrorResponse(res, 400, 'Requested distribution exceeds currently available stock');
            }

            // Deduct stock from warehouse
            resource.quantity -= qty;

            const newDistribution = {
              id: generateId('DST'),
              beneficiaryId: beneficiary.id,
              beneficiary: beneficiary.name,
              beneficiary_name: beneficiary.name,
              resourceId: resource.id,
              resource: resource.name,
              resource_name: resource.name,
              quantity: qty,
              unit: resource.unit,
              date: body.date || new Date().toISOString().slice(0, 10),
              distribution_date: body.date || new Date().toISOString().slice(0, 10),
              event: body.event || body.event_name || 'Direct Relief',
              event_name: body.event || body.event_name || 'Direct Relief',
              staff: currentUser.name,
              staff_name: currentUser.name,
              status: 'Completed',
              createdAt: new Date().toISOString()
            };

            // Log outgoing inventory movement
            data.movements.unshift({
              id: generateId('MOV'),
              resourceId: resource.id,
              resource: resource.name,
              type: 'Outgoing',
              quantity: qty,
              reference: `Distribution to ${beneficiary.name}`,
              createdAt: new Date().toISOString()
            });

            data.distributions.unshift(newDistribution);
            writeJsonData(data);
            return sendJsonResponse(res, 201, { item: newDistribution });
          }

          // --- Volunteer Register for Event ---
          if (resourceName === 'events' && action === 'register') {
            const eventItem = data.events.find(e => e.id === recordId && e.status === 'Active');
            if (!eventItem) return sendErrorResponse(res, 404, 'Active event not found');

            eventItem.registrations = eventItem.registrations || [];
            if (eventItem.registrations.some(r => r.userId === currentUser.id)) {
              return sendErrorResponse(res, 400, 'You are already registered for this event');
            }

            eventItem.registrations.push({
              userId: currentUser.id,
              name: currentUser.name,
              at: new Date().toISOString()
            });

            writeJsonData(data);
            return sendJsonResponse(res, 201, { ok: true, message: 'Successfully registered for event' });
          }

          // --- Generic Create for Beneficiaries, Events, Expenses, Volunteers ---
          if (!isStaffOrAdmin && resourceName !== 'volunteers') {
            return sendErrorResponse(res, 403, 'Staff access required');
          }

          const prefixMap = {
            beneficiaries: 'BEN',
            volunteers: 'VOL',
            events: 'EVT',
            expenses: 'EXP',
            donors: 'DON'
          };

          const prefix = prefixMap[resourceName] || 'REC';
          const newRecord = {
            id: generateId(prefix),
            ...body,
            createdAt: new Date().toISOString()
          };

          if (resourceName === 'expenses' && !(Number(newRecord.amount) > 0)) {
            return sendErrorResponse(res, 400, 'Please enter a positive expense amount');
          }
          if (resourceName === 'beneficiaries' && !newRecord.name) {
            return sendErrorResponse(res, 400, 'Beneficiary name is required');
          }

          data[collectionKey].unshift(newRecord);
          writeJsonData(data);
          return sendJsonResponse(res, 201, { item: newRecord });
        }

        // --------------------------------------------------------------------
        // 3. PUT / PATCH (Update record)
        // --------------------------------------------------------------------
        if (method === 'PUT' || method === 'PATCH') {
          if (!recordId) return sendErrorResponse(res, 400, 'Record ID is required for update');
          const body = await parseRequestBody(req);
          const item = data[collectionKey].find(x => x.id === recordId);

          if (!item) return sendErrorResponse(res, 404, 'Record not found');

          // --- Status Update / Cancel on Donations ---
          if (resourceName === 'donations' && (action === 'status' || action === 'cancel')) {
            if (action === 'cancel') {
              const myDonor = data.donors.find(d => d.userId === currentUser.id);
              if (item.donorId !== myDonor?.id) {
                return sendErrorResponse(res, 403, 'You can only cancel your own donation requests');
              }
              if (item.status !== 'Pending') {
                return sendErrorResponse(res, 400, 'Only pending donations can be cancelled');
              }
              item.status = 'Cancelled';
            } else {
              if (!isStaffOrAdmin) return sendErrorResponse(res, 403, 'Staff access required');
              const newStatus = body.status;
              const validStatuses = ['Pending', 'Approved', 'Rejected', 'Scheduled', 'Received', 'Completed', 'Cancelled'];
              if (!validStatuses.includes(newStatus)) {
                return sendErrorResponse(res, 400, 'Invalid donation status');
              }

              // When marked 'Received' for physical items, add to warehouse inventory
              if (newStatus === 'Received' && item.type !== 'Money') {
                const itemName = item.item || item.item_name || 'Donated Goods';
                let resource = data.resources.find(r => r.name.toLowerCase() === itemName.toLowerCase());
                if (!resource) {
                  resource = {
                    id: generateId('RES'),
                    name: itemName,
                    category: item.category || 'General',
                    quantity: 0,
                    unit: item.unit || 'items',
                    minimum: 5,
                    location: 'Main Store',
                    condition: item.condition || 'Good',
                    createdAt: new Date().toISOString()
                  };
                  data.resources.push(resource);
                }
                const addQty = Number(item.quantity) || 1;
                resource.quantity += addQty;

                data.movements.unshift({
                  id: generateId('MOV'),
                  resourceId: resource.id,
                  resource: resource.name,
                  type: 'Incoming',
                  quantity: addQty,
                  reference: `Donation received: ${item.id}`,
                  createdAt: new Date().toISOString()
                });
                item.receivedAt = new Date().toISOString();
              }

              if (newStatus === 'Received' && item.type === 'Money') {
                item.verification = 'Verified';
                item.receivedAt = new Date().toISOString();
              }

              item.status = newStatus;
            }

            writeJsonData(data);
            return sendJsonResponse(res, 200, { item });
          }

          // Generic update
          if (!isStaffOrAdmin) return sendErrorResponse(res, 403, 'Staff access required');
          Object.assign(item, body, { id: item.id });
          writeJsonData(data);
          return sendJsonResponse(res, 200, { item });
        }

        // --------------------------------------------------------------------
        // 4. DELETE (Delete record)
        // --------------------------------------------------------------------
        if (method === 'DELETE') {
          if (!isStaffOrAdmin) return sendErrorResponse(res, 403, 'Staff access required');
          if (!recordId) return sendErrorResponse(res, 400, 'Record ID is required for delete');

          const index = data[collectionKey].findIndex(x => x.id === recordId);
          if (index === -1) return sendErrorResponse(res, 404, 'Record not found');

          const deletedItem = data[collectionKey].splice(index, 1)[0];
          writeJsonData(data);
          return sendJsonResponse(res, 200, { ok: true, deleted: deletedItem });
        }

        return sendErrorResponse(res, 405, `Method ${method} not allowed on this resource`);
      }

      return sendErrorResponse(res, 404, 'API endpoint not found');
    }

    // ------------------------------------------------------------------------
    // STATIC FILE SERVING (HTML, CSS, JS)
    // ------------------------------------------------------------------------
    let requestedFile = pathname === '/' ? 'index.html' : pathname.slice(1);
    let resolvedFilePath = path.resolve(ROOT_DIR, 'public', requestedFile);

    // Prevent directory traversal attacks
    if (!resolvedFilePath.startsWith(path.join(ROOT_DIR, 'public') + path.sep)) {
      return sendErrorResponse(res, 403, 'Forbidden access path');
    }

    if (!fs.existsSync(resolvedFilePath) || fs.statSync(resolvedFilePath).isDirectory()) {
      return sendErrorResponse(res, 404, 'File not found');
    }

    const mimeTypes = {
      '.html': 'text/html',
      '.css': 'text/css',
      '.js': 'text/javascript',
      '.json': 'application/json',
      '.svg': 'image/svg+xml',
      '.png': 'image/png',
      '.ico': 'image/x-icon'
    };

    const ext = path.extname(resolvedFilePath).toLowerCase();
    const contentType = mimeTypes[ext] || 'application/octet-stream';

    res.writeHead(200, { 'Content-Type': contentType });
    fs.createReadStream(resolvedFilePath).pipe(res);

  } catch (error) {
    console.error(`[Server Error] ${method} ${pathname}:`, error);
    if (!res.headersSent) {
      sendErrorResponse(res, 500, error.message || 'Internal server error');
    } else {
      res.destroy();
    }
  }
});

server.on('error', err => {
  console.error(`Failed to start server on ${HOST}:${PORT}: ${err.message}`);
  process.exit(1);
});

initDatabase().then(() => {
  server.listen(PORT, HOST, () => {
    console.log(`========================================================================`);
    console.log(`NGO Donation and Resource Management System running at:`);
    console.log(`  Local URL:   http://localhost:${PORT}`);
    console.log(`  Listening:   http://${HOST}:${PORT}`);
    console.log(`========================================================================`);
  });
}).catch(err => {
  console.error(`Database initialization error: ${err.message}`);
  server.listen(PORT, HOST, () => {
    console.log(`Server started in fallback mode on http://${HOST}:${PORT}`);
  });
});
