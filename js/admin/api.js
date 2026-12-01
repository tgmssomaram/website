// api.js — Global API helper (window.AdminAPI)
// Plain script, no import/export. Loaded first.

window.AdminAPI = {
  escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function(ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  },

  async get(path, params) {
    params = params || {};
    var url = new URL(path, window.location.origin);
    Object.entries(params).forEach(function(entry) {
      url.searchParams.set(entry[0], entry[1]);
    });
    var r = await fetch(url.toString(), { credentials: 'include' });
    if (r.status === 401) {
      window.AdminAuth && window.AdminAuth.showLoginScreen();
      return null;
    }
    return r.json();
  },

  async post(path, body) {
    var r = await fetch(path, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    return r.json();
  },

  async put(path, body) {
    var r = await fetch(path, {
      method: 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    return r.json();
  },

  async del(path, body) {
    var opts = {
      method: 'DELETE',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' }
    };
    if (body !== undefined) opts.body = JSON.stringify(body);
    var r = await fetch(path, opts);
    return r.json();
  },

  // The server takes JPG, PNG or WebP up to 3 MB. Anything else becomes a smaller JPG.
  async prepareImage(file) {
    var maxBytes = 3 * 1024 * 1024;
    var allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (allowed.includes(file.type) && file.size <= maxBytes) return file;
    var bitmap;
    try {
      bitmap = await createImageBitmap(file);
    } catch (err) {
      throw new Error('Please choose a JPG, PNG or WebP photo');
    }
    var scale = Math.min(1, 2048 / Math.max(bitmap.width, bitmap.height));
    var canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    for (var quality of [0.85, 0.7, 0.5]) {
      var blob = await new Promise(function(done) { canvas.toBlob(done, 'image/jpeg', quality); });
      if (blob && blob.size <= maxBytes) return blob;
    }
    throw new Error('This photo is too large. Please choose a smaller one.');
  },

  async uploadImage(file, folder) {
    folder = folder || 'general';
    if (file && file.size <= 10 * 1024 * 1024) file = await this.prepareImage(file);
    return new Promise(function(resolve, reject) {
      if (!file) return reject(new Error('No file selected'));
      if (file.size > 10 * 1024 * 1024) {
        return reject(new Error('File size exceeds 10MB limit'));
      }
      var reader = new FileReader();
      reader.onload = async function() {
        try {
          var res = await window.AdminAPI.post('/api/admin/upload', {
            data: reader.result,
            folder: folder
          });
          if (!res || !res.success) throw new Error((res && res.error) || 'Upload failed');
          resolve(res);
        } catch (err) {
          reject(err);
        }
      };
      reader.onerror = function(err) { reject(err); };
      reader.readAsDataURL(file);
    });
  },

  showToast(message, type) {
    type = type || 'info';
    var container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      container.className = 'toast-container';
      document.body.appendChild(container);
    }
    var t = document.createElement('div');
    t.className = 'toast toast-' + type;
    t.textContent = message;
    container.appendChild(t);
    setTimeout(function() {
      t.style.opacity = '0';
      t.style.transform = 'translateX(100%)';
      t.style.transition = 'all 0.3s';
      setTimeout(function() { t.remove(); }, 300);
    }, 3000);
  },

  broadcastUpdate(payload) {
    try {
      var current = {};
      var raw = localStorage.getItem('tgms_school_data_live');
      if (raw) {
        try { current = JSON.parse(raw); } catch (e) {}
      }
      var merged = Object.assign({}, current, payload);
      localStorage.setItem('tgms_school_data_live', JSON.stringify(merged));
      localStorage.setItem('tgms_last_sync_timestamp', String(Date.now()));

      if (typeof BroadcastChannel !== 'undefined') {
        var ch = new BroadcastChannel('tgms_admin_sync');
        ch.postMessage({ type: 'UPDATE', data: merged, timestamp: Date.now() });
      }
    } catch (e) {
      console.warn('Admin broadcast sync notice:', e);
    }
  }
};
