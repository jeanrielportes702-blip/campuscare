const express = require('express');
const { getPool } = require('../config/database');
const { authenticateToken, authorizeRoles } = require('../middleware/authMiddleware');
const { upload } = require('../middleware/uploadMiddleware');
const { sendStatusNotification } = require('../services/emailService');

const router = express.Router();

const ALLOWED_STATUSES = ['Submitted', 'Under Review', 'Assigned', 'In Progress', 'Resolved'];
const ALLOWED_CATEGORIES = ['Plumbing', 'Electrical', 'Cleanliness', 'Air Conditioning', 'Furniture', 'Equipment', 'Other'];
const ALLOWED_PRIORITIES = ['Low', 'Medium', 'Urgent'];

// GET /api/requests — List Permitted Facility Requests
router.get('/', authenticateToken, async (req, res) => {
  try {
    const { role, id } = req.user;
    const pool = getPool();

    let query = `
      SELECT
        fr.*,
        s.full_name AS student_name,
        s.institutional_id AS requester_id,
        CASE
          WHEN s.role IS NOT NULL AND TRIM(s.role) != '' THEN LOWER(TRIM(s.role))
          WHEN UPPER(TRIM(s.institutional_id)) LIKE 'FAC-%' THEN 'faculty'
          WHEN UPPER(TRIM(s.institutional_id)) LIKE 'ADM-%' THEN 'admin'
          WHEN UPPER(TRIM(s.institutional_id)) LIKE 'MNT-%' THEN 'maintenance'
          ELSE 'student'
        END AS requester_role,
        COALESCE(m.full_name, 'Unassigned') AS assigned_name
      FROM facility_requests fr
      JOIN users s ON fr.student_id = s.id
      LEFT JOIN users m ON fr.assigned_to = m.id
    `;
    const params = [];

    if (role === 'maintenance') {
      query += ' WHERE fr.assigned_to = ?';
      params.push(id);
    }
    query += ' ORDER BY fr.id DESC';

    const [rows] = await pool.query(query, params);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: 'Failed to retrieve facility requests.' });
  }
});

// GET /api/requests/:id/history — View Status Audit Log & Remarks
router.get('/:id/history', authenticateToken, async (req, res) => {
  try {
    const reqId = Number(req.params.id);
    const pool = getPool();

    const [rows] = await pool.query(
      `SELECT sh.*, u.full_name AS changed_by_name
       FROM status_history sh
       JOIN users u ON sh.changed_by = u.id
       WHERE sh.request_id = ?
       ORDER BY sh.changed_at DESC`,
      [reqId]
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: 'Failed to load audit trail.' });
  }
});

// POST /api/requests — Create New Facility Request
router.post('/', authenticateToken, (req, res, next) => {
  const userRole = String(req.user && req.user.role ? req.user.role : '').trim().toLowerCase();
  const instId = String(req.user && req.user.institutional_id ? req.user.institutional_id : '').trim().toUpperCase();
  if (userRole === 'student' || userRole === 'faculty' || instId.startsWith('FAC-') || instId.startsWith('STU-')) {
    return next();
  }
  return res.status(403).json({ error: 'Access denied: insufficient role permissions.' });
}, upload.single('photo'), async (req, res) => {
  try {
    const { building, room, specific_spot, category, priority, description } = req.body;

    if (!building || !room || !category || !description) {
      return res.status(400).json({ error: 'Building, room, category, and description are required.' });
    }
    if (!ALLOWED_CATEGORIES.includes(category)) {
      return res.status(400).json({ error: 'Invalid issue category.' });
    }

    const safePriority = ALLOWED_PRIORITIES.includes(priority) ? priority : 'Medium';
    const photoPath = req.file ? `/uploads/${req.file.filename}` : null;
    const pool = getPool();

    const [result] = await pool.query(
      `INSERT INTO facility_requests
       (student_id, building, room, specific_spot, category, priority, description, photo_path, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Submitted')`,
      [req.user.id, building.trim(), room.trim(), specific_spot || null, category, safePriority, description.trim(), photoPath]
    );

    await pool.query(
      `INSERT INTO status_history (request_id, changed_by, old_status, new_status, remarks)
       VALUES (?, ?, NULL, 'Submitted', ?)`,
      [result.insertId, req.user.id, `Facility request submitted by ${String(req.user.role || (String(req.user.institutional_id || '').toUpperCase().startsWith('FAC-') ? 'faculty' : 'student')).toLowerCase()}`]
    );

    res.status(201).json({
      message: 'Facility request submitted.',
      request: { id: result.insertId, building, room, category, priority: safePriority, description, status: 'Submitted' }
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Unable to save facility request.' });
  }
});

// PATCH /api/requests/:id/status — Update Status, Assign Tech & Add Remarks / Update Message
router.patch('/:id/status', authenticateToken, authorizeRoles('maintenance', 'admin'), async (req, res) => {
  try {
    const reqId = Number(req.params.id);
    const { status, assigned_to, remarks } = req.body;

    if (status && !ALLOWED_STATUSES.includes(status)) {
      return res.status(400).json({ error: 'Invalid status value.' });
    }

    const pool = getPool();
    const [rows] = await pool.query('SELECT * FROM facility_requests WHERE id = ?', [reqId]);
    if (!rows.length) return res.status(404).json({ error: 'Facility request not found.' });
    const current = rows[0];

    const nextAssigned = (assigned_to !== undefined && req.user.role === 'admin')
      ? (assigned_to ? Number(assigned_to) : null)
      : current.assigned_to;

    const nextStatus = status || (nextAssigned && current.status === 'Submitted' ? 'Assigned' : current.status);
    const updateRemarks = remarks && remarks.trim() ? remarks.trim() : `Status set to ${nextStatus}`;

    await pool.query(
      'UPDATE facility_requests SET status = ?, assigned_to = ? WHERE id = ?',
      [nextStatus, nextAssigned, reqId]
    );

    await pool.query(
      'INSERT INTO status_history (request_id, changed_by, old_status, new_status, remarks) VALUES (?, ?, ?, ?, ?)',
      [reqId, req.user.id, current.status, nextStatus, updateRemarks]
    );

    const [studentRows] = await pool.query('SELECT email FROM users WHERE id = ?', [current.student_id]);
    const studentEmail = studentRows.length ? studentRows[0].email : 'student@gmail.com';
    const [assignedRows] = await pool.query('SELECT full_name FROM users WHERE id = ?', [nextAssigned]);
    const assignedName = assignedRows.length ? assignedRows[0].full_name : 'Unassigned';

    const notification = await sendStatusNotification({
      toEmail: studentEmail,
      requestId: reqId,
      building: current.building,
      room: current.room,
      newStatus: nextStatus,
      assignedName,
      remarks: updateRemarks
    });

    res.json({ message: 'Request updated successfully.', id: reqId, status: nextStatus, assigned_to: nextAssigned, notification });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update facility request.' });
  }
});

module.exports = router;
