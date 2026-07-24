// Map of {{placeholder}} name -> where to read it from on the page.
// Add more entries here to support additional fields/placeholders.
// `optional: true` means Apply won't be blocked if the value was never
// copied — the placeholder just resolves to an empty string instead.
const FIELD_SELECTORS = {
  name: { selector: '[data-test-id="highlight-record-label"]' },
  email: { selector: '[data-test-id="multiple-email-input"]' },
  phone: { selector: '[data-selenium-test="property-input-phone"]' },
  address: { selector: '[data-selenium-test="property-input-address"]' },
  city: { selector: '[data-selenium-test="property-input-city"]' },
  company: { selector: '[data-selenium-test="company-chicklet-domain"]', optional: true },
};

const PLACEHOLDER_PATTERN = /\{\{\s*([\w.-]+)\s*\}\}/g;

const templateListEl = document.getElementById("template-list");
const emptyStateEl = document.getElementById("empty-state");
const formSectionEl = document.getElementById("form-section");
const formTitleEl = document.getElementById("form-title");
const nameInputEl = document.getElementById("template-name");
const contentInputEl = document.getElementById("template-content");
const newTemplateBtn = document.getElementById("new-template-btn");
const saveTemplateBtn = document.getElementById("save-template-btn");
const cancelTemplateBtn = document.getElementById("cancel-template-btn");
const copyDetailsBtn = document.getElementById("copy-details-btn");
const copyStatusEl = document.getElementById("copy-status");
const copiedPreviewEl = document.getElementById("copied-preview");
const copiedFieldsListEl = document.getElementById("copied-fields-list");
const globalStatusEl = document.getElementById("global-status");

let templates = [];
let editingId = null;

init();

async function init() {
  const stored = await chrome.storage.local.get(["templates", "copiedValues"]);
  templates = stored.templates || [];
  renderTemplates();
  renderCopiedPreview(stored.copiedValues || {});
}

function renderCopiedPreview(copiedValues) {
  const entries = Object.entries(copiedValues);
  copiedFieldsListEl.innerHTML = "";

  if (entries.length === 0) {
    copiedPreviewEl.hidden = true;
    return;
  }

  for (const [key, value] of entries) {
    const row = document.createElement("div");
    row.className = "copied-field-row";
    row.innerHTML = `<span class="field-key">${key}:</span> <span class="field-value"></span>`;
    row.querySelector(".field-value").textContent = value;
    copiedFieldsListEl.appendChild(row);
  }
  copiedPreviewEl.hidden = false;
}

function renderTemplates() {
  templateListEl.innerHTML = "";
  emptyStateEl.hidden = templates.length > 0;

  for (const template of templates) {
    const li = document.createElement("li");
    li.className = "template-item";

    const nameEl = document.createElement("div");
    nameEl.className = "name";
    nameEl.textContent = template.name;

    const previewEl = document.createElement("div");
    previewEl.className = "preview";
    previewEl.textContent = template.content;

    const actionsEl = document.createElement("div");
    actionsEl.className = "actions";

    const applyBtn = document.createElement("button");
    applyBtn.className = "primary";
    applyBtn.textContent = "Apply";
    applyBtn.addEventListener("click", () => applyTemplate(template));

    const editBtn = document.createElement("button");
    editBtn.textContent = "Edit";
    editBtn.addEventListener("click", () => startEdit(template));

    const deleteBtn = document.createElement("button");
    deleteBtn.className = "danger";
    deleteBtn.textContent = "Delete";
    deleteBtn.addEventListener("click", () => deleteTemplate(template.id));

    actionsEl.append(applyBtn, editBtn, deleteBtn);
    li.append(nameEl, previewEl, actionsEl);
    templateListEl.appendChild(li);
  }
}

function showForm(title) {
  formTitleEl.textContent = title;
  formSectionEl.hidden = false;
}

function hideForm() {
  formSectionEl.hidden = true;
  nameInputEl.value = "";
  contentInputEl.value = "";
  editingId = null;
}

newTemplateBtn.addEventListener("click", () => {
  editingId = null;
  nameInputEl.value = "";
  contentInputEl.value = "";
  showForm("New Template");
});

cancelTemplateBtn.addEventListener("click", hideForm);

function startEdit(template) {
  editingId = template.id;
  nameInputEl.value = template.name;
  contentInputEl.value = template.content;
  showForm("Edit Template");
}

saveTemplateBtn.addEventListener("click", async () => {
  const name = nameInputEl.value.trim();
  const content = contentInputEl.value.trim();

  if (!name || !content) {
    setStatus(globalStatusEl, "Name and content are required.", "error");
    return;
  }

  if (editingId) {
    const existing = templates.find((t) => t.id === editingId);
    existing.name = name;
    existing.content = content;
  } else {
    templates.push({ id: crypto.randomUUID(), name, content });
  }

  await chrome.storage.local.set({ templates });
  renderTemplates();
  hideForm();
  setStatus(globalStatusEl, "Template saved.", "success");
});

async function deleteTemplate(id) {
  templates = templates.filter((t) => t.id !== id);
  await chrome.storage.local.set({ templates });
  renderTemplates();
}

copyDetailsBtn.addEventListener("click", async () => {
  setStatus(copyStatusEl, "Copying...", "");
  try {
    const tab = await getActiveTab();
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: extractFieldsFromPage,
      args: [FIELD_SELECTORS],
    });

    const found = result?.found || {};
    const missing = result?.missing || [];

    if (Object.keys(found).length === 0) {
      setStatus(copyStatusEl, "No matching fields found on this page.", "error");
      return;
    }

    const stored = await chrome.storage.local.get("copiedValues");
    const copiedValues = { ...(stored.copiedValues || {}), ...found };
    for (const key of missing) {
      delete copiedValues[key];
    }
    await chrome.storage.local.set({ copiedValues });
    renderCopiedPreview(copiedValues);

    const foundKeys = Object.keys(found).join(", ");
    const message =
      missing.length > 0
        ? `Copied ${foundKeys}. Not found on this page: ${missing.join(", ")}.`
        : `Copied ${foundKeys}.`;
    setStatus(copyStatusEl, message, "success");
  } catch (err) {
    setStatus(copyStatusEl, `Error: ${err.message}`, "error");
  }
});

async function applyTemplate(template) {
  setStatus(globalStatusEl, "Applying...", "");
  try {
    const stored = await chrome.storage.local.get("copiedValues");
    const copiedValues = stored.copiedValues || {};

    const missingKeys = [];
    const resolved = template.content.replace(PLACEHOLDER_PATTERN, (match, key) => {
      const normalizedKey = key.toLowerCase();
      if (copiedValues[normalizedKey] !== undefined) {
        return copiedValues[normalizedKey];
      }
      if (FIELD_SELECTORS[normalizedKey]?.optional) {
        return "";
      }
      missingKeys.push(key);
      return match;
    });

    if (missingKeys.length > 0) {
      setStatus(
        globalStatusEl,
        `No copied value for: ${[...new Set(missingKeys)].join(", ")}. Copy details first.`,
        "error"
      );
      return;
    }

    const tab = await getActiveTab();
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: insertTextIntoActiveElement,
      args: [resolved],
    });

    if (!result || !result.ok) {
      setStatus(globalStatusEl, result?.error || "Could not apply template.", "error");
      return;
    }

    setStatus(globalStatusEl, "Applied!", "success");
  } catch (err) {
    setStatus(globalStatusEl, `Error: ${err.message}`, "error");
  }
}

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

function setStatus(el, message, kind) {
  el.textContent = message;
  el.className = kind ? `status ${kind}` : "status";
}

// --- Functions injected into the page via chrome.scripting.executeScript ---
// These run in the page context, not the popup, so they cannot reference
// anything outside their own arguments/body.

function extractFieldsFromPage(fieldSelectors) {
  const found = {};
  const missing = [];

  for (const [key, config] of Object.entries(fieldSelectors)) {
    const el = document.querySelector(config.selector);
    if (!el) {
      missing.push(key);
      continue;
    }

    let text;
    if (el.tagName === "INPUT" || el.tagName === "TEXTAREA") {
      text = (el.value || "").trim();
    } else {
      text = (el.innerText || el.textContent || "").trim();
    }

    if (text) {
      found[key] = text;
    } else {
      missing.push(key);
    }
  }

  return { found, missing };
}

function insertTextIntoActiveElement(text) {
  const el = document.activeElement;
  const isTextInput =
    el &&
    ((el.tagName === "INPUT" &&
      /^(text|search|email|url|tel|number|password)$/i.test(el.type)) ||
      el.tagName === "TEXTAREA");
  const isContentEditable = el && el.isContentEditable;

  if (!isTextInput && !isContentEditable) {
    return {
      ok: false,
      error: "Click into a text field on the page, then try Apply again.",
    };
  }

  if (isContentEditable) {
    el.focus();
    document.execCommand("insertText", false, text);
  } else {
    const proto =
      el.tagName === "TEXTAREA"
        ? window.HTMLTextAreaElement.prototype
        : window.HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, "value").set;
    setter.call(el, text);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }

  return { ok: true };
}
