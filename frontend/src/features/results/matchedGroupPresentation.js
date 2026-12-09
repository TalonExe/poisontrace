const terminalSlots = ["completed", "failed", "interrupted", "missing"];
const outstandingSlots = ["queued", "active"];
const slotStatuses = [...terminalSlots, ...outstandingSlots];

export function describeGroupProgress(progress) {
  const counts = Object.fromEntries(slotStatuses.map(status => [status, progress?.[status] ?? 0]));
  const settled = terminalSlots.reduce((sum, status) => sum + counts[status], 0);
  const format = (statuses, separator) => statuses.map(status => counts[status] + " " + status).join(separator);
  return {
    counts,
    settled,
    total: settled + counts.queued + counts.active,
    label: format(slotStatuses.filter(status => counts[status] || status === "completed"), " · "),
    fullLabel: format(slotStatuses, ", "),
  };
}

export function savedGroupResultsPath(job) {
  if (job?.batch_id) return "/results/groups/batch-jobs/" + encodeURIComponent(job.batch_id);
  if (job?.group_id) return "/results/groups/" + encodeURIComponent(job.group_id);
}
