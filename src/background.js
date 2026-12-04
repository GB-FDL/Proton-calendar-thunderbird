// Proton Calendar pour Thunderbird (tout-en-un)
// 1) Bouton dans la barre d'espaces : ouvre Proton Calendar dans un onglet.
// 2) Bouton dans l'en-tête du message : récupère le .ics du message affiché et
//    le dépose dans l'onglet Proton Calendar, qui ouvre sa fenêtre d'import.

const PROTON_URL = "https://calendar.proton.me/";
const SPACE_NAME = "ProtonCalendar";
const MSG_TYPE = "pcics-import";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Crée le bouton de la barre d'espaces s'il n'existe pas encore, et renvoie l'espace.
async function ensureSpace() {
  const mine = await browser.spaces.query({ isSelfOwned: true }).catch(() => []);
  const existing = mine.find((s) => s.name === SPACE_NAME);
  if (existing) return existing;
  return browser.spaces.create(SPACE_NAME, PROTON_URL, {
    title: "Proton Calendar",
    defaultIcons: "icon.svg",
  });
}
ensureSpace().catch((e) => console.error("pcics: création du bouton impossible", e));

function notify(message) {
  return browser.notifications
    .create({ type: "basic", iconUrl: "icon.svg", title: "Proton Calendar", message })
    .catch(() => {});
}

function looksLikeIcs(att) {
  const type = (att.contentType || "").toLowerCase();
  return type.startsWith("text/calendar") || type.startsWith("application/ics") || /\.ics$/i.test(att.name || "");
}

function safeName(name) {
  let n = (name || "invitation").replace(/[\\/:*?"<>|\x00-\x1f]/g, "_").trim() || "invitation";
  if (!/\.ics$/i.test(n)) n += ".ics";
  return n;
}

function walkParts(part, out) {
  if (!part) return out;
  const type = (part.contentType || "").toLowerCase();
  if (type.startsWith("text/calendar") && typeof part.body === "string" && part.body.includes("BEGIN:VCALENDAR")) {
    out.push({ name: part.name || "", ics: part.body });
  }
  for (const child of part.parts || []) walkParts(child, out);
  return out;
}

async function rawAsBinaryString(messageId) {
  const raw = await browser.messages.getRaw(messageId);
  if (typeof raw === "string") return raw;
  const bytes = new Uint8Array(await raw.arrayBuffer());
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  }
  return s;
}

// Renvoie { name, ics } ou null.
async function findIcs(messageId) {
  // 1) pièce jointe .ics
  try {
    const attachments = await browser.messages.listAttachments(messageId);
    for (const att of attachments.filter(looksLikeIcs)) {
      const file = await browser.messages.getAttachmentFile(messageId, att.partName);
      const ics = await file.text();
      if (ics.includes("BEGIN:VCALENDAR")) return { name: safeName(att.name), ics };
    }
  } catch (e) {
    console.warn("pcics: lecture des pièces jointes impossible", e);
  }
  // 2) partie text/calendar intégrée au corps (invitations Google, Outlook…)
  try {
    const found = walkParts(await browser.messages.getFull(messageId), []);
    if (found.length) return { name: safeName(found[0].name), ics: found[0].ics };
  } catch (e) {
    console.warn("pcics: getFull impossible", e);
  }
  // 3) secours : analyse du source brut
  try {
    const found = PCICS_findCalendarParts(await rawAsBinaryString(messageId));
    if (found.length) return { name: safeName(found[0].name), ics: found[0].ics };
  } catch (e) {
    console.warn("pcics: analyse du source impossible", e);
  }
  return null;
}

async function openProtonTab() {
  // a) onglet Proton Calendar déjà ouvert (celui du bouton de la barre d'espaces, par exemple)
  const tabs = await browser.tabs.query({});
  const existing = tabs.find((t) => (t.url || "").startsWith(PROTON_URL));
  if (existing) {
    await browser.tabs.update(existing.id, { active: true });
    if (existing.windowId !== undefined) await browser.windows.update(existing.windowId, { focused: true }).catch(() => {});
    return existing;
  }
  // b) sinon, ouvrir l'espace Proton Calendar de cette extension
  try {
    const space = await ensureSpace();
    const tab = await browser.spaces.open(space.id);
    if (tab && tab.id !== undefined) return tab;
  } catch (e) {
    console.info("pcics: ouverture de l'espace impossible, onglet classique utilisé", e);
  }
  // c) à défaut, un onglet classique
  return browser.tabs.create({ url: PROTON_URL, active: true });
}

async function deliver(tabId, payload) {
  let injected = false;
  const deadline = Date.now() + 40000;
  while (Date.now() < deadline) {
    try {
      const answer = await browser.tabs.sendMessage(tabId, payload);
      if (answer) return answer;
    } catch (e) {
      // Le script de page n'est pas encore là : on l'injecte une fois, puis on réessaie.
      if (!injected) {
        injected = true;
        await browser.scripting.executeScript({ target: { tabId }, files: ["content.js"] }).catch(() => {});
      }
    }
    await sleep(1000);
  }
  return { ok: false, reason: "no-contact" };
}

async function saveCopy({ name, ics }) {
  const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
  try {
    await browser.downloads.download({ url, filename: name, saveAs: true });
  } catch (e) {
    console.warn("pcics: enregistrement annulé ou impossible", e);
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
}

async function getDisplayedMessage(tab) {
  let res;
  if (browser.messageDisplay.getDisplayedMessages) {
    res = await browser.messageDisplay.getDisplayedMessages(tab.id);
  } else {
    res = [await browser.messageDisplay.getDisplayedMessage(tab.id)];
  }
  const list = Array.isArray(res) ? res : (res && res.messages) || [];
  return list.filter(Boolean)[0] || null;
}

browser.messageDisplayAction.onClicked.addListener(async (tab) => {
  try {
    const message = await getDisplayedMessage(tab);
    if (!message) return notify("Aucun message affiché.");

    const found = await findIcs(message.id);
    if (!found) return notify("Ce message ne contient ni invitation ni fichier .ics.");

    const protonTab = await openProtonTab();
    const answer = await deliver(protonTab.id, { type: MSG_TYPE, name: found.name, ics: found.ics });
    if (answer.ok) return;

    const reasons = {
      "no-calendar": "Proton Calendar n'est pas prêt (connexion requise ?). Connectez-vous puis recliquez sur le bouton.",
      "no-modal": "Proton Calendar n'a pas ouvert sa fenêtre d'import (une fenêtre ou un événement est peut-être déjà ouvert).",
      "no-contact": "Impossible de communiquer avec l'onglet Proton Calendar.",
    };
    await notify((reasons[answer.reason] || "L'import automatique a échoué.") +
      " Vous pouvez enregistrer le fichier .ics et l'importer à la main.");
    await saveCopy(found);
  } catch (e) {
    console.error("pcics:", e);
    notify("Erreur : " + (e && e.message ? e.message : e));
  }
});
