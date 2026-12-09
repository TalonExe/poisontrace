const observations = new WeakMap();

export function isOutstandingJob(job) {
  return job?.status === "queued" || job?.status === "active";
}

function observationFor(runner) {
  if (observations.has(runner)) return observations.get(runner);
  const inFlight = new Map();
  const subscriptions = new Set();
  let timer;
  let pending = 0;

  async function read(key, load) {
    if (inFlight.has(key)) return inFlight.get(key);
    const request = Promise.resolve(load());
    inFlight.set(key, request);
    try {
      return await request;
    } finally {
      if (!pending) inFlight.delete(key);
    }
  }

  async function poll(subscription) {
    pending++;
    clearTimeout(timer);
    try {
      await subscription();
    } finally {
      pending--;
      if (!pending) inFlight.clear();
      if (!pending && subscriptions.size) {
        timer = setTimeout(() => {
          for (const current of subscriptions) void poll(current);
        }, 1000);
      }
    }
  }

  const observation = {
    list: () => read("list", () => runner.listInvestigationJobs()),
    get: (id) => read("job:" + id, () => runner.getInvestigationJob(id)),
    group: (id) => read("group:" + id, () => runner.getRunGroup(id)),
    subscribe(callback) {
      subscriptions.add(callback);
      void poll(callback);
      return () => {
        subscriptions.delete(callback);
        if (!subscriptions.size) {
          clearTimeout(timer);
          observations.delete(runner);
        }
      };
    },
  };
  observations.set(runner, observation);
  return observation;
}

export function readInvestigationJobs(runner) {
  return observationFor(runner).list();
}

function matches(job, kind) {
  if (kind === "group") return Boolean(job.group_id || job.batch_id);
  if (kind === "campaign") return Boolean(job.campaign_id) && job.ordinal == null;
  return !job.group_id && !job.batch_id && !job.campaign_id &&
    (job.workflow === "metadata-v1") === (kind === "metadata");
}

export function observeInvestigationJobs({ runner, kind, jobId, onUpdate, onError }) {
  const observation = observationFor(runner);
  let active = true;
  let latestProgress;
  let progressJobId;

  async function findJob() {
    if (jobId && runner.getInvestigationJob) {
      const job = await observation.get(jobId).catch(error => {
        if (error.status !== 404) throw error;
        return null;
      });
      if (job?.job_id === jobId || !active) return job;
    }
    const jobs = await observation.list();
    if (jobId) return jobs.find(job => job.job_id === jobId);
    const matching = jobs.filter(job => matches(job, kind));
    return matching.find(isOutstandingJob) || matching[0];
  }

  const stop = observation.subscribe(async () => {
    try {
      const job = await findJob();
      if (!active || !job) return;
      const update = { job, busy: isOutstandingJob(job) };
      let progressError;
      if (job.group_id && !job.batch_id) {
        if (progressJobId !== job.job_id) latestProgress = undefined;
        progressJobId = job.job_id;
        try {
          latestProgress = (await observation.group(job.group_id)).progress;
        } catch (error) {
          progressError = error;
        }
        if (latestProgress !== undefined) update.progress = latestProgress;
      } else if (job.batch_id) {
        update.progress = job.progress;
      }
      if (!active) return;
      onUpdate(update);
      if (progressError && active) onError(progressError);
    } catch (error) {
      if (active) onError(error);
    }
  });
  return () => {
    active = false;
    stop();
  };
}
