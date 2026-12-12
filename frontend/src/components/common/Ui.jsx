import { Select as SdkSelect, SelectContent, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@ui-sdk/react/select";
import React from "react";

export function Icon({ name, size = 16 }) {
  const paths = {
    lock: <path d="M6 10h12v11H6zM9 10V6a3 3 0 0 1 6 0v4m-3 5v2" />,
    edit: <path d="m4 16 12-12 4 4L8 20H4zm10-10 4 4" />,
    save: <path d="M4 4h13l3 3v13H4zm4 0v5h8V4M8 20v-7h8v7" />,
    file: <path d="M6 3h8l4 4v14H6zm8 0v5h4M9 12h6m-6 4h6" />,
    add: <path d="M5 12h14M12 5v14" />,
    back: <path d="M19 12H5m6-6-6 6 6 6" />,
    sidebar: <path d="M3 5h18v14H3zM9 5v14m8-10-3 3 3 3" />,
    sparkles: <path d="M12 2l2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5L12 2ZM20 3v4m-2-2h4" />,
    psychology: <path d="M6 21v-5H4l2-4a7 7 0 1 1 10 6v3M11 11a2 2 0 1 0 4 0 2 2 0 0 0-4 0Zm2-4v2m0 4v2m-4-4h2m4 0h2" />,
    "account-circle": <path d="M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM15 9a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM5.5 19a7 7 0 0 1 13 0" />,
    login: <path d="M13 4h6v16h-6M3 12h11m-4-4 4 4-4 4" />,
    logout: <path d="M11 4H5v16h6m-1-8h11m-4-4 4 4-4 4" />,
    key: <path d="M15.5 3a5.5 5.5 0 0 0-4.8 8.2L3 19v2h4v-3h3v-3l3.3-3.3A5.5 5.5 0 1 0 15.5 3Zm2 5h.01" />,
    dashboard: <path d="M4 4h7v7H4zM15 4h5v7h-5zM4 15h7v5H4zM15 15h5v5h-5z" />,
    experiment: <path d="M9 3h6m-5 0v7l-5 8a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-8V3m-5 12h6" />,
    results: <path d="M5 20V4h14v16zM8 15h2m2 0h4M8 9h8" />,
    menu: (
      <>
        <path d="M4 7h16M4 12h16M4 17h16" />
      </>
    ),
    search: (
      <>
        <circle cx="11" cy="11" r="6" />
        <path d="m16 16 4 4" />
      </>
    ),
    arrow: (
      <>
        <path d="M5 12h13M13 6l6 6-6 6" />
      </>
    ),
    chevron: <path d="m6 9 6 6 6-6" />,
    close: <path d="m6 6 12 12M6 18 18 6" />,
    trash: (
      <>
        <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" />
      </>
    ),
    settings: (
      <>
        <path d="m9.4 3-.6 2.5-2 .9-2.3-.9-2.1 3.6 1.8 1.7v2.4l-1.8 1.7 2.1 3.6 2.3-.9 2 .9.6 2.5h4.2l.6-2.5 2-.9 2.3.9 2.1-3.6-1.8-1.7v-2.4l1.8-1.7-2.1-3.6-2.3.9-2-.9-.6-2.5Z" transform="translate(.5)" />
        <circle cx="12" cy="12" r="3" />
      </>
    ),
    shield: (
      <>
        <path d="M12 3 19 6v5c0 4.6-3 8-7 10-4-2-7-5.4-7-10V6l7-3Z" />
        <path d="m9 12 2 2 4-4" />
      </>
    ),
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}

export function Select({ label, value, onChange, options, disabled = false, "aria-describedby": describedBy }) {
  return (
    <SdkSelect disabled={disabled} value={value} onValueChange={onChange}>
      <div className="field">
        <SelectLabel>{label}</SelectLabel>
        <SelectTrigger className="workspace-select-trigger" aria-describedby={describedBy}>
          <SelectValue />
        </SelectTrigger>
      </div>
      <SelectContent>
        {options.map(option => {
          const [itemValue, itemLabel] = typeof option === "string" ? [option, option] : option;
          return <SelectItem key={itemValue} value={itemValue}>{itemLabel}</SelectItem>;
        })}
      </SelectContent>
    </SdkSelect>
  );
}

export function CardHead({ label, title, pill, tone }) {
  return (
    <div className="card-head">
      <div>
        <h2>{title}</h2>
      </div>
      {pill && <span className={`pill ${tone}`}>{pill}</span>}
    </div>
  );
}
