// Runs in the calendar.proton.me page.
// Proton Calendar accepts .ics files dropped onto the grid: we simulate that
// drop, which opens Proton's own import dialog.
(() => {
  if (window.__pcicsLoaded) return;
  window.__pcicsLoaded = true;

  const GRID = ".calendar-time-grid, .is-month-view"; // day/week views and month view
  const MODAL = "dialog, [role='dialog'], .modal-two";

  function waitFor(test, timeout) {
    return new Promise((resolve) => {
      const start = Date.now();
      (function tick() {
        const value = test();
        if (value) return resolve(value);
        if (Date.now() - start > timeout) return resolve(null);
        setTimeout(tick, 300);
      })();
    });
  }

  async function doImport({ name, ics }) {
    const grid = await waitFor(() => document.querySelector(GRID), 30000);
    if (!grid) return { ok: false, reason: "no-calendar" };

    const before = document.querySelectorAll(MODAL).length;
    const file = new File([ics], name, { type: "text/calendar" });
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(file);
    grid.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer }));

    const opened = await waitFor(() => document.querySelectorAll(MODAL).length > before, 6000);
    return opened ? { ok: true } : { ok: false, reason: "no-modal" };
  }

  browser.runtime.onMessage.addListener((msg) => {
    if (!msg || msg.type !== "pcics-import") return undefined;
    return doImport(msg).catch((e) => ({ ok: false, reason: String(e) }));
  });
})();
