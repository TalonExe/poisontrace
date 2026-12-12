import { Popover, PopoverContent, PopoverTrigger } from "@ui-sdk/react/popover";
import { useState } from "react";
import { Icon } from "../../components/common/Ui";
import { RunNotification } from "./RunNotification";
import "./notificationPreview.css";

const previewRunner = {
  listInvestigationJobs: async () => [],
};

const previews = [
  ["Completion", { kind: "single", job: { status: "completed" } }],
  ["Error", { kind: "single", error: "Notification preview sample error." }],
  ["Running", {
    kind: "group",
    job: { status: "active" },
    progress: { completed: 1, failed: 0, interrupted: 0, missing: 0, queued: 1, active: 1 },
  }],
];

export default function NotificationPreview() {
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState(null);
  const [replay, setReplay] = useState(0);
  return <>
    <aside className="notification-preview" aria-label="Notification preview">
      <Popover open={open} onOpenChange={next => { setOpen(next); setNotice(null); }}>
        <PopoverTrigger className="small-button notification-preview-trigger" type="button"
          aria-label="Notification preview" title="Notification preview">
          <Icon name="settings" />
        </PopoverTrigger>
        <PopoverContent className="card notification-preview-panel" side="right" align="start" aria-label="Preview notification state">
          {previews.map(([label, preview]) => (
            <button key={label} className="text-button" type="button" onClick={() => {
              setReplay(value => value + 1);
              setNotice(preview);
            }}>{label}</button>
          ))}
        </PopoverContent>
      </Popover>
    </aside>
    <RunNotification key={replay} runner={previewRunner} notice={notice} setNotice={setNotice} />
  </>;
}
