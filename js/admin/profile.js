// profile.js — School Profile Editor
// Depends on api.js

window.AdminModules = window.AdminModules || {};
window.AdminModules.profile = {
  render: async function() {
    var view = document.getElementById('admin-view');
    view.innerHTML = '\
      <div class="section-header">\
        <h1>🏫 School Profile & Information</h1>\
        <p>Update official school leadership, photographs, contact information, address, and metadata.</p>\
      </div>\
      <div class="card" id="profile-container">\
        <p class="text-center" style="padding:24px;">Loading profile...</p>\
      </div>';

    await this.loadProfile();
  },

  loadProfile: async function() {
    var res = await window.AdminAPI.get('/api/admin/profile');
    var container = document.getElementById('profile-container');
    if (!container) return;

    // Without the saved profile, a form full of defaults could be saved over it.
    if (!res || !res.data || !res.data.values) {
      container.textContent = 'Could not load the profile. Please reload and try again.';
      return;
    }
    var val = res.data.values;
    var princPhoto = val.principalPhoto || '';
    var campusPhoto = val.campusPhotoUrl || '';

    container.innerHTML = '\
      <form id="profile-form">\
        <h3 style="font-size:1.05rem;font-weight:600;margin-bottom:16px;color:#1e293b;border-bottom:1px solid #f1f5f9;padding-bottom:8px;">Basic Institution Details</h3>\
        <div class="form-row">\
          <div class="form-group-dash">\
            <label for="prof-name">Institution Name (English)</label>\
            <input type="text" id="prof-name" value="' + window.AdminAPI.escapeHtml(val.name || 'Telangana Model School & Junior College, Somaram') + '" />\
          </div>\
          <div class="form-group-dash">\
            <label for="prof-telugu">Telugu Name</label>\
            <input type="text" id="prof-telugu" value="' + window.AdminAPI.escapeHtml(val.teluguName || 'తెలంగాణ మోడల్ స్కూల్ & జూనియర్ కళాశాల, సోమారం') + '" />\
          </div>\
        </div>\
        <div class="form-row">\
          <div class="form-group-dash">\
            <label for="prof-udise">UDISE+ Code</label>\
            <input type="text" id="prof-udise" value="' + window.AdminAPI.escapeHtml(val.udise || '36131100206') + '" />\
          </div>\
          <div class="form-group-dash">\
            <label for="prof-college">College Code</label>\
            <input type="text" id="prof-college" value="' + window.AdminAPI.escapeHtml(val.collegeCode || '15124') + '" />\
          </div>\
        </div>\
        <h3 style="font-size:1.05rem;font-weight:600;margin:24px 0 16px;color:#1e293b;border-bottom:1px solid #f1f5f9;padding-bottom:8px;">Leadership & Principal Details</h3>\
        <div class="form-row">\
          <div class="form-group-dash">\
            <label for="prof-principal">Principal (FAC) Name</label>\
            <input type="text" id="prof-principal" value="' + window.AdminAPI.escapeHtml(val.principal || 'Dr.Bandari Sampath Kumar') + '" />\
          </div>\
          <div class="form-group-dash">\
            <label for="prof-qualification">Principal Qualification</label>\
            <input type="text" id="prof-qualification" value="' + window.AdminAPI.escapeHtml(val.principalQualification || 'Phd in chemistry, B.Ed.') + '" />\
          </div>\
        </div>\
        <div class="form-row">\
          <div class="form-group-dash" style="flex:1;">\
            <label for="prof-principal-photo-file">Principal Official Photograph</label>\
            <input type="file" id="prof-principal-photo-file" accept="image/*" />\
            <input type="hidden" id="prof-principal-photo" value="' + window.AdminAPI.escapeHtml(princPhoto) + '" />\
          </div>\
          <div style="display:flex;align-items:center;gap:12px;margin-top:18px;">\
            <img id="princ-photo-preview" src="' + window.AdminAPI.escapeHtml(princPhoto || '/images/default-avatar.svg') + '" alt="Principal Photo" style="width:60px;height:72px;object-fit:cover;border-radius:6px;border:1px solid #cbd5e1;background:#f8fafc;" onerror="this.src=\'/images/rmsa-logo-trimmed.svg\'" />\
            <small style="color:#64748b;">Current portrait displayed across website</small>\
          </div>\
        </div>\
        <h3 style="font-size:1.05rem;font-weight:600;margin:24px 0 16px;color:#1e293b;border-bottom:1px solid #f1f5f9;padding-bottom:8px;">Contact & Location</h3>\
        <div class="form-row">\
          <div class="form-group-dash">\
            <label for="prof-email">School Office Email</label>\
            <input type="email" id="prof-email" value="' + window.AdminAPI.escapeHtml(val.email || 'tgmssomaram.knr@gmail.com') + '" />\
          </div>\
          <div class="form-group-dash">\
            <label for="prof-phone">Contact Phone</label>\
            <input type="text" id="prof-phone" value="' + window.AdminAPI.escapeHtml(val.phone || '08727-285222') + '" />\
          </div>\
        </div>\
        <div class="form-row">\
          <div class="form-group-dash">\
            <label for="prof-address">Address & Village</label>\
            <input type="text" id="prof-address" value="' + window.AdminAPI.escapeHtml(val.address || 'Somaram (Village), Saidapur Mandal, Karimnagar Dist.') + '" />\
          </div>\
          <div class="form-group-dash">\
            <label for="prof-pincode">Postal PIN Code</label>\
            <input type="text" id="prof-pincode" value="' + window.AdminAPI.escapeHtml(val.pinCode || '505490') + '" />\
          </div>\
        </div>\
        <h3 style="font-size:1.05rem;font-weight:600;margin:24px 0 16px;color:#1e293b;border-bottom:1px solid #f1f5f9;padding-bottom:8px;">Campus Media & Preferences</h3>\
        <div class="form-row">\
          <div class="form-group-dash" style="flex:1;">\
            <label for="prof-campus-photo-file">Campus Hero Banner Photo</label>\
            <input type="file" id="prof-campus-photo-file" accept="image/*" />\
            <input type="hidden" id="prof-campus-photo" value="' + window.AdminAPI.escapeHtml(campusPhoto) + '" />\
          </div>\
          <div style="display:flex;align-items:center;gap:12px;margin-top:18px;">\
            <img id="campus-photo-preview" src="' + window.AdminAPI.escapeHtml(campusPhoto || '/images/munagala-campus-blue-sky.jpg') + '" alt="Campus Photo" style="width:100px;height:55px;object-fit:cover;border-radius:6px;border:1px solid #cbd5e1;background:#f8fafc;" />\
            <small style="color:#64748b;">Hero campus photograph</small>\
          </div>\
        </div>\
        <div class="form-group-dash" style="display:flex;align-items:center;gap:10px;margin-top:14px;">\
          <input type="checkbox" id="prof-admission-seats" ' + (val.showAdmissionSeats !== false ? 'checked' : '') + ' style="width:18px;height:18px;" />\
          <label for="prof-admission-seats" style="margin:0;cursor:pointer;font-weight:600;">Display Admission Seat Availability Matrix on Homepage</label>\
        </div>\
        <div style="display:flex;justify-content:flex-end;margin-top:24px;">\
          <button type="submit" id="save-profile-btn" class="btn btn-primary-dash">💾 Save School Profile</button>\
        </div>\
      </form>';

    // Image preview hooks
    var princFileInput = document.getElementById('prof-principal-photo-file');
    if (princFileInput) {
      princFileInput.onchange = async function(e) {
        var file = e.target.files[0];
        if (file) {
          if (window.AdminCropper && typeof window.AdminCropper.crop === 'function') {
            var cropped = await window.AdminCropper.crop(file, {
              title: '✂️ Crop Principal Photo',
              defaultAspect: '1:1'
            });
            if (!cropped) {
              princFileInput.value = '';
              return;
            }
            file = cropped;
            princFileInput._croppedFile = cropped;
          }
          var reader = new FileReader();
          reader.onload = function(evt) {
            var img = document.getElementById('princ-photo-preview');
            if (img) img.src = evt.target.result;
          };
          reader.readAsDataURL(file);
        }
      };
    }

    var campusFileInput = document.getElementById('prof-campus-photo-file');
    if (campusFileInput) {
      campusFileInput.onchange = async function(e) {
        var file = e.target.files[0];
        if (file) {
          if (window.AdminCropper && typeof window.AdminCropper.crop === 'function') {
            var cropped = await window.AdminCropper.crop(file, {
              title: '✂️ Crop Campus Photo',
              defaultAspect: '16:9'
            });
            if (!cropped) {
              campusFileInput.value = '';
              return;
            }
            file = cropped;
            campusFileInput._croppedFile = cropped;
          }
          var reader = new FileReader();
          reader.onload = function(evt) {
            var img = document.getElementById('campus-photo-preview');
            if (img) img.src = evt.target.result;
          };
          reader.readAsDataURL(file);
        }
      };
    }

    document.getElementById('profile-form').onsubmit = async function(e) {
      e.preventDefault();
      var btn = document.getElementById('save-profile-btn');
      btn.disabled = true;
      btn.textContent = 'Saving...';

      var princPhotoUrl = document.getElementById('prof-principal-photo').value;
      var princFile = (princFileInput && princFileInput._croppedFile) || (princFileInput && princFileInput.files[0]);
      if (princFile) {
        try {
          btn.textContent = 'Uploading Principal Photo...';
          var upRes = await window.AdminAPI.uploadImage(princFile, 'faculty');
          if (upRes && upRes.url) princPhotoUrl = upRes.url;
        } catch (upErr) {
          btn.disabled = false;
          btn.textContent = '💾 Save School Profile';
          window.AdminAPI.showToast('Principal photo not uploaded: ' + upErr.message, 'error');
          return;
        }
      }

      var campusPhotoUrl = document.getElementById('prof-campus-photo').value;
      var campusFile = (campusFileInput && campusFileInput._croppedFile) || (campusFileInput && campusFileInput.files[0]);
      if (campusFile) {
        try {
          btn.textContent = 'Uploading Campus Photo...';
          var upCampRes = await window.AdminAPI.uploadImage(campusFile, 'campus');
          if (upCampRes && upCampRes.url) campusPhotoUrl = upCampRes.url;
        } catch (upCampErr) {
          btn.disabled = false;
          btn.textContent = '💾 Save School Profile';
          window.AdminAPI.showToast('Campus photo not uploaded: ' + upCampErr.message, 'error');
          return;
        }
      }

      btn.textContent = 'Saving Profile...';

      var payload = {
        name: document.getElementById('prof-name').value.trim(),
        teluguName: document.getElementById('prof-telugu').value.trim(),
        udise: document.getElementById('prof-udise').value.trim(),
        collegeCode: document.getElementById('prof-college').value.trim(),
        principal: document.getElementById('prof-principal').value.trim(),
        principalQualification: document.getElementById('prof-qualification').value.trim(),
        principalPhoto: princPhotoUrl,
        campusPhotoUrl: campusPhotoUrl,
        showAdmissionSeats: document.getElementById('prof-admission-seats').checked,
        email: document.getElementById('prof-email').value.trim(),
        phone: document.getElementById('prof-phone').value.trim(),
        address: document.getElementById('prof-address').value.trim(),
        pinCode: document.getElementById('prof-pincode').value.trim()
      };

      try {
        var res = await window.AdminAPI.put('/api/admin/profile', payload);
        btn.disabled = false;
        btn.textContent = '💾 Save School Profile';

        if (res && res.data) {
          window.AdminAPI.showToast('School profile updated successfully! Changes reflected live.', 'success');
          // Broadcast to main site
          window.AdminAPI.broadcastUpdate({
            settings: {
              schoolTitle: payload.name,
              teluguTitle: payload.teluguName
            },
            name: payload.name,
            teluguName: payload.teluguName,
            udiseCode: payload.udise,
            collegeCode: payload.collegeCode,
            principal: {
              name: payload.principal,
              designation: 'Principal FAC',
              qualification: payload.principalQualification,
              email: payload.email,
              phone: payload.phone
            },
            principalPhoto: payload.principalPhoto,
            campusPhotoUrl: payload.campusPhotoUrl,
            showAdmissionSeats: payload.showAdmissionSeats,
            address: payload.address + (payload.pinCode && !payload.address.includes(payload.pinCode) ? ' – ' + payload.pinCode : '')
          });
        } else {
          window.AdminAPI.showToast(res?.error || 'Failed to update profile', 'error');
        }
      } catch (err) {
        btn.disabled = false;
        btn.textContent = '💾 Save School Profile';
        window.AdminAPI.showToast('Error: ' + err.message, 'error');
      }
    };
  }
};
