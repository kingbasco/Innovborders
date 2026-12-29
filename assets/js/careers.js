/* Closes the job opening automatically once its deadline has passed. */
(function () {
  "use strict";
  function updateJob() {
    const job = document.querySelector("[data-deadline]");
    if (!job || Date.now() <= Date.parse(job.getAttribute("data-deadline"))) return;
    const status = document.querySelector("[data-job-status]");
    if (status) status.textContent = "Applications closed";
    document.querySelectorAll("[data-apply]").forEach(function (link) { link.hidden = true; });
    document.querySelectorAll("[data-open-only]").forEach(function (item) { item.hidden = true; });
    document.querySelectorAll("[data-closed-only]").forEach(function (item) { item.hidden = false; });
  }
  updateJob();
  // Also close it for visitors who leave the page open past the deadline.
  window.setInterval(updateJob, 60000);
})();
