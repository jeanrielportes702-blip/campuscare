const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { getPool } = require('../config/database');
const { authenticateToken, authorizeRoles, JWT_SECRET } = require('../middleware/authMiddleware');

const router = express.Router();

// Helper to validate Institutional ID prefixes and format (e.g., STU-242939, FAC-242939, MNT-242939, ADM-242939)
function validateInstitutionalId(role, institutionalId) {
  const id = institutionalId.trim().toUpperCase();
  if (role === 'student') {
    return /^STU-\d+$/.test(id);
  } else if (role === 'faculty') {
    return /^FAC-\d+$/.test(id);
  } else if (role === 'maintenance') {
    return /^MNT-\d+$/.test(id);
  } else if (role === 'admin') {
    return /^ADM-\d+$/.test(id);
  }
  return false;
}

// POST /api/register
router.post('/register', async (req, res) => {
  try {
    const { institutional_id, full_name, email, password, role, department } = req.body;

    if (!institutional_id || !full_name || !email || !password || !role) {
      return res.status(400).json({ error: 'Security code ID, full name, email, password, and role are all required.' });
    }
    if (!['student', 'faculty', 'maintenance', 'admin'].includes(role)) {
      return res.status(400).json({ error: 'Invalid role selected.' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    }

    if (!validateInstitutionalId(role, institutional_id)) {
      const formatHints = {
        student: 'Student security code must be in format STU-XXXXXX (e.g., STU-242939)',
        faculty: 'Faculty security code must be in format FAC-XXXXXX (e.g., FAC-242939)',
        maintenance: 'Maintenance security code must be in format MNT-XXXXXX (e.g., MNT-242939)',
        admin: 'Administrator security code must be in format ADM-XXXXXX (e.g., ADM-242939)'
      };
      return res.status(400).json({ error: `Invalid security code format for ${role}. ${formatHints[role]}` });
    }

    const cleanId = institutional_id.trim().toUpperCase();
    const cleanEmail = email.trim().toLowerCase();
    const safeDept = department && department.trim() ? department.trim() : 'College of Science';

    const pool = getPool();
    const [existing] = await pool.query(
      'SELECT id FROM users WHERE institutional_id = ? OR email = ?',
      [cleanId, cleanEmail]
    );

    if (existing.length > 0) {
      return res.status(409).json({ error: 'An account with this Security Code ID or email already exists.' });
    }

    const password_hash = await bcrypt.hash(password, 10);

    const [result] = await pool.query(
      'INSERT INTO users (institutional_id, full_name, email, password_hash, role, department) VALUES (?, ?, ?, ?, ?, ?)',
      [cleanId, full_name.trim(), cleanEmail, password_hash, role, safeDept]
    );

    const payload = {
      id: result.insertId,
      institutional_id: cleanId,
      full_name: full_name.trim(),
      email: cleanEmail,
      role,
      department: safeDept
    };

    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '8h' });
    res.status(201).json({ message: 'Account registered successfully.', token, user: payload });
  } catch (err) {
    console.error('Registration error:', err);
    res.status(500).json({ error: 'Unable to complete registration at this time.' });
  }
});

// POST /api/login
router.post('/login', async (req, res) => {
  try {
    const { login_identifier, password, role } = req.body;
    if (!login_identifier || !password) {
      return res.status(400).json({ error: 'Security code ID or email and password are required.' });
    }

    const identifier = login_identifier.trim();
    const pool = getPool();

    const [rows] = await pool.query(
      'SELECT * FROM users WHERE (UPPER(institutional_id) = UPPER(?) OR LOWER(email) = LOWER(?))',
      [identifier, identifier]
    );
    const user = rows[0];

    if (!user) {
      return res.status(401).json({ error: 'No account found with that Security Code ID or email. Check Create Account if you have not registered it yet.' });
    }

    const validRoles = ['student', 'faculty', 'maintenance', 'admin'];
    const dbRole = String(user.role || '').trim().toLowerCase();
    const idUpper = String(user.institutional_id || '').trim().toUpperCase();
    const inferredRole = idUpper.startsWith('FAC-')
      ? 'faculty'
      : idUpper.startsWith('ADM-')
      ? 'admin'
      : idUpper.startsWith('MNT-')
      ? 'maintenance'
      : 'student';

    const requestedRole = role && validRoles.includes(String(role).trim().toLowerCase())
      ? String(role).trim().toLowerCase()
      : null;

    const resolvedRole = validRoles.includes(dbRole)
      ? dbRole
      : (requestedRole || inferredRole);

    if (!validRoles.includes(dbRole)) {
      await pool.query('UPDATE users SET role = ? WHERE id = ?', [resolvedRole, user.id]);
    } else if (requestedRole && dbRole !== requestedRole) {
      return res.status(401).json({
        error: `Account ${user.institutional_id} is registered as "${dbRole}", not "${requestedRole}". Switch Select Role to "${dbRole}".`
      });
    }

    if (!(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ error: 'Incorrect password for this account.' });
    }

    const payload = {
      id: user.id,
      institutional_id: user.institutional_id,
      full_name: user.full_name,
      email: user.email,
      role: resolvedRole,
      department: user.department
    };

    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '8h' });
    res.json({ message: 'Login successful', token, user: payload });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Authentication service unavailable.' });
  }
});

// GET /api/personnel — List Maintenance Technicians
router.get('/personnel', authenticateToken, async (req, res) => {
  try {
    const [rows] = await getPool().query(
      'SELECT id, institutional_id, full_name, department, email FROM users WHERE role = "maintenance"'
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch maintenance personnel.' });
  }
});

// POST /api/personnel — Admin Adds New Maintenance Personnel
router.post('/personnel', authenticateToken, authorizeRoles('admin'), async (req, res) => {
  try {
    const { institutional_id, full_name, email, department, password } = req.body;
    if (!institutional_id || !full_name || !email || !password) {
      return res.status(400).json({ error: 'Maintenance Security Code ID, full name, email, and temporary password are required.' });
    }

    const cleanId = institutional_id.trim().toUpperCase();
    if (!/^MNT-\d+$/.test(cleanId)) {
      return res.status(400).json({ error: 'Maintenance Security Code ID must start with "MNT-" followed by numbers (e.g., MNT-242939).' });
    }

    const password_hash = await bcrypt.hash(password, 10);
    const safeDept = department && department.trim() ? department.trim() : 'General Maintenance';
    const cleanEmail = email.trim().toLowerCase();

    const pool = getPool();
    const [existing] = await pool.query('SELECT id FROM users WHERE institutional_id = ? OR email = ?', [cleanId, cleanEmail]);
    if (existing.length > 0) {
      return res.status(409).json({ error: 'A technician with this Security Code ID or email already exists.' });
    }

    const [result] = await pool.query(
      'INSERT INTO users (institutional_id, full_name, email, password_hash, role, department) VALUES (?, ?, ?, ?, "maintenance", ?)',
      [cleanId, full_name.trim(), cleanEmail, password_hash, safeDept]
    );

    res.status(201).json({
      message: 'Maintenance personnel added successfully.',
      personnel: { id: result.insertId, institutional_id: cleanId, full_name: full_name.trim(), department: safeDept, email: cleanEmail }
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to add maintenance personnel.' });
  }
});

// DELETE /api/personnel/:id — Admin Deletes Maintenance Personnel
router.delete('/personnel/:id', authenticateToken, authorizeRoles('admin'), async (req, res) => {
  try {
    const techId = Number(req.params.id);
    const pool = getPool();

    const [rows] = await pool.query('SELECT id FROM users WHERE id = ? AND role = "maintenance"', [techId]);
    if (!rows.length) return res.status(404).json({ error: 'Maintenance personnel not found.' });

    await pool.query('UPDATE facility_requests SET assigned_to = NULL WHERE assigned_to = ?', [techId]);
    await pool.query('DELETE FROM users WHERE id = ?', [techId]);

    res.json({ message: 'Maintenance personnel removed successfully.' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete maintenance personnel.' });
  }
});

module.exports = router;
