import React, { useLayoutEffect, useState } from "react";
import "./ui-design-prototype.css";

const designs = {
  current: "Current",
  overview: "Overview",
  console: "Console",
  studio: "Studio",
};

export function UiDesignPrototype({ children }) {
  const [design, setDesign] = useState(() => {
    const requested = new URLSearchParams(window.location.search).get("ui");
    return Object.hasOwn(designs, requested) ? requested : "current";
  });

  useLayoutEffect(() => {
    document.documentElement.dataset.uiDesign = design;
    return () => { delete document.documentElement.dataset.uiDesign; };
  }, [design]);

  function changeDesign(event) {
    const next = event.target.value;
    const url = new URL(window.location.href);
    url.searchParams.set("ui", next);
    window.history.replaceState(window.history.state, "", url);
    setDesign(next);
  }

  return (
    <>
      {children}
      <aside className="ui-design-prototype">
        <label>
          UI preview
          <select value={design} onChange={changeDesign}>
            {Object.entries(designs).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
      </aside>
    </>
  );
}
