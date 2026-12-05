// js/apiClient.js — Communicates with the Central Backend Hub REST API

const ApiClient = {
  baseUrl: '/api',
  token: sessionStorage.getItem('campuscare_token') || null,

  setToken(token) {
    this.token = token;
    if (token) {
      sessionStorage.setItem('campuscare_token', token);
    } else {
      sessionStorage.removeItem('campuscare_token');
    }
  },

  authHeaders(isJson = true) {
    const headers = {};
    if (isJson) headers['Content-Type'] = 'application/json';
    if (this.token) headers['Authorization'] = `Bearer ${this.token}`;
    return headers;
  },

  async checkHealth() {
    const res = await fetch(`${this.baseUrl}/health`);
    return res.json();
  },

  async login(loginIdentifier, password, role) {
    const res = await fetch(`${this.baseUrl}/login`, {
      method: 'POST',
      headers: this.authHeaders(true),
      body: JSON.stringify({ login_identifier: loginIdentifier, password, role })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Authentication failed');
    this.setToken(data.token);
    return data;
  },

  async register(payload) {
    const res = await fetch(`${this.baseUrl}/register`, {
      method: 'POST',
      headers: this.authHeaders(true),
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Registration failed');
    this.setToken(data.token);
    return data;
  },

  async getPersonnel() {
    const res = await fetch(`${this.baseUrl}/personnel`, {
      headers: this.authHeaders(false)
    });
    return res.ok ? res.json() : [];
  },

  async addPersonnel(payload) {
    const res = await fetch(`${this.baseUrl}/personnel`, {
      method: 'POST',
      headers: this.authHeaders(true),
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to add personnel');
    return data;
  },

  async deletePersonnel(techId) {
    const res = await fetch(`${this.baseUrl}/personnel/${techId}`, {
      method: 'DELETE',
      headers: this.authHeaders(false)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to delete personnel');
    return data;
  },

  async getRequests() {
    const res = await fetch(`${this.baseUrl}/requests`, {
      headers: this.authHeaders(false)
    });
    if (!res.ok) throw new Error('Session expired or unauthorized.');
    return res.json();
  },

  async getRequestHistory(requestId) {
    const res = await fetch(`${this.baseUrl}/requests/${requestId}/history`, {
      headers: this.authHeaders(false)
    });
    return res.ok ? res.json() : [];
  },

  async createRequest(formData) {
    const res = await fetch(`${this.baseUrl}/requests`, {
      method: 'POST',
      headers: this.authHeaders(false),
      body: formData
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to submit facility request.');
    return data;
  },

  async updateRequest(requestId, payload) {
    const res = await fetch(`${this.baseUrl}/requests/${requestId}/status`, {
      method: 'PATCH',
      headers: this.authHeaders(true),
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update request.');
    return data;
  }
};
