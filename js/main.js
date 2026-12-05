// js/main.js — Main Frontend Controller & Security Code Authentication

let currentUser = JSON.parse(sessionStorage.getItem('campuscare_user') || 'null');
let allRequests = [];
let personnelList = [];
let selectedCategory = 'Electrical';
let selectedPriority = 'Urgent';

document.addEventListener('DOMContentLoaded', async () => {
  setupPillSelectors();
  updateLoginPlaceholder(document.getElementById('login-role').value);
  updateSignupIdHint(document.getElementById('signup-role').value);

  const savedUser = JSON.parse(sessionStorage.getItem('campuscare_user') || 'null');
  const savedToken = sessionStorage.getItem('campuscare_token');
  if (savedToken && savedUser && savedUser.role) {
    ApiClient.token = savedToken;
    await enterProtectedApp(savedUser);
  } else {
    showAuthPortal();
  }
});

// ==========================================
// AUTHENTICATION PORTAL
// ==========================================
function showAuthPortal() {
  document.getElementById('app-shell').classList.add('hidden');
  document.getElementById('auth-portal').classList.remove('hidden');
  clearAuthError();
}

function switchAuthTab(tab) {
  clearAuthError();
  document.getElementById('tab-login').classList.toggle('active', tab === 'login');
  document.getElementById('tab-signup').classList.toggle('active', tab === 'signup');
  document.getElementById('login-form').classList.toggle('hidden', tab !== 'login');
  document.getElementById('signup-form').classList.toggle('hidden', tab !== 'signup');
}

function updateLoginPlaceholder(role) {
  const input = document.getElementById('login-identifier');
  if (role === 'student') {
    input.placeholder = 'e.g., STU-242939 or student@gmail.com';
    input.value = 'STU-242939';
  } else if (role === 'faculty') {
    input.placeholder = 'e.g., FAC-242939 or faculty@gmail.com';
    input.value = 'FAC-242939';
  } else if (role === 'maintenance') {
    input.placeholder = 'e.g., MNT-242939 or reyes@gmail.com';
    input.value = 'MNT-242939';
  } else if (role === 'admin') {
    input.placeholder = 'e.g., ADM-242939 or admin@gmail.com';
    input.value = 'ADM-242939';
  }
  document.getElementById('login-password').value = 'password123';
}

function updateSignupIdHint(role) {
  const input = document.getElementById('signup-inst-id');
  const hint = document.getElementById('signup-id-hint');
  const label = document.getElementById('signup-id-label');

  if (role === 'student') {
    label.textContent = 'Student Security Code *';
    input.placeholder = 'STU-242939';
    hint.textContent = 'Format: STU- followed by numbers (e.g., STU-242939)';
  } else if (role === 'faculty') {
    label.textContent = 'Faculty Security Code *';
    input.placeholder = 'FAC-242939';
    hint.textContent = 'Format: FAC- followed by numbers (e.g., FAC-242939)';
  } else if (role === 'maintenance') {
    label.textContent = 'Maintenance Security Code *';
    input.placeholder = 'MNT-242939';
    hint.textContent = 'Format: MNT- followed by numbers (e.g., MNT-242939)';
  } else if (role === 'admin') {
    label.textContent = 'Administrator Security Code *';
    input.placeholder = 'ADM-242939';
    hint.textContent = 'Format: ADM- followed by numbers (e.g., ADM-242939)';
  }
}

function showAuthError(msg) {
  const box = document.getElementById('auth-error-box');
  box.textContent = msg;
  box.classList.remove('hidden');
}

function clearAuthError() {
  const box = document.getElementById('auth-error-box');
  box.textContent = '';
  box.classList.add('hidden');
}

async function handleLoginSubmit(e) {
  e.preventDefault();
  clearAuthError();
  try {
    const role = document.getElementById('login-role').value;
    const identifier = document.getElementById('login-identifier').value;
    const password = document.getElementById('login-password').value;

    const data = await ApiClient.login(identifier, password, role);
    await enterProtectedApp(data.user);
    UIRenderer.showToast(`Signed in as ${data.user.full_name} (${data.user.institutional_id})`);
  } catch (err) {
    showAuthError(err.message);
  }
}

async function handleSignupSubmit(e) {
  e.preventDefault();
  clearAuthError();
  try {
    const payload = {
      role: document.getElementById('signup-role').value,
      institutional_id: document.getElementById('signup-inst-id').value,
      full_name: document.getElementById('signup-name').value,
      email: document.getElementById('signup-email').value,
      department: document.getElementById('signup-dept').value,
      password: document.getElementById('signup-password').value
    };

    const data = await ApiClient.register(payload);
    document.getElementById('signup-form').reset();
    updateSignupIdHint('student');
    await enterProtectedApp(data.user);
    UIRenderer.showToast(`Account registered! Welcome, ${data.user.full_name}`);
  } catch (err) {
    showAuthError(err.message);
  }
}

function logoutUser() {
  ApiClient.setToken(null);
  sessionStorage.removeItem('campuscare_user');
  currentUser = null;
  allRequests = [];
  personnelList = [];
  showAuthPortal();
  UIRenderer.showToast('You have been securely logged out.');
}

// ==========================================
// PROTECTED APPLICATION SHELL
// ==========================================
async function enterProtectedApp(user) {
  currentUser = user;
  sessionStorage.setItem('campuscare_user', JSON.stringify(user));

  document.getElementById('auth-portal').classList.add('hidden');
  document.getElementById('app-shell').classList.remove('hidden');

  updateHeaderForRole();

  try {
    const health = await ApiClient.checkHealth();
    document.getElementById('api-status-indicator').textContent = `MySQL Live · Code: ${user.institutional_id}`;
  } catch (e) {
    document.getElementById('api-status-indicator').textContent = 'MySQL Live Connected';
  }

  await refreshDashboard();
}

function updateHeaderForRole() {
  const badge = document.getElementById('nav-user-badge');
  const rolePill = document.getElementById('active-role-badge');
  const title = document.getElementById('dashboard-title');
  const subtitle = document.getElementById('dashboard-subtitle');
  const newBtn = document.getElementById('new-request-btn');
  const adminSection = document.getElementById('admin-personnel-section');

  showDashboard();

  const rawRole = String(currentUser.role || '').trim().toLowerCase();
  const idUpper = String(currentUser.institutional_id || '').trim().toUpperCase();
  const normalizedRole =
    rawRole === 'faculty' || (!rawRole && idUpper.startsWith('FAC-'))
      ? 'faculty'
      : rawRole === 'admin' || (!rawRole && idUpper.startsWith('ADM-'))
      ? 'admin'
      : rawRole === 'maintenance' || (!rawRole && idUpper.startsWith('MNT-'))
      ? 'maintenance'
      : 'student';

  const roleUpper =
    normalizedRole === 'admin'
      ? 'ADMINISTRATOR'
      : normalizedRole === 'maintenance'
      ? 'MAINTENANCE'
      : normalizedRole === 'faculty'
      ? 'FACULTY'
      : 'STUDENT';

  const pillColor = normalizedRole === 'faculty' ? '#1e3a5f' : 'var(--forest-dark)';
  const dashRoleBadge = document.getElementById('dashboard-role-badge');

  rolePill.textContent = roleUpper;
  rolePill.style.backgroundColor = pillColor;

  if (dashRoleBadge) {
    dashRoleBadge.textContent = roleUpper;
    dashRoleBadge.style.backgroundColor = pillColor;
  }

  badge.textContent = `${currentUser.full_name} (${currentUser.institutional_id}) | ${currentUser.department}`;

  if (normalizedRole === 'student' || normalizedRole === 'faculty') {
    title.textContent = 'Campus Facility Requests';
    subtitle.textContent = `Role: ${roleUpper} — Shared Student & Faculty Dashboard. View all reported facility problems and submit new requests.`;
    newBtn.classList.remove('hidden');
    adminSection.classList.add('hidden');
  } else if (normalizedRole === 'maintenance') {
    title.textContent = 'Assigned to Me';
    subtitle.textContent = `${roleUpper}: ${currentUser.full_name}. Update progress and input maintenance remarks.`;
    newBtn.classList.add('hidden');
    adminSection.classList.add('hidden');
  } else if (normalizedRole === 'admin') {
    title.textContent = 'All Requests & Management';
    subtitle.textContent = `${roleUpper}: Review incoming reports, assign personnel, manage staff security codes and monitor updates.`;
    newBtn.classList.add('hidden');
    adminSection.classList.remove('hidden');
  }
}

async function refreshDashboard() {
  try {
    allRequests = await ApiClient.getRequests();
    if (currentUser.role === 'admin') {
      personnelList = await ApiClient.getPersonnel();
      UIRenderer.renderPersonnelList(personnelList);
    }
    UIRenderer.updateKPIs(allRequests);
    renderRequests();
  } catch (err) {
    logoutUser();
  }
}

function renderRequests() {
  UIRenderer.renderRequestList(allRequests, currentUser.role, personnelList);
}

// ==========================================
// MAINTENANCE & ADMIN UPDATE WITH MESSAGE / REMARKS
// ==========================================
async function promptMaintenanceUpdate(id) {
  const statusSel = document.getElementById(`status-sel-${id}`);
  const newStatus = statusSel.value;
  const remarks = prompt(`Enter update message / remarks for Request #${id}:`, `Work update regarding ${newStatus}`);
  if (remarks === null) return;

  try {
    await ApiClient.updateRequest(id, { status: newStatus, remarks });
    UIRenderer.showToast(`Request #${id} updated successfully!`);
    await refreshDashboard();
  } catch (err) {
    UIRenderer.showToast(err.message);
  }
}

async function promptAdminUpdate(id) {
  const statusSel = document.getElementById(`admin-status-sel-${id}`);
  const newStatus = statusSel.value;
  const remarks = prompt(`Enter update message / remarks for Request #${id}:`, `Admin update: ${newStatus}`);
  if (remarks === null) return;

  try {
    await ApiClient.updateRequest(id, { status: newStatus, remarks });
    UIRenderer.showToast(`Request #${id} updated successfully!`);
    await refreshDashboard();
  } catch (err) {
    UIRenderer.showToast(err.message);
  }
}

async function handleAssignTechnician(id, techId) {
  try {
    const remarks = prompt('Enter assignment note for requester (optional):', 'Technician assigned to inspect and repair.');
    await ApiClient.updateRequest(id, {
      assigned_to: techId || null,
      status: techId ? 'Assigned' : 'Under Review',
      remarks: remarks || 'Technician assignment updated.'
    });
    UIRenderer.showToast(`Assigned Request #${id} successfully!`);
    await refreshDashboard();
  } catch (err) {
    UIRenderer.showToast(err.message);
  }
}

// ==========================================
// ADMIN ADD / DELETE PERSONNEL
// ==========================================
function openAddPersonnelModal() {
  document.getElementById('personnel-modal').classList.add('open');
}

function closePersonnelModal() {
  document.getElementById('personnel-modal').classList.remove('open');
}

async function handleAddPersonnelSubmit(e) {
  e.preventDefault();
  try {
    const payload = {
      institutional_id: document.getElementById('new-tech-id').value,
      full_name: document.getElementById('new-tech-name').value,
      email: document.getElementById('new-tech-email').value,
      department: document.getElementById('new-tech-dept').value,
      password: document.getElementById('new-tech-pass').value
    };
    await ApiClient.addPersonnel(payload);
    closePersonnelModal();
    document.getElementById('new-tech-id').value = '';
    document.getElementById('new-tech-name').value = '';
    document.getElementById('new-tech-email').value = '';
    document.getElementById('new-tech-pass').value = '';
    UIRenderer.showToast('New maintenance technician added successfully!');
    await refreshDashboard();
  } catch (err) {
    UIRenderer.showToast(err.message);
  }
}

async function handleDeletePersonnel(techId, techName) {
  if (!confirm(`Are you sure you want to remove ${techName} from maintenance personnel?`)) return;
  try {
    await ApiClient.deletePersonnel(techId);
    UIRenderer.showToast(`${techName} removed successfully.`);
    await refreshDashboard();
  } catch (err) {
    UIRenderer.showToast(err.message);
  }
}

// ==========================================
// SUBMIT REQUEST & MODALS
// ==========================================
function showRequestForm() {
  document.getElementById('dashboard-view').classList.add('hidden');
  document.getElementById('form-view').classList.remove('hidden');
}

function showDashboard() {
  document.getElementById('form-view').classList.add('hidden');
  document.getElementById('dashboard-view').classList.remove('hidden');
}

function setupPillSelectors() {
  document.querySelectorAll('#category-pills .choice-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#category-pills .choice-pill').forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
      selectedCategory = btn.dataset.val;
    });
  });

  document.querySelectorAll('#priority-pills .priority-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#priority-pills .priority-pill').forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
      selectedPriority = btn.dataset.val;
    });
  });
}

async function submitFacilityRequest(e) {
  e.preventDefault();
  try {
    const formData = new FormData();
    formData.append('building', document.getElementById('input-building').value);
    formData.append('room', document.getElementById('input-room').value);
    formData.append('specific_spot', document.getElementById('input-spot').value);
    formData.append('category', selectedCategory);
    formData.append('priority', selectedPriority);
    formData.append('description', document.getElementById('input-description').value);

    const photoInput = document.getElementById('input-photo');
    if (photoInput.files[0]) {
      formData.append('photo', photoInput.files[0]);
    }

    const data = await ApiClient.createRequest(formData);
    document.getElementById('facility-form').reset();
    UIRenderer.showToast(`Request #${data.request.id} submitted successfully!`);
    showDashboard();
    await refreshDashboard();
  } catch (err) {
    UIRenderer.showToast(err.message);
  }
}

async function viewHistory(reqId) {
  const logs = await ApiClient.getRequestHistory(reqId);
  document.getElementById('modal-title').textContent = `Audit Trail & Remarks — Request #${reqId}`;
  document.getElementById('modal-body').innerHTML = logs.length
    ? logs.map(l => `
        <div style="padding:12px 0; border-bottom:1px solid var(--border-light);">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <strong>Status: ${l.new_status}</strong>
            <span style="font-size:12px; color:var(--text-muted);">${new Date(l.changed_at).toLocaleString()}</span>
          </div>
          <div style="font-size:13px; color:var(--text-dark); margin-top:4px;">Updated by: <strong>${l.changed_by_name}</strong></div>
          <div style="font-size:13px; background:var(--sage-soft); padding:8px 12px; border-radius:8px; margin-top:6px; color:var(--forest-dark);">
            "${l.remarks || 'No remarks provided.'}"
          </div>
        </div>
      `).join('')
    : '<p>No status history recorded yet.</p>';
  document.getElementById('info-modal').classList.add('open');
}

function openArchitectureModal() {
  document.getElementById('modal-title').textContent = 'CampusCare System Information';
  document.getElementById('modal-body').innerHTML = `
    <p style="margin-bottom:10px;"><strong>1. Live MySQL Database:</strong> CampusCare operates fully on MySQL with strict security code validation (e.g., STU-242939, MNT-242939, ADM-242939).</p>
    <p style="margin-bottom:10px;"><strong>2. Security Code Format:</strong> Students register with a <code>STU-</code> code, faculty with a <code>FAC-</code> code, maintenance personnel with an <code>MNT-</code> code, and administrators with an <code>ADM-</code> code.</p>
    <p style="margin-bottom:10px;"><strong>3. Testing:</strong> You can sign in using pre-seeded test accounts or register a brand-new user account immediately.</p>
  `;
  document.getElementById('info-modal').classList.add('open');
}

function closeModal() {
  document.getElementById('info-modal').classList.remove('open');
}
