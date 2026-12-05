// js/uiRenderer.js — Renders KPI Cards, Request Lists, Personnel Cards and Modals

const UIRenderer = {
  formatShortDate(isoStr) {
    if (!isoStr) return 'Oct 18';
    const d = new Date(isoStr);
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  },

  updateKPIs(requests) {
    document.getElementById('kpi-total').textContent = requests.length;
    document.getElementById('kpi-pending').textContent = requests.filter(
      r => r.status === 'Submitted' || r.status === 'Under Review'
    ).length;
    document.getElementById('kpi-assigned').textContent = requests.filter(
      r => r.status === 'Assigned'
    ).length;
    document.getElementById('kpi-progress').textContent = requests.filter(
      r => r.status === 'In Progress'
    ).length;
    document.getElementById('kpi-completed').textContent = requests.filter(
      r => r.status === 'Resolved'
    ).length;
  },

  renderPersonnelList(personnelList) {
    const container = document.getElementById('personnel-cards-container');
    if (!container) return;

    if (!personnelList.length) {
      container.innerHTML = `<div style="font-size:13px; color:var(--text-muted); grid-column:1/-1;">No maintenance personnel registered yet.</div>`;
      return;
    }

    container.innerHTML = personnelList.map(p => `
      <div class="personnel-card">
        <div>
          <div style="font-size:14px; font-weight:700; color:var(--text-dark);">${p.full_name} <span style="font-size:11px; color:var(--forest-dark);">(${p.institutional_id})</span></div>
          <div style="font-size:12px; color:var(--text-muted);">${p.department || 'Maintenance'} · ${p.email}</div>
        </div>
        <button class="btn-danger-outline" onclick="handleDeletePersonnel(${p.id}, '${p.full_name}')">Delete</button>
      </div>
    `).join('');
  },

  renderRequestList(requests, currentRole, personnelList) {
    const container = document.getElementById('requests-list');
    const query = document.getElementById('search-input').value.toLowerCase();
    const statusFilter = document.getElementById('status-filter').value;

    const filtered = requests.filter(r => {
      const matchesStatus = statusFilter === 'ALL' || r.status === statusFilter;
      const matchesQuery =
        r.building.toLowerCase().includes(query) ||
        r.room.toLowerCase().includes(query) ||
        r.category.toLowerCase().includes(query) ||
        r.description.toLowerCase().includes(query) ||
        (r.requester_id && r.requester_id.toLowerCase().includes(query)) ||
        (r.student_name && r.student_name.toLowerCase().includes(query)) ||
        (r.requester_role && r.requester_role.toLowerCase().includes(query)) ||
        String(r.id).includes(query);
      return matchesStatus && matchesQuery;
    });

    if (!filtered.length) {
      container.innerHTML = `<div style="padding:36px; text-align:center; color:var(--text-muted);">No facility requests assigned or recorded under this account yet.</div>`;
      return;
    }

    container.innerHTML = filtered.map(req => {
      const statusClass = 'status-' + req.status.replace(/\s+/g, '');
      const displayLabel = req.status === 'Resolved' ? 'Completed' : req.status;

      let actionControls = `<button class="btn-link" onclick="viewHistory(${req.id})">View Audit & Remarks</button>`;

      if (currentRole === 'maintenance') {
        actionControls = `
          <select class="control-select" id="status-sel-${req.id}">
            <option value="Assigned" ${req.status === 'Assigned' ? 'selected' : ''}>Assigned</option>
            <option value="In Progress" ${req.status === 'In Progress' ? 'selected' : ''}>In Progress</option>
            <option value="Resolved" ${req.status === 'Resolved' ? 'selected' : ''}>Resolved (Completed)</option>
          </select>
          <button class="update-input-btn" onclick="promptMaintenanceUpdate(${req.id})">Update Status & Message</button>
          <button class="btn-link" onclick="viewHistory(${req.id})">View History</button>
        `;
      } else if (currentRole === 'admin') {
        const options = personnelList.map(p =>
          `<option value="${p.id}" ${req.assigned_to === p.id ? 'selected' : ''}>Assign: ${p.full_name} (${p.institutional_id})</option>`
        ).join('');

        actionControls = `
          <select class="control-select" onchange="handleAssignTechnician(${req.id}, this.value)">
            <option value="">-- Assign Technician --</option>
            ${options}
          </select>
          <select class="control-select" id="admin-status-sel-${req.id}">
            <option value="Submitted" ${req.status === 'Submitted' ? 'selected' : ''}>Submitted</option>
            <option value="Under Review" ${req.status === 'Under Review' ? 'selected' : ''}>Under Review</option>
            <option value="Assigned" ${req.status === 'Assigned' ? 'selected' : ''}>Assigned</option>
            <option value="In Progress" ${req.status === 'In Progress' ? 'selected' : ''}>In Progress</option>
            <option value="Resolved" ${req.status === 'Resolved' ? 'selected' : ''}>Resolved</option>
          </select>
          <button class="update-input-btn" onclick="promptAdminUpdate(${req.id})">Update Status & Message</button>
          <button class="btn-link" onclick="viewHistory(${req.id})">View History</button>
        `;
      }

      return `
        <div class="request-row">
          <div>
            <div class="req-id">#${req.id} · <span style="color:var(--forest-dark); text-transform:capitalize;">${req.requester_role || (String(req.requester_id || '').toUpperCase().startsWith('FAC-') ? 'Faculty' : String(req.requester_id || '').toUpperCase().startsWith('ADM-') ? 'Admin' : String(req.requester_id || '').toUpperCase().startsWith('MNT-') ? 'Maintenance' : 'Student')}</span></div>
            <div style="font-size:13px; font-weight:700; color:var(--text-dark); margin-bottom:2px;">${req.student_name || 'Unknown'}</div>
            <div style="font-size:12px; font-weight:600; color:var(--forest-mid); margin-bottom:6px;">${req.requester_id || 'Unknown ID'}</div>
            <div style="font-size:11px; color:var(--text-muted);">Assigned: <strong style="color:var(--text-dark);">${req.assigned_name || 'Unassigned'}</strong></div>
          </div>
          <div>
            <div class="req-title">
              ${req.category} — ${req.building}, ${req.room}
              <span class="priority-badge priority-${req.priority}">${req.priority}</span>
            </div>
            <div class="req-desc">
              ${req.description} · ${this.formatShortDate(req.created_at)}
              ${req.photo_path ? `<a href="${req.photo_path}" target="_blank" style="margin-left:8px; color:var(--forest-dark); font-weight:600;">[View Photo]</a>` : ''}
            </div>
            <div class="status-pill ${statusClass}">${displayLabel}</div>
          </div>
          <div class="row-controls">
            ${actionControls}
          </div>
        </div>
      `;
    }).join('');
  },

  showToast(msg) {
    const toast = document.getElementById('toast');
    toast.textContent = msg;
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 3200);
  }
};
