import { useEffect, useState } from "react";

export function useActivityRange(runner, start, end, requestKey) {
  const [response, setResponse] = useState(null);
  useEffect(() => {
    if (start == null) return;
    let active = true;
    runner.getActivity(start, end).then(
      data => { if (active) setResponse({ runner, start, end, requestKey, data }); },
      error => { if (active) setResponse({ runner, start, end, requestKey, error: error.message }); },
    );
    return () => { active = false; };
  }, [runner, start, end, requestKey]);
  if (response?.runner === runner && response.start === start &&
      response.end === end && response.requestKey === requestKey) return response;
  return null;
}
