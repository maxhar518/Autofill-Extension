if (window.__AUTO_FILL_SCRIPT_LOADED__) {
  console.log("content.js already loaded — skipping");
} else {
  window.__AUTO_FILL_SCRIPT_LOADED__ = true;

  (function () {

    function nowMs() { return performance.now(); }
    function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

    function detectEightfoldConfigInScripts() {

      for (const s of document.querySelectorAll('script')) {
        const t = s.textContent;
        if (!t) continue;
        // heuristic: Eightfold manifests often reference contactInformationSection or "eightfold"
        if (t.includes('contactInformationSection') || t.toLowerCase().includes('eightfold')) {
          // try to extract JSON-ish block; fallback to presence only
          const m = t.match(/\{[\s\S]*"contactInformationSection"[\s\S]*\}/);
          if (m) {
            try { return JSON.parse(m[0]); } catch (e) { return { raw: true }; }
          }
          return { raw: true };
        }
      }
      return null;
    }

    function isLikelyEightfoldPage() {

      if (detectEightfoldConfigInScripts()) return true;
      // additional DOM heuristics: common data attributes
      if (document.querySelector('[data-question-id], [data-eif-question-id], [data-eif-id]')) return true;
      // path heuristic
      if (location.pathname && /careers|apply|job|application/i.test(location.pathname)) return true;
      return false;
    }

    // normalize strings for matching
    function norm(s = '') { return ('' + s).trim().toLowerCase(); }

    // mapping heuristics: map label -> profile keys
    const profileFieldCandidates = [
      ['first name', 'firstName'],
      ['firstname', 'firstName'],
      ['given name', 'firstName'],
      ['last name', 'lastName'],
      ['lastname', 'lastName'],
      ['surname', 'lastName'],
      ['email', 'email'],
      ['e-mail', 'email'],
      ['phone', 'phone'],
      ['mobile', 'phone'],
      ['linkedin', 'linkedin'],
      ['resume', 'resume'],
      ['cv', 'resume'],
      ['company', 'company'],
      ['title', 'title'],
      ['degree', 'education'],
      ['school', 'education']
    ];

    function mapLabelToProfileKey(label) {
      const n = norm(label);
      for (const [k, v] of profileFieldCandidates) {
        if (n.includes(k)) return v;
      }
      // fallback: match whole word profile keys
      for (const v of ['firstName', 'lastName', 'email', 'phone', 'linkedin', 'resume', 'company', 'title', 'education']) {
        if (n.includes(norm(v))) return v;
      }
      return null;
    }

    function dispatchValueEvents(el) {
      el.focus?.();
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      el.blur?.();
    }

    function setTextInput(el, value) {
      if (!el) return false;
      try {
        el.value = value;
        dispatchValueEvents(el);
        return true;
      } catch (e) { return false; }
    }

    function setSelect(el, value) {
      if (!el) return false;
      try {
        // try to set by option value first, then by visible text
        for (const opt of el.options) {
          if (String(opt.value).toLowerCase() === String(value).toLowerCase() ||
            String(opt.text).toLowerCase() === String(value).toLowerCase()) {
            el.value = opt.value;
            dispatchValueEvents(el);
            return true;
          }
        }
        // fallback: set first matching containing
        for (const opt of el.options) {
          if (String(opt.text).toLowerCase().includes(String(value).toLowerCase())) {
            el.value = opt.value;
            dispatchValueEvents(el);
            return true;
          }
        }
        return false;
      } catch (e) { return false; }
    }

    function setCheckboxRadio(el, wantChecked) {
      if (!el) return false;
      try {
        el.checked = !!wantChecked;
        dispatchValueEvents(el);
        return true;
      } catch (e) { return false; }
    }

    // async function setFileInput(fileInput, resumeObj) {
    //   if (!fileInput || !resumeObj) return false;
    //   try {
    //     // create a File from base64 stored in extension
    //     const b64 = resumeObj.b64;
    //     const byteChars = atob(b64);
    //     const ba = new Uint8Array(byteChars.length);
    //     for (let i = 0; i < byteChars.length; i++) ba[i] = byteChars.charCodeAt(i);
    //     const blob = new Blob([ba], { type: resumeObj.type || 'application/pdf' });
    //     const file = new File([blob], resumeObj.name || 'resume.pdf', { type: resumeObj.type || 'application/pdf' });
    //     const dt = new DataTransfer();
    //     dt.items.add(file);
    //     fileInput.files = dt.files;
    //     dispatchValueEvents(fileInput);
    //     return true;
    //   } catch (e) {
    //     console.warn('file set failed', e);
    //     return false;
    //   }
    // }

    // find field element by question id attributes or label text
    function findFieldElementsByQuestion(questionIdOrLabel) {
      const q = questionIdOrLabel;
      // by data-question-id attributes
      let els = [];
      if (q) {
        els = Array.from(document.querySelectorAll(`[data-question-id="${q}"], [data-eif-question-id="${q}"], [data-question="${q}"], [name="${q}"]`));
        if (els.length) return els;
      }
      // fallback: find inputs by label text containing q
      const labels = Array.from(document.querySelectorAll('label'));
      for (const l of labels) {
        if (norm(l.textContent).includes(norm(q))) {
          const forId = l.getAttribute('for');
          if (forId) {
            const el = document.getElementById(forId);
            if (el) els.push(el);
          } else {
            // label wraps input
            const nested = l.querySelector('input,textarea,select,[contenteditable="true"]');
            if (nested) els.push(nested);
          }
        }
      }
      // broad fallback: inputs with placeholder or aria-label matching
      const inputs = Array.from(document.querySelectorAll('input,textarea,select'));
      for (const inp of inputs) {
        if (norm(inp.placeholder || inp.getAttribute('aria-label') || '').includes(norm(q))) els.push(inp);
      }
      return els;
    }

    // async function clickNextButtonAndWait() {
    //   // heuristics for Next/Continue buttons
    //   const textCandidates = ['next', 'continue', 'save & continue', 'next step', 'submit & continue', 'review', 'continue to next'];
    //   const btns = Array.from(document.querySelectorAll('button,input[type="button"],a'))
    //     .filter(el => el.offsetParent !== null);
    //   for (const b of btns) {
    //     const txt = norm(b.innerText || b.value || b.getAttribute('aria-label') || '');
    //     if (!txt) continue;
    //     for (const cand of textCandidates) {
    //       if (txt.includes(cand)) {
    //         b.click();
    //         // wait for DOM change or short timeout
    //         await new Promise(resolve => {
    //           const obs = new MutationObserver((m, o) => { obs.disconnect(); resolve(); });
    //           obs.observe(document.body, { childList: true, subtree: true });
    //           setTimeout(() => { try { obs.disconnect() } catch (e) { }; resolve(); }, 1200);
    //         });
    //         await sleep(500);
    //         return true;
    //       }
    //     }
    //   }
    //   return false;
    // }

    async function autofillFlow() {
      if (!isLikelyEightfoldPage()) {
        return { ok: false, reason: 'not_eightfold_page' };
      }
      const startTs = nowMs();
      const report = { url: location.href, startedAt: Date.now(), fields: [], steps: [], totalTimeMs: 0 };

      const store = await chrome.storage.local.get(['profile', 'resume']);
      const profile = store.profile || {};
      const resume = store.resume || null;

      // try to discover a question list from embedded config
      const cfg = detectEightfoldConfigInScripts();
      // If config has question metadata, try to extract label keys
      let questions = [];
      if (cfg && cfg.contactInformationSection) {
        // best-effort: flatten contactInformationSection questions
        try {
          const sections = cfg.contactInformationSection;
          if (Array.isArray(sections)) {
            sections.forEach(sec => {
              if (sec.questions) questions.push(...sec.questions);
            });
          } else if (cfg.contactInformationSection.questions) {
            questions = cfg.contactInformationSection.questions;
          }
        } catch (e) { }
      }

      // If no formal question list, fallback to scanning visible labels and inputs
      if (!questions.length) {
        const inputs = Array.from(document.querySelectorAll('input,textarea,select'));
        for (const inp of inputs) {
          // create pseudo question object using label/placeholder
          let label = '';
          // find associated label element
          const id = inp.id;
          if (id) {
            const lab = document.querySelector(`label[for="${id}"]`);
            if (lab) label = lab.innerText;
          }
          if (!label) label = inp.placeholder || inp.getAttribute('aria-label') || inp.getAttribute('name') || '';
          questions.push({ questionId: inp.getAttribute('name') || inp.getAttribute('id') || '', label: label, type: inp.type || inp.tagName.toLowerCase() });
        }
        // deduplicate
        questions = questions.filter((q, i, a) => a.findIndex(x => x.label === q.label) === i);
      }

      // Group questions per visible step: naive approach = fill current visible inputs then click next and repeat.
      let keepRunning = true;
      let iteration = 0;
      while (keepRunning && iteration < 10) {
        iteration++;
        const visibleInputs = Array.from(document.querySelectorAll('input,textarea,select')).filter(el => el.offsetParent !== null);
        const visibleQuestions = visibleInputs.map(inp => {
          const labelEl = document.querySelector(`label[for="${inp.id}"]`) || inp.closest('label');
          const label = labelEl ? labelEl.innerText : (inp.placeholder || inp.getAttribute('aria-label') || inp.name || '');
          return { element: inp, label: label };
        });

        const stepReport = { step: iteration, filled: [], startMs: nowMs() };

        for (const q of visibleQuestions) {
          const el = q.element;
          const label = q.label || el.name || el.id || '';
          const profileKey = mapLabelToProfileKey(label);
          let success = false;
          let attemptedValue = null;
          if (profileKey) {
            if (profileKey === 'resume') {
              attemptedValue = '<<resume>>';
              if (el.type === 'file') {
                success = await setFileInput(el, resume);
              } else {
                // sometimes resume uses custom file widgets. attempt to find file input nearby
                const nearbyFile = el.closest('form')?.querySelector('input[type="file"]');
                if (nearbyFile) success = await setFileInput(nearbyFile, resume);
              }
            } else {
              const val = profile[profileKey];
              attemptedValue = val ?? null;
              if (el.tagName.toLowerCase() === 'select') {
                success = setSelect(el, val);
              } else if (el.type === 'checkbox' || el.type === 'radio') {
                // if profile val is truthy
                success = setCheckboxRadio(el, !!val);
              } else {
                success = setTextInput(el, val ?? '');
              }
            }
          } else {
            // try to auto-fill common fields by name attr (email, phone)
            const nameAttr = (el.name || el.id || '').toLowerCase();
            if (nameAttr.includes('email') && profile.email) {
              success = setTextInput(el, profile.email); attemptedValue = profile.email;
            } else if ((nameAttr.includes('phone') || nameAttr.includes('mobile')) && profile.phone) {
              success = setTextInput(el, profile.phone); attemptedValue = profile.phone;
            } else if ((nameAttr.includes('first') || nameAttr.includes('given')) && profile.firstName) {
              success = setTextInput(el, profile.firstName); attemptedValue = profile.firstName;
            } else if (nameAttr.includes('last') && profile.lastName) {
              success = setTextInput(el, profile.lastName); attemptedValue = profile.lastName;
            } else {
              // no mapping found; skip
              attemptedValue = null; success = false;
            }
          }

          const elapsed = nowMs() - stepReport.startMs;
          stepReport.filled.push({ label, name: el.name || el.id || '', success, attemptedValue, elapsedMs: Math.round(elapsed) });
          // small throttle to simulate human-like speed and let UI react
          await sleep(60);
        }

        stepReport.endMs = nowMs();
        report.steps.push(stepReport);

        // try to move to next step
        const moved = await clickNextButtonAndWait();
        // if no next and no change, break
        if (!moved) {
          keepRunning = false;
        } else {
          // allow new step to render
          await sleep(400);
        }
      }

      report.totalTimeMs = Math.round(nowMs() - startTs);
      report.endedAt = Date.now();

      // basic coverage/accuracy metrics (syntactic check)
      let fieldsFilled = 0, fieldsTotal = 0, exactMatches = 0;
      for (const st of report.steps) {
        for (const f of st.filled) {
          if (f.attemptedValue !== null) {
            fieldsTotal++;
            if (f.success) fieldsFilled++;
            // verify DOM value equals attemptedValue if possible
            // shallow check: find element by matching label again
            const els = findFieldElementsByQuestion(f.name || f.label);
            if (els && els.length) {
              const el = els[0];
              const val = (el.value ?? (el.checked ? 'checked' : '')).toString().trim().toLowerCase();
              if (f.attemptedValue !== null && norm(String(f.attemptedValue)) === norm(val)) exactMatches++;
            }
          }
        }
      }
      report.metrics = {
        fieldsTotal,
        fieldsFilled,
        coveragePct: fieldsTotal ? Math.round(100 * fieldsFilled / fieldsTotal) : 0,
        exactMatches,
        accuracyPct: fieldsTotal ? Math.round(100 * exactMatches / fieldsTotal) : 0,
        totalTimeMs: report.totalTimeMs
      };

      // send report to background
      chrome.runtime.sendMessage({ type: "AUTOFILL_REPORT", report });
      return { ok: true, report };
    }

    // listener from background (action click)
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      if (message.type === "EXT_START_AUTOFILL") {
        (async () => {
          const res = await autofillFlow();
          sendResponse(res);
        })();
        // indicate we'll call sendResponse asynchronously
        return true;
      }
    });

    // also auto-detect and attach small UI hint if on Eightfold page (non-intrusive)
    if (isLikelyEightfoldPage()) {
      // optional: inject small badge to indicate detection
      const badge = document.createElement('div');
      badge.textContent = 'Eightfold detected';
      badge.style = 'position:fixed;right:8px;bottom:8px;background:#111;color:#fff;padding:6px 8px;border-radius:6px;font-size:12px;opacity:0.9;z-index:999999';
      document.body.appendChild(badge);
      setTimeout(() => badge.remove(), 8000);
    }
  })();
}
