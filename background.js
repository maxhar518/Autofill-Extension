// optional: receive reports from content script
chrome.runtime.onMessage.addListener((msg, sender) => {
  if (msg.type === "AUTOFILL_REPORT") {
    // store last report
    chrome.storage.local.set({ last_autofill_report: msg.report });
    console.log("Autofill report saved.", msg.report);
  }
});
